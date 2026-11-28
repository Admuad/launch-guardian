import type { ProjectProfile, Signal, WindowFeatures } from "./types.ts";
import { validateFeatures } from "./profile.ts";

function timed<T>(fn: () => T): { value: T; latencyMs: number } {
  const start = performance.now();
  const value = fn();
  return { value, latencyMs: Math.max(0, performance.now() - start) };
}

export function runDetectors(features: WindowFeatures, profile: ProjectProfile): Signal[] {
  const problems = validateFeatures(features);
  if (problems.length > 0) {
    return [
      {
        detectorId: "invalid-features",
        stage: "OPERATIONAL",
        severity: "INFO",
        score: 0,
        threshold: 1,
        evidence: problems,
        highPrecision: false,
        latencyMs: 0,
      },
    ];
  }

  const signals: Signal[] = [];

  const outflow = timed(() => features.outflowRatio);
  if (outflow.value > profile.maxOutflowRatioPerWindow) {
    signals.push({
      detectorId: "outflow-velocity",
      stage: "EXPLOITATION",
      severity: "HIGH",
      score: outflow.value,
      threshold: profile.maxOutflowRatioPerWindow,
      evidence: [`outflowRatio ${outflow.value} exceeds ${profile.maxOutflowRatioPerWindow}`],
      highPrecision: false,
      latencyMs: outflow.latencyMs,
    });
  }

  const balanceDropRatio =
    features.vaultBalanceStart === 0
      ? 0
      : (features.vaultBalanceStart - features.vaultBalanceEnd) / features.vaultBalanceStart;
  if (balanceDropRatio > profile.maxBalanceDropRatioPerWindow) {
    signals.push({
      detectorId: "invariant-break",
      stage: "EXPLOITATION",
      severity: "CRITICAL",
      score: balanceDropRatio,
      threshold: profile.maxBalanceDropRatioPerWindow,
      evidence: [
        `vault balance drop ratio ${balanceDropRatio.toFixed(4)} exceeds profile limit ${profile.maxBalanceDropRatioPerWindow}`,
      ],
      highPrecision: true,
      latencyMs: 0,
    });
  }

  if (features.drainCallsByCluster >= profile.repeatedDrainThreshold) {
    signals.push({
      detectorId: "repeated-drain",
      stage: "EXPLOITATION",
      severity: "CRITICAL",
      score: features.drainCallsByCluster,
      threshold: profile.repeatedDrainThreshold,
      evidence: [
        `${features.drainCallsByCluster} successful drain calls by one cluster in the window`,
      ],
      highPrecision: true,
      latencyMs: 0,
    });
  }

  if (features.invariantBreak) {
    signals.push({
      detectorId: "accounting-invariant",
      stage: "EXPLOITATION",
      severity: "CRITICAL",
      score: features.accountingDeltaRatio ?? 1,
      threshold: 0.001,
      evidence: [
        `vault accounting delta ratio ${(features.accountingDeltaRatio ?? 0).toFixed(6)} breaks balance = deposits - withdrawals - drains`,
      ],
      highPrecision: true,
      latencyMs: 0,
    });
  }

  if (features.privilegedChangeByUnexpectedActor) {
    signals.push({
      detectorId: "privileged-change",
      stage: "PREPARATION",
      severity: "CRITICAL",
      score: 1,
      threshold: 1,
      evidence: features.privilegedEvidence?.length ? features.privilegedEvidence : ["privileged change by an actor outside the profile admin surface"],
      highPrecision: true,
      latencyMs: 0,
    });
  }

  return signals;
}
