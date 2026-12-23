// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DEFAULT_CONFIG } from "../../src/config";
import { answerChallenge, createChallenge } from "../../src/siwe/challenge";
import { App } from "../../src/ui/App";

beforeEach(() => { location.hash = ""; vi.stubGlobal("scrollTo", () => {}); URL.createObjectURL = () => "blob:report"; URL.revokeObjectURL = () => {}; });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("lists the three topics and opens one, without any network call", async () => {
  const net = vi.spyOn(globalThis, "fetch");
  const user = userEvent.setup();
  render(<App config={DEFAULT_CONFIG} />);
  expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["You are invited to the moon viewing", "The rules", "The register"]);
  await user.click(screen.getByRole("link", { name: "The rules" }));
  const h1 = await screen.findByRole("heading", { level: 1, name: "The rules" });
  await waitFor(() => expect(document.activeElement).toBe(h1));
  expect(document.title).toBe("The rules · Ein forum");
  expect(screen.getAllByRole("listitem").length).toBeGreaterThanOrEqual(6);
  expect(screen.queryByRole("button", { name: /connect|sign in/i })).toBeNull();
  expect(net).not.toHaveBeenCalled();
});

it("prepares a report, keeps it while editing and copies it", async () => {
  const user = userEvent.setup();
  location.hash = "#/report";
  render(<App config={DEFAULT_CONFIG} />);
  await user.click(screen.getByRole("button", { name: "Prepare report" }));
  const title = screen.getByLabelText("Finding");
  expect(document.activeElement).toBe(title);
  expect(title.getAttribute("aria-invalid")).toBe("true");
  await user.type(title, "Step 3 is missing");
  await user.type(screen.getByLabelText(/What happens/), "The list goes from 2 to 4.");
  await user.click(screen.getByLabelText(/High/));
  await user.click(screen.getByRole("button", { name: "Prepare report" }));
  const text = screen.getByLabelText("Report text").textContent!;
  expect(text).toContain("# Step 3 is missing");
  expect(text).toContain("Severity: high");
  expect(screen.getByRole("link", { name: "Download report" }).getAttribute("download")).toBe("finding-step-3-is-missing.md");
  await user.click(screen.getByRole("button", { name: "Copy report" }));
  expect(await screen.findByText("Report copied.")).toBeTruthy();
  expect(await navigator.clipboard.readText()).toBe(text);
  await user.click(screen.getByRole("button", { name: "Edit report" }));
  expect((screen.getByLabelText("Finding") as HTMLInputElement).value).toBe("Step 3 is missing");
});

it("checks a pasted wallet proof", async () => {
  const signer = privateKeyToAccount(generatePrivateKey());
  const c = createChallenge({ did: "did:plc:ewvi7nxzyoun6zhxrhs64oiz", address: signer.address, chainId: 1, origin: "https://forum.example", domains: ["forum.example"], termDays: 30 });
  const proof = answerChallenge(c, await signer.signMessage({ message: c.message }));
  vi.spyOn(globalThis, "fetch").mockImplementation(async (_u, init) => Response.json({ jsonrpc: "2.0", id: JSON.parse(String(init!.body)).id, result: "0x" }));
  const user = userEvent.setup();
  location.hash = "#/members";
  render(<App config={DEFAULT_CONFIG} />);
  const section = within(screen.getByRole("region", { name: "Check a wallet proof" }));
  await user.click(section.getByLabelText("Signed message")); await user.paste(proof.message);
  await user.click(section.getByLabelText("Signature")); await user.paste(proof.signature);
  await user.click(section.getByRole("button", { name: "Check proof" }));
  expect(await section.findByText(/Verified on Ethereum: signed by the wallet’s key/)).toBeTruthy();
  expect(section.getByText("forum.example")).toBeTruthy();
  await user.clear(section.getByLabelText("Signature")); await user.type(section.getByLabelText("Signature"), "0x1234");
  await user.click(section.getByRole("button", { name: "Check proof" }));
  expect(await section.findByText(/The wallet did not sign this message/)).toBeTruthy();
});

it("says what to do when the PDS does not answer", async () => {
  vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("offline"));
  render(<App config={{ ...DEFAULT_CONFIG, readFromPds: true, seeds: false }} />);
  expect((await screen.findByRole("alert")).textContent).toContain("Unable to read threads from pds.ein.place");
  expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
});
