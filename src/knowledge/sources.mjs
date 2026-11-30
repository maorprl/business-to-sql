const root = "docs/sql-decision-framework";

export const activeSources = {
  readme: `${root}/README.md`,
  analysis: `${root}/problem-analysis-v1.4.md`,
  stages: Array.from({ length: 4 }, (_, index) => `${root}/stages/sql-decision-framework-stage-${index + 1}.md`),
  families: Array.from({ length: 6 }, (_, index) => `${root}/families/sql-decision-framework-F${index + 1}.md`),
  alternatives: `${root}/rules/sql-alternative-selection-rules.md`,
};

export const activeSourcePaths = [
  activeSources.readme, activeSources.analysis, ...activeSources.stages, ...activeSources.families, activeSources.alternatives,
];
