import type { Decision, PolicyState, ProjectProfile, Signal, WatchJob } from "./types.ts";

export function combineSignals(signals: Signal[]): { candidate: boolean; confidence: number; reasons: string[] } {
  const usable = signals.filter((signal) => signal.severity !== "INFO");
  const highPrecision = usable.filter((signal) => signal.highPrecision);
  const exploitation = usable.filter((signal) => signal.stage === "EXPLOITATION");
  const reasons = usable.map((signal) => `${signal.detectorId}: ${signal.evidence.join("; ")}`);

  if (highPrecision.length > 0 && exploitation.length > 0) {
    return { candidate: true, confidence: 0.95, reasons };
  }
  if (usable.length >= 3) {
    return { candidate: true, confidence: 0.8, reasons };
  }
  if (usable.length > 0) {
    return { candidate: false, confidence: 0.5, reasons };
  }
  return { candidate: false, confidence: 0, reasons: [] };
}

export function policyGate(
  candidate: { candidate: boolean; confidence: number; reasons: string[] },
  signals: Signal[],
  job: WatchJob,
  profile: ProjectProfile,
  state: PolicyState,
): Decision {
  const checks: string[] = [];
  const alert = (reason: string): Decision => ({
    action: signals.some((signal) => signal.severity !== "INFO") ? "ALERT" : "NONE",
    confidence: candidate.confidence,
    reasons: [...candidate.reasons, reason],
    signals,
    policyChecks: checks,
  });

  if (!candidate.candidate) {
    checks.push("no pause candidate");
    return alert("combiner did not produce a pause candidate");
  }
  checks.push("pause candidate present");

  if (state.killSwitchActive) {
    checks.push("kill switch active");
    return alert("kill switch blocks pause");
  }
  checks.push("kill switch inactive");

  if (job.mode !== "AUTO_PAUSE") {
    checks.push(`mode is ${job.mode}`);
    return alert("job mode does not allow auto-pause");
  }
  checks.push("mode AUTO_PAUSE");

  if (profile.confidence !== "HIGH" || !profile.approvedByOwner) {
    checks.push("profile confidence or owner approval insufficient");
    return alert("profile is not owner-approved at HIGH confidence");
  }
  checks.push("profile HIGH confidence and owner approved");

  if (state.cooldownActive) {
    checks.push("cooldown active");
    return alert("cooldown blocks pause");
  }
  checks.push("cooldown inactive");

  if (state.pausesUsedInWindow >= state.pauseBudgetPerWindow) {
    checks.push("pause budget exhausted");
    return alert("pause budget exhausted");
  }
  checks.push("pause budget available");

  const independent = new Set(signals.filter((signal) => signal.severity !== "INFO").map((signal) => signal.detectorId));
  if (independent.size < 2 && !signals.some((signal) => signal.highPrecision)) {
    checks.push("independent evidence missing");
    return alert("pause needs independent evidence or a high-precision signal");
  }
  checks.push("independent evidence present");

  return {
    action: "PAUSE",
    confidence: candidate.confidence,
    reasons: candidate.reasons,
    signals,
    policyChecks: checks,
  };
}
