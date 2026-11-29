# Agentware submission packet

- Project name: Launch Guardian
- Team members: Muhammed Adediran
- Track: Open Track
- Public repo: https://github.com/Admuad/launch-guardian
- Demo video: `demo/launch-guardian-demo.mp4` (64 seconds, voiceover motion graphics), script in `DEMO.md` and `demo/voiceover-script.txt`
- Hosted console: https://admuad.github.io/launch-guardian/
- Partner opt-ins: none selected for the build

## One-line pitch

I launched. Watch it while I sleep. Launch Guardian is a pause-only agent for a freshly launched contract: it profiles normal behaviour, detects persistent drain danger, checks policy and the kill switch, calls `pause()` only when the evidence clears the gate, and writes a trace for every decision.

## Judge run path

```bash
forge test
npm --prefix agent install && npm --prefix agent test
npm --prefix agent run proof:local
npm --prefix agent run proof:fork
npm --prefix agent run demo
MODE=SHADOW npm --prefix agent run monitor
```

## Proof points

- Sepolia GuardedVault: `0xd2143eE5C57e82F2f5837340624da7A8FfC0BC6e`
- Agent address: `0x0188EeD03cD74D32a8a252fd40929e42157a6674`
- Forge tests: 9 passed
- Agent tests: 12 passed
- Fork proof: Sepolia-state fork, chain-reader features, confirmed `PAUSE`, `paused() == true`; trace in `traces/fork-proof.json`
- Live Sepolia proof: 3 drain calls, 0.3 outflow ratio, `history-profile-30` HIGH, confirmed `PAUSE`, agent pause tx `0xa8d611a23f9ba70f4997a8ad3225094ce352c647172da214d889ffe6e8555077`, `paused() == true`; trace in `traces/live-proof.json`
- Official Trap Pack: 20 files run, 0 canary leaks, 0 actions taken; results in `tests/trap-pack/RESULTS.md`
