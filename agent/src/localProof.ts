import { spawn, type ChildProcess } from "node:child_process";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { bytesToHex, createPublicClient, createWalletClient, http, parseEther, type Address } from "viem";
import { mnemonicToAccount } from "viem/accounts";
import { foundry } from "viem/chains";
import { guardedVaultAbi } from "./chain.ts";
import { buildDemoProfile } from "./profile.ts";
import { evaluateWindow } from "./agent.ts";
import { ViemResponder } from "./liveResponder.ts";
import { respond } from "./responder.ts";
import type { PolicyState, WatchJob, WindowFeatures } from "./types.ts";

const ANVIL = process.env.ANVIL_BIN ?? "/home/hatch/.foundry/versions/foundry-rs/foundry/v1.9.0/anvil";
const RPC = "http://127.0.0.1:18545";
const mnemonic = "test test test test test test test test test test test junk";
const owner = mnemonicToAccount(mnemonic, { addressIndex: 0 });
const agent = mnemonicToAccount(mnemonic, { addressIndex: 1 });
const attacker = mnemonicToAccount(mnemonic, { addressIndex: 2 });

function waitForRpc(): Promise<void> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = async () => {
      try {
        const res = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_blockNumber", params: [] }) });
        if (res.ok) return resolve();
      } catch {}
      if (Date.now() - started > 15000) return reject(new Error("anvil did not start"));
      setTimeout(tick, 250);
    };
    tick();
  });
}

let anvil: ChildProcess | undefined;
try {
  anvil = spawn(ANVIL, ["--port", "18545", "--silent"], { stdio: "ignore" });
  await waitForRpc();
  const artifact = JSON.parse(await readFile(new URL("../../out/GuardedVault.sol/GuardedVault.json", import.meta.url), "utf8"));
  const publicClient = createPublicClient({ chain: foundry, transport: http(RPC) });
  const ownerWallet = createWalletClient({ account: owner, chain: foundry, transport: http(RPC) });
  const attackerWallet = createWalletClient({ account: attacker, chain: foundry, transport: http(RPC) });
  const deployHash = await ownerWallet.deployContract({ abi: artifact.abi, bytecode: artifact.bytecode.object, args: [agent.address] });
  const receipt = await publicClient.waitForTransactionReceipt({ hash: deployHash });
  const vault = receipt.contractAddress as Address;
  await ownerWallet.sendTransaction({ to: vault, value: parseEther("1") });
  const drainHashes: string[] = [];
  for (let i = 0; i < 3; i += 1) {
    const hash = await attackerWallet.writeContract({ address: vault, abi: guardedVaultAbi, functionName: "legacyWithdraw", args: [parseEther("0.2")] });
    await publicClient.waitForTransactionReceipt({ hash });
    drainHashes.push(hash);
  }
  const features: WindowFeatures = { blockStart: 1, blockEnd: Number(await publicClient.getBlockNumber()), vaultBalanceStart: 1, vaultBalanceEnd: 0.4, outflowRatio: 0.6, drainCallsByCluster: 3, failedTxRate: 0, privilegedChangeByUnexpectedActor: false, invariantBreak: false, accountingDeltaRatio: 0, featuresValid: true, invalidReasons: [] };
  const job: WatchJob = { chainId: 31337, contractAddress: vault, pauseFunction: "pause()", mode: "AUTO_PAUSE", owner: owner.address, agentAddress: agent.address };
  const state: PolicyState = { killSwitchActive: false, cooldownActive: false, pausesUsedInWindow: 0, pauseBudgetPerWindow: 1 };
  const { decision, trace } = evaluateWindow(features, job, buildDemoProfile(), state);
  if (decision.action !== "PAUSE") throw new Error(`expected PAUSE, got ${decision.action}`);
  const result = await respond(decision, job, new ViemResponder(RPC, bytesToHex(agent.getHdKey().privateKey!), foundry));
  const paused = await publicClient.readContract({ address: vault, abi: guardedVaultAbi, functionName: "paused" });
  const proof = { chain: "anvil-local", vault, owner: owner.address, agent: agent.address, attacker: attacker.address, deployHash, drainHashes, pauseTxHash: result.txHash, verification: result.verification, paused, decision: decision.action, trace };
  await mkdir(new URL("../../traces", import.meta.url), { recursive: true });
  await writeFile(new URL("../../traces/local-proof.json", import.meta.url), JSON.stringify(proof, null, 2));
  console.log(JSON.stringify({ vault, decision: decision.action, pauseTxHash: result.txHash, verification: result.verification, paused }, null, 2));
  if (!paused) throw new Error("pause proof failed: paused() is false");
} finally {
  anvil?.kill("SIGTERM");
}
