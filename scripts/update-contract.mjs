// Moves the pinned API contract and prints what changed.
//   npm run contract:update                                   the API's dev branch
//   npm run contract:update -- <tag, branch or commit>
import { spawnSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { download, getContract, pinFile, readPin } from "./contract.mjs";

const ref = process.argv[2] ?? "dev";
const pin = await readPin();
const commit = await download(`https://api.github.com/repos/${pin.repo}/commits/${encodeURIComponent(ref)}`, {
  Accept: "application/vnd.github.sha",
});
const [before, after] = await Promise.all([getContract(pin), getContract({ ...pin, commit })]);
await writeFile(pinFile, JSON.stringify({ ...pin, commit }, null, 2) + "\n");

console.log(`Pinned ${pin.repo} at ${commit} (${ref}). It was ${pin.commit}.`);
const { status, error } = spawnSync("git", ["--no-pager", "diff", "--no-index", before, after], { stdio: "inherit" });
if (error || status > 1) throw error ?? new Error("The pin moved, but git could not compare the contracts");
if (status === 0) console.log("The contract itself did not change.");
