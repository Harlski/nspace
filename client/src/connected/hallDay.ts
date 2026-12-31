/** "30 Dec", as the browser writes it. The Daily Challenge changes at midnight UTC, wherever somebody is. */
export const dayText = (day: string): string => new Date(`${day}T12:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" });
