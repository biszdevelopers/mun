import "server-only";

import { APIError } from "@basis/schema/api";
import { database } from "@biszmun/storage";
import { z } from "zod";
import { getApplication } from "../applications/store";
import type { Application, Question } from "../applications/schema";
import { questionValueSchema } from "../applications/validation";
import { getSession } from "../auth/session";
import type { PoolClient } from "pg";
import { ensureGuest, guestId, renewGuest } from "./guest";
import { saveDraftSchema, type DraftAnswer, type DraftData, type DraftInfo } from "./schema";

function validateAnswer(question: Question, answer: DraftAnswer) {
  const result = questionValueSchema(question).safeParse(answer.value);
  if (!result.success) throw new APIError("invalid_answer", `${question.title}: ${result.error.issues[0].message}`, 400);
}

async function loadAnswers(db: PoolClient, draftId: string, form: Application) {
  const rows = (await db.query("SELECT * FROM draft_answers WHERE draft_id=$1", [draftId])).rows;
  const byKey = new Map(rows.map(answer => [`${answer.field_type}:${answer.field_id}`, answer]));
  for (const question of form.questions) {
    if (question.type !== "multiple" || byKey.has(`multiple:${question.id}`)) continue;
    const legacy = byKey.get(`text:${question.id}`);
    if (legacy?.text_value) {
      const migrated = await db.query(`INSERT INTO draft_answers(draft_id,field_id,field_type,text_values) VALUES($1,$2,'multiple',$3)
        ON CONFLICT(draft_id,field_id,field_type) DO NOTHING RETURNING *`, [draftId, question.id, [legacy.text_value]]);
      rows.push(...migrated.rows);
    }
  }
  return rows;
}

type DraftRow = { user_id: string | null; guest_id: string; id: string; form_id: string; status: DraftInfo["status"]; submitted_at: Date | null; started_at: Date; updated_at: Date };
function info(row: DraftRow): DraftInfo {
  return { id: row.id, formId: row.form_id, status: row.status, submittedAt: row.submitted_at?.toISOString() ?? null, startedAt: row.started_at.toISOString(), updatedAt: row.updated_at.toISOString() };
}
export function isOpen(form: Application, now = Date.now()) { return form.open <= now / 1000 && now / 1000 < form.close; }
export async function requireApplication(id: string) {
  const form = z.uuid().safeParse(id).success ? await getApplication(id) : null;
  if (!form) throw new APIError("not_found", "This application could not be found.", 404);
  return form;
}
function requireOpen(form: Application) {
  if (!isOpen(form)) throw new APIError("application_closed", "This application is not open for editing. Your saved answers are retained.", 403);
}
function guestExpired() { return new APIError("guest_session_expired", "Your guest session is missing or expired. Return to the application to start again.", 401); }
function requireEditing(row: DraftRow) {
  if (row.status === "submitted") throw new APIError("application_submitted", "This application has been submitted. Undo submission from the application overview before editing.", 403);
}

async function applicationUser(form: Application, sessionCookie: string | undefined) {
  const session = await getSession(sessionCookie);
  if (form.eligibility === "member" && !session) {
    throw new APIError("sign_in_required", "Sign in with Basis to fill in this application.", 401);
  }
  return session?.user.id ?? null;
}

// Serialize user and browser lookups so concurrent requests cannot claim the
// same guest draft for different accounts or create duplicate account drafts.
async function withDraft<T>(formId: string, token: string | undefined, user: string | null,
  work: (db: PoolClient, row: DraftRow | undefined, guest: string | null) => Promise<T>) {
  const db = await database().connect();
  let releaseError: Error | undefined;
  try {
    await db.query("BEGIN");
    await db.query("SET LOCAL lock_timeout = '5s'");
    if (user) await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [`draft-user:${user}:${formId}`]);
    let guest = await guestId(token, db);
    if (guest) {
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [`draft-guest:${guest}:${formId}`]);
      if (!await renewGuest(guest, db)) guest = null;
    }
    let row: DraftRow | undefined;
    if (user || guest) {
      row = (await db.query<DraftRow>(`SELECT * FROM application_drafts WHERE form_id=$1 AND
        ((user_id=$3 AND $3::text IS NOT NULL) OR (guest_id=$2 AND ($3::text IS NULL OR user_id IS NULL)))
        ORDER BY CASE WHEN user_id=$3 THEN 0 ELSE 1 END LIMIT 1 FOR UPDATE`, [formId, guest, user])).rows[0];
    }
    if (row && user && !row.user_id) {
      row = (await db.query<DraftRow>("UPDATE application_drafts SET user_id=$2 WHERE id=$1 RETURNING *", [row.id, user])).rows[0];
    }
    const result = await work(db, row, guest);
    await db.query("COMMIT");
    return result;
  } catch (error) {
    try { await db.query("ROLLBACK"); } catch (rollbackError) { releaseError = rollbackError as Error; }
    throw error;
  } finally { db.release(releaseError); }
}

export async function findDraft(formId: string, token: string | undefined, sessionCookie?: string): Promise<DraftInfo | null> {
  if (!z.uuid().safeParse(formId).success) return null;
  const user = (await getSession(sessionCookie))?.user.id ?? null;
  return withDraft(formId, token, user, async (_db, row) => row ? info(row) : null);
}

export async function startDraft(formId: string, token: string | undefined, sessionCookie?: string) {
  const form = await requireApplication(formId);
  const user = await applicationUser(form, sessionCookie);
  requireOpen(form);
  return withDraft(formId, token, user, async (db, row, guestId) => {
    // A different signed-in account must not claim the previous account's draft.
    const occupied = guestId && (await db.query("SELECT 1 FROM application_drafts WHERE guest_id=$1 AND form_id=$2 AND ($3::uuid IS NULL OR id<>$3)", [guestId, formId, row?.id ?? null])).rowCount;
    const guest = await ensureGuest(!row && occupied ? undefined : token, db);
    requireOpen(form);
    if (!row) {
      row = (await db.query<DraftRow>("INSERT INTO application_drafts(guest_id,form_id,user_id) VALUES($1,$2,$3) RETURNING *", [guest.id, formId, user])).rows[0];
    } else if (user && !occupied && row.guest_id !== guest.id) {
      // Keep both identities aligned when the browser has no competing draft.
      row = (await db.query<DraftRow>("UPDATE application_drafts SET guest_id=$2 WHERE id=$1 RETURNING *", [row.id, guest.id])).rows[0];
    }
    return { token: guest.token, draft: info(row) };
  });
}

export async function readDraft(formId: string, token: string | undefined, sessionCookie?: string): Promise<DraftData> {
  const form = await requireApplication(formId);
  const user = await applicationUser(form, sessionCookie);
  return withDraft(formId, token, user, async (db, row, guest) => {
    if (!row) {
      if (!user && !guest) throw guestExpired();
      throw new APIError("draft_not_found", "Start this application before filling it in.", 404);
    }
    const answers = await loadAnswers(db, row.id, form);
    return {
      draft: info(row), readOnly: row.status === "submitted" || !isOpen(form),
      answers: answers.map((answer) => ({ fieldId: answer.field_id, type: answer.field_type,
        value: answer.field_type === "number" ? answer.number_value : ["multiple", "multiselect"].includes(answer.field_type) ? answer.text_values : answer.text_value })),
    };
  });
}

export async function saveDraft(formId: string, token: string | undefined, input: unknown, sessionCookie?: string) {
  const { answers } = saveDraftSchema.parse(input);
  const form = await requireApplication(formId);
  const user = await applicationUser(form, sessionCookie);
  requireOpen(form);
  return withDraft(formId, token, user, async (db, row, guest) => {
    if (!row) {
      if (!user && !guest) throw guestExpired();
      throw new APIError("draft_not_found", "Start this application before filling it in.", 404);
    }
    requireOpen(form);
    requireEditing(row);
    // Patch by stable ID and type, including fields removed while an editor was
    // open. Never replace the answer set or delete answers absent from a request.
    const questions = new Map(form.questions.map(question => [`${question.type}:${question.id}`, question]));
    // Last write wins for duplicate keys, matching the previous sequential upserts.
    const unique = [...new Map(answers.map(answer => [`${answer.type}:${answer.fieldId}`, answer])).values()];
    const existing = new Set((await db.query("SELECT field_id, field_type FROM draft_answers WHERE draft_id=$1", [row.id])).rows
      .map(answer => `${answer.field_type}:${answer.field_id}`));
    let added = 0;
    for (const answer of unique) {
      const key = `${answer.type}:${answer.fieldId}`;
      const question = questions.get(key);
      if (question) validateAnswer(question, answer);
      // Fields removed while an editor was open keep their stored answers.
      else if (!existing.has(key)) added++;
    }
    // Bound growth from stale or forged field IDs.
    if (existing.size + added > 1000) throw new APIError("draft_too_large", "This draft has too many saved fields.", 413);
    if (unique.length) {
      const values = unique.map((_, index) =>
        `($${index * 6 + 1},$${index * 6 + 2},$${index * 6 + 3},$${index * 6 + 4},$${index * 6 + 5},$${index * 6 + 6})`).join(",");
      const params = unique.flatMap(answer => [row.id, answer.fieldId, answer.type,
        ["text", "radio"].includes(answer.type) ? answer.value : null,
        answer.type === "number" ? answer.value : null,
        ["multiple", "multiselect"].includes(answer.type) ? answer.value : null]);
      await db.query(`INSERT INTO draft_answers(draft_id,field_id,field_type,text_value,number_value,text_values) VALUES ${values}
        ON CONFLICT(draft_id,field_id,field_type) DO UPDATE SET text_value=EXCLUDED.text_value,number_value=EXCLUDED.number_value,text_values=EXCLUDED.text_values`, params);
    }
    const updated = await db.query<DraftRow>("UPDATE application_drafts SET updated_at=now() WHERE id=$1 RETURNING *", [row.id]);
    return { savedAt: updated.rows[0].updated_at.toISOString() };
  });
}

export async function submitDraft(formId: string, token: string | undefined, sessionCookie?: string) {
  const form = await requireApplication(formId);
  const user = await applicationUser(form, sessionCookie);
  return withDraft(formId, token, user, async (db, row) => {
    if (!row) throw new APIError("draft_not_found", "Start this application before submitting it.", 404);
    if (row.status === "submitted") return info(row);
    requireOpen(form);
    const answers = new Map((await loadAnswers(db, row.id, form)).map(answer => [`${answer.field_type}:${answer.field_id}`, answer]));
    for (const question of form.questions) {
      const answer = answers.get(`${question.type}:${question.id}`);
      if (answer) validateAnswer(question, { fieldId: question.id, type: question.type,
        value: question.type === "number" ? answer.number_value : ["multiple", "multiselect"].includes(question.type) ? answer.text_values : answer.text_value } as DraftAnswer);
    }
    const missing = form.questions.filter(question => {
      if (!question.required) return false;
      const answer = answers.get(`${question.type}:${question.id}`);
      if (!answer) return true;
      return ["text", "radio"].includes(question.type) ? !answer.text_value?.trim() : question.type === "number"
        ? answer.number_value === null : !answer.text_values?.some((value: string) => value.trim());
    });
    if (missing.length) throw new APIError("incomplete_application", "Complete all required fields.", 400);
    const submitted = await db.query<DraftRow>("UPDATE application_drafts SET status='submitted',submitted_at=now(),updated_at=now() WHERE id=$1 RETURNING *", [row.id]);
    return info(submitted.rows[0]);
  });
}

export async function undoSubmission(formId: string, token: string | undefined, sessionCookie?: string) {
  const form = await requireApplication(formId);
  const user = await applicationUser(form, sessionCookie);
  return withDraft(formId, token, user, async (db, row) => {
    if (!row) throw new APIError("draft_not_found", "This application could not be found.", 404);
    requireOpen(form);
    if (!form.resubmit) throw new APIError("resubmit_disabled", "Submission cannot be undone for this application.", 403);
    if (row.status === "in_progress") return info(row);
    const reopened = await db.query<DraftRow>("UPDATE application_drafts SET status='in_progress',submitted_at=NULL,updated_at=now() WHERE id=$1 RETURNING *", [row.id]);
    return info(reopened.rows[0]);
  });
}
