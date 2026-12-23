import { getAddress, isAddress, type Address, type Hex } from "viem";
import { createSiweMessage } from "viem/siwe";
import { NSID } from "../lexicon";

/** How long the page waits for the signature. The proof itself lasts for the configured term. */
export const SIGNING_WINDOW_MS = 10 * 60_000;
export const STATEMENT = "Link this wallet to my forum account. This message proves membership only. It moves no funds and approves no spending.";

export interface Challenge {
  readonly message: string;
  readonly nonce: string;
  readonly did: string;
  readonly address: Address;
  readonly chainId: number;
  readonly signBefore: number;
}
export interface Proof { address: string; chainId: number; message: string; signature: string }

/** The resource that ties a signed message to one ATProto account. */
export const accountResource = (did: string) => `at://${did}/${NSID.membership}`;

/** 128 random bits as 32 hexadecimal characters. EIP-4361 asks for at least 8 alphanumeric characters. */
export function createNonce(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function createChallenge(input: { did: string; address: string; chainId: number; origin: string; domains: readonly string[]; termDays: number; now?: Date; nonce?: string }): Challenge {
  if (!/^did:(plc|web):[a-zA-Z0-9._:%-]+$/.test(input.did)) throw new Error("Sign in to your forum account before linking a wallet.");
  if (!isAddress(input.address)) throw new Error("The wallet returned an address this page cannot read.");
  const url = new URL(input.origin);
  if (!input.domains.includes(url.host)) throw new Error(`This page runs on ${url.host}, which is not a configured signing host.`);
  const now = input.now ?? new Date();
  const nonce = input.nonce ?? createNonce();
  const address = getAddress(input.address);
  const message = createSiweMessage({
    domain: url.host,
    scheme: url.protocol.slice(0, -1),
    address,
    statement: STATEMENT,
    uri: url.origin,
    version: "1",
    chainId: input.chainId,
    nonce,
    issuedAt: now,
    expirationTime: new Date(now.getTime() + input.termDays * 86_400_000),
    resources: [accountResource(input.did)],
  });
  return Object.freeze({ message, nonce, did: input.did, address, chainId: input.chainId, signBefore: now.getTime() + SIGNING_WINDOW_MS });
}

const used = new WeakSet<Challenge>();

/** Turns a signature into a proof. Each challenge works once and only inside its signing window. */
export function answerChallenge(challenge: Challenge, signature: Hex, now = Date.now()): Proof {
  if (used.has(challenge)) throw new Error("This message was already used. Start again to get a new one.");
  if (now > challenge.signBefore) throw new Error("The message is more than 10 minutes old. Start again to get a new one.");
  used.add(challenge);
  return { address: challenge.address, chainId: challenge.chainId, message: challenge.message, signature };
}
