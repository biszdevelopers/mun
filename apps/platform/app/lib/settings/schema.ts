import { z } from "zod";
import { parse } from "yaml";

export const settingsSchema = z.object({
  application: z.record(z.string().regex(/^[1-9]\d*$/), z.object({
    label: z.string().trim().min(1),
    icon: z.enum(["form", "star"]),
  })),
});
export type PlatformSettings = z.infer<typeof settingsSchema>;

export function parseSettings(source: string): PlatformSettings {
  return settingsSchema.parse(parse(source, { maxAliasCount: 0 }));
}
