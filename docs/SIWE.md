# Wallet proofs: SIWE and ERC-1271

A member can link an Ethereum wallet to their forum account. It is optional. Nobody needs a wallet to read, review or report, and a proof gives no rights in the forum.

## The flow

1. The member signs in to their ATProto account. That proves they control the repository.
2. They connect a wallet. `createChallenge` (`src/siwe/challenge.ts`) writes an EIP-4361 message.
3. The wallet signs it with `personal_sign`. There is no transaction and no approval.
4. `answerChallenge` accepts the signature once, within 10 minutes.
5. `verifyProof` (`src/siwe/verify.ts`) checks it.
6. Only then is it saved as a `place.ein.forum.membership` record in the member's repository.
7. Every visitor's browser runs step 5 again before it shows the wallet as verified. The record alone proves nothing.

The message looks like this:

```text
https://forum.ein.place wants you to sign in with your Ethereum account:
0x…

Link this wallet to my forum account. This message proves membership only. It moves no funds and approves no spending.

URI: https://forum.ein.place
Version: 1
Chain ID: 1
Nonce: 32 hexadecimal characters
Issued At: 2026-12-24T01:28:00.000Z
Expiration Time: 2027-06-22T01:28:00.000Z
Resources:
- at://did:plc:…/place.ein.forum.membership
```

## What is checked

In this order. The first failure stops the check.

| Check | Stops |
| --- | --- |
| Address and signature are readable | Garbage |
| The message serializes back to the same bytes | Hidden or extra lines |
| `domain` is in `siwe.domains`, and `URI` has the same host | A message signed for another site |
| The only resource names the account that holds the record | A proof copied into another account |
| Address and chain ID equal the record's | A record that claims a different wallet |
| Not dated in the future (5 minutes' tolerance), not expired | Old proofs |
| Signature | See below |

The signature check picks its method:

1. **ERC-6492 wrapper**: a contract wallet that is not deployed yet. The node simulates the deployment, then asks the wallet.
2. **Code at the address**: a contract wallet. The client calls `isValidSignature(bytes32,bytes)` (ERC-1271) and needs exactly `0x1626ba7e` back. A revert or any other answer is a refusal, and there is no fallback to key recovery. The exception is an EOA that delegates to a contract (EIP-7702), whose own key also counts.
3. **No code**: an EOA. The recovered signer must equal the address.

There are three outcomes: valid, not valid with a reason, or not checked. If the node does not answer or the chain is not configured, the outcome is "not checked", never "valid".

## What it does not cover

- **There is no server nonce.** The brief rules out a server here, so the browser makes the nonce (128 random bits). It does not let a third party reject a replay by itself. Replay is stopped by the account and site named inside the message. Do not use this proof as a login for another service, and do not use it to approve claims. Those need a challenge from their own server.
- **Contract wallets can change their mind.** ERC-1271 answers for now. If a wallet's owners change, an old proof can stop being valid.
- **The answer is only as good as the node.** Addresses in `chains[].rpc` are trusted to report code and call results. Use your own node if that matters.
- **Contract wallets belong to one chain.** The member must connect on the network where the wallet lives, and that network must be in `chains`.
- **Unlinking deletes the record.** Copies that others made remain, until the message expires after `siwe.termDays`.

## Tests

`npm test` runs `test/unit/siwe.test.ts`. Keys are generated for each run. The contracts in `test/fixtures/Wallets.sol` execute in an in-memory EVM, so ERC-1271 and ERC-6492 are tested against real bytecode. `test/fixtures/wallets.json` holds the bytecode, built with Foundry (optimizer on, EVM version `paris`, no metadata).

Covered: EOA, wrong key, changed and cut signatures, EIP-7702, ERC-1271 accept, refuse, revert and wrong magic value, ERC-6492 good and bad, copied proof, other site, other address, other chain, expiry, future date, altered message, missing expiry, unknown chain, unreachable node, single use and the signing window.

## Wallets

Browser wallets connect through EIP-6963. On a phone, links open the page inside MetaMask, Coinbase Wallet, Rabby or Phantom. Coinbase Smart Wallet works in any browser. There is no WalletConnect relay and no project ID. The connect button is on the member's own profile, not in the header, because the brief says no wallet is needed to take part.
