// Gets the API contract at the commit pinned in contract/source.json.
// Downloads are cached in contract/.cache, which git ignores. Vitest runs the default export before the tests.
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const folder = path.join(path.dirname(fileURLToPath(import.meta.url)), "../contract");
export const pinFile = path.join(folder, "source.json");
export const readPin = async () => JSON.parse(await readFile(pinFile, "utf8"));

export async function download(url, headers) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`${response.status} from ${url}`);
  return response.text();
}

/** Returns the path of swagger.yaml at `commit`, downloading it the first time. */
export async function getContract({ repo, commit }) {
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error("contract/source.json must pin a full commit SHA");
  const file = path.join(folder, ".cache", commit, "swagger.yaml");
  try {
    await readFile(file);
    return file;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  let contents;
  try {
    contents = await download(`https://raw.githubusercontent.com/${repo}/${commit}/swagger.yaml`);
  } catch (error) {
    throw new Error(`Could not download the API contract. The first run after a pin change needs internet access.`, {
      cause: error,
    });
  }
  await mkdir(path.dirname(file), { recursive: true });
  // Renamed into place, so an interrupted run never leaves half a file
  await writeFile(`${file}.${process.pid}`, contents);
  await rename(`${file}.${process.pid}`, file);
  return file;
}

export default async function setup({ provide }) {
  provide("swagger", await readFile(await getContract(await readPin()), "utf8"));
}
