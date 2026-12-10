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
  description: z.string().optional(),
  extra: z.string().optional(),
  component: z.enum(["MappedInput", "Textarea"]).optional(),
  placeTypes: z.array(z.string().regex(/^[a-z_]+$/)).min(1).max(5).optional(),
  type: z.enum(["text", "number", "multiple", "radio", "multiselect"]),
  options: z.array(z.string().min(1)).min(1).refine(options => new Set(options).size === options.length).optional(),
  maxSelections: z.number().int().positive().optional(),
  maxLength: z.number().int().positive().optional(),
  required: z.boolean().optional(),
}).catchall(z.json())
  .refine(question => !question.component || question.type === "text", { message: "Input components require a text question." })
  .refine(question => !["radio", "multiselect"].includes(question.type) || Boolean(question.options), { message: "Choice questions require options." });

export const formTypeSchema = z.enum(["registration", "application"]);

export const formDefinitionSchema = z.object({
  title: z.string().trim().min(1),
  brief: z.string().trim().min(1),
  description: z.string(),
  type: formTypeSchema,
  eligibility: z.literal("member").nullable().default(null),
  resubmit: z.boolean().default(false),
  review: z.enum(["standard", "rolling"]).default("standard"),
  alert: z.string().trim().nullish(),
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
