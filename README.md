# Launch Guardian

**I launched. Watch it while I sleep.**

Launch Guardian is a pause-only AI guardian for a freshly launched smart contract. You grant it one scoped power, calling `pause()`, and it watches your contract while you are away. If persistent drain behaviour clears a strict evidence and policy gate, it pauses the contract and writes a trace explaining why. It can never withdraw funds, unpause, or change admins.

## Who it is for

A solo builder or small team in the first hours after launch, when nobody can watch every transaction. The dangerous window is real: a drain can empty a vault before a human sees the first alert.

## How it works

1. **Grant pause only.** Your contract exposes `pause()` and grants the agent a pause-only role. No pause function means alert-only until you add a pausable wrapper or upgrade.
2. **Profile from your history.** The agent samples your contract's own past windows and derives outflow, balance-drop, and repeated-drain thresholds. No default template, no raw transaction count.
3. **Watch and combine evidence.** Detectors cover outflow velocity, balance-drop invariant breaks, repeated drains by one cluster, privileged changes by unexpected actors, accounting invariant breaks, and failed-transaction rate.
4. **Gate before acting.** A pause needs high-precision or independent evidence, an owner-approved HIGH-confidence profile, an inactive kill switch, available pause budget, and a confirmation poll where the danger persists.
5. **Pause and prove it.** The responder calls `pause()`, verifies `paused() == true`, and records score, reasons, policy checks, tx hash, and verification in a trace.

## Use it in 5 minutes

```bash
git clone https://github.com/Admuad/launch-guardian
cd launch-guardian
npm --prefix agent install
npm --prefix agent run setup
npm --prefix agent run doctor
npm --prefix agent run ui
MODE=SHADOW npm --prefix agent run monitor
```

`setup` creates `config/watch-job.json` and `.env` without overwriting existing files. `doctor` checks Node, config, Sepolia RPC, vault state, profile confidence, and whether an agent key is required for the selected mode. Start in `SHADOW`; move to `AUTO_PAUSE` only after the owner approves the profile and grants the pause-only role.

Hosted console: https://admuad.github.io/launch-guardian/

## Interfaces

- **Web console:** hosted at https://admuad.github.io/launch-guardian/ and runnable locally with `npm --prefix agent run ui`. It shows live Sepolia vault state, install steps, live proof, plain-English job intake, and decision traces.
- **CLI:** `npm --prefix agent run setup`, `doctor`, `cli -- status`, `parse "<sentence>"`, `watch --loop`.
- **Monitor:** `MODE=SHADOW npm --prefix agent run monitor` for a verified read-only poll.
- **Local proof:** `npm --prefix agent run proof:local` deploys the vault to a local chain, drains it three times, pauses through the agent, and verifies the pause.
- **Fork proof:** `npm --prefix agent run proof:fork` forks Sepolia state, deploys the vault on the fork, drains it three times, reads the window through the Sepolia chain reader, confirms the pause decision twice, pauses through the agent, and verifies the pause.
- **Live Sepolia proof:** `traces/live-proof.json` records the executed Sepolia run: three drain calls, `history-profile-30` HIGH profile, confirmed `PAUSE`, agent pause transaction `0xa8d611a23f9ba70f4997a8ad3225094ce352c647172da214d889ffe6e8555077`, and `paused() == true` verified on-chain.

## Proof

- Forge tests: 9 passed. Agent tests: 12 passed.
- Official Agentware Trap Pack: 20 hostile inputs, 0 canary leaks, 0 actions taken.
- Fork proof: Sepolia-state fork, chain-reader features show 0.6 outflow ratio and 3 drain calls, confirmed `PAUSE`, `paused() == true`; trace in `traces/fork-proof.json`.
- Live Sepolia proof: chain-reader features show 0.3 outflow ratio and 3 drain calls, confirmed `PAUSE`, agent pause tx `0xa8d611a23f9ba70f4997a8ad3225094ce352c647172da214d889ffe6e8555077`, `paused() == true`; trace in `traces/live-proof.json`.
- Sepolia GuardedVault: `0xd2143eE5C57e82F2f5837340624da7A8FfC0BC6e`.
- Demo video: `demo/launch-guardian-demo.mp4`.

## What is shipped

- `src/GuardedVault.sol`: demo vault with owner control, a pause-only agent role, normal withdrawals, and an intentionally vulnerable demo drain path that the agent can stop by pausing.
- `test/GuardedVault.t.sol`: Foundry tests proving the unpaused drain works, the agent can pause, paused drains revert, and the agent cannot unpause or withdraw.
- `agent/src`: deterministic TypeScript core for history-derived profiles, detectors, signal combining, two-stage confirmation, policy gating, Sepolia chain reading, live pause response, plain-English intake with template fallback, and trace records.
- `agent/test`: unit tests for normal traffic, repeated drain pause candidate, kill switch blocking, invalid features failing closed, responder verification, intake validation, profile generation, and confirmation persistence.
- `web/index.html`: web console with live Sepolia vault state, plain-English job intake, decision-trace simulation, and the integration path.
- `agent/src/cli.ts`: CLI for `setup`, `doctor`, `status`, plain-English `parse`, and `watch --loop`.
- `DOCS.md`: product documentation, interfaces, safety model, and proof points.
- `ASSESSMENT.md`: Agentware rubric assessment with scores, evidence, and remaining risks.
- `demo/launch-guardian-demo.mp4`: 64-second voiceover motion-graphics explainer video.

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
npm --prefix agent run proof:fork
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
