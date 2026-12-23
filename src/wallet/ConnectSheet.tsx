import { useEffect, useRef, useState } from "react";
import { useConnect, useConnection, useConnectors, type Connector } from "wagmi";
import { isMobileBrowser, OPEN_IN } from "./open-in";
import { WALLET_ICONS } from "./wallet-icons";

const mark = (id: string) => (WALLET_ICONS[id] ? `data:image/svg+xml;utf8,${encodeURIComponent(WALLET_ICONS[id])}` : undefined);
const Mark = ({ src }: { src: string | undefined }) => <span className="wallet-mark">{src && <img width={28} height={28} src={src} alt="" />}</span>;

/** The connect control and its sheet. A native dialog gives it focus trapping, Escape and focus return. */
export function ConnectSheet() {
  const mobile = isMobileBrowser();
  const { isConnected } = useConnection();
  const connectors = useConnectors();
  const { mutate: connect, isPending, variables, error, reset } = useConnect();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => { if (isConnected) dialog.current?.close(); }, [isConnected]);
  const show = () => { reset(); setOpen(true); dialog.current?.showModal(); };

  const named = connectors.some((c) => c.type === "injected" && c.id !== "injected");
  const listed = [...connectors.filter((c) => c.type === "injected"), ...connectors.filter((c) => c.type !== "injected")].filter((c) => !(c.id === "injected" && named) && !(mobile && c.type === "injected"));
  const label = (c: Connector) => (c.id === "injected" ? "Browser wallet" : c.id === "coinbaseWalletSDK" && mobile ? "Coinbase Smart Wallet" : c.name);
  const picked = variables?.connector;

  return (
    <>
      <button type="button" className="button primary" onClick={show}>Connect wallet</button>
      <dialog ref={dialog} className="sheet" aria-labelledby="sheet-title" onClose={() => setOpen(false)} onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
        {open && (
          <div className="sheet-body">
            <div className="sheet-head">
              <h2 id="sheet-title">Connect a wallet</h2>
              <button type="button" className="sheet-close" aria-label="Close" onClick={() => dialog.current?.close()}>
                <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
              </button>
            </div>
            {mobile && OPEN_IN.map((w) => (
              <a key={w.id} className="wallet-row" href={w.href(location.href)}><Mark src={mark(w.id)} />Open in {w.name}</a>
            ))}
            {listed.map((c) => (
              <button key={c.uid} type="button" className="wallet-row" disabled={isPending} onClick={() => connect({ connector: c })}>
                <Mark src={c.icon ?? mark(c.id)} />{label(c)}{isPending && picked === c ? " (opening…)" : ""}
              </button>
            ))}
            <p className="form-note" role="status">{error ? "The wallet did not connect. Choose a wallet to try again." : ""}</p>
          </div>
        )}
      </dialog>
    </>
  );
}
