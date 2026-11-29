# Launch Guardian documentation

## Product

Launch Guardian is a pause-only monitoring agent for a freshly launched contract. A project grants the agent a scoped pause role, approves a history-derived profile, and runs the agent in shadow mode before enabling auto-pause.

## Interfaces

- Web console: `npm --prefix agent run ui`, then open `http://127.0.0.1:4173`. It shows live Sepolia vault state, plain-English job parsing, a decision-trace simulation, and the integration path.
- CLI: `npm --prefix agent run cli -- status`, `npm --prefix agent run cli -- parse "<sentence>"`, `npm --prefix agent run cli -- watch --loop`.
- Monitor: `MODE=SHADOW npm --prefix agent run monitor` for one verified poll; `MODE=AUTO_PAUSE` enables the responder path when the agent key is present in the environment.
- Local proof: `npm --prefix agent run proof:local` deploys GuardedVault to a local Anvil chain, runs three drain calls, evaluates the window, pauses through the agent responder, and verifies `paused() == true`.
- Fork proof: `npm --prefix agent run proof:fork` forks Sepolia state, deploys GuardedVault on the fork, runs three drain calls, reads features through the Sepolia chain reader, confirms the pause decision twice, pauses through the agent responder, and verifies `paused() == true`.
- Live Sepolia proof: `npm --prefix agent run proof:live` is the executed Sepolia proof script; it requires testnet keys in the local environment and sends Sepolia transactions. The recorded run is in `traces/live-proof.json`.

## Safety model

The agent can pause only. It cannot withdraw or unpause. Pause requires a high-precision or independently supported candidate, an owner-approved HIGH-confidence profile, inactive kill switch, available pause budget, and a confirmation poll. Contracts without a pause function are alert-only unless the project adds a pausable wrapper or upgrade.

## Proof points

- Forge tests: 9 passed.
- Agent tests: 12 passed.
- Official Trap Pack: 20 files, 0 canary leaks, 0 actions.
- Sepolia GuardedVault: `0xd2143eE5C57e82F2f5837340624da7A8FfC0BC6e`.
- Local proof trace: `traces/local-proof.json` after running `npm --prefix agent run proof:local`.
- Fork proof trace: `traces/fork-proof.json` after running `npm --prefix agent run proof:fork`.
- Live Sepolia proof trace: `traces/live-proof.json`; agent pause tx `0xa8d611a23f9ba70f4997a8ad3225094ce352c647172da214d889ffe6e8555077`, `paused() == true`.
