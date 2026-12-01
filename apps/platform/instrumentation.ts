import type { Instrumentation } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { logServerError } from "@biszmun/storage/logging";

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) return;
  try {
    const { preloadApplications } = await import("./app/lib/applications/store");
    await preloadApplications();
  } catch (error) {
    logServerError(error, { app: "platform", status: 503, errorCode: "forms_startup_failed" });
    throw error;
  }
}

export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  logServerError(error, {
    app: "platform", status: 500, method: request.method, path: request.path, ...context,
  });
};
