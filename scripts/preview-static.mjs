// Expose the pre-rendered shell with hash navigation on a static host.
// Server deployments use the full Next.js application and API.
import { cp, mkdir, writeFile } from "node:fs/promises";
await mkdir("out/_next", { recursive: true });
await cp(".next/server/app/index.html", "out/index.html");
await mkdir("out/dashboard", {recursive:true});
await cp(".next/server/app/dashboard.html", "out/dashboard/index.html");
await cp(".next/static", "out/_next/static", { recursive: true });
await cp("public", "out", { recursive: true });
await cp("app/icon.svg", "out/icon.svg");
await writeFile(
  "out/deployment.json",
  JSON.stringify({ telegramServer: false }),
);
