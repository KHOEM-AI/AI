// Chat replies from the khoem-now data store (data/chat/*.json). Read-only.
import { readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const ROOT = path.resolve(
  process.env.CHAT_DATA_DIR || process.env.COLORLIGHT_DIR || path.join(os.homedir(), "khoem-now"),
);
const PRO_RATE = 0.5;
let cache = null;
let cacheAt = 0;

async function readJson(rel) {
  const full = path.resolve(ROOT, rel);
  if (!full.startsWith(ROOT + path.sep)) throw new Error("path is outside the data folder");
  return JSON.parse(await readFile(full, "utf8"));
}

async function loadRules() {
  if (cache && Date.now() - cacheAt < 30000) return cache;
  const idx = await readJson("data/index.json");
  const sets = (Array.isArray(idx.datasets) ? idx.datasets : []).filter(
    (d) => typeof d.path === "string" && d.path.startsWith("data/chat/"),
  );
  const rules = [];
  for (const d of sets) {
    const data = await readJson(d.path);
    if (Array.isArray(data.items)) rules.push(...data.items);
  }
  cache = rules;
  cacheAt = Date.now();
  return rules;
}

const norm = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[\s?!។៕.,]/g, "")
    .replaceAll("ប្រូ", "")
    .replace(/ដ/g, "ត");

const isAscii = (s) => /^[\x00-\x7f]*$/.test(s);

// Substring matches are only trusted for short, non-negated sentences.
// Longer or negated sentences fall through to KHOEM_AI.
const NEGATION = ["មិន", "អត់", "កុំ", "គ្មាន"];
const MAX_EXTRA = 8;

function matches(q, key) {
  if (key.startsWith("=")) return q === norm(key.slice(1));
  const nk = norm(key);
  if (isAscii(nk)) return q === nk;
  if (!q.includes(nk)) return false;
  const rest = q.replace(nk, "");
  if (rest.length > MAX_EXTRA) return false;
  return !NEGATION.some((w) => rest.includes(w));
}

const fill = (s) => s.replace(/\{pro\}/g, () => (Math.random() < PRO_RATE ? "ប្រូ" : ""));

// ===== Comparison & how-it-works extraction =====
// Patterns operate on normalized text (spaces/punct removed, ដ→ត, ប្រូ removed).
const CMP_PATTERNS = [
  /^(?:តើ)?(.+?)ខុសពី(.+?)(?:តូចម្តេច|យ៉ាងម៉េច|តែរ|ណា|ទេ)?$/,
  /^(?:តើ)?(.+?)និង(.+?)ខុសគ្នា(?:យ៉ាងណា|តូចម្តេច|យ៉ាងម៉េច)?$/,
  /^(?:តើ)?(.+?)និង(.+?)(?:មានតួនាទីអ្វី|មានតួនាទីអ្វីខ្លះ|ជាអ្វី|ធ្វើអ្វី)$/,
  /^(?:តើ)?(.+?)vs(.+?)$/i,
  /^how(?:is|are)?(.+?)differentfrom(.+?)$/i,
  /^(?:the)?differencebetween(.+?)and(.+?)$/i,
  /^compare(.+?)and(.+?)$/i,
  /^compare(.+?)vs(.+?)$/i,
];
const HOW_KM = /^(?:តើ)?(.+?)(?:តំណើរការ|ធ្វើការ)(?:យ៉ាង)?(?:តូចម្តេច|ម៉េច|ណា)$/;
const HOW_EN = /^how(?:does|do)?(.+?)work(?:s)?$/i;

// ===== Short topic matching =====
// The forward rule above needs the question to contain a whole key. People often type only a
// part of a key ("មាត់ទន្លេ" for "សួនមាត់ទន្លេភ្នំពេញ") or wrap it as a question ("តើមាន...ទេ").
// This second pass strips the question wrapper and accepts a query that sits inside a key.
// It runs only after every normal rule failed, needs a fragment of at least MIN_FRAG characters,
// ignores negated or ASCII input and picks the closest (shortest) key, so it cannot hijack a
// sentence that the normal rules or KHOEM_AI would answer better.
const MIN_FRAG = 6;
const Q_START = /^(?:តើ|សូម|ជួយប្រាប់|ប្រាប់)+/;
const Q_END = /(?:ដែរទេ|ដែរអត់|ទេ|អត់|ដែរ|ទៅ|ណា)+$/;
const Q_MID = /^(?:មាន|ឃើញ|ស្គាល់)/;
const len = (s) => [...s].length;

export function topicCore(q) {
  return q.replace(Q_START, "").replace(Q_END, "").replace(Q_MID, "");
}

// "នៅ" (in/at) is a locative filler: "សួនច្បារនៅភ្នំពេញ" means the key "សួនច្បារភ្នំពេញ".
const dropLocative = (c) => c.replace(/នៅ/g, "");

function findByFragment(q, rules) {
  const core = topicCore(q);
  if (NEGATION.some((w) => core.includes(w))) return null;
  return fragmentHit(core, rules) || (core.includes("នៅ") ? fragmentHit(dropLocative(core), rules) : null);
}

function fragmentHit(c, rules) {
  if (len(c) < MIN_FRAG || isAscii(c)) return null;
  let best = null;
  let gap = Infinity;
  for (const r of rules) {
    if (!Array.isArray(r.keys)) continue;
    for (const k of r.keys) {
      if (typeof k !== "string" || k.startsWith("=")) continue;
      const nk = norm(k);
      if (isAscii(nk) || !nk.includes(c)) continue;
      const g = len(nk) - len(c);
      if (g < gap) { gap = g; best = r; }
    }
  }
  return best;
}

function extractComparison(input) {
  const q = norm(input);
  for (const re of CMP_PATTERNS) {
    const m = q.match(re);
    if (m && m[1] && m[2]) {
      const a = m[1].trim(), b = m[2].trim();
      if (a && b && a !== b) return [a, b].sort();
    }
  }
  return null;
}

function extractHow(input) {
  const q = norm(input);
  const m = q.match(HOW_KM) || q.match(HOW_EN);
  return m && m[1] ? m[1].trim() : null;
}

function answerFrom(hit, lang) {
  if (!hit) return null;
  const list = lang === "km" ? hit.km : hit.en;
  if (!Array.isArray(list) || list.length === 0) return null;
  const text = list[Math.floor(Math.random() * list.length)];
  return lang === "km" ? fill(text) : text.replaceAll("{pro}", "");
}

export async function findChatReply(input) {
  const q = norm(input);
  if (!q) return null;
  const lang = /[\u1780-\u17FF]/.test(String(input)) ? "km" : "en";
  const rules = await loadRules();

  // 1. Comparison (e.g. "តើ Docker ខុសពី Kubernetes ដូចម្តេច?")
  const cmpTerms = extractComparison(input);
  if (cmpTerms) {
    const key = "=cmp:" + cmpTerms.join("|");
    const hit = rules.find((r) => Array.isArray(r.keys) && r.keys.includes(key));
    const ans = answerFrom(hit, lang);
    if (ans) return ans;
  }

  // 2. How-it-works (e.g. "Blockchain ដំណើរការយ៉ាងម៉េច?")
  const howTerm = extractHow(input);
  if (howTerm) {
    const key = "=how:" + howTerm;
    const hit = rules.find((r) => Array.isArray(r.keys) && r.keys.includes(key));
    const ans = answerFrom(hit, lang);
    if (ans) return ans;
  }

  // 3. Regular key matching
  const hit = rules.find((r) => Array.isArray(r.keys) && r.keys.some((k) => matches(q, k)));
  if (hit) return answerFrom(hit, lang);

  // 4. Part of a key, or a key wrapped as a question
  return answerFrom(findByFragment(q, rules), lang);
}
