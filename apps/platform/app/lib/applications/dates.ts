const deadlineFormat = new Intl.DateTimeFormat("en-US", {
  month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
  timeZone: "UTC", timeZoneName: "short",
});

export function formatDeadline(seconds: number) {
  return deadlineFormat.format(new Date(seconds * 1000));
}
