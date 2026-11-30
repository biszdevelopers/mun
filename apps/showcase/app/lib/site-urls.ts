export const platformUrl =
  process.env.NEXT_PUBLIC_PLATFORM_URL ||
  (process.env.NODE_ENV === "development"
    ? "http://localhost:3373"
    : "https://my.biszmun.org");
