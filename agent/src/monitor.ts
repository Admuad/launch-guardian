import { mkdir, readFile, writeFile } from "node:fs/promises";
import type { Address, Hex } from "viem";
import { buildDemoProfile, generateProfileFromHistory } from "./profile.ts";
import { evaluateWindow, traceToJsonLine } from "./agent.ts";
import { readHistorySamples, readWindowFeatures } from "./chain.ts";
import { ViemResponder } from "./liveResponder.ts";
import { respond } from "./responder.ts";
import type { Mode, PolicyState, WatchJob } from "./types.ts";

const deployment = JSON.parse(await readFile(new URL("../../deployments/sepolia.json", import.meta.url), "utf8"));
const rpcUrl = process.env.RPC_URL ?? "https://ethereum-sepolia-rpc.publicnode.com";
const mode = (process.env.MODE ?? "AUTO_PAUSE") as Mode;
const windowBlocks = Number(process.env.WINDOW_BLOCKS ?? "50");
const pollMs = Number(process.env.POLL_MS ?? "12000");
const historySamples = Number(process.env.HISTORY_SAMPLES ?? "30");

const job: WatchJob = {
  chainId: 11155111,
  contractAddress: deployment.guardedVault,
  pauseFunction: "pause()",
  mode,
  owner: deployment.owner,
  agentAddress: deployment.agent,
};

const state: PolicyState = {
  killSwitchActive: process.env.KILL_SWITCH === "1",
  cooldownActive: false,
  pausesUsedInWindow: 0,
  pauseBudgetPerWindow: 1,
};

const admins = { owner: job.owner, agentAddress: job.agentAddress };
const samples = await readHistorySamples(rpcUrl, job.contractAddress as Address, windowBlocks, historySamples, admins);
const profile =
  samples.length >= 3
    ? generateProfileFromHistory(samples, { approvedByOwner: true, version: `history-profile-${samples.length}` })
    : buildDemoProfile();
console.log(JSON.stringify({ profileVersion: profile.version, confidence: profile.confidence, historySamples: samples.length }));

async function pollOnce() {
  const features = await readWindowFeatures(rpcUrl, job.contractAddress as Address, windowBlocks, admins);
  return evaluateWindow(features, job, profile, state);
}

const traces: string[] = [];
let finalAction = "NONE";
let finalVerification: string | null = null;

for (let attempt = 0; attempt < 3; attempt += 1) {
  const { decision, trace } = await pollOnce();
  traces.push(traceToJsonLine(trace));
  finalAction = decision.action;
  console.log(traceToJsonLine(trace));

  if (decision.action !== "PAUSE") break;

  if (attempt === 0) {
    console.log("pause candidate found; waiting for confirmation poll");
    await new Promise((resolve) => setTimeout(resolve, pollMs));
    continue;
  }

  const privateKey = process.env.AGENT_PRIVATE_KEY as Hex | undefined;
  if (!privateKey) {
    finalVerification = "AGENT_PRIVATE_KEY missing; pause not sent";
    break;
  }

  const result = await respond(decision, job, new ViemResponder(rpcUrl, privateKey));
  finalVerification = result.verification;
  traces.push(traceToJsonLine({ ...trace, txHash: result.txHash, verification: result.verification }));
  console.log(JSON.stringify(result));
  break;
}

await mkdir(new URL("../../traces", import.meta.url), { recursive: true });
await writeFile(new URL("../../traces/live.jsonl", import.meta.url), `${traces.join("\n")}\n`);
await writeFile(
  new URL("../../traces/status.json", import.meta.url),
  JSON.stringify({ action: finalAction, verification: finalVerification, traces: traces.length, vault: job.contractAddress }, null, 2),
);
