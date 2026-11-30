export type MarkdownSpan = {
  path: string;
  anchor: string;
  startLine: number;
  endLine: number;
  content: string;
};

export function markdown(path: string, raw: string) {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  // Ignore content inside fenced examples when detecting structural markers.
  let fence: string | undefined;
  const visible = lines.map((line) => {
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (marker?.startsWith(fence) && /^ {0,3}[`~]+\s*$/.test(line)) fence = undefined;
      return "";
    }
    if (marker) {
      fence = marker;
      return "";
    }
    return line;
  });
  function span(start: number, end = start + 1): MarkdownSpan {
    const startLine = start + 1;
    const endLine = end;
    return {
      path, startLine, endLine, anchor: startLine === endLine ? `L${startLine}` : `L${startLine}-L${endLine}`,
      content: lines.slice(start, end).join("\n"),
    };
  }
  function endOfHeading(start: number, level: number) {
    const end = visible.findIndex((line, index) => index > start && new RegExp(`^#{1,${level}} `).test(line));
    return end < 0 ? lines.length : end;
  }
  function tableAt(start: number, alternateWidths: readonly number[] = []) {
    if (!/^\|\s*:?-{2,}/.test(visible[start + 1] ?? "")) {
      throw new Error(`${path}:${start + 1}: expected a Markdown table separator`);
    }
    const rows: { columns: string[]; source: MarkdownSpan }[] = [];
    const split = (line: string) => line.trim().slice(1, -1).split(/(?<!\\)\|/).map((column) => column.trim());
    const width = split(visible[start]).length;
    // The Ordered Calculation rule list is separated from its table header by a blank line.
    let firstRow = start + 2;
    while (visible[firstRow]?.trim() === "") firstRow += 1;
    for (let index = firstRow; visible[index]?.trim().startsWith("|"); index += 1) {
      const line = visible[index].trim();
      const columns = split(line);
      if (!line.endsWith("|") || (columns.length !== width && !alternateWidths.includes(columns.length))) throw new Error(`${path}:${index + 1}: malformed table row`);
      rows.push({ columns, source: span(index) });
    }
    if (!rows.length) throw new Error(`${path}:${start + 1}: empty knowledge table`);
    return rows;
  }
  function tables(header: RegExp) {
    const matches = visible.flatMap((line, index) => header.test(line) ? [index] : []);
    return matches.flatMap((start) => tableAt(start));
  }
  function table(header: RegExp, alternateWidths: readonly number[] = []) {
    const matches = visible.flatMap((line, index) => header.test(line) ? [index] : []);
    if (matches.length !== 1) throw new Error(`${path}: expected exactly one Markdown table with header ${header}`);
    return tableAt(matches[0], alternateWidths);
  }
  return { visible, span, endOfHeading, table, tables };
}

export function references(input: string, options: { family?: string; sections?: boolean } = {}) {
  const result = new Set<string>();
  const single = String.raw`(?:F\d+-(?:R\d{2}[a-z]?|[PED]\d{2})|[AHDEPR]\d{2}|F\d+)`;
  const token = new RegExp(String.raw`(?<![\w])(${single})(?:(\s*[/–-]\s*)(${single}|\d{2}))?(?![\w-])`, "g");
  function qualify(value: string, previous = "") {
    if (!/^[PRE]\d{2}$/.test(value)) return value;
    const family = /^F\d+/.exec(previous)?.[0] ?? options.family;
    return family ? `${family}-${value}` : undefined;
  }
  for (const chain of input.matchAll(new RegExp(String.raw`(?<![\w])${single}(?:(?:\s*[/–-]\s*)(?:${single}|\d{2}))*(?![\w-])`, "g"))) {
    let previous = "";
    for (const match of chain[0].matchAll(token)) {
      const first = qualify(match[1], previous);
      if (first) result.add(first);
      previous = first ?? previous;
      if (!match[3]) continue;
      const prefix = first?.replace(/\d{2}$/, "");
      const end = /^\d{2}$/.test(match[3]) && prefix ? prefix + match[3] : qualify(match[3], previous);
      if (!end) continue;
      if (first && prefix && end.replace(/\d{2}$/, "") === prefix && /[–-]/.test(match[2]) &&
          /\d{2}$/.test(first) && /\d{2}$/.test(end)) {
        for (let i = Number(first.slice(-2)) + 1; i < Number(end.slice(-2)); i += 1) {
          result.add(prefix + String(i).padStart(2, "0"));
        }
      }
      result.add(end);
      previous = end;
    }
  }
  if (options.sections) {
    for (const match of input.matchAll(/(?<![\d.])\d+\.\d+(?![\d.])/g)) result.add(match[0]);
  }
  return [...result];
}
