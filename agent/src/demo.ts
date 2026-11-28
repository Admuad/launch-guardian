import { mkdir, writeFile } from "node:fs/promises";
import { buildDemoProfile } from "./profile.ts";
import { evaluateWindow, traceToJsonLine } from "./agent.ts";
import { SimulatedResponder, respond } from "./responder.ts";
import type { PolicyState, WatchJob, WindowFeatures } from "./types.ts";

const job: WatchJob = {
  chainId: 11155111,
  contractAddress: "0x0000000000000000000000000000000000000001",
  pauseFunction: "pause()",
  mode: "AUTO_PAUSE",
  owner: "0x0000000000000000000000000000000000000002",
  agentAddress: "0x0000000000000000000000000000000000000003",
};

const state: PolicyState = {
  killSwitchActive: false,
  cooldownActive: false,
  pausesUsedInWindow: 0,
  pauseBudgetPerWindow: 1,
};

function windowFeatures(overrides: Partial<WindowFeatures>): WindowFeatures {
  return {
    blockStart: 100,
    blockEnd: 110,
    vaultBalanceStart: 100,
    vaultBalanceEnd: 99,
    outflowRatio: 0.01,
    drainCallsByCluster: 0,
    failedTxRate: 0.01,
    privilegedChangeByUnexpectedActor: false,
    featuresValid: true,
    invalidReasons: [],
    ...overrides,
  };
}

const responder = new SimulatedResponder();
const traces: string[] = [];

for (const features of [
  windowFeatures({}),
  windowFeatures({ blockStart: 111, blockEnd: 120, vaultBalanceEnd: 70, outflowRatio: 0.3, drainCallsByCluster: 4 }),
]) {
  const { decision, trace } = evaluateWindow(features, job, buildDemoProfile(), state);
  const result = await respond(decision, job, responder);
  traces.push(traceToJsonLine({ ...trace, txHash: result.txHash, verification: result.verification }));
}

await mkdir(new URL("../../traces", import.meta.url), { recursive: true });
await writeFile(new URL("../../traces/demo.jsonl", import.meta.url), `${traces.join("\n")}\n`);
await writeFile(
  new URL("../../traces/status.json", import.meta.url),
  JSON.stringify({ paused: responder.paused, pauseCalls: responder.pauseCalls, traces: traces.length }, null, 2),
);

console.log(traces.join("\n"));
