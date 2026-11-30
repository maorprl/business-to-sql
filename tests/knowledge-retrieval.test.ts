import { describe, expect, it } from "vitest";
import { buildKnowledgeIndex, projectMethodologyIds, readActiveSources } from "../src/knowledge/indexer.mts";
import { loadKnowledgeIndex } from "../src/knowledge/load.mts";
import { knowledgeVersion } from "../src/knowledge/methodology-ids.generated.mts";
import { getKnowledgeEntry, resolveKnowledgeDependencies, resolveKnowledgeReference, retrieveKnowledge } from "../src/knowledge/retrieval.mts";
import { activeSources } from "../src/knowledge/sources.mjs";
import { AnalysisSectionIdSchema } from "../src/schemas";
import { decisionItemId, patternId, ruleId, supplementaryPatternIds } from "../src/schemas/methodology";

const sources = readActiveSources(process.cwd());
const index = buildKnowledgeIndex(sources);

function change(path: string, update: (source: string) => string) {
  const source = sources.get(path);
  if (source === undefined) throw new Error(`Test fixture not found: ${path}`);
  const modified = update(source);
  if (modified === source) throw new Error(`Test fixture was not modified: ${path}`);
  return new Map(sources).set(path, modified);
}

function ids(entries: ReturnType<typeof retrieveKnowledge>["entries"]) {
  return entries.map((entry) => entry.id);
}

describe("authoritative methodology index", () => {
  it("covers the active sections, decisions, families, 35 patterns and 159 rules", () => {
    const byKind = (kind: string) => [...index.entries.values()].filter((entry) => entry.kind === kind);
    expect(ids(byKind("section"))).toEqual(AnalysisSectionIdSchema.options);
    expect(byKind("decision")).toHaveLength(25);
    expect(byKind("family")).toHaveLength(6);
    expect(byKind("pattern")).toHaveLength(31);
    expect(ids(byKind("supplementary"))).toEqual(["F1-P01", "F2-P05", "F3-P03", "F5-P01"]);
    expect(byKind("family-rule")).toHaveLength(122);
    expect(byKind("coordination-rule")).toHaveLength(11);
    expect(ids(resolveKnowledgeDependencies(index, ["F4-R01f"]))).toEqual(expect.arrayContaining(["F4-R01", "F3-R01a"]));
    expect(byKind("alternative-rule")).toHaveLength(26);
    expect(index.documents.size).toBe(13);
  });

  it("reuses generated IDs in the DEV-02 schemas and rejects IDs outside the active corpus", () => {
    const generated = projectMethodologyIds(index);
    expect(decisionItemId.options).toEqual(generated.decisionItemIds);
    expect(patternId.options).toEqual(generated.patternIds);
    expect(ruleId.options).toEqual(generated.ruleIds);
    expect([...supplementaryPatternIds]).toEqual(generated.supplementaryIds);
    expect(patternId.safeParse("F3-P99").success).toBe(false);
    expect(ruleId.safeParse("H99").success).toBe(false);
    expect(() => getKnowledgeEntry(index, "H99")).toThrow(/Unknown methodology ID: H99/);
    expect(() => retrieveKnowledge(index, { stage: "solution", families: ["D04"] })).toThrow(/Expected methodology family/);
  });

  it("preserves all excerpts and links to their exact source lines", () => {
    for (const entry of index.entries.values()) {
      for (const span of [entry.source, ...entry.context]) {
        const lines = sources.get(span.path)?.replace(/\r\n/g, "\n").split("\n");
        expect(span.content).toBe(lines?.slice(span.startLine - 1, span.endLine).join("\n"));
        expect(resolveKnowledgeReference(index, { id: entry.id, source: span })).toBe(span);
      }
    }
    const rule = getKnowledgeEntry(index, "H03");
    expect(resolveKnowledgeReference(index, { id: rule.id, source: { path: rule.source.path, anchor: rule.id } })).toBe(rule.source);
    expect(() => resolveKnowledgeReference(index, { id: rule.id, source: { path: rule.source.path, anchor: "L1" } })).toThrow(/Invalid source reference/);
  });

  it("distinguishes current definitions from historical material and ignores fenced lookalikes", () => {
    const historical = "docs/sql-decision-framework/problem-analysis-v1.3.md";
    const withHistory = new Map(sources).set(historical, "### 1.99. A historical heading");
    const ignored = buildKnowledgeIndex(withHistory);
    expect(ignored.version).toBe(index.version);
    expect(ignored.documents.has(historical)).toBe(false);
    expect(ignored.entries.has("1.99")).toBe(false);

    const fenced = change(activeSources.analysis, (body) => body + "\n\n```sql\n### 1.99. Example only\n```\n");
    expect(buildKnowledgeIndex(fenced).entries.has("1.99")).toBe(false);
  });

  it("detects content drift independently of line endings and preserves commit metadata", () => {
    expect(loadKnowledgeIndex().version).toBe(knowledgeVersion);
    const edited = change(activeSources.analysis, (body) => body + "\nNew context for a test.\n");
    expect(buildKnowledgeIndex(edited).version).not.toBe(knowledgeVersion);
    const crlf = new Map([...sources].map(([path, body]) => [path, body.replace(/\r?\n/g, "\r\n")]));
    expect(buildKnowledgeIndex(crlf).version).toBe(knowledgeVersion);
    expect(loadKnowledgeIndex({ commit: "a".repeat(40) }).commit).toBe("a".repeat(40));
    expect(() => loadKnowledgeIndex({ commit: "main" })).toThrow(/full Git commit SHA/);
  });

  it("indexes a new experimental rule and regenerates its ID projection without editing code", () => {
    const updated = change(activeSources.families[5], (body) => body.replace(/(\| F6-R18 \|[^\r\n]+)/, "$1\n| F6-R19 | Experimental condition | Experimental rule |"));
    const experimental = buildKnowledgeIndex(updated);
    expect(getKnowledgeEntry(experimental, "F6-R19").source.content).toContain("Experimental rule");
    expect(experimental.version).not.toBe(index.version);
    expect(projectMethodologyIds(experimental).ruleIds).toContain("F6-R19");
    expect(projectMethodologyIds(index).ruleIds).not.toContain("F6-R19");
    expect(ids(retrieveKnowledge(experimental, { stage: "solution", families: ["F6"] }).entries)).toContain("F6-R19");
  });

  it("reports missing references and missing source files", () => {
    const invalid = change(activeSources.alternatives, (body) => body.replace("A01, A14, A19", "A01, A14, A99"));
    expect(() => buildKnowledgeIndex(invalid)).toThrow(/F1-P02 references missing A99/);
    const missing = new Map(sources);
    missing.delete(activeSources.analysis);
    expect(() => buildKnowledgeIndex(missing)).toThrow(/Missing active knowledge document/);
  });

  it("reports duplicate definitions, malformed rule rows and inconsistent recognition", () => {
    const malformed = change(activeSources.families[5], (body) => body.replace("| F6-R18 |", "| F6-R18 | extra |"));
    expect(() => buildKnowledgeIndex(malformed)).toThrow(/malformed table row/);
    const dup = change(activeSources.families[5], (body) => body.replace("| F6-R18 |", "| F6-R17 |"));
    expect(() => buildKnowledgeIndex(dup)).toThrow(/duplicate definition of F6-R17/);
    const conflict = change(activeSources.stages[3], (body) =>
      body.replace(/(\| F3-P07 \|[^|]+\|)[^|]+/, "$1 edited recognition condition "));
    expect(() => buildKnowledgeIndex(conflict)).toThrow(/F3-P07 recognition text differs/);
    const lineage = change(activeSources.stages[3], (body) =>
      body.replace(/(\| F3-P07 \|[^\r\n]+)1\.3, 3\.2/, (_, prefix: string) => `${prefix}1.3, 3.3`));
    expect(() => buildKnowledgeIndex(lineage)).toThrow(/F3-P07 analysis section mapping differs/);
  });
});

describe("structured retrieval", () => {
  it("provides full analysis guidance and the active recognition catalog", () => {
    const analysis = retrieveKnowledge(index, { stage: "analysis" });
    const recognition = retrieveKnowledge(index, { stage: "recognition" });
    expect(analysis.guidance[0].content).toBe(sources.get(activeSources.analysis)?.replace(/\r\n/g, "\n"));
    expect(analysis.entries).toHaveLength(17);
    expect(recognition.entries.filter((entry) => entry.kind === "pattern" || entry.kind === "supplementary")).toHaveLength(35);
    expect(recognition.guidance[0].content).toContain("F3-P07");
    expect(ids(retrieveKnowledge(index, { stage: "recognition", families: ["F6"] }).entries)).toContain("F6-P03");
  });

  it("expands dependencies with shorthand ranges, even when references are cyclic", () => {
    expect(ids(resolveKnowledgeDependencies(index, ["F2-R16"]))).toEqual(expect.arrayContaining(["F1-P05", "F1-P06", "F2-P05"]));
    const related = ids(resolveKnowledgeDependencies(index, ["F1-P04"]));
    expect(related).toEqual(expect.arrayContaining(["A03", "A04", "A05", "A06", "H02"]));
    expect(new Set(related).size).toBe(related.length);
  });

  it("retrieves coordination and family rules from findings independently of model patterns", () => {
    const results = retrieveKnowledge(index, { stage: "solution", sectionIds: ["2.3"] });
    expect(ids(results.entries)).toEqual(expect.arrayContaining(["D08", "D09", "F1-P02", "H03", "F1-R02", "A19"]));
    expect(results.guidance.some((span) => span.content.includes("תנאי עצירה"))).toBe(true);

    const ordering = ids(retrieveKnowledge(index, { stage: "solution", ids: ["F3-P07"] }).entries);
    expect(ordering).toEqual(expect.arrayContaining(["F3-R28", "H05", "A18"]));
    expect(ordering.length).toBeLessThan(index.entries.size);
  });
});
