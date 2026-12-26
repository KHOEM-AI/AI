// KI-GATEWAY-WRAP: read-only KHOEM_AI routes go through KI /gw/lang first, then fall back to direct :8790
import { readFileSync as __kiRead } from "node:fs";
const __KI_GW = process.env.KI_GW_LANG_URL ?? "http://127.0.0.1:5001/gw/lang";
const __KI_PATHS = new Set(["/health", "/api/languages", "/api/locales", "/api/coverage"]);
let __kiTok;
function __kiToken() {
  if (__kiTok !== undefined) return __kiTok;
  try {
    const m = __kiRead(`${process.env.HOME}/KI/.env`, "utf8").match(/^KI_API_TOKEN=(.*)$/m);
    __kiTok = m ? m[1].trim().replace(/^["']|["']$/g, "") : "";
  } catch { __kiTok = ""; }
  return __kiTok;
}
async function fetch(url, opts = {}) {
  const u = String(url);
  const base = process.env.KHOEM_API_URL ?? "http://127.0.0.1:8790";
  const sub = u.startsWith(base) ? u.slice(base.length).split("?")[0] : null;
  const isGet = !opts.method || String(opts.method).toUpperCase() === "GET";
  const tok = __kiToken();
  if (sub !== null && isGet && __KI_PATHS.has(sub) && tok) {
    try {
      const r = await globalThis.fetch(__KI_GW + u.slice(base.length), {
        ...opts,
        headers: { ...(opts.headers ?? {}), "x-ki-token": tok },
        signal: opts.signal ?? AbortSignal.timeout(5000)
      });
      if (r.ok) return r;
    } catch { /* fall back to direct */ }
  }
  return globalThis.fetch(url, opts);
}

const KHOEM_API_URL = process.env.KHOEM_API_URL ?? "http://127.0.0.1:8790";

async function request(path, options = {}, timeoutMs = 3000) {
  const response = await fetch(`${KHOEM_API_URL}${path}`, {
    ...options,
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers ?? {}),
    },
  });

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const message = body?.error?.message ?? `KHOEM_AI API error: ${response.status}`;
    throw new Error(message);
  }

  return body?.data;
}

export async function searchKhoemKnowledge(query, { exact = false } = {}) {
  const q = String(query ?? "").trim();
  if (!q || q.length > 200) return null;

  const data = await request(`/api/knowledge?q=${encodeURIComponent(q)}${exact ? "&exact=1" : ""}`);
  if (data?.found === true && typeof data.answer === "string" && data.answer.trim()) {
    return data.answer;
  }
  return null;
}

export async function getKhoemLanguages() {
  return request("/api/languages");
}

export async function getKhoemLocales() {
  return request("/api/locales");
}

export async function getKhoemCoverage() {
  return request("/api/coverage", {}, 20000);
}

export async function khoemTranslate(locale, key, params) {
  return request("/api/translate", {
    method: "POST",
    body: JSON.stringify({ locale, key, ...(params ? { params } : {}) }),
  });
}

export async function khoemApiHealth() {
  return request("/health");
}

export async function searchKhoemKhmer(query) {
  const q = String(query ?? "").trim();
  if (!q || q.length > 200) return null;
  const data = await request(`/api/khmer?q=${encodeURIComponent(q)}&exact=1`);
  return data?.found === true && typeof data.answer === "string" && data.answer.trim() ? data.answer : null;
}

export async function searchKhoemDictionary(query, from, to) {
  const q = String(query ?? "").trim();
  if (!q || q.length > 200) return null;
  return request(`/api/dictionary?q=${encodeURIComponent(q)}&from=${from}&to=${to}`);
}
