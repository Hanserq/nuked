import type { Item, Status } from "./history";
export type Outcome =
  "Kept" | "Reported removed" | "Changed" | "Unavailable" | "Skipped";
export type Receipt = {
  when: number;
  lines: { id: string; outcome: Outcome }[];
};
export function shortlist(
  items: Item[],
  marks: Record<string, Status>,
  offset = 0,
) {
  return items
    .filter((row) => marks[row.id] === "Review")
    .slice(offset, offset + 50);
}
export type Comparison =
  | "Unchanged"
  | "Edited"
  | "Absent from file"
  | "Type not supplied"
  | "Different metadata";
export function compare(
  items: Item[],
  marks: Record<string, Status>,
  later: Item[],
) {
  const updated = new Map(later.map((row) => [row.id, row]));
  const kinds = new Set(later.map((row) => row.kind));
  return items
    .filter((r) => marks[r.id])
    .map((row) => {
      const next = updated.get(row.id);
      const result: Comparison = !kinds.has(row.kind)
        ? "Type not supplied"
        : !next
          ? "Absent from file"
          : next.date !== row.date || next.url !== row.url
            ? "Different metadata"
            : next.text !== row.text
              ? "Edited"
              : "Unchanged";
      return { id: row.id, result, mark: marks[row.id] };
    });
}
export function reminder(date: string, uid: string, now = new Date()) {
  if (
    !/^\d{4}-\d\d-\d\d$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date ||
    !/^[-a-f0-9]{36}$/i.test(uid)
  )
    throw Error("Invalid reminder");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Nuked//Private follow-up//EN",
    "BEGIN:VEVENT",
    "UID:" + uid + "@localhost",
    "DTSTAMP:" + now.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z",
    "DTSTART;VALUE=DATE:" + date.replaceAll("-", ""),
    "SUMMARY:Private follow-up",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
export function downloadText(
  text: string,
  filename: string,
  type = "text/plain",
) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type }));
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
