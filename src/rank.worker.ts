import { rank } from "./rank";
self.onmessage = ({
  data,
}: MessageEvent<{ texts: string[]; query: string }>) => {
  try {
    self.postMessage({ matches: rank(data.texts, data.query) });
  } catch {
    self.postMessage({ error: "Use one to twelve distinct words." });
  }
};
