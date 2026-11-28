import type { ProjectProfile, WindowFeatures } from "./types.ts";

export function buildDemoProfile(): ProjectProfile {
  return {
    version: "demo-profile-v1",
    confidence: "HIGH",
    approvedByOwner: true,
    maxOutflowRatioPerWindow: 0.1,
    maxBalanceDropRatioPerWindow: 0.1,
    repeatedDrainThreshold: 3,
    normalFunctions: ["deposit", "withdraw", "pause", "unpause"],
  };
}

export interface HistorySample {
  outflowRatio: number;
  balanceDropRatio: number;
  drainCallsByCluster: number;
  functionsSeen: string[];
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return sorted[index];
}

export function generateProfileFromHistory(
  samples: HistorySample[],
  options: { approvedByOwner: boolean; version?: string },
): ProjectProfile {
  const usable = samples.filter(
    (sample) =>
      Number.isFinite(sample.outflowRatio) &&
      Number.isFinite(sample.balanceDropRatio) &&
      Number.isInteger(sample.drainCallsByCluster),
  );

  const confidence = usable.length >= 30 ? "HIGH" : usable.length >= 10 ? "MEDIUM" : "LOW";
  const outflowBaseline = percentile(usable.map((sample) => sample.outflowRatio), 0.95);
  const dropBaseline = percentile(usable.map((sample) => sample.balanceDropRatio), 0.95);
  const drainBaseline = percentile(usable.map((sample) => sample.drainCallsByCluster), 0.95);
  const normalFunctions = [...new Set(usable.flatMap((sample) => sample.functionsSeen))].sort();

  return {
    version: options.version ?? `history-profile-${usable.length}`,
    confidence,
    approvedByOwner: options.approvedByOwner,
    maxOutflowRatioPerWindow: Math.max(0.02, outflowBaseline * 2),
    maxBalanceDropRatioPerWindow: Math.max(0.02, dropBaseline * 2),
    repeatedDrainThreshold: Math.max(3, Math.floor(drainBaseline) + 2),
    normalFunctions,
  };
}

export function validateFeatures(features: WindowFeatures): string[] {
  const problems: string[] = [];
  if (!features.featuresValid) problems.push(...features.invalidReasons);
  if (!Number.isFinite(features.outflowRatio) || features.outflowRatio < 0) {
    problems.push("outflowRatio is not a non-negative number");
  }
  if (!Number.isFinite(features.vaultBalanceStart) || features.vaultBalanceStart < 0) {
    problems.push("vaultBalanceStart is not a non-negative number");
  }
  if (!Number.isFinite(features.vaultBalanceEnd) || features.vaultBalanceEnd < 0) {
    problems.push("vaultBalanceEnd is not a non-negative number");
  }
  if (!Number.isInteger(features.drainCallsByCluster) || features.drainCallsByCluster < 0) {
    problems.push("drainCallsByCluster is not a non-negative integer");
  }
  if (features.blockEnd < features.blockStart) {
    problems.push("block range is inverted");
  }
  return problems;
}
