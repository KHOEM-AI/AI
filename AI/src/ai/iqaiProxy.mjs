import { Readable } from "node:stream";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";

// KI-GATEWAY-WRAP: some read-only GET routes go through KI /gw/iqai first, then fall back to direct :8799
const KI_GW = process.env.KI_GW_IQAI_URL || "http://127.0.0.1:5001/gw/iqai";
const KI_GET = (raw) =>
  raw === "health" || raw === "media" || raw.startsWith("media/") ||
  raw.startsWith("audio/") || raw.startsWith("videos/") ||
  raw === "jobs" || raw.startsWith("jobs/") || raw === "sounds" || raw.startsWith("sounds/");
let kiTok;
function kiToken() {
  if (kiTok !== undefined) return kiTok;
  try {
    const m = readFileSync(`${homedir()}/KI/.env`, "utf8").match(/^KI_API_TOKEN=(.*)$/m);
    kiTok = m ? m[1].trim().replace(/^["']|["']$/g, "") : "";
  } catch { kiTok = ""; }
  return kiTok;
}

const ALLOWED_ROOTS = new Set([
  "health",
  "media",
  "sounds",
  "audio",
  "images",
  "videos",
  "jobs",
]);

const REQUEST_HEADERS = [
  "content-type",
  "content-length",
  "range",
  "if-range",
  "x-filename",
  "x-category",
  "x-tags",
  "x-source",
  "x-license",
];

const RESPONSE_HEADERS = [
  "content-type",
  "content-length",
  "content-range",
  "accept-ranges",
  "content-disposition",
  "cache-control",
  "etag",
  "last-modified",
];

export function createIqaiProxy({
  baseUrl = process.env.IQAI_BASE_URL || "http://127.0.0.1:8799",
  token = process.env.IQAI_TOKEN || "",
  isOwnUi = () => false,
} = {}) {
  let upstreamBase;

  try {
    upstreamBase = new URL(baseUrl);

    if (
      !["http:", "https:"].includes(upstreamBase.protocol) ||
      upstreamBase.username ||
      upstreamBase.password
    ) {
      throw new Error("Invalid IQAI_BASE_URL");
    }
  } catch {
    throw new Error("IQAI_BASE_URL is invalid");
  }

  return async function iqaiProxy(req, res) {
    if (!isOwnUi(req)) {
      res.status(403).json({ error: "forbidden" });
      return;
    }

    if (!["GET", "POST", "PATCH", "DELETE"].includes(req.method)) {
      res.set("Allow", "GET, POST, PATCH, DELETE");
      res.status(405).end();
      return;
    }

    let incoming;

    try {
      incoming = new URL(req.originalUrl, "http://localhost");
    } catch {
      res.status(400).end();
      return;
    }

    const prefix = "/api/iq-ai/";
    if (!incoming.pathname.startsWith(prefix)) {
      res.status(404).end();
      return;
    }

    const rawPath = incoming.pathname.slice(prefix.length);
    const segments = rawPath.split("/");

    try {
      for (const segment of segments) {
        const decoded = decodeURIComponent(segment);

        if (
          decoded === "." ||
          decoded === ".." ||
          decoded.includes("/") ||
          decoded.includes("\\") ||
          decoded.includes("\0")
        ) {
          res.status(400).end();
          return;
        }
      }
    } catch {
      res.status(400).end();
      return;
    }

    if (!rawPath || !ALLOWED_ROOTS.has(segments[0])) {
      res.status(404).json({ error: "route_not_allowed" });
      return;
    }

    const isHealthCheck = rawPath === "health";

    const viaKiPossible = req.method === "GET" && KI_GET(rawPath) && !!kiToken();

    if (!isHealthCheck && !token && !viaKiPossible) {
      res.status(503).json({ error: "iqai_not_configured" });
      return;
    }

    const target = new URL(
      `/api/v1/${rawPath}${incoming.search}`,
      upstreamBase
    );

    const headers = new Headers();

    for (const name of REQUEST_HEADERS) {
      const value = req.headers[name];
      if (value !== undefined) headers.set(name, value);
    }

    if (!isHealthCheck && token) {
      headers.set("authorization", `Bearer ${token}`);
    }

    const controller = new AbortController();

    req.on("aborted", () => controller.abort());

    res.on("close", () => {
      if (!res.writableEnded) controller.abort();
    });

    try {
      const options = {
        method: req.method,
        headers,
        signal: controller.signal,
      };

      if (!["GET"].includes(req.method)) {
        if (req.body !== undefined) {
          const body = Buffer.from(JSON.stringify(req.body));
          options.body = body;
          headers.set("content-type", "application/json");
          headers.set("content-length", String(body.length));
        } else if (!req.readableEnded) {
          options.body = req;
          options.duplex = "half";
        }
      }

      let upstream = null;
      const kt = kiToken();
      if (req.method === "GET" && kt && KI_GET(rawPath)) {
        try {
          const kh = new Headers();
          for (const name of REQUEST_HEADERS) {
            const v = req.headers[name];
            if (v !== undefined) kh.set(name, v);
          }
          kh.set("x-ki-token", kt);
          const viaKi = await fetch(`${KI_GW}/${rawPath}${incoming.search}`, {
            method: "GET", headers: kh, signal: controller.signal,
          });
          if (viaKi.status < 400) upstream = viaKi;
          else if (viaKi.body) await viaKi.body.cancel().catch(() => {});
        } catch { /* fall back to direct */ }
      }
      if (!upstream) {
        if (!isHealthCheck && !token) {
          res.status(503).json({ error: "iqai_not_configured" });
          return;
        }
        upstream = await fetch(target, options);
      }

      const outgoingHeaders = {};

      for (const name of RESPONSE_HEADERS) {
        const value = upstream.headers.get(name);
        if (value !== null) outgoingHeaders[name] = value;
      }

      res.status(upstream.status);

      for (const [name, value] of Object.entries(outgoingHeaders)) {
        res.set(name, value);
      }

      if (!upstream.body) {
        res.end();
        return;
      }

      Readable.fromWeb(upstream.body)
        .on("error", () => res.destroy())
        .pipe(res);
    } catch (err) {
      if (controller.signal.aborted) return;

      console.error("[IQ-AI Proxy]", err.message);

      if (!res.headersSent) {
        res.status(502).json({
          error: "iqai_upstream_unavailable",
        });
      } else {
        res.destroy();
      }
    }
  };
}
