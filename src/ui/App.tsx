import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { readRepo, scanPds, type Scan } from "../atproto/public";
import { startAuth, type Auth } from "../atproto/session";
import type { ForumConfig } from "../config";
import { buildForum } from "../forum";
import { AppContext, message, type AppState, type LoadState } from "./context";
import { Members, Profile } from "./Members";
import { Report } from "./Report";
import { Shell } from "./Shell";
import { Home, NewThread, ThreadPage } from "./Threads";

const readRoute = () => { const h = location.hash; return h.startsWith("#/") ? decodeURI(h.slice(1)) : "/"; };
const onHash = (fn: () => void) => { addEventListener("hashchange", fn); return () => removeEventListener("hashchange", fn); };
const EMPTY: Scan = { repos: [], failed: 0, truncated: false };

function Page({ route }: { route: string }) {
  if (route === "/") return <Home />;
  if (route === "/report") return <Report />;
  if (route === "/new") return <NewThread />;
  if (route === "/members") return <Members />;
  if (route.startsWith("/t/")) return <ThreadPage key={route} path={route.slice(3)} />;
  if (route.startsWith("/u/")) return <Profile key={route} path={route.slice(3)} />;
  return <section><h1 tabIndex={-1}>Page not found</h1><p><a href="#/">See all threads</a></p></section>;
}

export function App({ config }: { config: ForumConfig }) {
  const route = useSyncExternalStore(onHash, readRoute);
  const [scan, setScan] = useState<Scan>(EMPTY);
  const [load, setLoad] = useState<LoadState>(config.readFromPds ? "loading" : "ready");
  const [auth, setAuth] = useState<Auth | null>(null);
  const [authError, setAuthError] = useState("");

  const refresh = useCallback(async (did?: string) => {
    if (!config.readFromPds) return;
    if (did) {
      const repo = await readRepo(config.pds, did);
      setScan((s) => ({ ...s, repos: [...s.repos.filter((r) => r.did !== did), repo] }));
      return;
    }
    setLoad("loading");
    try { setScan(await scanPds(config)); setLoad("ready"); } catch { setLoad("error"); }
  }, [config]);

  const started = useRef(false); // the OAuth answer in the URL can be read only once
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void refresh();
    if (config.posting) startAuth(config).then(setAuth, (e) => setAuthError(message(e, "sign in")));
  }, [config, refresh]);

  const first = useRef(true);
  useEffect(() => {
    const h1 = document.querySelector("h1");
    document.title = route === "/" ? config.siteName : `${h1?.textContent} · ${config.siteName}`;
    if (first.current) { first.current = false; return; }
    scrollTo(0, 0);
    h1?.focus({ preventScroll: true });
  }, [route, config.siteName]);

  const forum = useMemo(() => buildForum(scan.repos, config), [scan, config]);
  const state: AppState = {
    config, forum, load, gaps: scan, refresh, authReady: auth !== null, session: auth?.session ?? null,
    signIn: (create) => { setAuthError(""); auth?.signIn(create).catch((e) => setAuthError(message(e, "open the sign-in page"))); },
    signOut: () => { void auth?.session?.signOut().finally(() => setAuth({ ...auth, session: null })); },
  };
  return (
    <AppContext value={state}>
      <Shell route={route}>
        {authError && <p className="notice error" role="alert">{authError}</p>}
        <Page route={route} />
      </Shell>
    </AppContext>
  );
}
