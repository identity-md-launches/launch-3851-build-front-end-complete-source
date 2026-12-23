import type { ReactNode } from "react";
import { hostOf, useApp } from "./context";
import { Moon, MoonTime } from "./Moon";

export function Shell({ route, children }: { route: string; children: ReactNode }) {
  const { config, forum, session, authReady, signIn, signOut } = useApp();
  const register = forum.threads.find((t) => t.isRegister);
  const registerRoute = register ? `/t/${register.path}` : null;
  const me = session && forum.people.find((p) => p.did === session.did);
  const nav = [["/", "Threads"], ...(registerRoute ? [[registerRoute, "Register"]] : []), ["/members", "Members"]] as [string, string][];
  const current = (to: string) => (route === to ? { "aria-current": "page" as const } : {});
  return (
    <div className={route === "/" ? "shell is-home" : "shell"}>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}>Skip to content</a>
      <header className="rail">
        <a className="site-name" href="#/">{config.siteName}</a>
        <nav aria-label="Forum">
          <ul>{nav.map(([to, label]) => <li key={to}><a href={`#${to}`} {...current(to)}>{label}</a></li>)}</ul>
        </nav>
        <div className="account">
          {!config.posting ? <p className="quiet">Read-only demo</p>
            : session ? (
              <>
                <a href={`#/u/${session.did}`}>{me?.name ?? "Your profile"}</a>
                <button type="button" className="rail-button" onClick={signOut}>Sign out</button>
              </>
            ) : (
              <button type="button" className="rail-button" disabled={!authReady} onClick={() => signIn(false)}>Sign in</button>
            )}
        </div>
        <div className="viewing"><Moon /><MoonTime /></div>
      </header>
      <main id="main" tabIndex={-1}>
        {children}
        <footer>
          <p>
            {config.links.claims ? <>Claims happen only on <a href={config.links.claims}>{hostOf(config.links.claims)}</a>.</> : "Claims happen only on the canonical page. This site does not handle claims."}
            {config.links.source && <> <a href={config.links.source}>Read the source code</a></>}
          </p>
        </footer>
      </main>
    </div>
  );
}

/** Sign-in prompt in place of a form. Shown only when posting is on. */
export function SignInPrompt({ to }: { to: string }) {
  const { config, authReady, signIn } = useApp();
  return (
    <div className="notice">
      <p>Sign in to {to}. You enter your password on {hostOf(config.pds)}, never here.</p>
      <div className="actions">
        <button type="button" className="button primary" disabled={!authReady} onClick={() => signIn(false)}>Sign in</button>
        <button type="button" className="button" disabled={!authReady} onClick={() => signIn(true)}>Create account</button>
      </div>
      <p className="hint">New accounts get a handle that ends in {config.handleDomain}.</p>
    </div>
  );
}
