// CIDC tools for the AI. Every call goes through executeTool (policy + approval + audit).
//   cidc-search   : search CIDC registries (read-only)               LOW, auto-allow
//   cidc-scaffold : fetch rendered template files, no disk write     LOW, auto-allow
//   cidc-write    : save a template under CIDC_OUT_ROOT               HIGH, needs human approval
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { executeTool } from "./toolExecutor.mjs";
import { cidcClient, saveFiles } from "./cidc.mjs";

const NAME_RE = /^[a-z][a-z0-9-]{0,40}$/;
export const OUT_ROOT = path.resolve(process.env.CIDC_OUT_ROOT || path.join(os.homedir(), "ai-project", "generated"));

function readToken() {
  if (process.env.CIDC_TOKEN) return process.env.CIDC_TOKEN;
  try {
    const m = fs.readFileSync(path.join(os.homedir(), ".cidc_env"), "utf8").match(/CIDC_TOKEN=([^\s'"]+)/);
    return m ? m[1] : undefined;
  } catch {
    return undefined;
  }
}

const client = () => cidcClient({ token: readToken() });

export function resolveOut(name) {
  if (typeof name !== "string" || !NAME_RE.test(name)) {
    throw Object.assign(new Error("invalid project name"), { status: 400 });
  }
  const dir = path.resolve(OUT_ROOT, name);
  if (!dir.startsWith(OUT_ROOT + path.sep)) {
    throw Object.assign(new Error("output outside allowed folder"), { status: 400 });
  }
  return dir;
}

export async function cidcSearch({ collection, filters = {}, actor = "ai" }) {
  const out = await executeTool({
    toolId: "cidc-search",
    actor,
    input: { resource: collection },
    execute: () => client().search(collection, filters),
  });
  return out.result;
}

export async function cidcScaffold({ templateId, name, actor = "ai" }) {
  const out = await executeTool({
    toolId: "cidc-scaffold",
    actor,
    input: { resource: templateId },
    execute: () => client().scaffold(templateId, name),
  });
  return out.result;
}

// First call returns { status: "REQUIRES_APPROVAL", approvalId }. After a human approves, call again with approvalId.
export async function cidcWrite({ templateId, name, actor = "ai", approvalId = null }) {
  const target = resolveOut(name);
  return executeTool({
    toolId: "cidc-write",
    actor,
    approvalId,
    input: { target, resource: templateId },
    execute: async () => {
      if (fs.existsSync(target) && fs.readdirSync(target).length) {
        throw Object.assign(new Error("output folder is not empty"), { status: 409 });
      }
      const s = await client().scaffold(templateId, name);
      const files = await saveFiles(s.files, target);
      return { target, files, run: s.run, build: s.build, test: s.test };
    },
  });
}

// ---- Runners for /api/tools/:id/execute and the agent. The caller's executeTool applies policy. ----
const FILTER_KEYS = ["query", "category", "language", "domain", "kind", "verification_status"];
const bad = (m) => Object.assign(new Error(m), { status: 400 });

export function cleanSearchInput(input = {}) {
  const collection = input.collection;
  if (typeof collection !== "string" || !/^[a-z-]{1,30}$/.test(collection)) throw bad("input.collection is required");
  const filters = {};
  for (const k of FILTER_KEYS) {
    if (typeof input[k] === "string" && input[k].length <= 100) filters[k] = input[k];
  }
  const limit = Number.parseInt(input.limit, 10);
  filters.limit = Number.isFinite(limit) ? Math.min(Math.max(limit, 1), 50) : 20;
  const offset = Number.parseInt(input.offset, 10);
  if (Number.isFinite(offset) && offset > 0) filters.offset = offset;
  return { collection, filters };
}

export async function searchRaw(input = {}) {
  const { collection, filters } = cleanSearchInput(input);
  return { ok: true, ...(await client().search(collection, filters)) };
}

export async function scaffoldRaw(input = {}) {
  const { templateId, name } = input;
  if (typeof templateId !== "string" || !/^[a-z0-9-]{1,60}$/.test(templateId)) throw bad("input.templateId is required");
  if (typeof name !== "string" || !NAME_RE.test(name)) throw bad("invalid project name");
  return { ok: true, ...(await client().scaffold(templateId, name)) };
}
