import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createPublicClient, createWalletClient, formatEther, http, parseAbiItem, parseEther, type Address, type Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { guardedVaultAbi, readHistorySamples, readPaused, readWindowFeaturesRange } from "./chain.ts";
import { generateProfileFromHistory } from "./profile.ts";
import { evaluateWindow } from "./agent.ts";
import { ViemResponder } from "./liveResponder.ts";
import { respond } from "./responder.ts";
import type { PolicyState, WatchJob } from "./types.ts";

// Live Sepolia drain-to-pause proof. Testnet only: every gate below aborts
// before the first transaction unless the chain, keys, deployment record,
// vault state, and history profile all line up. Keys are read from the
// environment and never logged.

const RPC = process.env.RPC_URL ?? "https://ethereum-sepolia-rpc.publicnode.com";
const DRAIN_EACH = parseEther("0.0004");
const DRAIN_COUNT = 3;
const ATTACKER_FUND = parseEther("0.001");

function requireKey(name: string, value: string | undefined): Hex {
  if (!value) throw new Error(`${name} is not set; live proof aborted before any transaction`);
  return (value.startsWith("0x") ? value : `0x${value}`) as Hex;
}

const ownerKey = requireKey("AGENTWARE_DEPLOYER_PRIVATE_KEY", process.env.AGENTWARE_DEPLOYER_PRIVATE_KEY ?? process.env.OWNER_PRIVATE_KEY);
const agentKey = requireKey("AGENT_PRIVATE_KEY", process.env.AGENT_PRIVATE_KEY);

const deployment = JSON.parse(await readFile(new URL("../../deployments/sepolia.json", import.meta.url), "utf8"));
const vault = deployment.guardedVault as Address;
const ownerAccount = privateKeyToAccount(ownerKey);
const agentAccount = privateKeyToAccount(agentKey);

const publicClient = createPublicClient({ chain: sepolia, transport: http(RPC) });
const ownerWallet = createWalletClient({ account: ownerAccount, chain: sepolia, transport: http(RPC) });

// --- Pre-flight gates: no transaction has been sent yet. ---
const chainId = await publicClient.getChainId();
if (chainId !== 11155111) throw new Error(`expected Sepolia chainId 11155111, got ${chainId}; aborted`);

if (ownerAccount.address.toLowerCase() !== String(deployment.owner).toLowerCase()) {
  throw new Error("deployer key does not derive the deployment owner address; aborted");
}
if (agentAccount.address.toLowerCase() !== String(deployment.agent).toLowerCase()) {
  throw new Error("agent key does not derive the deployment agent address; aborted");
}

const adminAbi = [
  ...guardedVaultAbi,
  parseAbiItem("function owner() view returns (address)"),
  parseAbiItem("function agent() view returns (address)"),
] as const;
const onChainOwner = await publicClient.readContract({ address: vault, abi: adminAbi, functionName: "owner" });
const onChainAgent = await publicClient.readContract({ address: vault, abi: adminAbi, functionName: "agent" });
if (String(onChainOwner).toLowerCase() !== String(deployment.owner).toLowerCase()) {
  throw new Error("on-chain owner() does not match deployments/sepolia.json; aborted");
}
if (String(onChainAgent).toLowerCase() !== String(deployment.agent).toLowerCase()) {
  throw new Error("on-chain agent() does not match deployments/sepolia.json; aborted");
}

if (await readPaused(RPC, vault)) throw new Error("vault is already paused; live proof needs an unpaused vault; aborted");

const vaultBalanceBefore = await publicClient.getBalance({ address: vault });
const drainTotal = DRAIN_EACH * BigInt(DRAIN_COUNT);
if (vaultBalanceBefore < drainTotal) {
  throw new Error(`vault balance ${formatEther(vaultBalanceBefore)} ETH is below the ${formatEther(drainTotal)} ETH proof drain; aborted`);
}
const agentBalance = await publicClient.getBalance({ address: agentAccount.address });
if (agentBalance === 0n) throw new Error("agent address has no Sepolia ETH for the pause transaction; aborted");

// Profile from pre-incident history, exactly as the monitor builds it.
const admins = { owner: deployment.owner, agentAddress: deployment.agent };
const samples = await readHistorySamples(RPC, vault, 50, 30, admins);
const profile = generateProfileFromHistory(samples, { approvedByOwner: true, version: `history-profile-${samples.length}` });
const expectedOutflow = Number(drainTotal) / Number(vaultBalanceBefore);
if (profile.confidence !== "HIGH") throw new Error(`history profile confidence is ${profile.confidence}, not HIGH; aborted before any transaction`);
if (profile.maxOutflowRatioPerWindow >= expectedOutflow) throw new Error("profile outflow threshold would not flag the proof drain; aborted before any transaction");
if (profile.maxBalanceDropRatioPerWindow >= expectedOutflow) throw new Error("profile balance-drop threshold would not flag the proof drain; aborted before any transaction");
if (profile.repeatedDrainThreshold > DRAIN_COUNT) throw new Error("profile repeated-drain threshold exceeds the proof drain count; aborted before any transaction");

console.log(JSON.stringify({
  stage: "preflight-passed",
  chainId,
  vault,
  vaultBalanceEth: formatEther(vaultBalanceBefore),
  profileVersion: profile.version,
  confidence: profile.confidence,
  thresholds: {
    outflow: profile.maxOutflowRatioPerWindow,
    balanceDrop: profile.maxBalanceDropRatioPerWindow,
    repeatedDrain: profile.repeatedDrainThreshold,
  },
}));

// --- Incident: ephemeral attacker drains the demo path three times. ---
const attackerAccount = privateKeyToAccount(generatePrivateKey());
const attackerWallet = createWalletClient({ account: attackerAccount, chain: sepolia, transport: http(RPC) });
const fundHash = await ownerWallet.sendTransaction({ to: attackerAccount.address, value: ATTACKER_FUND });
await publicClient.waitForTransactionReceipt({ hash: fundHash });

const startBlock = await publicClient.getBlockNumber();
const drainHashes: string[] = [];
let endBlock = startBlock;
for (let i = 0; i < DRAIN_COUNT; i += 1) {
  const hash = await attackerWallet.writeContract({ address: vault, abi: guardedVaultAbi, functionName: "legacyWithdraw", args: [DRAIN_EACH] });
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error(`drain ${i + 1} reverted on Sepolia (${hash})`);
  endBlock = receipt.blockNumber;
  drainHashes.push(hash);
}

const job: WatchJob = { chainId: 11155111, contractAddress: vault, pauseFunction: "pause()", mode: "AUTO_PAUSE", owner: deployment.owner, agentAddress: deployment.agent };
const state: PolicyState = { killSwitchActive: false, cooldownActive: false, pausesUsedInWindow: 0, pauseBudgetPerWindow: 1 };

let sweepHash: string | null = null;
try {
  const features = await readWindowFeaturesRange(RPC, vault, startBlock, endBlock, admins);
  const first = evaluateWindow(features, job, profile, state);
  if (first.decision.action !== "PAUSE") {
    throw new Error(`first evaluation did not produce PAUSE: ${JSON.stringify({ features, decision: first.decision })}`);
  }

  // Confirmation poll on a fresh window read, mirroring the monitor.
  await new Promise((resolve) => setTimeout(resolve, 15000));
  const confirmEnd = await publicClient.getBlockNumber();
  const confirmFeatures = await readWindowFeaturesRange(RPC, vault, startBlock, confirmEnd, admins);
  const confirmation = evaluateWindow(confirmFeatures, job, profile, state);
  if (confirmation.decision.action !== "PAUSE") {
    throw new Error(`confirmation evaluation did not produce PAUSE: ${JSON.stringify({ features: confirmFeatures, decision: confirmation.decision })}`);
  }

  const result = await respond(confirmation.decision, job, new ViemResponder(RPC, agentKey));
  const paused = await readPaused(RPC, vault);
  if (!paused) throw new Error("live pause proof failed: paused() is false after the agent pause transaction");

  const vaultBalanceAfter = await publicClient.getBalance({ address: vault });
  const proof = {
    chain: "sepolia",
    rpc: RPC,
    vault,
    owner: deployment.owner,
    agent: deployment.agent,
    attacker: attackerAccount.address,
    profile: {
      version: profile.version,
      confidence: profile.confidence,
      historySamples: samples.length,
      maxOutflowRatioPerWindow: profile.maxOutflowRatioPerWindow,
      maxBalanceDropRatioPerWindow: profile.maxBalanceDropRatioPerWindow,
      repeatedDrainThreshold: profile.repeatedDrainThreshold,
    },
    vaultBalanceBeforeEth: formatEther(vaultBalanceBefore),
    vaultBalanceAfterEth: formatEther(vaultBalanceAfter),
    fundHash,
    drainHashes,
    drainEachEth: formatEther(DRAIN_EACH),
    blockRange: [Number(startBlock), Number(confirmEnd)],
    features: confirmFeatures,
    firstDecision: first.decision.action,
    confirmationDecision: confirmation.decision.action,
    pauseTxHash: result.txHash,
    verification: result.verification,
    paused,
    trace: confirmation.trace,
  };

  await mkdir(new URL("../../traces", import.meta.url), { recursive: true });
  await writeFile(new URL("../../traces/live-proof.json", import.meta.url), JSON.stringify(proof, null, 2));
  console.log(JSON.stringify({ vault, decision: confirmation.decision.action, pauseTxHash: result.txHash, verification: result.verification, paused, features: confirmFeatures }, null, 2));
} finally {
  // Return the attacker's remaining testnet ETH to the owner; the ephemeral
  // attacker key is discarded with this process either way.
  try {
    const attackerBalance = await publicClient.getBalance({ address: attackerAccount.address });
    const gasPrice = await publicClient.getGasPrice();
    const sweepValue = attackerBalance - 21000n * gasPrice * 3n;
    if (sweepValue > 0n) {
      sweepHash = await attackerWallet.sendTransaction({ to: ownerAccount.address, value: sweepValue });
      await publicClient.waitForTransactionReceipt({ hash: sweepHash });
    }
  } catch {
    sweepHash = null;
  }
  console.log(JSON.stringify({ stage: "attacker-sweep", sweepHash }));
}
