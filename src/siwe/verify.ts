import {
  createPublicClient, encodeFunctionData, ExecutionRevertedError, fallback, getAddress, hashMessage, http, isAddress, isAddressEqual, isErc6492Signature, isHex,
  recoverAddress, size, BaseError, type Address, type Hex, type PublicClient, type Transport,
} from "viem";
import { createSiweMessage, parseSiweMessage, type SiweMessage } from "viem/siwe";
import type { ChainConfig } from "../config";
import { accountResource, type Proof } from "./challenge";

export const ERC1271_MAGIC = "0x1626ba7e";
/** EIP-7702: an EOA that delegates to a contract has this code prefix. Its private key still controls it. */
const DELEGATION_PREFIX = "0xef0100";
const CLOCK_SKEW_MS = 5 * 60_000;
const ERC1271_ABI = [{ type: "function", name: "isValidSignature", stateMutability: "view", inputs: [{ name: "hash", type: "bytes32" }, { name: "signature", type: "bytes" }], outputs: [{ type: "bytes4" }] }] as const;

export type SignatureMethod = "eoa" | "erc1271" | "erc6492";
export type InvalidReason = "format" | "message" | "domain" | "account" | "address" | "chain" | "future" | "expired" | "signature";
export type Verdict =
  | { status: "valid"; method: SignatureMethod; address: Address; chainId: number; expiresAt: Date }
  | { status: "invalid"; reason: InvalidReason }
  /** The check could not run: the chain is not configured or its RPC did not answer. Never treat this as valid. */
  | { status: "unknown"; reason: "chain" | "rpc" };

export const EXPLAIN: Record<InvalidReason, string> = {
  format: "The address or signature is not in a readable format.",
  message: "The message is not a Sign-In with Ethereum message this forum writes.",
  domain: "The message was signed for a different site.",
  account: "The message names a different forum account.",
  address: "The message names a different wallet address.",
  chain: "The message names a different network.",
  future: "The message is dated in the future.",
  expired: "The proof has expired.",
  signature: "The wallet did not sign this message.",
};

export type ClientFor = (chainId: number) => PublicClient | undefined;

export function clientsFor(chains: readonly ChainConfig[], transport?: (chain: ChainConfig) => Transport): ClientFor {
  const cache = new Map<number, PublicClient>();
  return (id) => {
    const chain = chains.find((c) => c.id === id);
    if (!chain) return undefined;
    let client = cache.get(id);
    if (!client) {
      client = createPublicClient({
        transport: transport?.(chain) ?? fallback(chain.rpc.map((url) => http(url, { timeout: 8_000, retryCount: 1 }))),
        ccipRead: false, // a wallet contract must not be able to send the browser to a URL of its choice
      });
      cache.set(id, client);
    }
    return client;
  };
}

async function recovers(address: Address, hash: Hex, signature: Hex): Promise<boolean> {
  if (size(signature) !== 65) return false;
  try {
    return isAddressEqual(await recoverAddress({ hash, signature }), address);
  } catch {
    return false;
  }
}

/** True or false when the contract answered, throws when the RPC did not. */
async function erc1271(client: PublicClient, address: Address, hash: Hex, signature: Hex): Promise<boolean> {
  try {
    const { data } = await client.call({ to: address, data: encodeFunctionData({ abi: ERC1271_ABI, functionName: "isValidSignature", args: [hash, signature] }) });
    // Exactly one ABI word: the magic value, right-padded with zeros.
    return data?.toLowerCase() === ERC1271_MAGIC.padEnd(66, "0");
  } catch (error) {
    if (error instanceof BaseError && error.walk((e) => e instanceof ExecutionRevertedError)) return false;
    throw error;
  }
}

/**
 * Checks who signed a hash:
 * 1. ERC-6492 wrapper: the wallet may not be deployed yet, so simulate the deployment and ask it.
 * 2. Code at the address: ask the contract through ERC-1271. A delegated EOA (EIP-7702) may also sign with its key.
 * 3. No code: recover the signer.
 */
export async function verifySignature(client: PublicClient, address: Address, hash: Hex, signature: Hex): Promise<SignatureMethod | false> {
  if (isErc6492Signature(signature)) return (await client.verifyHash({ address, hash, signature })) ? "erc6492" : false;
  const code = await client.getCode({ address });
  if (!code || code === "0x") return (await recovers(address, hash, signature)) ? "eoa" : false;
  if (code.toLowerCase().startsWith(DELEGATION_PREFIX) && (await recovers(address, hash, signature))) return "eoa";
  return (await erc1271(client, address, hash, signature)) ? "erc1271" : false;
}

/** Reads a message and rejects anything that would not serialize back to the same bytes. */
export function readMessage(message: string): SiweMessage | undefined {
  try {
    const parsed = parseSiweMessage(message) as SiweMessage;
    return createSiweMessage(parsed) === message ? parsed : undefined;
  } catch {
    return undefined;
  }
}

/** Full check of a membership proof. `did` is the account whose repository holds the record. */
export async function verifyProof(proof: Proof, expected: { did: string; domains: readonly string[]; clientFor: ClientFor; now?: Date }): Promise<Verdict> {
  const invalid = (reason: InvalidReason): Verdict => ({ status: "invalid", reason });
  const signature = proof.signature.trim();
  if (!isAddress(proof.address, { strict: false }) || !isHex(signature) || signature.length % 2 !== 0 || size(signature) === 0) return invalid("format");
  const m = readMessage(proof.message);
  if (!m || !m.expirationTime || !m.issuedAt) return invalid("message");
  if (!expected.domains.includes(m.domain)) return invalid("domain");
  let uriHost: string;
  try {
    uriHost = new URL(m.uri).host;
  } catch {
    return invalid("message");
  }
  if (uriHost !== m.domain) return invalid("domain");
  if (m.resources?.length !== 1 || m.resources[0] !== accountResource(expected.did)) return invalid("account");
  if (!isAddressEqual(m.address, proof.address as Address)) return invalid("address");
  if (m.chainId !== proof.chainId) return invalid("chain");
  const now = (expected.now ?? new Date()).getTime();
  if (m.issuedAt.getTime() > now + CLOCK_SKEW_MS || (m.notBefore && m.notBefore.getTime() > now + CLOCK_SKEW_MS)) return invalid("future");
  if (m.expirationTime.getTime() <= now) return invalid("expired");
  const client = expected.clientFor(m.chainId);
  if (!client) return { status: "unknown", reason: "chain" };
  try {
    const method = await verifySignature(client, getAddress(m.address), hashMessage(proof.message), signature);
    return method ? { status: "valid", method, address: getAddress(m.address), chainId: m.chainId, expiresAt: m.expirationTime } : invalid("signature");
  } catch {
    return { status: "unknown", reason: "rpc" };
  }
}
