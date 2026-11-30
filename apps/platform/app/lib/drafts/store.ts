import "server-only";

import { APIError } from "@basis/schema/api";
import { database } from "@biszmun/storage";
import { z } from "zod";
import { getApplication } from "../applications/store";
import type { Application } from "../applications/schema";
import { ensureGuest, guestId, renewGuest } from "./guest";
import { saveDraftSchema, type DraftData, type DraftInfo } from "./schema";

type DraftRow = { id: string; form_id: string; status: "in_progress"; started_at: Date; updated_at: Date };
function info(row: DraftRow): DraftInfo {
  return { id: row.id, formId: row.form_id, status: row.status, startedAt: row.started_at.toISOString(), updatedAt: row.updated_at.toISOString() };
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

export async function findDraft(formId: string, token: string | undefined): Promise<DraftInfo | null> {
  const guest = await guestId(token);
  if (!guest) return null;
  const row = (await database().query<DraftRow>("SELECT * FROM application_drafts WHERE guest_id=$1 AND form_id=$2", [guest, formId])).rows[0];
  return row ? info(row) : null;
}

export async function startDraft(formId: string, token: string | undefined) {
  const form = await requireApplication(formId);
  requireOpen(form);
  const db = await database().connect();
  try {
    await db.query("BEGIN");
    const guest = await ensureGuest(token, db);
    requireOpen(form);
    const result = await db.query<DraftRow>(`INSERT INTO application_drafts(guest_id,form_id) VALUES($1,$2)
      ON CONFLICT(guest_id,form_id) DO UPDATE SET status=application_drafts.status RETURNING *`, [guest.id, formId]);
    await db.query("COMMIT");
    return { token: guest.token, draft: info(result.rows[0]) };
  } catch (error) { await db.query("ROLLBACK"); throw error; }
  finally { db.release(); }
}

export async function readDraft(formId: string, token: string | undefined): Promise<DraftData> {
  const form = await requireApplication(formId);
  const guest = await guestId(token);
  if (!guest || !await renewGuest(guest)) throw guestExpired();
  const row = (await database().query<DraftRow>("SELECT * FROM application_drafts WHERE guest_id=$1 AND form_id=$2", [guest, formId])).rows[0];
  if (!row) throw new APIError("draft_not_found", "Start this application before filling it in.", 404);
  const answers = await database().query("SELECT field_id,field_type,text_value,number_value FROM draft_answers WHERE draft_id=$1", [row.id]);
  return {
    draft: info(row), readOnly: !isOpen(form),
    answers: answers.rows.map((answer) => answer.field_type === "text"
      ? { fieldId: answer.field_id, type: "text", value: answer.text_value }
      : { fieldId: answer.field_id, type: "number", value: answer.number_value }),
  };
}

export async function saveDraft(formId: string, token: string | undefined, input: unknown) {
  const { answers } = saveDraftSchema.parse(input);
  const form = await requireApplication(formId);
  requireOpen(form);
  const db = await database().connect();
  try {
    await db.query("BEGIN");
    const guest = await guestId(token, db);
    if (!guest || !await renewGuest(guest, db)) throw guestExpired();
    const row = (await db.query<DraftRow>("SELECT * FROM application_drafts WHERE guest_id=$1 AND form_id=$2 FOR UPDATE", [guest, formId])).rows[0];
    if (!row) throw new APIError("draft_not_found", "Start this application before filling it in.", 404);
    requireOpen(form);
    // Patch by stable ID and type, including fields removed while an editor was
    // open. Never replace the answer set or delete answers absent from a request.
    for (const answer of answers) {
      await db.query(`INSERT INTO draft_answers(draft_id,field_id,field_type,text_value,number_value) VALUES($1,$2,$3,$4,$5)
        ON CONFLICT(draft_id,field_id,field_type) DO UPDATE SET text_value=$4,number_value=$5`,
      [row.id, answer.fieldId, answer.type, answer.type === "text" ? answer.value : null, answer.type === "number" ? answer.value : null]);
    }
    const updated = await db.query<DraftRow>("UPDATE application_drafts SET updated_at=now() WHERE id=$1 RETURNING *", [row.id]);
    await db.query("COMMIT");
    return { savedAt: updated.rows[0].updated_at.toISOString() };
  } catch (error) { await db.query("ROLLBACK"); throw error; }
  finally { db.release(); }
}
