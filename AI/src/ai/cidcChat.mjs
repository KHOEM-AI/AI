// Chat commands for CIDC: /cidc search | new | approve | reject
// Writing files always goes through the approval gate (cidc-write is HIGH risk).
import path from "node:path";
import "./toolRegistry.bootstrap.mjs";
import { cidcSearch, cidcScaffold, cidcWrite, cleanSearchInput, resolveOut } from "./cidcTools.mjs";
import { APPROVAL, getApproval, approveRequest, rejectRequest } from "./approvals.mjs";

// In chat the requester is khoem-ai and the human decider is "user" (self-approval is forbidden).
const REQUESTER = "khoem-ai";
const DECIDER = "user";
const COLLECTIONS = ["languages", "file-formats", "templates", "frameworks", "databases", "protocols", "tools", "platforms"];

const USAGE = [
  "📦 CIDC — ទិន្នន័យ និងកូដគំរូ",
  "/cidc search <collection> [ពាក្យ]   ឧ. /cidc search templates web",
  "/cidc new <template_id> <name>      បង្កើតគម្រោងពីកូដគំរូ (ត្រូវការអនុម័ត)",
  "/cidc approve <id>   អនុម័ត + សរសេរឯកសារ",
  "/cidc reject <id>    បដិសេធ",
  "collection: " + COLLECTIONS.join(", "),
].join("\n");

function line(item) {
  const id = item[Object.keys(item)[0]];
  const tag = [item.category, item.domain, item.kind].find(Boolean);
  return `- ${id}${item.name ? " — " + item.name : ""}${tag ? " (" + tag + ")" : ""}`;
}

async function search(args) {
  const [collection, ...q] = args;
  if (!collection) return USAGE;
  if (!COLLECTIONS.includes(collection)) return "❌ collection មិនត្រឹមត្រូវ។ ជ្រើស: " + COLLECTIONS.join(", ");
  const input = cleanSearchInput({ collection, query: q.join(" ") || undefined, limit: 10 });
  const r = await cidcSearch({ collection: input.collection, filters: input.filters, actor: DECIDER });
  if (!r.count) return "❓ រកមិនឃើញក្នុង " + collection;
  const shown = r.items.length;
  return [`🔎 CIDC ${collection}: ${r.count} លទ្ធផល`, ...r.items.map(line), shown < r.count ? `… បង្ហាញ ${shown} ដំបូង` : ""].filter(Boolean).join("\n");
}

async function create(args) {
  const [templateId, name] = args;
  if (!templateId || !name) return USAGE;
  const target = resolveOut(name);
  const preview = await cidcScaffold({ templateId, name, actor: DECIDER }); // dry run, writes nothing
  const r = await cidcWrite({ templateId, name, actor: REQUESTER });
  if (r.status !== "REQUIRES_APPROVAL") return "❌ លទ្ធផលមិនរំពឹងទុក: " + r.status;
  return [
    `📦 ត្រៀមបង្កើត ${templateId} ជា "${name}" (${preview.files.length} ឯកសារ)`,
    "📁 " + target,
    "ត្រូវការការអនុម័ត៖",
    `/cidc approve ${r.approvalId}`,
    `/cidc reject ${r.approvalId}`,
  ].join("\n");
}

async function decide(args, approve) {
  const [id, ...reason] = args;
  if (!id) return USAGE;
  const req = getApproval(id);
  if (!req || req.action !== "cidc.write") return "❌ រកមិនឃើញសំណើ CIDC: " + id;

  if (!approve) {
    const d = rejectRequest(id, DECIDER, reason.join(" ") || "rejected via chat");
    return d.error ? "❌ មិនអាចបដិសេធបាន: " + d.error : "✅ បានបដិសេធ: " + id;
  }
  if (req.status === APPROVAL.PENDING) {
    const d = approveRequest(id, DECIDER, "approved via chat");
    if (d.error) return "❌ មិនអាចអនុម័តបាន: " + d.error;
  } else if (req.status !== APPROVAL.APPROVED || req.executedAt) {
    return `❌ សំណើនេះមិនអាចប្រើបានទេ (${req.status}${req.executedAt ? ", ប្រតិបត្តិរួច" : ""})`;
  }
  const out = await cidcWrite({ templateId: req.resource, name: path.basename(req.target), actor: req.actor, approvalId: id });
  const r = out.result;
  return [`✅ បានសរសេរ ${r.files} ឯកសារ`, "📁 " + r.target, r.run ? "▶ " + r.run : ""].filter(Boolean).join("\n");
}

const friendly = (e) =>
  /fetch failed|timeout|aborted/i.test(`${e?.name} ${e?.message}`) ? "CIDC មិនឆ្លើយ — បើក ai សិន" : e?.message || String(e);

export async function cidcChatReply(text) {
  const [, sub = "", ...rest] = String(text).trim().split(/\s+/);
  try {
    switch (sub.toLowerCase()) {
      case "search": return await search(rest);
      case "new": return await create(rest);
      case "approve": return await decide(rest, true);
      case "reject": return await decide(rest, false);
      default: return USAGE;
    }
  } catch (e) {
    return "❌ CIDC: " + friendly(e);
  }
}
