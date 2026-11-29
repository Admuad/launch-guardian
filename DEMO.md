# Demo script

Target length: under 3 minutes. Current cut: 64-second voiceover motion-graphics explainer. Voiceover script: `demo/voiceover-script.txt`.

1. Hook, 10 seconds: "I launched. Watch it while I sleep. Launch Guardian is a pause-only agent for a freshly launched contract."
2. Safety boundary, 25 seconds: show `GuardedVault` owner and agent addresses. The agent can call `pause()` only. It cannot withdraw, unpause, or change admins.
3. Normal window, 30 seconds: run `MODE=SHADOW npm --prefix agent run monitor`. Show the trace action `NONE` and the status file.
4. Danger window, 45 seconds: run `npm --prefix agent run proof:local`. Show real transactions: three drain calls, outflow and repeated-drain signals clearing the policy gate, the agent pause transaction, and `paused() == true` verified on-chain. Point at `traces/fork-proof.json` for the Sepolia-state fork run and `traces/live-proof.json` for the live Sepolia run.
5. Reliability, 35 seconds: show the kill-switch test (`KILL_SWITCH=1` forces alert-only; the pause is blocked even on danger), the invalid-feature fail-closed test, the two-stage confirmation test, and Trap Pack results in `tests/trap-pack/RESULTS.md`.
6. Close, 15 seconds: "Weak signals alert. Persistent high-precision danger pauses. Every decision leaves a trace."

Judge run path:

```bash
forge test
npm --prefix agent install && npm --prefix agent test
npm --prefix agent run proof:local
npm --prefix agent run proof:fork
npm --prefix agent run demo
MODE=SHADOW npm --prefix agent run monitor
```
