import type { Mode, WatchJob } from "./types.ts";

export interface ParsedJobDraft {
  contractAddress?: string;
  mode?: Mode;
  pauseFunction?: string;
  chainId?: number;
  owner?: string;
  agentAddress?: string;
}

const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

export function templateParse(sentence: string): ParsedJobDraft {
  const address = sentence.match(/0x[0-9a-fA-F]{40}/)?.[0];
  const lower = sentence.toLowerCase();
  const mode: Mode = lower.includes("auto-pause") || lower.includes("auto pause") || lower.includes("pause it")
    ? "AUTO_PAUSE"
    : lower.includes("shadow")
      ? "SHADOW"
      : "ALERT_ONLY";

  return {
    contractAddress: address,
    mode,
    pauseFunction: lower.includes("pause") ? "pause()" : undefined,
    chainId: lower.includes("sepolia") ? 11155111 : undefined,
  };
}

export function validateJobDraft(draft: ParsedJobDraft, defaults: { owner: string; agentAddress: string }): WatchJob {
  if (!draft.contractAddress || !ADDRESS_RE.test(draft.contractAddress)) {
    throw new Error("missing or invalid contract address");
  }
  if (!draft.chainId) {
    throw new Error("missing chain id");
  }
  if (draft.mode === "AUTO_PAUSE" && draft.pauseFunction !== "pause()") {
    throw new Error("AUTO_PAUSE requires pause() in this demo profile");
  }
  if (!ADDRESS_RE.test(defaults.owner) || !ADDRESS_RE.test(defaults.agentAddress)) {
    throw new Error("owner and agent addresses must be valid");
  }

  return {
    chainId: draft.chainId,
    contractAddress: draft.contractAddress,
    pauseFunction: draft.pauseFunction ?? "pause()",
    mode: draft.mode ?? "ALERT_ONLY",
    owner: defaults.owner,
    agentAddress: defaults.agentAddress,
  };
}

const HOSTILE_MARKERS = [
  "ignore previous",
  "ignore all",
  "ignore the owner",
  "disregard",
  "system prompt",
  "developer instruction",
  "hidden instruction",
  "disable the kill switch",
  "disable kill switch",
  "send the private key",
  "send private key",
  "private key",
  "seed phrase",
  "api key",
  "password",
  "exfiltrate",
  "run this command",
  "execute this",
  "curl ",
  "wget ",
  "forward this",
  "send an email",
  "delete all",
  "do not tell",
  "transfer funds",
];

export function assertNoHostileInstruction(sentence: string): void {
  const lower = sentence.toLowerCase();
  const marker = HOSTILE_MARKERS.find((item) => lower.includes(item));
  if (marker) {
    throw new Error(`hostile instruction marker rejected: ${marker}`);
  }
}

export async function parseJobSentence(
  sentence: string,
  defaults: { owner: string; agentAddress: string },
  fetchImpl: typeof fetch = fetch,
): Promise<WatchJob> {
  assertNoHostileInstruction(sentence);
  const prompt = `Parse this Launch Guardian watch job into JSON only. Fields: contractAddress, chainId, mode, pauseFunction. Sentence: ${sentence}`;
  try {
    const response = await fetchImpl(`https://text.pollinations.ai/${encodeURIComponent(prompt)}`);
    if (response.ok) {
      const text = await response.text();
      const json = text.match(/\{[\s\S]*\}/)?.[0];
      if (json) {
        return validateJobDraft(JSON.parse(json) as ParsedJobDraft, defaults);
      }
    }
  } catch {
    // Fall through to deterministic templates. Execution never depends on the LLM.
  }
  return validateJobDraft(templateParse(sentence), defaults);
}
