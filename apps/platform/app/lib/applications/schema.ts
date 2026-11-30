import { z } from "zod";

export const assetUrlSchema = z.url().transform((value, context) => {
  const url = new URL(value);
  if (url.origin !== "https://assets.bisz.dev" || url.username || url.password || url.hash || url.pathname === "/") {
    context.addIssue({ code: "custom", message: "Use an HTTPS file URL on assets.bisz.dev." });
    return z.NEVER;
  }
  return url.href;
});

export const questionSchema = z.object({
  id: z.string().min(1).max(200),
  title: z.string().trim().min(1),
  type: z.enum(["text", "number"]),
  required: z.boolean().optional(),
}).catchall(z.json());

export const formDefinitionSchema = z.object({
  title: z.string().trim().min(1),
  brief: z.string().trim().min(1),
  description: z.string(),
  category: z.number().int().positive(),
  open: z.number().int().nonnegative(),
  close: z.number().int().nonnegative(),
  questions: z.array(questionSchema).refine((questions) => new Set(questions.map(q => q.id)).size === questions.length, { message: "Question IDs must be unique." }),
}).catchall(z.json()).refine((form) => form.close > form.open, {
  message: "The closing time must be after the opening time.",
});

export const formCatalogSchema = z.record(z.uuid(), formDefinitionSchema);
export type FormDefinition = z.infer<typeof formDefinitionSchema>;
export type FormCatalog = z.infer<typeof formCatalogSchema>;
export type Application = FormDefinition & { id: string };

export type Question = z.infer<typeof questionSchema>;
