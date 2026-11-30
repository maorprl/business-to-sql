import { fileURLToPath } from "node:url";
import { activeSourcePaths } from "./src/knowledge/sources.mjs";

/** @type {import("next").NextConfig} */
const nextConfig = {
  agentRules: false,
  outputFileTracingIncludes: { "/api/*": activeSourcePaths.map((path) => `./${path}`) },
  turbopack: { root: fileURLToPath(new URL(".", import.meta.url)) },
};

export default nextConfig;
