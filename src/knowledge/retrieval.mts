import type { KnowledgeIndex } from "./indexer.mts";
import type { MarkdownSpan } from "./markdown.mts";

export type KnowledgeStage = keyof KnowledgeIndex["guidance"];

export type KnowledgeRequest = {
  stage: KnowledgeStage;
  ids?: readonly string[];
  families?: readonly string[];
  sectionIds?: readonly string[];
};

export function getKnowledgeEntry(index: KnowledgeIndex, id: string) {
  const entry = index.entries.get(id);
  if (!entry) throw new Error(`Unknown methodology ID: ${id}`);
  return entry;
}

export function resolveKnowledgeReference(index: KnowledgeIndex, reference: { id: string; source: Pick<MarkdownSpan, "path" | "anchor"> }) {
  const entry = getKnowledgeEntry(index, reference.id);
  const { path, anchor } = reference.source;
  const match = [entry.source, ...entry.context].find((span) => span.path === path && span.anchor === anchor);
  if (match) return match;
  // DEV-02 also accepts an ID as the logical anchor in its primary source.
  if (path === entry.source.path && anchor === entry.id) return entry.source;
  throw new Error(`Invalid source reference for ${entry.id}: ${path}#${anchor}`);
}

export function resolveKnowledgeDependencies(index: KnowledgeIndex, ids: readonly string[]) {
  const visited = new Set<string>();
  const pending = [...ids];
  for (let offset = 0; offset < pending.length; offset += 1) {
    const id = pending[offset];
    if (visited.has(id)) continue;
    visited.add(id);
    pending.push(...getKnowledgeEntry(index, id).dependencies);
  }
  return [...visited].map((id) => getKnowledgeEntry(index, id));
}

export function retrieveKnowledge(index: KnowledgeIndex, request: KnowledgeRequest) {
  const roots = new Set(request.ids ?? []);
  const families = new Set(request.families ?? []);
  const sections = new Set(request.sectionIds ?? []);
  const guidance = index.guidance[request.stage];
  if (!guidance) throw new Error(`Unknown knowledge stage: ${request.stage}`);

  for (const family of families) {
    if (getKnowledgeEntry(index, family).kind !== "family") throw new Error(`Expected methodology family: ${family}`);
  }
  for (const section of sections) {
    if (getKnowledgeEntry(index, section).kind !== "section") throw new Error(`Expected analysis section: ${section}`);
    roots.add(section);
  }

  const allEntries = [...index.entries.values()];
  if (request.stage === "analysis") {
    for (const item of allEntries) if (item.kind === "section") roots.add(item.id);
  }

  const isCandidate = (kind: string) => kind === "pattern" || kind === "supplementary" || kind === "decision";
  if (request.stage !== "analysis") {
    const unscoped = roots.size === 0 && families.size === 0;
    for (const item of allEntries) {
      if (!isCandidate(item.kind)) continue;
      if (unscoped || [...item.dependencies].some((id) => sections.has(id)) ||
          [...item.families].some((id) => families.has(id))) {
        roots.add(item.id);
      }
    }
  }

  if (request.stage === "solution") {
    for (const id of roots) {
      for (const family of getKnowledgeEntry(index, id).families) families.add(family);
    }
  }
  if (families.size && request.stage !== "recognition") {
    for (const item of allEntries) {
      if ([...item.families].some((family) => families.has(family)) &&
          (request.stage === "solution" ? item.kind.endsWith("-rule") || item.kind === "family" : true)) {
        roots.add(item.id);
      }
    }
  }

  // Treat references to analytical items as context, so backlinks from rules do not
  // turn related patterns into new solution candidates.
  const included = new Set(roots);
  if (request.stage === "solution") {
    const pending = [...roots];
    const expanded = new Set<string>();
    for (let offset = 0; offset < pending.length; offset += 1) {
      const id = pending[offset];
      if (expanded.has(id)) continue;
      expanded.add(id);
      for (const dependency of getKnowledgeEntry(index, id).dependencies) {
        const item = getKnowledgeEntry(index, dependency);
        included.add(dependency);
        if (item.kind.endsWith("-rule")) pending.push(dependency);
      }
    }
  }
  const entries = [...included].map((id) => getKnowledgeEntry(index, id));
  return { version: index.version, commit: index.commit, guidance, entries };
}
