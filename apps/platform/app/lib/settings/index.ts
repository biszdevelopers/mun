import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { assetUrlSchema } from "../applications/schema";
import { parseSettings } from "./schema";
import { remoteSettings } from "./remote";

let cachedSettings: { key: string; value: Awaited<ReturnType<typeof parseSettings>>; expires: number } | undefined;

export async function getSettings() {
  const mode = z.enum(["local", "remote"]).parse(process.env.SETTINGS_SYNC || "local");
  const url = mode === "remote" ? assetUrlSchema.parse(process.env.YAML_SOURCE_SETTINGS) : "local";
  const key = `${mode}:${url}`;
  if (process.env.NODE_ENV === "production" && cachedSettings?.key === key && Date.now() < cachedSettings.expires) {
    return cachedSettings.value;
  }
  let value;
  if (mode === "remote") value = await remoteSettings(url);
  value ??= parseSettings(await readFile(join(process.cwd(), "SETTINGS.yml"), "utf8"));
  if (process.env.NODE_ENV === "production") cachedSettings = { key, value, expires: Date.now() + 300_000 };
  return value;
}
