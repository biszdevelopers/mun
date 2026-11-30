import { z } from "zod";
import type { Question } from "./schema";

export const fieldKey = (question: Pick<Question, "id" | "type">) => `${question.type}:${question.id}`;

export function questionValueSchema(question: Question, requireComplete = false) {
  return z.unknown().superRefine((value, context) => {
    const issue = (message: string) => context.addIssue({ code: "custom", message });
    const values = Array.isArray(value) ? value : [value];
    const empty = value === undefined || value === null || value === "" ||
      typeof value === "string" && !value.trim() || Array.isArray(value) && !value.some(item => typeof item === "string" && item.trim());
    if (empty) {
      if (requireComplete && question.required) issue("This field is required.");
    }
    if (question.maxLength && values.some(item => typeof item === "string" && item.length > question.maxLength!)) {
      issue(`Use no more than ${question.maxLength} characters.`);
    }
    if (empty) return;
    if (question.type === "number" && (Array.isArray(value) || !["string", "number"].includes(typeof value) || !Number.isFinite(Number(value)))) issue("Enter a valid number.");
    if (["text", "radio"].includes(question.type) && typeof value !== "string") issue("Enter a text value.");
    if (["multiple", "multiselect"].includes(question.type) && (!Array.isArray(value) || value.some(item => typeof item !== "string"))) issue("Enter valid text entries.");
    if (question.type === "radio" || question.type === "multiselect") {
      const selected = values.filter(item => item !== null && item !== "");
      if (selected.some(item => !question.options?.includes(String(item))) || new Set(selected).size !== selected.length) issue("Choose a valid option.");
      if (question.type === "multiselect" && question.maxSelections && selected.length > question.maxSelections) issue(`Choose up to ${question.maxSelections} options.`);
    }
  });
}

export function formSubmissionSchema(questions: Question[]) {
  return z.object(Object.fromEntries(questions.map(question => [fieldKey(question), questionValueSchema(question, true).prefault(null)])));
}
