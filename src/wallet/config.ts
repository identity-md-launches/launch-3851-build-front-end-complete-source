import { defineChain, http, fallback, type Chain } from "viem";
import { base, mainnet } from "viem/chains";
import { createConfig, injected } from "wagmi";
import { coinbaseWallet } from "wagmi/connectors/coinbaseWallet";
import type { ForumConfig } from "../config";

const KNOWN: Record<number, Chain> = { [mainnet.id]: mainnet, [base.id]: base };

/** Wallets connect as browser extensions (EIP-6963), inside a wallet's own browser, or as Coinbase Smart Wallet. */
export function createWalletConfig(config: ForumConfig) {
  const chains = config.chains.map((c) => KNOWN[c.id] ?? defineChain({ id: c.id, name: c.name, nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: { default: { http: c.rpc } } }));
  return createConfig({
    chains: chains as [Chain, ...Chain[]],
    multiInjectedProviderDiscovery: true,
    connectors: [injected(), coinbaseWallet({ appName: config.siteName })],
    transports: Object.fromEntries(config.chains.map((c) => [c.id, fallback(c.rpc.map((url) => http(url)))])),
  });
}
