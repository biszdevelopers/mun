import "server-only";

import type { FormDefinition } from "./schema";
import { getSession } from "../auth/session";

export async function canFillApplication(form: FormDefinition, sessionCookie: string | undefined) {
  return form.eligibility !== "member" || Boolean(await getSession(sessionCookie));
}
