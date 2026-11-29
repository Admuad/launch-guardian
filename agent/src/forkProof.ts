import { spawn, type ChildProcess } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { bytesToHex, createPublicClient, createWalletClient, http, parseEther, type Address } from "viem";
import { mnemonicToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { guardedVaultAbi, readWindowFeaturesRange } from "./chain.ts";
import { buildDemoProfile } from "./profile.ts";
import { evaluateWindow } from "./agent.ts";
import { ViemResponder } from "./liveResponder.ts";
import { respond } from "./responder.ts";
import type { PolicyState, WatchJob } from "./types.ts";

const ANVIL = process.env.ANVIL_BIN ?? "/home/hatch/.foundry/versions/foundry-rs/foundry/v1.9.0/anvil";
const FORK_RPC = process.env.FORK_RPC_URL ?? process.env.RPC_URL ?? "https://ethereum-sepolia-rpc.publicnode.com";
const RPC = "http://127.0.0.1:18546";
const mnemonic = "test test test test test test test test test test test junk";
const owner = mnemonicToAccount(mnemonic, { addressIndex: 0 });
const agent = mnemonicToAccount(mnemonic, { addressIndex: 1 });
const attacker = mnemonicToAccount(mnemonic, { addressIndex: 2 });

async function rpc(method: string, params: unknown[] = []): Promise<unknown> {
  const res = await fetch(RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const body = await res.json() as { result?: unknown; error?: { message?: string } };
  if (body.error) throw new Error(body.error.message ?? `${method} failed`);
  return body.result;
}

function waitForRpc(): Promise<void> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = async () => {
      try {
        await rpc("eth_blockNumber");
        return resolve();
      } catch {}
      if (Date.now() - started > 30000) return reject(new Error("anvil fork did not start"));
      setTimeout(tick, 250);
    };
    tick();
  });
}

let anvil: ChildProcess | undefined;
try {
  anvil = spawn(ANVIL, ["--fork-url", FORK_RPC, "--port", "18546", "--silent"], { stdio: "ignore" });
  await waitForRpc();

  const artifact = JSON.parse(await readFile(new URL("../../out/GuardedVault.sol/GuardedVault.json", import.meta.url), "utf8"));
  const publicClient = createPublicClient({ chain: sepolia, transport: http(RPC) });
  const ownerWallet = createWalletClient({ account: owner, chain: sepolia, transport: http(RPC) });
  const attackerWallet = createWalletClient({ account: attacker, chain: sepolia, transport: http(RPC) });

  const forkBlock = Number(await publicClient.getBlockNumber());
  const deployHash = await ownerWallet.deployContract({ abi: artifact.abi, bytecode: artifact.bytecode.object, args: [agent.address] });
  const receipt = await publicClient.waitForTransactionReceipt({ hash: deployHash });
  const vault = receipt.contractAddress as Address;

  const fundHash = await ownerWallet.sendTransaction({ to: vault, value: parseEther("1") });
  const fundReceipt = await publicClient.waitForTransactionReceipt({ hash: fundHash });
  await rpc("evm_mine");

  const startBlock = fundReceipt.blockNumber + 1n;
  const drainHashes: string[] = [];
  let endBlock = startBlock;
  for (let i = 0; i < 3; i += 1) {
    const hash = await attackerWallet.writeContract({ address: vault, abi: guardedVaultAbi, functionName: "legacyWithdraw", args: [parseEther("0.2")] });
    const drainReceipt = await publicClient.waitForTransactionReceipt({ hash });
    endBlock = drainReceipt.blockNumber;
    drainHashes.push(hash);
  }

  const admins = { owner: owner.address, agentAddress: agent.address };
  const features = await readWindowFeaturesRange(RPC, vault, startBlock, endBlock, admins);
  const job: WatchJob = { chainId: 11155111, contractAddress: vault, pauseFunction: "pause()", mode: "AUTO_PAUSE", owner: owner.address, agentAddress: agent.address };
  const state: PolicyState = { killSwitchActive: false, cooldownActive: false, pausesUsedInWindow: 0, pauseBudgetPerWindow: 1 };
  const profile = buildDemoProfile();

  const first = evaluateWindow(features, job, profile, state);
  const confirmation = evaluateWindow(features, job, profile, state);
  if (first.decision.action !== "PAUSE" || confirmation.decision.action !== "PAUSE") {
    throw new Error(`expected confirmed PAUSE, got ${first.decision.action}/${confirmation.decision.action}: ${JSON.stringify({ features, first: first.decision, confirmation: confirmation.decision })}`);
  }

  const result = await respond(confirmation.decision, job, new ViemResponder(RPC, bytesToHex(agent.getHdKey().privateKey!), sepolia));
  const paused = await publicClient.readContract({ address: vault, abi: guardedVaultAbi, functionName: "paused" });
  const proof = {
    chain: "sepolia-fork",
    forkRpc: FORK_RPC,
    forkBlock,
    vault,
    owner: owner.address,
    agent: agent.address,
    attacker: attacker.address,
    deployHash,
    fundHash,
    drainHashes,
    blockRange: [Number(startBlock), Number(endBlock)],
    features,
    firstDecision: first.decision.action,
    confirmationDecision: confirmation.decision.action,
    pauseTxHash: result.txHash,
    verification: result.verification,
    paused,
    trace: confirmation.trace,
  };

  await mkdir(new URL("../../traces", import.meta.url), { recursive: true });
  await writeFile(new URL("../../traces/fork-proof.json", import.meta.url), JSON.stringify(proof, null, 2));
  console.log(JSON.stringify({ vault, forkBlock, decision: confirmation.decision.action, pauseTxHash: result.txHash, verification: result.verification, paused, features }, null, 2));
  if (!paused) throw new Error("fork pause proof failed: paused() is false");
} finally {
  anvil?.kill("SIGTERM");
}
