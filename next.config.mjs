import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";
export default (phase) => ({
  output: "standalone",
  distDir: phase === PHASE_DEVELOPMENT_SERVER ? ".next-dev" : ".next",
  experimental: { cpus: 2 },
  devIndicators: false,
  poweredByHeader: false,
});
