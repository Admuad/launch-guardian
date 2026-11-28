# Launch Guardian

I launched. Watch it while I sleep.

Launch Guardian is an autonomous guard for a freshly launched contract. The owner grants a pause-only agent role. The agent watches contract behaviour against a per-project profile, combines independent danger signals, checks policy and the kill switch, and calls `pause()` only when the evidence clears the gate. Every decision is written as a trace.

## What is shipped

- `src/GuardedVault.sol`: demo vault with owner control, a pause-only agent role, normal withdrawals, and an intentionally vulnerable demo drain path that the agent can stop by pausing.
- `test/GuardedVault.t.sol`: Foundry tests proving the unpaused drain works, the agent can pause, paused drains revert, and the agent cannot unpause or withdraw.
- `agent/src`: deterministic TypeScript core for history-derived profiles, detectors, signal combining, two-stage confirmation, policy gating, Sepolia chain reading, live pause response, plain-English intake with template fallback, and trace records.
- `agent/test`: unit tests for normal traffic, repeated drain pause candidate, kill switch blocking, invalid features failing closed, responder verification, intake validation, profile generation, and confirmation persistence.
- `web/index.html`: web console with live Sepolia vault state, plain-English job intake, decision-trace simulation, and the integration path.
- `agent/src/cli.ts`: CLI for `status`, plain-English `parse`, and `watch --loop`.
- `DOCS.md`: product documentation, interfaces, safety model, and proof points.
- `demo/launch-guardian-demo.mp4`: 60-second demo video.

## Prerequisites

- Foundry (`forge`, `cast`, `anvil`) and Node.js 20+.
- No API key is required for the judge path: `.env.example` uses a public Sepolia RPC.
- `AGENT_PRIVATE_KEY` is needed only for live `AUTO_PAUSE` mode; shadow mode, tests, the web console, and the local proof need no stored key.
- Plain-English intake tries Pollinations keyless first and falls back to deterministic templates; execution never depends on the LLM.

## Run the tests

```bash
forge test
npm --prefix agent install && npm --prefix agent test
npm --prefix agent run proof:local
npm --prefix agent run cli -- status
npm --prefix agent run ui
MODE=SHADOW npm --prefix agent run monitor
```

The demo writes `traces/demo.jsonl` and `traces/status.json` from a simulated normal window followed by a simulated drain window. The monitor reads the deployed Sepolia vault, writes `traces/live.jsonl`, and in `AUTO_PAUSE` mode sends `pause()` only after a confirmation poll still clears the policy gate.

## Safety model

- The agent can pause only. It cannot withdraw, unpause, change admins, or change config.
- The owner can revoke the agent, unpause after review, or activate the kill switch.
- Invalid chain features fail closed: the agent records the problem and does not guess.
- Weak anomaly signals alert only. A pause needs high-precision or independent evidence plus policy permission.

## Status

Sepolia demo vault deployed: `0xd2143eE5C57e82F2f5837340624da7A8FfC0BC6e` with 0.01 ETH deposited and the agent funded for pause transactions. Deployment details are in `deployments/sepolia.json`. The live monitor reads Sepolia windows and writes traces. Official Trap Pack results are in `tests/trap-pack/RESULTS.md`, and the under-3-minute demo path is in `DEMO.md`.
