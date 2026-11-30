import "server-only";

import { cookies } from "next/headers";
import { cookieSettings } from "./config";
import { getSession } from "./session";

export async function currentSession() {
  const cookieStore = await cookies();
  return getSession(cookieStore.get(cookieSettings().session)?.value);
}
