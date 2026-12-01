import "server-only";

type ErrorContext = {
  app: "platform" | "showcase";
  status: number;
  method?: string;
  path?: string;
  errorCode?: string;
  routePath?: string;
  routeType?: string;
};

function errorDetails(error: unknown, seen = new Set<unknown>()): unknown {
  if (typeof error !== "object" || error === null) return { message: String(error) };
  if (seen.has(error)) return { message: "[Circular error cause]" };
  seen.add(error);
  const value = error as Error & { code?: string | number; error?: string; status?: number; digest?: string };
  // Select diagnostic fields rather than dumping provider responses or credentials.
  return {
    name: value.name, message: value.message, stack: value.stack,
    code: value.code, error: value.error, status: value.status, digest: value.digest,
    cause: value.cause === undefined ? undefined : errorDetails(value.cause, seen),
    errors: error instanceof AggregateError ? error.errors.map(item => errorDetails(item, seen)) : undefined,
  };
}

export function logServerError(error: unknown, context: ErrorContext) {
  if (context.status < 500 || context.status > 599) return;
  console.error(JSON.stringify({
    timestamp: new Date().toISOString(), level: "error", event: "server_error",
    ...context,
    path: context.path?.split(/[?#]/, 1)[0],
    error: errorDetails(error),
  }));
}
