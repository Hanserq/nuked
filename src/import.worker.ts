import { parseHistory, limit } from "./history.ts";
self.onmessage = async ({ data }: MessageEvent<File[]>) => {
  try {
    if (
      !data.length ||
      data.length > 2 ||
      data.some((f) => f.size > limit || !f.name.endsWith(".csv"))
    )
      throw Error("Choose up to two CSV files, each 5 MB or smaller.");
    const rows = (
      await Promise.all(
        data.map(async (f) =>
          parseHistory(
            new TextDecoder("utf8", { fatal: true }).decode(
              await f.arrayBuffer(),
            ),
          ),
        ),
      )
    ).flat();
    if (new Set(rows.map((r) => r.id)).size !== rows.length)
      throw Error("Duplicate entries across files. Choose each file once.");
    self.postMessage({
      rows: rows.sort((a, b) => b.date.localeCompare(a.date)),
    });
  } catch (e) {
    self.postMessage({
      error: e instanceof Error ? e.message : "Check your export format.",
    });
  }
};
