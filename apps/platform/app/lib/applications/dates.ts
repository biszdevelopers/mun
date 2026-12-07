const deadlineFormats = new Map<string, Intl.DateTimeFormat>();

export function formatDeadline(seconds: number) {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  let format = deadlineFormats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone, month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
    });
    deadlineFormats.set(timeZone, format);
  }
  return format.format(new Date(seconds * 1000));
}

export function formatTimeDelta(seconds: number, now: number) {
  const difference = seconds * 1000 - now;
  const total = Math.floor(Math.abs(difference) / 1000);
  const parts = [
    [Math.floor(total / 86400), "day", "days"],
    [Math.floor(total / 3600) % 24, "hr", "hrs"],
    [Math.floor(total / 60) % 60, "minute", "minutes"],
    [total % 60, "second", "seconds"],
  ] as const;
  const duration = parts.map(([value, singular, plural]) => `${value} ${value === 1 ? singular : plural}`).join(", ");
  return difference < 0 ? `${duration} ago` : `In ${duration}`;
}
