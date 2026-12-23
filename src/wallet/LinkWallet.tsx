import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { useConnection, useDisconnect, useSignMessage, useSwitchChain, WagmiProvider } from "wagmi";
import { writeRecord, type Session } from "../atproto/session";
import type { ForumConfig } from "../config";
import { NSID } from "../lexicon";
import { answerChallenge, createChallenge } from "../siwe/challenge";
import { clientsFor, EXPLAIN, verifyProof } from "../siwe/verify";
import { ConnectSheet } from "./ConnectSheet";
import { createWalletConfig } from "./config";

interface Props { config: ForumConfig; session: Session; onLinked: () => Promise<void> }
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
type Step = "idle" | "signing" | "checking" | "saving" | "linked";
const STEP: Record<Step, string> = { idle: "", signing: "Waiting for your wallet…", checking: "Checking the signature…", saving: "Saving to your account…", linked: "Wallet linked." };

function Flow({ config, session, onLinked }: Props) {
  const { address, chainId, isConnected } = useConnection();
  const { mutate: disconnect } = useDisconnect();
  const { mutate: switchChain, isPending: switching, error: switchError } = useSwitchChain();
  const { mutateAsync: signMessage } = useSignMessage();
  const [step, setStep] = useState<Step>("idle");
  const [error, setError] = useState<string | null>(null);

  if (!isConnected || !address) return <ConnectSheet />;
  const chain = config.chains.find((c) => c.id === chainId);
  const target = config.chains[0]!;
  const busy = step === "signing" || step === "checking" || step === "saving";

  async function link() {
    setError(null);
    try {
      const challenge = createChallenge({ did: session.did, address: address!, chainId: chain!.id, origin: location.origin, domains: config.siwe.domains, termDays: config.siwe.termDays });
      setStep("signing");
      const signature = await signMessage({ message: challenge.message }).catch(() => { throw new Error("The wallet did not sign. Select Sign message to try again."); });
      const proof = answerChallenge(challenge, signature);
      setStep("checking");
      const verdict = await verifyProof(proof, { did: session.did, domains: config.siwe.domains, clientFor: clientsFor(config.chains) });
      if (verdict.status === "invalid") throw new Error(`${EXPLAIN[verdict.reason]} Try again.`);
      if (verdict.status === "unknown") throw new Error(`Unable to reach ${chain!.name} to check the signature. Nothing was saved. Try again.`);
      setStep("saving");
      await writeRecord(session, NSID.membership, { $type: NSID.membership, ...proof, createdAt: new Date().toISOString() });
      await onLinked();
      setStep("linked");
    } catch (e) {
      setStep("idle");
      setError(e instanceof Error ? e.message : "Unable to link the wallet. Try again.");
    }
  }

  return (
    <div className="stack">
      <p>Connected: <code>{short(address)}</code>{chain ? ` on ${chain.name}` : ""}</p>
      <div className="actions">
        {chain
          ? <button type="button" className="button primary" disabled={busy} onClick={link}>Sign message</button>
          : <button type="button" className="button primary" disabled={switching} onClick={() => switchChain({ chainId: target.id })}>Switch to {target.name}</button>}
        <button type="button" className="button" disabled={busy} onClick={() => disconnect()}>Disconnect</button>
      </div>
      <p className="form-note" role="status">{STEP[step]}</p>
      {(error || switchError) && <p className="error" role="alert">{error ?? "The wallet did not switch networks. Change the network in your wallet, then try again."}</p>}
    </div>
  );
}

/** Loaded only when posting is on and someone chooses to link a wallet. */
export default function LinkWallet(props: Props) {
  const [wagmi] = useState(() => createWalletConfig(props.config));
  const [query] = useState(() => new QueryClient());
  return <WagmiProvider config={wagmi}><QueryClientProvider client={query}><Flow {...props} /></QueryClientProvider></WagmiProvider>;
}
