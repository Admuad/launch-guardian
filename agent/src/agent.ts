import type { Decision, PolicyState, ProjectProfile, WatchJob, WindowFeatures } from "./types.ts";
import { runDetectors } from "./detectors.ts";
import { combineSignals, policyGate } from "./policy.ts";

export interface TraceRecord {
  timestamp: string;
  jobContract: string;
  blockRange: [number, number];
  profileVersion: string;
  decision: Decision;
  action: Decision["action"];
  txHash: string | null;
  verification: string | null;
  latencyMs: number;
}

export function evaluateWindow(
  features: WindowFeatures,
  job: WatchJob,
  profile: ProjectProfile,
  state: PolicyState,
): { decision: Decision; trace: TraceRecord } {
  const start = performance.now();
  const signals = runDetectors(features, profile);
  const invalid = signals.some((signal) => signal.detectorId === "invalid-features");
  const decision: Decision = invalid
    ? {
        action: "NONE",
        confidence: 0,
        reasons: ["invalid features: agent does not guess"],
        signals,
        policyChecks: ["feature validation failed closed"],
      }
    : policyGate(combineSignals(signals), signals, job, profile, state);

  const trace: TraceRecord = {
    timestamp: new Date().toISOString(),
    jobContract: job.contractAddress,
    blockRange: [features.blockStart, features.blockEnd],
    profileVersion: profile.version,
    decision,
    action: decision.action,
    txHash: null,
    verification: decision.action === "PAUSE" ? "pending responder verification" : null,
    latencyMs: Math.max(0, performance.now() - start),
  };
  return { decision, trace };
}

export function traceToJsonLine(trace: TraceRecord): string {
  return JSON.stringify(trace);
}
