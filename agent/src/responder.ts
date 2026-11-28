import type { Decision, WatchJob } from "./types.ts";

export interface PauseResponder {
  sendPause(job: WatchJob): Promise<string>;
  readPaused(job: WatchJob): Promise<boolean>;
}

export interface ResponseResult {
  action: Decision["action"];
  txHash: string | null;
  verification: string | null;
}

export class SimulatedResponder implements PauseResponder {
  paused = false;
  pauseCalls = 0;

  async sendPause(_job: WatchJob): Promise<string> {
    this.pauseCalls += 1;
    this.paused = true;
    return "0xsimulatedpause";
  }

  async readPaused(_job: WatchJob): Promise<boolean> {
    return this.paused;
  }
}

export async function respond(decision: Decision, job: WatchJob, responder: PauseResponder): Promise<ResponseResult> {
  if (decision.action !== "PAUSE") {
    return { action: decision.action, txHash: null, verification: null };
  }

  const txHash = await responder.sendPause(job);
  const paused = await responder.readPaused(job);
  return {
    action: decision.action,
    txHash,
    verification: paused ? "paused() == true" : "pause sent but paused() == false",
  };
}
