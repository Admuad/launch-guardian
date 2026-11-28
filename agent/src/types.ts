export type Mode = "SHADOW" | "ALERT_ONLY" | "AUTO_PAUSE";
export type Confidence = "LOW" | "MEDIUM" | "HIGH";
export type Stage = "FUNDING" | "PREPARATION" | "EXPLOITATION" | "POST_EXPLOITATION" | "OPERATIONAL";
export type Severity = "INFO" | "LOW" | "HIGH" | "CRITICAL";
export type Action = "NONE" | "ALERT" | "PAUSE";

export interface WatchJob {
  chainId: number;
  contractAddress: string;
  pauseFunction: string;
  mode: Mode;
  owner: string;
  agentAddress: string;
}

export interface ProjectProfile {
  version: string;
  confidence: Confidence;
  approvedByOwner: boolean;
  maxOutflowRatioPerWindow: number;
  maxBalanceDropRatioPerWindow: number;
  repeatedDrainThreshold: number;
  normalFunctions: string[];
}

export interface WindowFeatures {
  blockStart: number;
  blockEnd: number;
  vaultBalanceStart: number;
  vaultBalanceEnd: number;
  outflowRatio: number;
  drainCallsByCluster: number;
  failedTxRate: number;
  privilegedChangeByUnexpectedActor: boolean;
  invariantBreak?: boolean;
  accountingDeltaRatio?: number;
  privilegedEvidence?: string[];
  featuresValid: boolean;
  invalidReasons: string[];
}

export interface Signal {
  detectorId: string;
  stage: Stage;
  severity: Severity;
  score: number;
  threshold: number;
  evidence: string[];
  highPrecision: boolean;
  latencyMs: number;
}

export interface PolicyState {
  killSwitchActive: boolean;
  cooldownActive: boolean;
  pausesUsedInWindow: number;
  pauseBudgetPerWindow: number;
}

export interface Decision {
  action: Action;
  confidence: number;
  reasons: string[];
  signals: Signal[];
  policyChecks: string[];
}
