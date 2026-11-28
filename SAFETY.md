# Safety

## Permissions

- Owner: full control, including unpause, agent revocation, and ownership transfer.
- Agent: `pause()` only. The agent cannot withdraw, unpause, set admins, or change configuration.
- Users: deposit and withdraw their own balance while unpaused.

## Guardrails

- Kill switch: when active, the policy gate returns alert-only and the responder cannot pause.
- Shadow first: new profiles should run in SHADOW or ALERT_ONLY until the owner approves AUTO_PAUSE at HIGH confidence.
- Cooldown and pause budget: repeated pause attempts are bounded per window.
- Fail closed on bad data: malformed RPC or feature data produces no guessed pause.
- Two-stage confirmation: a pause candidate must persist across a confirmation poll; one-window spikes alert only.
- Hostile intake guard: job text containing agent-directed instructions to ignore rules, disable the kill switch, send keys, run commands, or transfer funds is rejected before parsing.
- Revocation: the owner can revoke the agent on-chain at any time; a revoked agent cannot pause.

## Audit trail

Each evaluation produces a trace record with the block range, profile version, signals with score and threshold, policy checks, final action, transaction hash when a pause is sent, verification result, and latency. Traces are JSON lines under `traces/` in the live slice.

## Demo limit

`GuardedVault.legacyWithdraw` is intentionally vulnerable demo code. It exists so judges can see a real drain stopped by a pause. Do not copy that pattern into production contracts.
