# Agent

Launch Guardian runs unattended in this loop:

1. Build or load a per-project profile from historical windows. The profile stores ratio baselines, repeated-drain thresholds, normal functions, confidence, and owner approval.
2. Poll a bounded chain window for the watched contract.
3. Validate features. Invalid features produce an INFO signal and no guessed action.
4. Run small detectors: outflow velocity, balance-drop invariant, repeated drain calls, and unexpected privileged change.
5. Combine signals by evidence. A pause candidate needs a high-precision exploitation signal or independent multi-detector evidence.
6. Confirm persistence. A one-window spike is downgraded to alert; danger must still clear the gate on the confirmation poll.
7. Apply the policy gate: kill switch, mode, profile confidence and owner approval, cooldown, pause budget, and independent evidence.
8. Respond. The live responder sends only the configured `pause()` call with the scoped agent key, then verifies `paused()` on-chain.
9. Write a JSON trace with signals, scores, thresholds, policy checks, action, transaction hash when present, verification result, and latency.

The plain-English layer parses watch jobs into strict JSON with deterministic template fallback. Hostile instruction markers are rejected before parsing. The LLM never decides or executes; deterministic detectors, policy, and the scoped key control execution.

## Models used

- Plain-English intake (`agent/src/intake.ts`) calls Pollinations (`text.pollinations.ai`, keyless, no API key) to draft the watch-job JSON, then validates it against a strict schema. On any failure it falls back to deterministic templates. Execution never depends on the LLM.
- Detection, profiling, policy gating, and pause execution are deterministic TypeScript with no model in the loop.
