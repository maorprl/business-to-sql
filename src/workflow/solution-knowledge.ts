import { getKnowledgeEntry } from "../knowledge/retrieval.mts";
import type { KnowledgeIndex } from "../knowledge/indexer.mts";

// Section references describe lineage. They must not introduce other candidates.
export function retrieveSolutionKnowledge(index: KnowledgeIndex, patternIds: readonly string[], decisionIds: readonly string[], sectionIds: readonly string[]) {
  const { version, commit } = index;
  const activeSections = new Set(sectionIds);
  const selected = [...new Set([...patternIds, ...decisionIds])].map((id) => getKnowledgeEntry(index, id));
  const families = new Set(selected.flatMap((entry) => [...entry.families]));
  const entries = new Map(selected.map((entry) => [entry.id, entry]));
  const pending = [...selected];

  function include(id: string, expand = false) {
    if (entries.has(id)) return;
    const entry = getKnowledgeEntry(index, id);
    if (entry.kind === "section" && !activeSections.has(id)) return;
    entries.set(id, entry);
    if (expand && (entry.kind === "family-rule" || entry.kind === "alternative-rule")) pending.push(entry);
  }

  for (const family of families) include(family);
  for (const item of index.entries.values()) {
    const hasSelectedOwner = [...item.families].some((family) => families.has(family));
    // Include coordination criteria associated with a selected owner.
    // An explicit dependency is retained independently of owner count.
    if (item.kind === "coordination-rule" && hasSelectedOwner) include(item.id);
    // Family decision sections point back to their corresponding registered decision.
    if (item.kind === "family-rule" && decisionIds.some((id) => item.dependencies.has(id))) include(item.id, true);
  }

  for (const item of pending) {
    for (const id of item.dependencies) include(id, true);
  }
  // A coordination rule can name several competing pathways. Include explicit
  // supporting rules of selected owners without reopening other pattern families.
  for (const item of [...entries.values()]) {
    if (item.kind !== "coordination-rule") continue;
    for (const id of item.dependencies) {
      const dependency = getKnowledgeEntry(index, id);
      if (dependency.kind.endsWith("-rule") && [...dependency.families].some((family) => families.has(family))) include(id);
    }
  }
  return { version, commit, guidance: index.guidance.solution, entries: [...entries.values()] };
}
