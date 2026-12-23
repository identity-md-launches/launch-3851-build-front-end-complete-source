import { createAddressFromString, hexToBytes } from "@ethereumjs/util";
import { createEVM } from "@ethereumjs/evm";
import { bytesToHex, custom, encodeAbiParameters, type Address, type Hex } from "viem";
import type { ChainConfig } from "../../src/config";
import { clientsFor, type ClientFor } from "../../src/siwe/verify";
import bytecode from "./wallets.json";

export type Fixture = keyof typeof bytecode;

/**
 * A real EVM in memory behind the JSON-RPC calls the client makes. Contract signatures are checked by
 * executing contract code, not by a stub that returns the expected answer.
 */
export async function createTestChain(chain: ChainConfig = { id: 1, name: "Test", rpc: ["https://rpc.invalid"] }) {
  const evm = await createEVM();
  const from = createAddressFromString("0x00000000000000000000000000000000000000aa");
  const calls: string[] = [];
  const run = (to: string | undefined, data: Hex) => evm.runCall({ caller: from, ...(to ? { to: createAddressFromString(to) } : {}), data: hexToBytes(data), gasLimit: 30_000_000n });

  const request = async ({ method, params }: { method: string; params?: unknown }): Promise<unknown> => {
    calls.push(method);
    const [arg] = (params ?? []) as [unknown];
    if (method === "eth_chainId") return `0x${chain.id.toString(16)}`;
    if (method === "eth_getCode") return bytesToHex(await evm.stateManager.getCode(createAddressFromString(arg as string)));
    if (method === "eth_call") {
      const { to, data } = arg as { to?: string; data: Hex };
      await evm.stateManager.checkpoint(); // eth_call leaves no trace
      try {
        const { execResult } = await run(to, data);
        const out = bytesToHex(execResult.returnValue);
        if (execResult.exceptionError) throw Object.assign(new Error("execution reverted"), { code: 3, data: out });
        return out;
      } finally {
        await evm.stateManager.revert();
      }
    }
    throw new Error(`Unexpected RPC method ${method}`);
  };

  const clientFor: ClientFor = clientsFor([chain], () => custom({ request }, { retryCount: 0 }));
  return {
    chain,
    calls,
    clientFor,
    client: clientFor(chain.id)!,
    async deploy(name: Fixture, owner?: Address): Promise<Address> {
      const args = owner ? encodeAbiParameters([{ type: "address" }], [owner]).slice(2) : "";
      const { createdAddress, execResult } = await run(undefined, `${bytecode[name]}${args}` as Hex);
      if (!createdAddress || execResult.exceptionError) throw new Error(`Unable to deploy ${name}`);
      return createdAddress.toString() as Address;
    },
    /** Makes an EOA delegate to a contract, as EIP-7702 does. */
    async delegate(eoa: Address, to: Address) {
      await evm.stateManager.putCode(createAddressFromString(eoa), hexToBytes(`0xef0100${to.slice(2)}`));
    },
  };
}
