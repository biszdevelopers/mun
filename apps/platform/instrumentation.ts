import type { Instrumentation } from "next";
import { logServerError } from "@biszmun/storage/logging";

export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  logServerError(error, {
    app: "platform", status: 500, method: request.method, path: request.path, ...context,
  });
};
