import { z } from "zod";
import { parse } from "yaml";

export const settingsSchema = z.object({
  forms: z.record(z.enum(["registration", "application"]), z.object({
    label: z.string().trim().min(1),
    icon: z.enum(["form", "star"]),
  })),
});
export type PlatformSettings = z.infer<typeof settingsSchema>;

export function parseSettings(source: string): PlatformSettings {
  return settingsSchema.parse(parse(source, { maxAliasCount: 0 }));
}
