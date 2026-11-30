import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { markdown, references, type MarkdownSpan } from "./markdown.mts";
import { activeSourcePaths, activeSources } from "./sources.mjs";

export type KnowledgeKind = "section" | "decision" | "pattern" | "supplementary" | "family" | "family-rule" | "coordination-rule" | "alternative-rule";
export type KnowledgeEntry = {
  id: string;
  kind: KnowledgeKind;
  source: MarkdownSpan;
  context: MarkdownSpan[];
  dependencies: Set<string>;
  families: Set<string>;
};

export function readActiveSources(root: string) {
  return new Map(activeSourcePaths.map((path) => [path, readFileSync(join(root, path), "utf8")]));
}

const sectionId = /^[1-4]\.\d+$/;
const decisionId = /^D\d{2}$/;
const patternId = /^F\d+-P\d{2}$/;
const familyId = /^F\d+$/;

export function buildKnowledgeIndex(sources: ReadonlyMap<string, string>, commit?: string) {
  if (commit !== undefined && !/^[a-f0-9]{40}$/.test(commit)) throw new Error("Expected a full Git commit SHA");
  const entries = new Map<string, KnowledgeEntry>();
  const documents = new Map<string, MarkdownSpan>();
  const diagnostics: string[] = [];
  const hash = createHash("sha256");

  function document(path: string) {
    const raw = sources.get(path);
    if (raw === undefined) throw new Error(`Missing active knowledge document: ${path}`);
    const doc = markdown(path, raw);
    documents.set(path, doc.span(0, doc.visible.length));
    hash.update(JSON.stringify([path, raw.replace(/\r\n/g, "\n")]));
    return doc;
  }
  function add(id: string, kind: KnowledgeKind, source: MarkdownSpan, dependencies: string[] = [], families: string[] = []) {
    if (entries.has(id)) {
      diagnostics.push(`${source.path}:${source.startLine}: duplicate definition of ${id}`);
      return;
    }
    entries.set(id, { id, kind, source, context: [], dependencies: new Set(dependencies.filter((dep) => dep !== id)), families: new Set(families) });
  }

  document(activeSources.readme);
  const analysis = document(activeSources.analysis);
  analysis.visible.forEach((line, index) => {
    const id = /^### ([1-4]\.\d+)\.\s/.exec(line)?.[1];
    if (id) add(id, "section", analysis.span(index, analysis.endOfHeading(index, 3)));
  });

  const [, , coordination, integration] = activeSources.stages.map(document);
  function guide(doc: ReturnType<typeof markdown>, heading: RegExp) {
    const line = doc.visible.findIndex((text) => heading.test(text));
    if (line < 0) throw new Error(`Missing knowledge guidance heading: ${heading}`);
    const level = /^#+/.exec(doc.visible[line])?.[0].length ?? 2;
    return doc.span(line, doc.endOfHeading(line, level));
  }
  const recognitionGuide = guide(integration, /^## 4\.1 —/);
  const solutionGuides = [
    guide(integration, /^## 4\.2 —/),
    guide(integration, /^## 4\.3 —/),
    guide(coordination, /^### סדר הכרעה כאשר כללים מתחרים/),
    guide(coordination, /^## 3\.4 —/),
  ];
  for (const { columns, source } of integration.table(/^\| ID \| סעיף \|/, [4])) {
    const [id, sections] = columns;
    const owner = columns[columns.length - 1];
    if (!decisionId.test(id) || !familyId.test(owner) || !sections.split(",").every((section) => sectionId.test(section.trim()))) {
      diagnostics.push(`${source.path}:${source.startLine}: malformed decision, analysis IDs or owner`);
      continue;
    }
    add(id, "decision", source, [...references(sections, { sections: true }), ...references(columns.slice(2, -1).join(" "))], [owner]);
  }

  const recognition = integration.table(/^\| ID \| תבנית \| תנאי זיהוי \|/);
  const supplementaryLine = integration.visible.filter((line) => line.startsWith("**מעמד המזהים לאחר ביקורת"));
  if (supplementaryLine.length !== 1) throw new Error("Expected the Stage 4 supplementary decisions declaration");
  const declaration = /הכרעות משלימות:\s*(.*?)\.\s/.exec(supplementaryLine[0]);
  if (!declaration) throw new Error("Unable to read the Stage 4 supplementary decisions declaration");
  const supplementary = new Set(references(declaration[1]).filter((id) => patternId.test(id)));
  if (!supplementary.size) throw new Error("Stage 4 supplementary declaration contains no pattern IDs");
  const recognitionRows = new Map<string, (typeof recognition)[number]>();
  for (const row of recognition) {
    const id = row.columns[0];
    if (!patternId.test(id) || recognitionRows.has(id)) {
      diagnostics.push(`${row.source.path}:${row.source.startLine}: invalid or duplicate recognition ID ${id}`);
    }
    recognitionRows.set(id, row);
  }

  for (const path of activeSources.families) {
    const family = /-(F\d+)\.md$/.exec(path)?.[1];
    if (!family) throw new Error(`Expected family ID in ${path}`);
    const doc = document(path);
    if (!doc.visible[0].startsWith(`# ${family} `)) diagnostics.push(`${path}: family heading disagrees with file identity`);
    add(family, "family", doc.span(0), [], [family]);
    const options = { family, sections: true };
    for (const row of doc.table(/^\| (?:ID|מזהה) \| תבנית \|/)) {
      const [id, label, condition, lineage] = row.columns;
      if (!patternId.test(id) || !id.startsWith(`${family}-`)) {
        diagnostics.push(`${path}:${row.source.startLine}: invalid pattern ID for ${family}: ${id}`);
        continue;
      }
      const overview = recognitionRows.get(id);
      if (!overview) diagnostics.push(`${path}:${row.source.startLine}: ${id} missing from Stage 4 recognition table`);
      else if (overview.columns[1] !== label || overview.columns[2] !== condition) {
        diagnostics.push(`${path}:${row.source.startLine}: ${id} recognition text differs from Stage 4`);
      }
      const familyRefs = references(lineage, options);
      const overviewRefs = references(overview?.columns[3] ?? "", options);
      const sectionsIn = (ids: string[]) => ids.filter((id) => sectionId.test(id)).sort().join(",");
      if (overview && sectionsIn(familyRefs) !== sectionsIn(overviewRefs)) {
        diagnostics.push(`${path}:${row.source.startLine}: ${id} analysis section mapping differs from Stage 4`);
      }
      add(id, supplementary.has(id) ? "supplementary" : "pattern", row.source, [
        ...references(condition, { family }), ...familyRefs, ...overviewRefs,
      ], [family]);
      if (overview) entries.get(id)?.context.push(overview.source);
    }

    const ruleRows = doc.tables(/^\| (?:כלל|ID|Rule) \| IF \|/);
    if (!ruleRows.length) throw new Error(`${path}: missing family rule tables`);
    const subrules = doc.tables(/^\| הפניה \| צורך אנליטי \| בחירה והבחנה \|/);
    const ruleIdsByLine = new Map([...ruleRows, ...subrules].map((row) => [row.source.startLine - 1, row.columns[0]]));
    let pattern: string | undefined;
    doc.visible.forEach((line, index) => {
      if (/^#{1,3} /.test(line)) pattern = /^### (P\d{2})\s/.exec(line)?.[1];
      const rowId = ruleIdsByLine.get(index);
      const tableRule = rowId === undefined ? null : /^(?:(F\d+)-)?(R\d{2}[a-z]?)$/.exec(rowId);
      if (rowId !== undefined && !tableRule) diagnostics.push(`${path}:${index + 1}: invalid family rule ID ${rowId}`);
      const preference = /^\*\*(E\d{2})(?=[:\s])/.exec(line);
      const crossCutting = /^## (D\d{2})(?=\s)/.exec(line);
      const localId = tableRule?.[2] ?? preference?.[1] ?? crossCutting?.[1];
      if (!localId) return;
      if (tableRule?.[1] && tableRule[1] !== family) diagnostics.push(`${path}:${index + 1}: rule is filed under the wrong family`);
      const id = `${family}-${localId}`;
      const span = doc.span(index, crossCutting ? doc.endOfHeading(index, 2) : index + 1);
      const parent = /^R\d{2}[a-z]$/.test(localId) ? `${family}-${localId.slice(0, -1)}` : undefined;
      add(id, "family-rule", span, [
        ...references(span.content, { family }),
        ...(pattern ? [`${family}-${pattern}`] : []),
        ...(crossCutting ? [localId] : []),
        ...(parent ? [parent] : []),
      ], [family]);
      if (pattern) entries.get(`${family}-${pattern}`)?.dependencies.add(id);
      if (parent) entries.get(parent)?.dependencies.add(id);
    });
  }

  for (const id of recognitionRows.keys()) {
    if (!entries.has(id)) diagnostics.push(`Stage 4 recognition ID ${id} has no family definition`);
  }
  for (const id of supplementary) {
    if (!recognitionRows.has(id)) diagnostics.push(`Supplementary ID ${id} has no recognition row`);
  }

  for (const { columns, source } of coordination.table(/^\| מוקד \| בעלות על הכרעה וממשק \|/)) {
    const [id, ownership, rule] = columns;
    if (!/^H\d{2}$/.test(id)) diagnostics.push(`${source.path}:${source.startLine}: invalid coordination ID ${id}`);
    add(id, "coordination-rule", source, references(rule), references(ownership).filter((id) => familyId.test(id)));
  }

  const alternatives = document(activeSources.alternatives);
  solutionGuides.push(guide(alternatives, /^## סדר ההכרעה/));
  for (const { columns, source } of alternatives.table(/^\| ID \| בעיה אנליטית \|/)) {
    const [id] = columns;
    if (!/^A\d{2}$/.test(id)) diagnostics.push(`${source.path}:${source.startLine}: invalid alternative ID ${id}`);
    add(id, "alternative-rule", source, references(columns.slice(2, -1).join(" ")));
  }
  alternatives.visible.forEach((line, index) => {
    const id = /^### (A\d{2})\s*$/.exec(line)?.[1];
    if (!id) return;
    const item = entries.get(id);
    if (!item || item.kind !== "alternative-rule" || item.context.length) {
      diagnostics.push(`${activeSources.alternatives}:${index + 1}: missing or duplicate alternative for detail ${id}`);
      return;
    }
    const detail = alternatives.span(index, alternatives.endOfHeading(index, 3));
    item.context.push(detail);
    for (const related of references(detail.content)) if (related !== id) item.dependencies.add(related);
  });

  const coveredPatterns = new Set<string>();
  for (const { columns, source } of alternatives.table(/^\| תבנית \| מיפוי \|/)) {
    const id = /^F\d+-P\d{2}\b/.exec(columns[0])?.[0] ?? "";
    const item = entries.get(id);
    if (!item || coveredPatterns.has(id)) {
      diagnostics.push(`${source.path}:${source.startLine}: unknown or duplicate alternative coverage ID ${id}`);
      continue;
    }
    coveredPatterns.add(id);
    item.context.push(source);
    for (const related of references(columns[1])) item.dependencies.add(related);
  }
  for (const id of recognitionRows.keys()) {
    if (!coveredPatterns.has(id)) diagnostics.push(`${id} has no alternative coverage row`);
  }
  for (const entry of entries.values()) {
    for (const dependency of [...entry.dependencies, ...entry.families]) {
      if (!entries.has(dependency)) {
        diagnostics.push(`${entry.source.path}:${entry.source.startLine}: ${entry.id} references missing ${dependency}`);
      }
    }
  }
  if (diagnostics.length) throw new Error(`Invalid knowledge sources:\n${diagnostics.join("\n")}`);
  const guidance = {
    analysis: [analysis.span(0, analysis.visible.length)],
    recognition: [recognitionGuide],
    solution: solutionGuides,
  };
  return { entries, documents, guidance, commit, version: `sha256:${hash.digest("hex")}` };
}

export type KnowledgeIndex = ReturnType<typeof buildKnowledgeIndex>;

export function projectMethodologyIds(index: KnowledgeIndex) {
  const entries = [...index.entries.values()];
  const ids = (...kinds: KnowledgeKind[]) => entries.filter(({ kind }) => kinds.includes(kind)).map(({ id }) => id).sort();
  return {
    decisionItemIds: ids("decision"),
    patternIds: ids("pattern", "supplementary"),
    supplementaryIds: ids("supplementary"),
    ruleIds: ids("family-rule", "coordination-rule", "alternative-rule"),
  };
}
