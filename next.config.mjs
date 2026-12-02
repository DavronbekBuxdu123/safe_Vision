import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";
export default (phase) => ({
  output: "standalone",
  distDir: phase === PHASE_DEVELOPMENT_SERVER ? ".next-dev" : ".next",
  experimental: { cpus: 2 },
  devIndicators: false,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/models/ppe.onnx",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, s-maxage=86400" }],
      },
      {
        source: "/runtime/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, s-maxage=86400" }],
      },
    ];
  },
});
