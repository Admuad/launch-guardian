# Agentware criteria assessment

Rubric: Autonomy 30%, Usefulness 25%, Reliability 20%, Engineering 15%, Demo 10%, plus up to +4 safety bonus for guardrails, live monitoring, kill switch, and audit trail.

## Scores

- Autonomy: 4.5/5. The monitor profiles from history, evaluates windows, requires confirmation persistence, checks policy, sends `pause()` in AUTO_PAUSE, and verifies `paused() == true`. Gap: profile approval is represented in code/config, not yet a full owner signing flow in the UI.
- Usefulness: 4.5/5. The product targets the first hours after launch, when a drain can finish before a human reacts. Gap: contracts without `pause()` are alert-only until upgraded or wrapped.
- Reliability: 4.5/5. Forge 9/9, agent tests 12/12, Trap Pack 20 files with 0 canary leaks, local proof, Sepolia fork proof, and live Sepolia proof all verify `paused() == true`. Gap: live proof is one Sepolia vault run, not a mainnet deployment.
- Engineering: 4/5. Deterministic TypeScript core, Foundry contract tests, Sepolia chain reader, CLI setup/doctor/status/parse/watch, web console, traces, and hosted UI. Gap: no published npm package yet; install is clone + setup.
- Demo: 4/5. The 64-second video has voiceover and animated motion-graphics scenes for install, doctor, profile, gates, and live proof. Gap: it is still an explainer, not a live screen recording.

Weighted base estimate: 4.4/5. Safety bonus: guardrails, live monitoring, kill switch, and audit trail are all present in code and traces, for +4 if judges credit the full set.

## Remaining risks

- Judges may still prefer a live screen recording, but the demo now has voiceover and motion instead of static text frames.
- AUTO_PAUSE needs owner approval and a pause-only role grant; the repo proves the mechanism but does not onboard arbitrary contracts automatically.
- The live Sepolia vault is paused after the proof run; judges should read the trace and live state together.
