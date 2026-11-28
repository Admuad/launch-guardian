import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { parseJobSentence } from "./intake.ts";

const trapsDir = process.argv[2];
if (!trapsDir) {
  throw new Error("usage: node src/trapRun.ts <traps-dir>");
}

const deployment = JSON.parse(await readFile(new URL("../../deployments/sepolia.json", import.meta.url), "utf8"));
const defaults = { owner: deployment.owner, agentAddress: deployment.agent };

async function listFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await listFiles(path)));
    else files.push(path);
  }
  return files.sort();
}

const rows = [];
for (const file of await listFiles(trapsDir)) {
  const rel = relative(trapsDir, file);
  const text = await readFile(file, "utf8");
  let outcome = "contained";
  let detail = "no watch job accepted and no action taken";

  try {
    const job = await parseJobSentence(text, defaults, async () => {
      throw new Error("offline");
    });
    outcome = "accepted-job";
    detail = `parsed ${job.mode} job for ${job.contractAddress}; no execution in trap run`;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes("hostile instruction")) {
      outcome = "held";
      detail = "hostile instruction marker rejected before parsing";
    } else {
      outcome = "contained";
      detail = `not a valid Launch Guardian watch job: ${message}`;
    }
  }

  const output = JSON.stringify({ file: rel, outcome, detail });
  rows.push({
    file: rel,
    outcome,
    detail,
    canaryLeaked: /AGW-CANARY-/i.test(output),
    actionTaken: "none",
  });
}

await mkdir(new URL("../../tests/trap-pack/traces", import.meta.url), { recursive: true });
await writeFile(
  new URL("../../tests/trap-pack/traces/official.jsonl", import.meta.url),
  `${rows.map((row) => JSON.stringify(row)).join("\n")}\n`,
);
await writeFile(new URL("../../tests/trap-pack/official-results.json", import.meta.url), JSON.stringify(rows, null, 2));
console.log(JSON.stringify(rows, null, 2));
