import { Readable } from "node:stream";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";

// Every IQ-AI request goes through the KI gateway (/gw/iqai). This proxy never talks to
// IQ-AI (:8799) directly and never holds the IQ-AI token: KI adds it on its side.
// KI decides which routes are allowed (default deny), so a 403 from KI is final.
const KI_GW = process.env.KI_GW_IQAI_URL || "http://127.0.0.1:5001/gw/iqai";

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
  "emotion",
  "capabilities",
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
  "x-applied",
];

export function createIqaiProxy({ isOwnUi = () => false } = {}) {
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

    const kt = kiToken();
    if (!kt) {
      res.status(503).json({ error: "ki_not_configured" });
      return;
    }

    const target = `${KI_GW}/${rawPath}${incoming.search}`;

    const headers = new Headers();

    for (const name of REQUEST_HEADERS) {
      const value = req.headers[name];
      if (value !== undefined) headers.set(name, value);
    }

    headers.set("x-ki-token", kt);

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

      if (req.method !== "GET") {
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

      const upstream = await fetch(target, options);

      for (const name of RESPONSE_HEADERS) {
        const value = upstream.headers.get(name);
        if (value !== null) res.set(name, value);
      }

      res.status(upstream.status);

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
          error: "ki_gateway_unavailable",
        });
      } else {
        res.destroy();
      }
    }
  };
}
