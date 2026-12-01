import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { hhConfig } from "@/lib/env";

const keyPath = hhConfig.storageStatePath.replace(/\.json$/i, "") + ".openai-key";

export async function readOpenAIKey() {
  try { return (await readFile(keyPath, "utf8")).trim() || null; }
  catch { return null; }
}

export async function saveOpenAIKey(key: string) {
  if (!/^sk-[A-Za-z0-9_-]{20,250}$/.test(key)) throw new Error("Некорректный ключ OpenAI");
  await mkdir(path.dirname(keyPath), { recursive: true, mode: 0o700 });
  const tmp = keyPath + "." + randomUUID() + ".tmp";
  try {
    await writeFile(tmp, key, { mode: 0o600, flag: "wx" });
    await rename(tmp, keyPath);
  } finally { await rm(tmp, { force: true }); }
}

export async function deleteOpenAIKey() { await rm(keyPath, { force: true }); }
