import type { Status } from "./history";
export type Change = { when: number; ids: string[]; status: Status | "Clear" };
export function decide(
  previous: Record<string, Status>,
  ids: string[],
  status?: Status,
) {
  const marks = { ...previous };
  const affected = ids.filter(
    (id) =>
      previous[id] !== status &&
      (status === undefined ||
        (!previous[id] && status !== "Reported") ||
        (previous[id] === "Review" &&
          (status === "Reported" || status === "Keep"))),
  );
  for (const id of affected) {
    if (status) marks[id] = status;
    else delete marks[id];
  }
  const event: Change = {
    when: Date.now(),
    ids: affected,
    status: status ?? "Clear",
  };
  return { marks, event };
}
export function record(history: Change[], change: Change) {
  const next = [change, ...history].slice(0, 200);
  let size = 0;
  return next.filter((entry) => (size += entry.ids.length) <= 50000);
}
