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
