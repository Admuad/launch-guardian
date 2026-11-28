# Agent

Launch Guardian runs unattended in this loop:

1. Poll a bounded chain window for the watched contract.
2. Validate features. Invalid features produce an INFO signal and no guessed action.
3. Run small detectors: outflow velocity, balance-drop invariant, repeated drain calls, and unexpected privileged change.
4. Combine signals by evidence. A pause candidate needs a high-precision exploitation signal or independent multi-detector evidence.
5. Apply the policy gate: kill switch, mode, profile confidence and owner approval, cooldown, pause budget, and independent evidence.
6. Respond. In the live slice, the responder sends only the configured `pause()` call with the scoped agent key, then verifies `paused()` on-chain.
7. Write a JSON trace with signals, scores, thresholds, policy checks, action, transaction hash when present, verification result, and latency.

The LLM layer, when added, only parses plain-English watch jobs into strict JSON and annotates traces. It never decides or executes. Deterministic detectors, policy, and the scoped key control execution.
