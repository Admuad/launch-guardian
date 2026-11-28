import type { Decision, PolicyState, ProjectProfile, WatchJob, WindowFeatures } from "./types.ts";
import { evaluateWindow, type TraceRecord } from "./agent.ts";

export interface ConfirmedEvaluation {
  decision: Decision;
  traces: TraceRecord[];
  confirmation: string;
}

export function evaluateWithConfirmation(
  first: WindowFeatures,
  second: WindowFeatures,
  job: WatchJob,
  profile: ProjectProfile,
  state: PolicyState,
): ConfirmedEvaluation {
  const firstEval = evaluateWindow(first, job, profile, state);
  if (firstEval.decision.action !== "PAUSE") {
    return { decision: firstEval.decision, traces: [firstEval.trace], confirmation: "first window did not produce a pause candidate" };
  }

  const secondEval = evaluateWindow(second, job, profile, state);
  if (secondEval.decision.action === "PAUSE") {
    return {
      decision: secondEval.decision,
      traces: [firstEval.trace, secondEval.trace],
      confirmation: "danger persisted across two windows",
    };
  }

  return {
    decision: {
      ...secondEval.decision,
      action: "ALERT",
      reasons: [...secondEval.decision.reasons, "two-stage confirmation failed: danger did not persist"],
      policyChecks: [...secondEval.decision.policyChecks, "confirmation window downgraded pause to alert"],
    },
    traces: [firstEval.trace, secondEval.trace],
    confirmation: "danger did not persist across confirmation window",
  };
}
