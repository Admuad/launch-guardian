import { createPublicClient, http, parseAbiItem, type Address } from "viem";
import { sepolia } from "viem/chains";
import type { WindowFeatures } from "./types.ts";

export const guardedVaultAbi = [
  parseAbiItem("function paused() view returns (bool)"),
  parseAbiItem("function pause()"),
  parseAbiItem("function legacyWithdraw(uint256 amount)"),
  parseAbiItem("event Drained(address indexed caller, uint256 amount)"),
  parseAbiItem("event Withdrawn(address indexed user, uint256 amount)"),
  parseAbiItem("event Deposited(address indexed user, uint256 amount)"),
] as const;

export function publicClient(rpcUrl: string) {
  return createPublicClient({ chain: sepolia, transport: http(rpcUrl) });
}

function ratio(numerator: bigint, denominator: bigint): number {
  if (denominator === 0n) return 0;
  return Number((numerator * 1_000_000n) / denominator) / 1_000_000;
}

export async function readWindowFeatures(rpcUrl: string, vault: Address, windowBlocks = 50): Promise<WindowFeatures> {
  const client = publicClient(rpcUrl);
  const latest = await client.getBlockNumber();
  const start = latest > BigInt(windowBlocks) ? latest - BigInt(windowBlocks) : 0n;

  const [balanceStart, balanceEnd, drainedLogs, withdrawnLogs] = await Promise.all([
    client.getBalance({ address: vault, blockNumber: start }),
    client.getBalance({ address: vault, blockNumber: latest }),
    client.getLogs({ address: vault, event: guardedVaultAbi[3], fromBlock: start, toBlock: latest }),
    client.getLogs({ address: vault, event: guardedVaultAbi[4], fromBlock: start, toBlock: latest }),
  ]);

  const drainedTotal = drainedLogs.reduce((sum, log) => sum + (log.args.amount ?? 0n), 0n);
  const withdrawnTotal = withdrawnLogs.reduce((sum, log) => sum + (log.args.amount ?? 0n), 0n);
  const byCaller = new Map<string, number>();
  for (const log of drainedLogs) {
    const caller = String(log.args.caller ?? "unknown").toLowerCase();
    byCaller.set(caller, (byCaller.get(caller) ?? 0) + 1);
  }

  return {
    blockStart: Number(start),
    blockEnd: Number(latest),
    vaultBalanceStart: Number(balanceStart) / 1e18,
    vaultBalanceEnd: Number(balanceEnd) / 1e18,
    outflowRatio: ratio(drainedTotal + withdrawnTotal, balanceStart),
    drainCallsByCluster: Math.max(0, ...byCaller.values()),
    failedTxRate: 0,
    privilegedChangeByUnexpectedActor: false,
    featuresValid: true,
    invalidReasons: [],
  };
}

export async function readPaused(rpcUrl: string, vault: Address): Promise<boolean> {
  const client = publicClient(rpcUrl);
  return client.readContract({ address: vault, abi: guardedVaultAbi, functionName: "paused" });
}
