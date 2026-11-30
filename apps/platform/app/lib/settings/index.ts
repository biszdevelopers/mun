import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { assetUrlSchema } from "../applications/schema";
import { parseSettings } from "./schema";
import { remoteSettings } from "./remote";

export async function getSettings() {
  const mode = z.enum(["local", "remote"]).parse(process.env.SETTINGS_SYNC || "local");
  if (mode === "remote") {
    const settings = await remoteSettings(assetUrlSchema.parse(process.env.YAML_SOURCE_SETTINGS));
    if (settings) return settings;
  }
  return parseSettings(await readFile(join(process.cwd(), "SETTINGS.yml"), "utf8"));
}
