import { createPublicClient, http, parseAbiItem, type Address } from "viem";
import { sepolia } from "viem/chains";
import type { HistorySample } from "./profile.ts";
import type { WindowFeatures } from "./types.ts";

export const guardedVaultAbi = [
  parseAbiItem("function paused() view returns (bool)"),
  parseAbiItem("function pause()"),
  parseAbiItem("function legacyWithdraw(uint256 amount)"),
  parseAbiItem("event Drained(address indexed caller, uint256 amount)"),
  parseAbiItem("event Withdrawn(address indexed user, uint256 amount)"),
  parseAbiItem("event Deposited(address indexed user, uint256 amount)"),
  parseAbiItem("event Paused(address indexed caller)"),
  parseAbiItem("event Unpaused(address indexed caller)"),
  parseAbiItem("event AgentSet(address indexed agent)"),
  parseAbiItem("event AgentRevoked(address indexed agent)"),
  parseAbiItem("event OwnershipTransferred(address indexed previousOwner, address indexed newOwner)"),
] as const;

export interface AdminSurface {
  owner: string;
  agentAddress: string;
}

export function publicClient(rpcUrl: string) {
  return createPublicClient({ chain: sepolia, transport: http(rpcUrl) });
}

function ratio(numerator: bigint, denominator: bigint): number {
  if (denominator === 0n) return numerator === 0n ? 0 : 1;
  return Number((numerator * 1_000_000n) / denominator) / 1_000_000;
}

function lower(value: string): string {
  return value.toLowerCase();
}

async function failedTxRate(client: ReturnType<typeof publicClient>, vault: Address, start: bigint, end: bigint): Promise<number> {
  let total = 0;
  let failed = 0;
  for (let blockNumber = start; blockNumber <= end; blockNumber += 1n) {
    const block = await client.getBlock({ blockNumber, includeTransactions: true });
    for (const tx of block.transactions) {
      if (!tx.to || lower(tx.to) !== lower(vault)) continue;
      total += 1;
      const receipt = await client.getTransactionReceipt({ hash: tx.hash });
      if (receipt.status === "reverted") failed += 1;
    }
  }
  return total === 0 ? 0 : failed / total;
}

async function privilegedEvidence(
  client: ReturnType<typeof publicClient>,
  vault: Address,
  start: bigint,
  end: bigint,
  admins: AdminSurface,
): Promise<string[]> {
  const evidence: string[] = [];
  const owner = lower(admins.owner);
  const agent = lower(admins.agentAddress);
  const privilegedEvents = [guardedVaultAbi[8], guardedVaultAbi[9], guardedVaultAbi[10]] as const;

  for (const event of privilegedEvents) {
    const logs = await client.getLogs({ address: vault, event, fromBlock: start, toBlock: end });
    for (const log of logs) {
      const tx = await client.getTransaction({ hash: log.transactionHash });
      if (lower(tx.from) !== owner) {
        evidence.push(`${event.name} sent by ${tx.from}, outside owner admin surface`);
      }
    }
  }

  const pausedLogs = await client.getLogs({ address: vault, event: guardedVaultAbi[6], fromBlock: start, toBlock: end });
  for (const log of pausedLogs) {
    const caller = lower(String(log.args.caller ?? ""));
    if (caller !== owner && caller !== agent) {
      evidence.push(`Paused caller ${caller} is neither owner nor agent`);
    }
  }
  return evidence;
}

export async function readWindowFeaturesRange(
  rpcUrl: string,
  vault: Address,
  start: bigint,
  end: bigint,
  admins: AdminSurface = { owner: "", agentAddress: "" },
  options: { includeFailedTx?: boolean } = {},
): Promise<WindowFeatures> {
  const client = publicClient(rpcUrl);
  const [balanceStart, balanceEnd, drainedLogs, withdrawnLogs, depositedLogs, evidence, failedRate] = await Promise.all([
    client.getBalance({ address: vault, blockNumber: start }),
    client.getBalance({ address: vault, blockNumber: end }),
    client.getLogs({ address: vault, event: guardedVaultAbi[3], fromBlock: start, toBlock: end }),
    client.getLogs({ address: vault, event: guardedVaultAbi[4], fromBlock: start, toBlock: end }),
    client.getLogs({ address: vault, event: guardedVaultAbi[5], fromBlock: start, toBlock: end }),
    privilegedEvidence(client, vault, start, end, admins),
    options.includeFailedTx === false ? Promise.resolve(0) : failedTxRate(client, vault, start, end),
  ]);

  const drainedTotal = drainedLogs.reduce((sum, log) => sum + (log.args.amount ?? 0n), 0n);
  const withdrawnTotal = withdrawnLogs.reduce((sum, log) => sum + (log.args.amount ?? 0n), 0n);
  const depositedTotal = depositedLogs.reduce((sum, log) => sum + (log.args.amount ?? 0n), 0n);
  const expectedEnd = balanceStart + depositedTotal - withdrawnTotal - drainedTotal;
  const accountingDelta = balanceEnd > expectedEnd ? balanceEnd - expectedEnd : expectedEnd - balanceEnd;
  const accountingDeltaRatio = ratio(accountingDelta, balanceStart === 0n ? balanceEnd : balanceStart);

  const byCaller = new Map<string, number>();
  for (const log of drainedLogs) {
    const caller = lower(String(log.args.caller ?? "unknown"));
    byCaller.set(caller, (byCaller.get(caller) ?? 0) + 1);
  }

  return {
    blockStart: Number(start),
    blockEnd: Number(end),
    vaultBalanceStart: Number(balanceStart) / 1e18,
    vaultBalanceEnd: Number(balanceEnd) / 1e18,
    outflowRatio: ratio(drainedTotal + withdrawnTotal, balanceStart),
    drainCallsByCluster: Math.max(0, ...byCaller.values()),
    failedTxRate: failedRate,
    privilegedChangeByUnexpectedActor: evidence.length > 0,
    invariantBreak: accountingDelta > 0n && accountingDeltaRatio > 0.001,
    accountingDeltaRatio,
    privilegedEvidence: evidence,
    featuresValid: true,
    invalidReasons: [],
  };
}

export async function readWindowFeatures(
  rpcUrl: string,
  vault: Address,
  windowBlocks = 50,
  admins: AdminSurface = { owner: "", agentAddress: "" },
): Promise<WindowFeatures> {
  const client = publicClient(rpcUrl);
  const head = await client.getBlockNumber();
  const latest = head > 2n ? head - 2n : head;
  const start = latest > BigInt(windowBlocks) ? latest - BigInt(windowBlocks) : 0n;
  return readWindowFeaturesRange(rpcUrl, vault, start, latest, admins);
}

export async function readHistorySamples(
  rpcUrl: string,
  vault: Address,
  windowBlocks = 50,
  sampleCount = 30,
  admins: AdminSurface = { owner: "", agentAddress: "" },
): Promise<HistorySample[]> {
  const client = publicClient(rpcUrl);
  const head = await client.getBlockNumber();
  const latest = head > 2n ? head - 2n : head;
  const samples: HistorySample[] = [];
  const stepBlocks = Math.max(1, Math.floor(windowBlocks / 10));
  for (let i = 1; samples.length < sampleCount && i <= sampleCount * 3; i += 1) {
    const end = latest - BigInt(stepBlocks * i);
    const start = end - BigInt(windowBlocks);
    if (start < 0n) break;
    let features;
    try {
      features = await readWindowFeaturesRange(rpcUrl, vault, start, end, admins, { includeFailedTx: false });
    } catch {
      continue;
    }
    const balanceDropRatio =
      features.vaultBalanceStart === 0
        ? 0
        : Math.max(0, (features.vaultBalanceStart - features.vaultBalanceEnd) / features.vaultBalanceStart);
    samples.push({
      outflowRatio: features.outflowRatio,
      balanceDropRatio,
      drainCallsByCluster: features.drainCallsByCluster,
      functionsSeen: ["deposit", "withdraw", "pause", "unpause"],
    });
  }
  return samples;
}

export async function readPaused(rpcUrl: string, vault: Address): Promise<boolean> {
  const client = publicClient(rpcUrl);
  return client.readContract({ address: vault, abi: guardedVaultAbi, functionName: "paused" });
}
