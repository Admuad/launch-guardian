# Examine Launch Guardian

## Fastest check

```bash
forge test
npm --prefix agent install
npm --prefix agent test
npm --prefix agent run proof:local
npm --prefix agent run proof:fork
npm --prefix agent run cli -- status
npm --prefix agent run ui
MODE=SHADOW npm --prefix agent run monitor
```

Expected results:

- Forge: 9 passed, 0 failed.
- Agent: 12 passed, 0 failed.
- Demo: normal traffic returns `NONE`; persistent danger returns `PAUSE` and verifies `paused == true` in the simulated responder.
- Fork proof: Sepolia-state fork returns confirmed `PAUSE` from chain-reader features and verifies `paused() == true`.
- Live Sepolia proof trace: `traces/live-proof.json` records 3 drain calls, 0.3 outflow, confirmed `PAUSE`, agent pause tx `0xa8d611a23f9ba70f4997a8ad3225094ce352c647172da214d889ffe6e8555077`, and `paused() == true`.
- Live monitor in `SHADOW`: reads the Sepolia vault window and should return `NONE` on normal traffic. It does not send a transaction.

## Read in this order

1. `README.md`: product, run path, deployment, Trap Pack summary.
2. `src/GuardedVault.sol`: pause-only agent role, owner unpause, agent revocation, demo drain path.
3. `agent/src/agent.ts`, `agent/src/detectors.ts`, `agent/src/policy.ts`, and `agent/src/chain.ts`: profile evaluation, detectors, policy gate, Sepolia chain reading, and responder verification.
4. `agent/src/monitor.ts`: Sepolia read loop and status output.
5. `tests/trap-pack/RESULTS.md`: official Trap Pack outcome and limitation.
6. `DEMO.md`: under-3-minute recording script.
7. `SUBMISSION.md`: form values and proof points.

## On-chain check

- Sepolia GuardedVault: `0xd2143eE5C57e82F2f5837340624da7A8FfC0BC6e`
- Agent: `0x0188EeD03cD74D32a8a252fd40929e42157a6674`
- Deployment record: `deployments/sepolia.json`
