import { createContext, useContext } from "react";
import type { Session } from "../atproto/session";
import type { ForumConfig } from "../config";
import type { Forum } from "../forum";

export type LoadState = "ready" | "loading" | "error";
export interface AppState {
  config: ForumConfig;
  forum: Forum;
  load: LoadState;
  /** Accounts that could not be read, and whether the scan stopped at `maxRepos`. */
  gaps: { failed: number; truncated: boolean };
  session: Session | null;
  authReady: boolean;
  signIn: (create: boolean) => void;
  signOut: () => void;
  /** Reads everything again, or only the signed-in account after a post. */
  refresh: (did?: string) => Promise<void>;
}
export const AppContext = createContext<AppState | null>(null);
export function useApp(): AppState {
  const app = useContext(AppContext);
  if (!app) throw new Error("useApp needs AppContext");
  return app;
}
export const hostOf = (url: string) => new URL(url).host;
export const message = (e: unknown, action: string) => `Unable to ${action}. ${e instanceof Error ? e.message : "Check your connection and try again."}`;
