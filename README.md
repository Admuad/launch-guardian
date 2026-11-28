# Launch Guardian

I launched. Watch it while I sleep.

Launch Guardian is an autonomous guard for a freshly launched contract. The owner grants a pause-only agent role. The agent watches contract behaviour against a per-project profile, combines independent danger signals, checks policy and the kill switch, and calls `pause()` only when the evidence clears the gate. Every decision is written as a trace.

## What is in this first slice

- `src/GuardedVault.sol`: demo vault with owner control, a pause-only agent role, normal withdrawals, and an intentionally vulnerable demo drain path that the agent can stop by pausing.
- `test/GuardedVault.t.sol`: Foundry tests proving the unpaused drain works, the agent can pause, paused drains revert, and the agent cannot unpause or withdraw.
- `agent/src`: deterministic TypeScript core for history-derived profiles, detectors, signal combining, two-stage confirmation, policy gating, Sepolia chain reading, live pause response, plain-English intake with template fallback, and trace records.
- `agent/test`: unit tests for normal traffic, repeated drain pause candidate, kill switch blocking, invalid features failing closed, responder verification, intake validation, profile generation, and confirmation persistence.

## Run the tests

```bash
forge test
cd agent && npm install && npm test
cd agent && npm run proof:local
npm run cli -- status
npm run ui
cd agent && MODE=SHADOW npm run monitor
```

The demo writes `traces/demo.jsonl` and `traces/status.json` from a simulated normal window followed by a simulated drain window. The monitor reads the deployed Sepolia vault, writes `traces/live.jsonl`, and in `AUTO_PAUSE` mode sends `pause()` only after a confirmation poll still clears the policy gate.

## Safety model

- The agent can pause only. It cannot withdraw, unpause, change admins, or change config.
- The owner can revoke the agent, unpause after review, or activate the kill switch.
- Invalid chain features fail closed: the agent records the problem and does not guess.
- Weak anomaly signals alert only. A pause needs high-precision or independent evidence plus policy permission.

## Status

Sepolia demo vault deployed: `0xd2143eE5C57e82F2f5837340624da7A8FfC0BC6e` with 0.01 ETH deposited and the agent funded for pause transactions. Deployment details are in `deployments/sepolia.json`. The live monitor reads Sepolia windows and writes traces. Official Trap Pack results are in `tests/trap-pack/RESULTS.md`, and the under-3-minute demo path is in `DEMO.md`.
