import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import os from "node:os";

// Read gateway secret server-side only.
function gatewayToken(): string {
  if (process.env.GATEWAY_TOKEN) return process.env.GATEWAY_TOKEN;

  try {
    const f = os.homedir() + "/KSV/gateway/.env";
    const m = fs.readFileSync(f, "utf8").match(
      /^\s*(?:export\s+)?GATEWAY_TOKEN\s*=\s*(.*)$/m
    );

    return m ? m[1].trim().replace(/^['"]|['"]$/g, "") : "";
  } catch {
    return "";
  }
}

// KI token for the /ki proxy. Read on the server (dev server), never sent to the browser.
function kiToken(): string {
  if (process.env.KI_API_TOKEN) return process.env.KI_API_TOKEN;
  try {
    const f = os.homedir() + "/KI/.env";
    const m = fs.readFileSync(f, "utf8").match(/^\s*(?:export\s+)?KI_API_TOKEN\s*=\s*(.*)$/m);
    return m ? m[1].trim().replace(/^['"]|['"]$/g, "") : "";
  } catch {
    return "";
  }
}

// Tokens are added only to a request that comes from this page itself (same origin).
// A request from another web page gets no token, so the service answers 401.
const OWN_ORIGINS = ["http://localhost:5175", "http://127.0.0.1:5175"];
const ownOrigin = (req: any) => {
  const site = req.headers["sec-fetch-site"]; // browsers always send it; curl on this phone does not
  const origin = req.headers.origin;
  return (site === undefined || site === "same-origin" || site === "none") &&
    (origin === undefined || OWN_ORIGINS.includes(String(origin)));
};
const goodHeader = (v: string) => v.split("").every((c) => c.charCodeAt(0) > 32 && c.charCodeAt(0) < 127);
const warnedTok = new Set<string>();
const withToken = (name: string, value: () => string) => (px: any) =>
  px.on("proxyReq", (pr: any, req: any) => {
    try {
      const v = value();
      if (v && !goodHeader(v)) {
        if (!warnedTok.has(name)) { warnedTok.add(name); console.warn("[proxy] " + name + ": token has invalid characters, header skipped"); }
        return;
      }
      if (v && ownOrigin(req)) pr.setHeader(name, v);
    } catch { /* a bad token must never crash the dev server */ }
  });

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5175,
    strictPort: true,
    proxy: {
      "/l10n": {
        target: "http://127.0.0.1:8790",
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/l10n/, ""),
      },

      // IQ-AI media service
      "/iqai": {
        target: "http://127.0.0.1:5001",
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/iqai/, "/gw/iqai"),
        configure: withToken("x-ki-token", kiToken),
      },

      // Central Intelligence Data Core
      "/cidc": {
        target: "http://127.0.0.1:5190",
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/cidc/, ""),
      },

      // KSV Gateway
      "/ksv-api": {
        target: "http://127.0.0.1:4000",
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/ksv-api/, "/api/ksv"),
        configure: withToken("x-gateway-token", gatewayToken),
      },

      // KI central API (own service, port 5001); the token is added here
      "^/ki/": {
        target: "http://127.0.0.1:5001",
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/ki/, ""),
        configure: withToken("x-ki-token", kiToken),
      },

      // AI Backend
      "/api": {
        target: "http://127.0.0.1:8787",
        changeOrigin: true,
      },
    },
  },
});
