import { z } from "zod";

const fieldId = z.string().min(1).max(200);
export const answerSchema = z.discriminatedUnion("type", [
  z.object({ fieldId, type: z.literal("text"), value: z.string().nullable() }),
  z.object({ fieldId, type: z.literal("number"), value: z.number().finite().nullable() }),
  z.object({ fieldId, type: z.literal("radio"), value: z.string().nullable() }),
  z.object({ fieldId, type: z.literal("multiple"), value: z.array(z.string()).max(100).nullable() }),
  z.object({ fieldId, type: z.literal("multiselect"), value: z.array(z.string()).max(100).nullable() }),
]);
export const saveDraftSchema = z.object({ answers: z.array(answerSchema).max(1000) });
export type DraftAnswer = z.infer<typeof answerSchema>;
export type DraftInfo = { id: string; formId: string; status: "in_progress" | "submitted"; submittedAt: string | null; startedAt: string; updatedAt: string };
export type DraftData = { draft: DraftInfo; answers: DraftAnswer[]; readOnly: boolean };
