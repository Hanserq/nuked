export type Match = {
  index: number;
  start: number;
  end: number;
  context: boolean;
  hits: number;
};
const pattern = /[\p{L}\p{M}\p{N}]+/gu;
const normalize = (word: string) => word.normalize("NFC").toLowerCase();
export function rank(texts: string[], query: string) {
  const terms = new Set((query.match(pattern) ?? []).map(normalize));
  if (!terms.size || terms.size > 12)
    throw Error("Enter between one and twelve distinct words.");
  const docs = new Map<string, number>();
  const matches = [];
  for (const [index, text] of texts.entries()) {
    const hits = new Set<string>();
    let start = -1,
      end = 0;
    for (const match of text.matchAll(pattern)) {
      const term = normalize(match[0]);
      if (!terms.has(term) || hits.has(term)) continue;
      if (start === -1) {
        start = match.index;
        end = start + match[0].length;
      }
      hits.add(term);
      docs.set(term, (docs.get(term) ?? 0) + 1);
    }
    if (!hits.size) continue;
    const context =
      /(?:^|\n)\s*>|["“”]|\b(?:quote|sarcasm|kidding|condemn|disagree|don't|not|nahi|nahin|contra)\b|\/s\b/i.test(
        text,
      );
    matches.push({ index, start, end, context, hits });
  }
  return matches
    .map(({ hits, ...m }) => ({
      ...m,
      hits: hits.size,
      weight: [...hits].reduce(
        (sum, term) =>
          sum + Math.log((texts.length + 1) / (docs.get(term)! + 1)),
        0,
      ),
    }))
    .sort((a, b) => b.hits - a.hits || b.weight - a.weight || a.index - b.index)
    .map(({ index, start, end, context, hits }) => ({
      index,
      start,
      end,
      context,
      hits,
    }));
}
export function validMatch(m: Match, texts: string[]) {
  const text = texts[m?.index];
  return (
    typeof text === "string" &&
    Number.isInteger(m.index) &&
    Number.isInteger(m.start) &&
    Number.isInteger(m.end) &&
    m.start >= 0 &&
    m.start < m.end &&
    m.end <= text.length &&
    typeof m.context === "boolean" &&
    Number.isInteger(m.hits) &&
    m.hits > 0 &&
    m.hits <= 12
  );
}
