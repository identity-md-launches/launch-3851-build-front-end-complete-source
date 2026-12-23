/**
 * One runtime file, `forum.config.json`, sits next to index.html and decides what this build does.
 * Nothing in it is secret: every visitor can read it. See docs/RUNBOOK.md.
 */
export interface ChainConfig {
  id: number;
  name: string;
  /** Public RPC endpoints, tried in order. Used only to check signatures. */
  rpc: string[];
}

export interface ForumConfig {
  siteName: string;
  /** Turns on sign-in, posting and wallet linking. Off in the static demo. */
  posting: boolean;
  /** Origin of the PDS that holds accounts and records. */
  pds: string;
  /** Read published threads from the PDS. Off in the static demo, so it makes no network calls. */
  readFromPds: boolean;
  /** Suffix of the handles the PDS gives out. */
  handleDomain: string;
  /** Show the three topics that ship with this site. Turn off once they are posted as records. */
  seeds: boolean;
  /** Most accounts the client scans on the PDS. */
  maxRepos: number;
  /** DIDs whose `resolution` records set the status of a finding. */
  houseDids: string[];
  /** AT-URIs shown first, in this order. */
  pinned: string[];
  /** AT-URI of the thread that collects findings. */
  registerThread: string | null;
  oauth: { clientId: string | null };
  siwe: {
    /** Hosts whose signed messages count. The page only asks for a signature on one of these. */
    domains: string[];
    /** Days a wallet proof stays valid. */
    termDays: number;
  };
  chains: ChainConfig[];
  /** Pages run by the house. A null link is left out of the interface. */
  links: { claims: string | null; blueprint: string | null; reports: string | null; source: string | null };
}

export const DEFAULT_CONFIG: ForumConfig = {
  siteName: "Ein forum",
  posting: false,
  pds: "https://pds.ein.place",
  readFromPds: false,
  handleDomain: ".ein.place",
  seeds: true,
  maxRepos: 500,
  houseDids: [],
  pinned: [],
  registerThread: null,
  oauth: { clientId: null },
  siwe: { domains: [], termDays: 180 },
  chains: [
    { id: 1, name: "Ethereum", rpc: ["https://ethereum-rpc.publicnode.com"] },
    { id: 8453, name: "Base", rpc: ["https://base-rpc.publicnode.com", "https://mainnet.base.org"] },
  ],
  links: { claims: null, blueprint: null, reports: null, source: null },
};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");
const isHttps = (v: unknown): v is string => {
  if (typeof v !== "string") return false;
  try {
    const u = new URL(v);
    return u.protocol === "https:" || (u.protocol === "http:" && ["127.0.0.1", "localhost"].includes(u.hostname));
  } catch {
    return false;
  }
};

/** Checks a parsed config file. Returns the config and every problem found, so an operator can fix them in one go. */
export function parseConfig(input: unknown): { config: ForumConfig; problems: string[] } {
  const problems: string[] = [];
  if (!isObject(input)) return { config: DEFAULT_CONFIG, problems: ["The file is not a JSON object."] };
  const config: ForumConfig = structuredClone(DEFAULT_CONFIG);
  const known = new Set(Object.keys(DEFAULT_CONFIG));
  for (const key of Object.keys(input)) if (!known.has(key) && key !== "$comment") problems.push(`Unknown setting "${key}".`);

  const take = <K extends keyof ForumConfig>(key: K, ok: (v: unknown) => boolean, expected: string) => {
    if (!(key in input)) return;
    if (ok(input[key])) config[key] = input[key] as ForumConfig[K];
    else problems.push(`"${key}" must be ${expected}.`);
  };
  const bool = (v: unknown) => typeof v === "boolean";
  take("siteName", (v) => typeof v === "string" && v.length > 0, "a non-empty string");
  take("posting", bool, "true or false");
  take("readFromPds", bool, "true or false");
  take("seeds", bool, "true or false");
  take("pds", (v) => isHttps(v) && new URL(v).origin === v, "an https origin without a path, such as https://pds.ein.place");
  take("handleDomain", (v) => typeof v === "string" && v.startsWith("."), 'a suffix that starts with a dot, such as ".ein.place"');
  take("maxRepos", (v) => Number.isInteger(v) && (v as number) > 0, "a whole number above 0");
  take("houseDids", (v) => isStrings(v) && v.every((d) => d.startsWith("did:")), "a list of DIDs");
  take("pinned", (v) => isStrings(v) && v.every((u) => u.startsWith("at://did:")), "a list of at:// URIs that start with a DID");
  take("registerThread", (v) => v === null || (typeof v === "string" && v.startsWith("at://did:")), "null or an at:// URI that starts with a DID");
  take(
    "chains",
    (v) => Array.isArray(v) && v.length > 0 && v.every((c) => isObject(c) && Number.isInteger(c.id) && typeof c.name === "string" && isStrings(c.rpc) && c.rpc.length > 0 && c.rpc.every(isHttps)),
    "a list of { id, name, rpc: [https URLs] }",
  );
  if ("oauth" in input) {
    const id = isObject(input.oauth) ? input.oauth.clientId : undefined;
    if (id === null || isHttps(id)) config.oauth = { clientId: id };
    else problems.push('"oauth.clientId" must be null or the https URL of client-metadata.json.');
  }
  if ("siwe" in input) {
    const s = isObject(input.siwe) ? input.siwe : {};
    if (isStrings(s.domains) && s.domains.every((d) => d.length > 0 && !d.includes("/"))) config.siwe.domains = s.domains;
    else problems.push('"siwe.domains" must be a list of hosts, such as ["forum.example.com"].');
    if (Number.isInteger(s.termDays) && (s.termDays as number) > 0) config.siwe.termDays = s.termDays as number;
    else if ("termDays" in s) problems.push('"siwe.termDays" must be a whole number above 0.');
  }
  if ("links" in input) {
    const links = isObject(input.links) ? input.links : {};
    for (const key of ["claims", "blueprint", "reports", "source"] as const) {
      const v = links[key];
      if (v === undefined || v === null) continue;
      if (isHttps(v)) config.links[key] = v;
      else problems.push(`"links.${key}" must be null or an https URL.`);
    }
  }
  if (config.posting && !config.readFromPds) problems.push('"posting" needs "readFromPds": true, or new posts would not show up.');
  if (config.posting && !config.oauth.clientId) problems.push('"posting" needs "oauth.clientId". Run npm run configure to write it.');
  if (config.posting && config.siwe.domains.length === 0) problems.push('"posting" needs "siwe.domains", or no wallet proof can be accepted.');
  if (config.pinned.some((u) => !u.includes("/place.ein.forum.thread/"))) problems.push('"pinned" can only list place.ein.forum.thread records.');
  return { config, problems };
}

/** A config with problems never turns posting on: the page falls back to reading only and lists what to fix in the console. */
export async function loadConfig(fetcher: typeof fetch = fetch, base = document.baseURI): Promise<ForumConfig> {
  try {
    const res = await fetcher(new URL("forum.config.json", base).href, { cache: "no-cache" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { config, problems } = parseConfig(await res.json());
    if (problems.length === 0) return config;
    console.error(`forum.config.json needs fixing:\n- ${problems.join("\n- ")}`);
    return { ...config, posting: false };
  } catch (error) {
    console.error("Unable to read forum.config.json. Using the read-only defaults.", error);
    return DEFAULT_CONFIG;
  }
}
