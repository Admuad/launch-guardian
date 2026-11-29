import { readFile, writeFile, mkdir } from "node:fs/promises";
import type { Address } from "viem";
import { parseJobSentence } from "./intake.ts";
import { readHistorySamples, readPaused, readWindowFeatures } from "./chain.ts";
import { generateProfileFromHistory } from "./profile.ts";
import { evaluateWindow, traceToJsonLine } from "./agent.ts";
import type { PolicyState, WatchJob } from "./types.ts";

const deployment = JSON.parse(await readFile(new URL("../../deployments/sepolia.json", import.meta.url), "utf8"));
const rpcUrl = process.env.RPC_URL ?? "https://ethereum-sepolia-rpc.publicnode.com";
const [command, ...rest] = process.argv.slice(2);
const state: PolicyState = { killSwitchActive: process.env.KILL_SWITCH === "1", cooldownActive: false, pausesUsedInWindow: 0, pauseBudgetPerWindow: 1 };

function jobFromDeployment(mode: WatchJob["mode"] = "SHADOW"): WatchJob {
  return { chainId: 11155111, contractAddress: deployment.guardedVault, pauseFunction: "pause()", mode, owner: deployment.owner, agentAddress: deployment.agent };
}

async function profileFor(job: WatchJob) {
  const samples = await readHistorySamples(rpcUrl, job.contractAddress as Address, 50, 30, { owner: job.owner, agentAddress: job.agentAddress });
  return generateProfileFromHistory(samples, { approvedByOwner: true, version: `history-profile-${samples.length}` });
}

async function main() {
  if (command === "status") {
    const job = jobFromDeployment();
    const [paused, profile] = await Promise.all([readPaused(rpcUrl, job.contractAddress as Address), profileFor(job)]);
    console.log(JSON.stringify({ vault: job.contractAddress, paused, profileVersion: profile.version, confidence: profile.confidence, thresholds: { outflow: profile.maxOutflowRatioPerWindow, balanceDrop: profile.maxBalanceDropRatioPerWindow, repeatedDrain: profile.repeatedDrainThreshold } }, null, 2));
  } else if (command === "parse") {
    const sentence = rest.join(" ");
    const job = await parseJobSentence(sentence, { owner: deployment.owner, agentAddress: deployment.agent });
    await mkdir(new URL("../../config", import.meta.url), { recursive: true });
    await writeFile(new URL("../../config/watch-job.json", import.meta.url), JSON.stringify(job, null, 2));
    console.log(JSON.stringify(job, null, 2));
  } else if (command === "watch") {
    const loop = rest.includes("--loop");
    const job = jobFromDeployment(process.env.MODE === "AUTO_PAUSE" ? "AUTO_PAUSE" : "SHADOW");
    const profile = await profileFor(job);
    let polls = 0;
    do {
      const features = await readWindowFeatures(rpcUrl, job.contractAddress as Address, 50, { owner: job.owner, agentAddress: job.agentAddress });
      const { trace } = evaluateWindow(features, job, profile, state);
      console.log(traceToJsonLine(trace));
      polls += 1;
      if (loop && polls < Number(process.env.MAX_POLLS ?? "100")) await new Promise((r) => setTimeout(r, Number(process.env.POLL_MS ?? "12000")));
    } while (loop && polls < Number(process.env.MAX_POLLS ?? "100"));
  } else {
    console.log("Usage: npm run cli -- status | parse \"<plain English job>\" | watch [--loop]");
  }
}

main().catch((error: unknown) => {
  const detail = error instanceof Error ? ((error as { shortMessage?: string }).shortMessage ?? error.message) : String(error);
  console.error(`error: ${detail.split("\n")[0]}`);
  process.exitCode = 1;
});
