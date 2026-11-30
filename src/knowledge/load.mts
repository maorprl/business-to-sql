import { knowledgeVersion } from "./methodology-ids.generated.mts";
import { buildKnowledgeIndex, readActiveSources } from "./indexer.mts";

export function loadKnowledgeIndex(options: { root?: string; commit?: string } = {}) {
  const index = buildKnowledgeIndex(readActiveSources(options.root ?? process.cwd()), options.commit);
  if (index.version !== knowledgeVersion) {
    throw new Error("Knowledge sources have changed. Run npm run knowledge:generate and review the change.");
  }
  return index;
}
