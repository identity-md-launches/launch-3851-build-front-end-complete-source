import { concatHex, encodeAbiParameters, encodeFunctionData, getCreate2Address, hashMessage, keccak256, zeroHash, type Address, type Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { createSiweMessage, parseSiweMessage } from "viem/siwe";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { accountResource, answerChallenge, createChallenge, createNonce, SIGNING_WINDOW_MS, type Proof } from "../../src/siwe/challenge";
import { clientsFor, readMessage, verifyProof, verifySignature } from "../../src/siwe/verify";
import { createTestChain } from "../fixtures/evm";
import bytecode from "../fixtures/wallets.json";

// Keys are made for each run. None is stored in the repository.
const owner = privateKeyToAccount(generatePrivateKey());
const stranger = privateKeyToAccount(generatePrivateKey());
const DID = "did:plc:ewvi7nxzyoun6zhxrhs64oiz";
const OTHER_DID = "did:plc:z72i7hdynmk6r22z27h6tvur";
const origin = "https://forum.example";
const domains = ["forum.example"];
const now = new Date("2026-12-24T01:28:00.000Z");
let chain: Awaited<ReturnType<typeof createTestChain>>;
let wallet: Address;

const challengeFor = (address: string, over: Partial<Parameters<typeof createChallenge>[0]> = {}) => createChallenge({ did: DID, address, chainId: 1, origin, domains, termDays: 180, now, ...over });
const prove = async (address: string, signer = owner, over = {}): Promise<Proof> => {
  const c = challengeFor(address, over);
  return answerChallenge(c, await signer.signMessage({ message: c.message }), now.getTime());
};
const check = (proof: Proof, over: Partial<Parameters<typeof verifyProof>[1]> = {}) => verifyProof(proof, { did: DID, domains, clientFor: chain.clientFor, now, ...over });

beforeAll(async () => {
  chain = await createTestChain();
  wallet = await chain.deploy("OwnerWallet", owner.address);
});

describe("challenge", () => {
  it("writes an EIP-4361 message that names the site, the account, the network and an end date", () => {
    const c = challengeFor(owner.address);
    const m = parseSiweMessage(c.message);
    expect(c.message.startsWith("https://forum.example wants you to sign in with your Ethereum account:")).toBe(true);
    expect(m).toMatchObject({ domain: "forum.example", address: owner.address, uri: origin, version: "1", chainId: 1, nonce: c.nonce, resources: [accountResource(DID)] });
    expect(m.issuedAt).toEqual(now);
    expect(m.expirationTime).toEqual(new Date("2027-06-22T01:28:00.000Z"));
    expect(m.statement).toContain("moves no funds");
  });
  it("makes a new 128-bit nonce each time", () => {
    const nonces = new Set(Array.from({ length: 500 }, createNonce));
    expect(nonces.size).toBe(500);
    for (const n of nonces) expect(n).toMatch(/^[0-9a-f]{32}$/);
  });
  it("only signs on a configured host, for a signed-in account and a readable address", () => {
    expect(() => challengeFor(owner.address, { origin: "https://copy.example" })).toThrow(/not a configured signing host/);
    expect(() => challengeFor(owner.address, { did: "house" })).toThrow(/Sign in/);
    expect(() => challengeFor("0x123")).toThrow(/address/);
  });
  it("works once, inside the signing window", async () => {
    const c = challengeFor(owner.address);
    const signature = await owner.signMessage({ message: c.message });
    expect(() => answerChallenge(c, signature, now.getTime() + SIGNING_WINDOW_MS + 1)).toThrow(/10 minutes/);
    answerChallenge(c, signature, now.getTime());
    expect(() => answerChallenge(c, signature, now.getTime())).toThrow(/already used/);
  });
});

describe("externally owned accounts", () => {
  it("accepts the owner's signature", async () => {
    expect(await check(await prove(owner.address))).toEqual({ status: "valid", method: "eoa", address: owner.address, chainId: 1, expiresAt: new Date("2027-06-22T01:28:00.000Z") });
  });
  it("rejects another key, a changed byte and a cut signature", async () => {
    expect(await check(await prove(owner.address, stranger))).toEqual({ status: "invalid", reason: "signature" });
    const p = await prove(owner.address);
    const flipped = p.signature.slice(0, 20) + (p.signature[20] === "a" ? "b" : "a") + p.signature.slice(21);
    expect(await check({ ...p, signature: flipped })).toEqual({ status: "invalid", reason: "signature" });
    expect(await check({ ...p, signature: p.signature.slice(0, -2) })).toEqual({ status: "invalid", reason: "signature" });
  });
  it("accepts the key of an account that delegates to a contract (EIP-7702)", async () => {
    const eoa = privateKeyToAccount(generatePrivateKey());
    await chain.delegate(eoa.address, await chain.deploy("RevertingWallet"));
    expect(await check(await prove(eoa.address, eoa))).toMatchObject({ status: "valid", method: "eoa" });
    expect(await check(await prove(eoa.address, stranger))).toEqual({ status: "invalid", reason: "signature" });
  });
});

describe("contract wallets", () => {
  it("accepts what the contract accepts through ERC-1271", async () => {
    chain.calls.length = 0;
    expect(await check(await prove(wallet))).toMatchObject({ status: "valid", method: "erc1271" });
    expect(chain.calls).toEqual(["eth_getCode", "eth_call"]);
  });
  it("rejects a signature the contract refuses", async () => {
    expect(await check(await prove(wallet, stranger))).toEqual({ status: "invalid", reason: "signature" });
  });
  it("treats a revert as a refusal", async () => {
    expect(await check(await prove(await chain.deploy("RevertingWallet")))).toEqual({ status: "invalid", reason: "signature" });
  });
  it("needs the exact magic value, not any answer", async () => {
    expect(await check(await prove(await chain.deploy("SaysYes")))).toEqual({ status: "invalid", reason: "signature" });
  });
  it("does not fall back to key recovery when a normal contract refuses", async () => {
    const eoa = privateKeyToAccount(generatePrivateKey());
    const hash = hashMessage("x");
    const refusing = await chain.deploy("OwnerWallet", stranger.address);
    expect(await verifySignature(chain.client, refusing, hash, await eoa.sign({ hash }))).toBe(false);
  });
  it("accepts a wallet that is not deployed yet through ERC-6492", async () => {
    const factory = await chain.deploy("Factory");
    const init = `${bytecode.OwnerWallet}${encodeAbiParameters([{ type: "address" }], [owner.address]).slice(2)}` as Hex;
    const future = getCreate2Address({ from: factory, salt: zeroHash, bytecodeHash: keccak256(init) });
    const deploy = encodeFunctionData({ abi: [{ type: "function", name: "deploy", stateMutability: "nonpayable", inputs: [{ name: "o", type: "address" }, { name: "s", type: "bytes32" }], outputs: [] }], args: [owner.address, zeroHash] });
    const wrap = (sig: string) => concatHex([encodeAbiParameters([{ type: "address" }, { type: "bytes" }, { type: "bytes" }], [factory, deploy, sig as Hex]), `0x${"6492".repeat(16)}`]);
    const good = await prove(future);
    expect(await check(good)).toEqual({ status: "invalid", reason: "signature" }); // bare signature, no code yet
    expect(await check({ ...good, signature: wrap(good.signature) })).toMatchObject({ status: "valid", method: "erc6492", address: future });
    const bad = await prove(future, stranger);
    expect(await check({ ...bad, signature: wrap(bad.signature) })).toEqual({ status: "invalid", reason: "signature" });
  });
});

describe("proof checks", () => {
  it("rejects a proof copied into another account", async () => {
    expect(await check(await prove(owner.address), { did: OTHER_DID })).toEqual({ status: "invalid", reason: "account" });
  });
  it("rejects a message signed for another site", async () => {
    const p = await prove(owner.address, owner, { origin: "https://other.example", domains: ["other.example"] });
    expect(await check(p)).toEqual({ status: "invalid", reason: "domain" });
  });
  it("rejects a record whose address or network differs from the message", async () => {
    const p = await prove(owner.address);
    expect(await check({ ...p, address: stranger.address })).toEqual({ status: "invalid", reason: "address" });
    expect(await check({ ...p, chainId: 8453 })).toEqual({ status: "invalid", reason: "chain" });
  });
  it("rejects expired and future messages", async () => {
    const p = await prove(owner.address);
    expect(await check(p, { now: new Date("2027-06-22T01:28:00.000Z") })).toEqual({ status: "invalid", reason: "expired" });
    expect(await check(p, { now: new Date("2026-12-23T01:28:00.000Z") })).toEqual({ status: "invalid", reason: "future" });
  });
  it("rejects anything that is not the message this forum writes", async () => {
    const p = await prove(owner.address);
    expect(await check({ ...p, message: `${p.message}\n- https://extra.example` })).toMatchObject({ status: "invalid" });
    expect(await check({ ...p, message: `Hello\n${p.message}` })).toEqual({ status: "invalid", reason: "message" });
    expect(await check({ ...p, signature: "not hex" })).toEqual({ status: "invalid", reason: "format" });
    const endless = createSiweMessage({ domain: "forum.example", address: owner.address, uri: origin, version: "1", chainId: 1, nonce: createNonce(), issuedAt: now, resources: [accountResource(DID)] });
    expect(readMessage(endless)).toBeDefined();
    expect(await check({ ...p, message: endless })).toEqual({ status: "invalid", reason: "message" });
  });
  it("says it could not check when the network is unknown or the RPC fails", async () => {
    const p = await prove(owner.address);
    expect(await check(p, { clientFor: () => undefined })).toEqual({ status: "unknown", reason: "chain" });
    const offline = vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("offline"));
    expect(await check(p, { clientFor: clientsFor([{ id: 1, name: "Offline", rpc: ["https://rpc.invalid"] }]) })).toEqual({ status: "unknown", reason: "rpc" });
    expect(offline).toHaveBeenCalled();
  });
});
