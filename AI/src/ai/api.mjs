import "./toolRegistry.bootstrap.mjs";
import { cidcWrite, searchRaw as cidcSearchRaw, scaffoldRaw as cidcScaffoldRaw } from "./cidcTools.mjs";
import { basename as cidcBasename } from "node:path";
import crypto from "node:crypto";
import { khoemReply } from "./khoem.mjs";
import { policyCheck, getAudit, DECISION } from "./permission.mjs";
import { recordAuditEvent } from "./audit.mjs";
import { buildSecurityAlerts } from "./securityAlerts.mjs";
import {
  createApprovalRequest, getApproval, listApprovals,
  approveRequest, rejectRequest, verifyBeforeExecution, markExecuted,
} from "./approvals.mjs";
import { emit, getAllTasks, getTask, getEvents } from "./tasks.mjs";
import { isKilled, activateKillSwitch, deactivateKillSwitch, getKillSwitchStatus } from "./killswitch.mjs";
import { createSnapshot, listSnapshots, getSnapshot, buildRollbackPlan } from "./rollback.mjs";
import { runSandboxTest } from "./sandbox.mjs";
import { proposePatch, getProposal, listProposals, applyPatch } from "./patch.mjs";
import { listTools, findTools, describeToolRisk } from "./toolRegistry.mjs";
import "./toolRegistry.bootstrap.mjs";
import { verifyGoalCriteria } from "./goalVerifier.mjs";
import { executeTool } from "./toolExecutor.mjs";
import { createBudget, recordUsage, checkBudget, getBudget, listBudgets, clearBudget } from "./budget.mjs";
import { listBreakers, getBreakerState } from "./circuitBreaker.mjs";
import { getMetrics } from "./metrics.mjs";
import { createGoal, getGoal, listGoals, linkTaskToGoal, getGoalProgress, setGoalStatus, searchGoals, listGoalsByStatus, linkIdeaToGoal, linkPlanToGoal, GOAL_STATUS } from "./goal.mjs";
import { decideProvider, listProviders, getRoutingHistory } from "./modelRouting.mjs";
import { runVerification, getLastVerification, listVerifications } from "./verification.mjs";
import { readRecentAuditEvents } from "./audit.mjs";
import * as Ideas from "./ideas.mjs";
import * as Planning from "./planning.mjs";
import * as Experiments from "./experiments.mjs";
import * as SelfEval from "./selfEval.mjs";
import { analyzeConsistency } from "./selfConsistency.mjs";
import { runAgent } from "./agentLoop.mjs";
import { scanIntegrity } from "./integrity.mjs";

const run = (text) => khoemReply([{ role: "user", content: text }]);
// Caller-supplied identity. Still only as trustworthy as the shared API key —
// there is one guard() key for everyone — but this at least lets requester
// and approver be recorded as different people so self-approval can be caught.
const actorOf = (req) => String(req.get("x-actor") || "user");
const bad = (m, status = 400) => Object.assign(new Error(m), { status });

export function guard(req, res, next) {
  const key = process.env.KHOEM_API_KEY;
  if (!key) return res.status(503).json({ error: "មិនទាន់កំណត់ KHOEM_API_KEY ក្នុង .env" });
  const a = Buffer.from(String(req.get("x-api-key") || ""));
  const b = Buffer.from(key);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    try {
      recordAuditEvent("AUTH_DENY", { ip: req.ip, action: req.path, actor: String(req.get("x-actor") || "user") });
    } catch { /* a failing audit write must never change the 401 */ }
    return res.status(401).json({ error: "key មិនត្រឹមត្រូវ" });
  }
  next();
}

const notKilled = (req, res, next) =>
  isKilled() ? res.status(503).json({ error: "ប្រព័ន្ធត្រូវបានផ្អាក (kill switch active)" }) : next();

export function policy(action) {
  return (req, res, next) => {
    const actor = actorOf(req);
    if (isKilled() && action !== "system.kill" && action !== "system.resume") {
      return res.status(503).json({ error: "ប្រព័ន្ធត្រូវបានផ្អាក (kill switch active)", action });
    }
    const rec = policyCheck(action, actor);
    if (rec.decision === DECISION.DENY) {
      return res.status(403).json({ error: "សកម្មភាពនេះមិនត្រូវបានអនុញ្ញាត", action, risk: rec.risk });
    }
    if (rec.decision === DECISION.REQUIRE_APPROVAL) {
      const approval = createApprovalRequest({
        action, actor, permission: rec.permission, risk: rec.risk,
        reason: "risk requires human approval",
      });
      return res.status(202).json({
        status: "PENDING_APPROVAL", approvalId: approval.id,
        action, risk: rec.risk, expiresAt: approval.expiresAt,
      });
    }
    next();
  };
}

const wrap = (fn) => async (req, res) => {
  try {
    res.json({ result: await fn(req) });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message || "មានបញ្ហា" });
  }
};

export function registerApi(app) {
  // ---- Phases 15/16/18/19: Idea / Planning / Experiment / Self-Evaluation ----
  // Records only: nothing here executes, applies, or approves anything.
  // guard() = API key; policy() = permission registry + audit + kill switch.
  const found = (v, what) => {
    if (!v) throw bad(what + " not found", 404);
    return v;
  };

  app.get("/api/ideas", guard, policy("ideas.read"), wrap(() => Ideas.listIdeas()));
  app.get("/api/ideas/rank", guard, policy("ideas.read"), wrap(() => Ideas.rankIdeas()));
  app.post("/api/ideas", guard, policy("ideas.create"), wrap((req) => Ideas.createIdea(req.body || {})));
  app.get("/api/ideas/:id", guard, policy("ideas.read"), wrap((req) => found(Ideas.getIdea(req.params.id), "idea")));

  app.get("/api/plans", guard, policy("plan.read"), wrap(() => Planning.listPlans()));
  app.post("/api/plans", guard, policy("plan.create"), wrap((req) => Planning.createPlan(req.body || {})));
  app.get("/api/plans/:id", guard, policy("plan.read"), wrap((req) => found(Planning.getPlan(req.params.id), "plan")));

  app.get("/api/experiments", guard, policy("experiment.read"), wrap(() => Experiments.listExperiments()));
  app.post("/api/experiments", guard, policy("experiment.create"), wrap((req) => Experiments.createExperiment(req.body || {})));
  app.get("/api/experiments/:id", guard, policy("experiment.read"), wrap((req) => found(Experiments.getExperiment(req.params.id), "experiment")));
  app.post("/api/experiments/:id/transition", guard, policy("experiment.transition"), wrap((req) => {
    const { to, results, metrics } = req.body || {};
    if (typeof to !== "string") throw bad("to required");
    const r = Experiments.transitionExperiment(req.params.id, to, { results, metrics });
    if (!r.ok) throw bad(r.error, r.error === "NOT_FOUND" ? 404 : 409);
    return r.experiment;
  }));

  app.post("/api/selfeval", guard, policy("selfeval.run"), wrap((req) => SelfEval.selfEvaluate(req.body || {})));
  app.post("/api/self-consistency", guard, policy("selfconsistency.run"), wrap((req) => {
    const { answers } = req.body || {};
    if (!Array.isArray(answers)) throw bad("answers must be an array");
    return analyzeConsistency(answers);
  }));

  app.get("/api/scan", guard, policy("tool.scan"), wrap(() => run("/scan")));
  app.get("/api/integrity", guard, policy("integrity.check"), wrap(async () => scanIntegrity()));
  app.get("/api/security/alerts", guard, policy("security.alerts"), wrap(async () => buildSecurityAlerts()));
  app.get("/api/check", guard, policy("tool.check"), wrap(() => run("/check")));
  app.get("/api/learned", guard, policy("knowledge.readLearned"), wrap(() => run("/learned")));
  app.get("/api/find", guard, policy("tool.find"), wrap((req) => {
    if (!req.query.q) throw bad("ត្រូវការ ?q=ពាក្យ");
    return run("/find " + req.query.q);
  }));
  app.get("/api/funcs", guard, policy("tool.funcs"), wrap((req) => {
    if (!req.query.file) throw bad("ត្រូវការ ?file=src/...");
    return run("/funcs " + req.query.file);
  }));
  app.get("/api/read", guard, policy("tool.read"), wrap((req) => {
    if (!req.query.file) throw bad("ត្រូវការ ?file=src/...");
    return run("/read " + req.query.file);
  }));
  app.post("/api/learn", guard, policy("learning.write"), wrap((req) => {
    const { q, a } = req.body || {};
    if (!q || !a || String(q).includes("=")) throw bad("ត្រូវការ q និង a (q មិនមាន =)");
    return run(`/learn ${q} = ${a}`);
  }));
  app.post("/api/forget", guard, policy("learning.delete"), wrap((req) => {
    if (!req.body?.q) throw bad("ត្រូវការ q");
    return run("/forget " + req.body.q);
  }));
  // ---- Phase 3: Code Data Center (read/analyze only, spec Part 3) ----
  app.get("/api/code/index", guard, policy("code.read"), wrap(async () => {
    const cdc = await import("./codeDataCenter.mjs");
    if (!cdc.isReady()) cdc.scanRepo();
    return cdc.getFileIndex();
  }));

  app.post("/api/code/scan", guard, policy("code.scan"), wrap(async () => {
    const cdc = await import("./codeDataCenter.mjs");
    return cdc.scanRepo();
  }));

  app.get("/api/code/symbols", guard, policy("code.read"), wrap(async () => {
    const cdc = await import("./codeDataCenter.mjs");
    if (!cdc.isReady()) cdc.scanRepo();
    return { files: cdc.getSymbolIndex() };
  }));

  app.get("/api/code/symbol", guard, policy("code.read"), wrap(async (req) => {
    if (!req.query.name) throw bad("ត្រូវការ ?name=ឈ្មោះ symbol");
    const cdc = await import("./codeDataCenter.mjs");
    if (!cdc.isReady()) cdc.scanRepo();
    return { name: req.query.name, hits: cdc.findSymbol(req.query.name) };
  }));

  app.get("/api/code/dependencies", guard, policy("code.read"), wrap(async (req) => {
    if (!req.query.file) throw bad("ត្រូវការ ?file=src/...");
    const cdc = await import("./codeDataCenter.mjs");
    if (!cdc.isReady()) cdc.scanRepo();
    return { file: req.query.file, dependencies: cdc.getDependencies(req.query.file) };
  }));

  app.get("/api/code/dependents", guard, policy("code.read"), wrap(async (req) => {
    if (!req.query.file) throw bad("ត្រូវការ ?file=src/...");
    const cdc = await import("./codeDataCenter.mjs");
    if (!cdc.isReady()) cdc.scanRepo();
    return { file: req.query.file, dependents: cdc.getDependents(req.query.file) };
  }));

  app.get("/api/code/circular", guard, policy("code.read"), wrap(async () => {
    const cdc = await import("./codeDataCenter.mjs");
    if (!cdc.isReady()) cdc.scanRepo();
    return { cycles: cdc.getCircularDependencies() };
  }));

  app.get("/api/code/health", guard, policy("code.read"), wrap(async () => {
    const cdc = await import("./codeDataCenter.mjs");
    return cdc.getCodeHealth();
  }));

  app.get("/api/code/findings", guard, policy("code.read"), wrap(async () => {
    const cdc = await import("./codeDataCenter.mjs");
    return cdc.getFindings();
  }));

  // ---- Phase 11: Task Engine observability (read-only) ----
  app.get("/api/tasks", guard, policy("task.read"), (req, res) => {
    res.json({ tasks: getAllTasks(), events: (getEvents() || []).slice(-50) });
  });

  app.get("/api/tasks/:id", guard, policy("task.read"), (req, res) => {
    const task = getTask(req.params.id);
    if (!task) return res.status(404).json({ error: "រកមិនឃើញ task" });
    res.json({ task, events: getEvents(req.params.id) });
  });

    // ---- Phase 12: Kill Switch (emergency stop) ----
  app.get("/api/system/status", guard, policy("system.statusRead"), (req, res) => {
    res.json(getKillSwitchStatus());
  });

  app.post("/api/system/kill", guard, policy("system.kill"), wrap((req) => {
    const reason = String(req.body?.reason || "manual");
    return activateKillSwitch(reason);
  }));

  app.post("/api/system/resume", guard, policy("system.resume"), wrap(() => {
    return deactivateKillSwitch();
  }));
  // ---- Phase 13: Rollback Strategy (snapshot + plan, read-only) ----
  app.post("/api/rollback/snapshot", guard, policy("rollback.snapshot"), wrap((req) => {
    const reason = String(req.body?.reason || "manual");
    return createSnapshot(reason);
  }));

  app.get("/api/rollback/snapshots", guard, policy("rollback.plan"), wrap(() => {
    return { snapshots: listSnapshots() };
  }));

  app.get("/api/rollback/snapshots/:id", guard, policy("rollback.plan"), wrap((req) => {
    const snap = getSnapshot(req.params.id);
    if (!snap) throw bad("រកមិនឃើញ snapshot", 404);
    return snap;
  }));

  app.get("/api/rollback/plan/:id", guard, policy("rollback.plan"), wrap((req) => {
    const plan = buildRollbackPlan(req.params.id);
    if (!plan) throw bad("រកមិនឃើញ snapshot", 404);
    return plan;
  }));
  // ---- Phase 20: Sandbox (proposed change tested in temp copy only) ----
  app.post("/api/sandbox/test", guard, policy("code.sandboxTest"), wrap((req) => {
    const { relPath, newContent, reason } = req.body || {};
    if (!relPath || typeof newContent !== "string") {
      throw bad("relPath and newContent (string) are required");
    }
    return runSandboxTest({ relPath, newContent, reason });
  }));
  // ---- Phase 21: Safe Code Patch Proposal (propose -> approve -> apply) ----
  app.post("/api/patch/propose", guard, policy("code.proposePatch"), wrap((req) => {
    const { relPath, newContent, reason } = req.body || {};
    if (!relPath || typeof newContent !== "string") {
      throw bad("relPath and newContent (string) are required");
    }
    return proposePatch({ relPath, newContent, reason, actor: actorOf(req) });
  }));

  app.get("/api/patch/proposals", guard, policy("patch.read"), (req, res) => {
    res.json({ proposals: listProposals() });
  });

  app.get("/api/patch/proposals/:id", guard, policy("patch.read"), (req, res) => {
    const p = getProposal(req.params.id);
    if (!p) return res.status(404).json({ error: "រកមិនឃើញ proposal" });
    res.json({ proposal: p });
  });

  app.post("/api/patch/apply", guard, policy("code.applyPatch"), notKilled, wrap((req) => {
    const { proposalId, approvalId } = req.body || {};
    if (!proposalId || !approvalId) throw bad("proposalId and approvalId are required");
    const result = applyPatch(proposalId, approvalId, actorOf(req));
    if (!result.ok) throw bad(result.error, 409);
    return result;
  }));
  // ---- Phase 22: Testing + Verification Pipeline (evidence-based) ----
  // ---- Tool/API Registry (discovery layer over permission.mjs) ----
  app.get("/api/tools", guard, policy("tool.find"), wrap(() => ({ tools: listTools() })));

  app.get("/api/tools/find", guard, policy("tool.find"), wrap((req) => {
    if (!req.query.q) throw bad("ត្រូវការ ?q=ពាក្យ");
    return { hits: findTools(req.query.q) };
  }));

  // Read-only LOW-risk tools only, through executeTool (policy + audit).
  // apply-patch / propose-patch are intentionally NOT exposed here.
  const TOOL_EXEC_PER_MIN = Number(process.env.KHOEM_TOOL_RATE_PER_MIN) || 20;
  const EXEC_ALLOW = {
    "scan-repo": () => run("/scan"),
    "scan-repo-data": async () => {
      const cdc = await import("./codeDataCenter.mjs");
      const r = cdc.scanRepo();
      return { ok: true, fileCount: r.fileCount };
    },
    "find-symbol-data": async ({ q } = {}) => {
      if (!q) throw bad("ត្រូវការ input.q");
      const { findStructured } = await import("./find.mjs");
      const r = findStructured(q);
      return { ok: r.ok, count: r.count, files: r.files };
    },
    "find-symbol": ({ q }) => {
      if (!q) throw bad("ត្រូវការ input.q");
      return run("/find " + q);
    },
    // CIDC read-only. cidc-write is NOT here: it needs human approval via /api/cidc/write.
    "cidc-search": (input) => cidcSearchRaw(input),
    "cidc-scaffold": (input) => cidcScaffoldRaw(input),
  };
  app.post("/api/tools/:id/execute", guard, policy("tool.find"), wrap(async (req) => {
    const id = req.params.id;
    if (!Object.hasOwn(EXEC_ALLOW, id)) throw bad("tool មិនត្រូវបានអនុញ្ញាតតាម API: " + id, 403);
    // Rate limit: max TOOL_EXEC_PER_MIN calls per actor per minute (budget.mjs, 1-min bucket).
    const bucket = Math.floor(Date.now() / 60000);
    const bid = "toolrate:user:" + bucket;
    if (!getBudget(bid)) {
      createBudget(bid, { maxToolCalls: TOOL_EXEC_PER_MIN, timeMs: 120000 });
      clearBudget("toolrate:user:" + (bucket - 2));
    }
    const used = getBudget(bid).usage.toolCalls;
    if (used >= TOOL_EXEC_PER_MIN) throw bad("tool rate limit: " + TOOL_EXEC_PER_MIN + "/min", 429);
    recordUsage(bid, { toolCalls: 1 });
    const input = (req.body && req.body.input) || {};
    return executeTool({ toolId: id, actor: "user", input, execute: async () => EXEC_ALLOW[id](input) });
  }));

  app.post("/api/agent/run", guard, policy("agent.run"), wrap(async (req) => {
    const { goal, steps, verificationCriteria } = req.body || {};
    if (typeof goal !== "string" || !goal.trim() || goal.length > 200) throw bad("goal required (max 200 chars)");
    if (!Array.isArray(steps) || steps.length === 0 || steps.length > 5) throw bad("steps must be 1-5 items");
    const allowed = Object.keys(EXEC_ALLOW);
    const clean = steps.map((s, n) => {
      const tools = Array.isArray(s?.tools) ? s.tools : [];
      if (tools.length > 3) throw bad(`step ${n + 1}: max 3 tools`);
      for (const t of tools) {
        if (!allowed.includes(t)) throw bad(`step ${n + 1}: tool not allowed: ${t}`, 403);
      }
      return {
        description: s?.description,
        risk: "LOW",
        tools,
        input: s?.input && typeof s.input === "object" ? s.input : {},
      };
    });
    return runAgent({
      goal: goal.trim(),
      steps: clean,
      verificationCriteria: Array.isArray(verificationCriteria) ? verificationCriteria.slice(0, 10).map(String) : [],
      runners: EXEC_ALLOW,
      verify: async ({ results = [] } = {}) =>
        verifyGoalCriteria({ criteria: verificationCriteria, results }),
      actor: actorOf(req),
    });
  }));

  
app.get("/api/tools/:id/risk", guard, policy("tool.find"), wrap((req) => {
    const info = describeToolRisk(req.params.id, actorOf(req));
    if (!info) throw bad("រកមិនឃើញ tool", 404);
    return info;
  }));

  app.post("/api/verify", guard, policy("code.verify"), wrap((req) => {
    return runVerification(String(req.body?.reason || "manual"));
  }));

  app.get("/api/verify/last", guard, policy("verify.read"), (req, res) => {
    res.json({ verification: getLastVerification() });
  });

  app.get("/api/verify/history", guard, policy("verify.read"), (req, res) => {
    res.json({ history: listVerifications() });
  });
// ---- Phase 21: Resource Budget (read-only checks + creation) ----
  app.post("/api/budget/create", guard, policy("budget.check"), wrap((req) => {
    const { taskId, limits } = req.body || {};
    if (!taskId) throw bad("taskId ត្រូវការ", 400);
    return createBudget(taskId, limits || {});
  }));
  app.get("/api/budget/:taskId", guard, policy("budget.check"), wrap((req) => {
    const b = getBudget(req.params.taskId);
    if (!b) throw bad("រកមិនឃើញ budget", 404);
    return checkBudget(req.params.taskId);
  }));
  app.get("/api/budget", guard, policy("budget.check"), wrap(() => {
    return { budgets: listBudgets() };
  }));

  // ---- Phase 23: Circuit Breaker (read-only status) ----
  app.get("/api/circuit/:name", guard, policy("circuit.check"), wrap((req) => {
    const b = getBreakerState(req.params.name);
    if (!b) throw bad("រកមិនឃើញ circuit breaker", 404);
    return b;
  }));
  app.get("/api/circuit", guard, policy("circuit.check"), wrap(() => {
    return { breakers: listBreakers() };
  }));

  // ---- Phase 27: Metrics / Observability (read-only, real counters only) ----
  app.get("/api/metrics", guard, policy("metrics.read"), wrap(() => {
    return getMetrics();
  }));

  // ---- Phase 6: Goal Engine ----
  app.post("/api/goals", guard, policy("goal.create"), wrap((req) => {
    const { title, metadata } = req.body || {};
    return createGoal(title, metadata || {});
  }));
  app.get("/api/goals", guard, policy("goal.read"), wrap((req) => {
    const { q, status } = req.query || {};

    if (status !== undefined && !Object.values(GOAL_STATUS).includes(status)) {
      throw bad("status មិនត្រឹមត្រូវ");
    }

    let goals = q !== undefined ? searchGoals(q) : listGoals();

    if (status !== undefined) {
      goals = goals.filter((g) => g.status === status);
    }

    return { goals };
  }));
  app.get("/api/goals/:id", guard, policy("goal.read"), wrap((req) => {
    const g = getGoal(req.params.id);
    if (!g) throw bad("រកមិនឃើញ goal", 404);
    return g;
  }));
  app.get("/api/goals/:id/progress", guard, policy("goal.read"), wrap((req) => {
    const p = getGoalProgress(req.params.id);
    if (!p) throw bad("រកមិនឃើញ goal", 404);
    return p;
  }));
  app.post("/api/goals/:id/link", guard, policy("goal.link"), wrap((req) => {
    const { taskId } = req.body || {};
    return linkTaskToGoal(req.params.id, taskId);
  }));
  app.post("/api/goals/:id/ideas", guard, policy("goal.link"), wrap((req) => {
    const { ideaId } = req.body || {};
    if (typeof ideaId !== "string" || !ideaId) throw bad("ideaId required");
    found(Ideas.getIdea(ideaId), "idea");
    const r = linkIdeaToGoal(req.params.id, ideaId);
    if (!r.ok) throw bad(r.reason, 404);
    return r;
  }));
  app.post("/api/goals/:id/plans", guard, policy("goal.link"), wrap((req) => {
    const { planId } = req.body || {};
    if (typeof planId !== "string" || !planId) throw bad("planId required");
    found(Planning.getPlan(planId), "plan");
    const r = linkPlanToGoal(req.params.id, planId);
    if (!r.ok) throw bad(r.reason, 404);
    return r;
  }));
  app.post("/api/goals/:id/status", guard, policy("goal.setStatus"), wrap((req) => {
    const { status } = req.body || {};
    return setGoalStatus(req.params.id, status);
  }));

  // ---- Phase 24: Model Routing / Fallback (read-only decision) ----
  app.get("/api/model/route", guard, policy("model.route"), wrap((req) => {
    const preferred = req.query.preferred || "khoem";
    const allowFallback = req.query.allowFallback !== "false";
    return decideProvider(preferred, { allowFallback });
  }));
  app.get("/api/model/providers", guard, policy("model.route"), wrap(() => {
    return { providers: listProviders() };
  }));
  app.get("/api/model/routing-history", guard, policy("model.route"), wrap(() => {
    return { history: getRoutingHistory(50) };
  }));

  app.get("/api/audit", guard, policy("audit.read"), (req, res) => {
    const limit = Math.min(Number(req.query.limit) || 50, 500);
    res.json({
      policyDecisions: getAudit(limit),
      events: readRecentAuditEvents(limit),
    });
  });

  // ---- Phase 14: Human Approval Gate ----

  // Mock HIGH-risk action (spec 4.13) — policy() ខាងលើនឹង block វារហូតដល់
  // approval ត្រូវបាន APPROVE, មិនអនុវត្តដោយផ្ទាល់ជាដាច់ខាត។
  app.post("/api/approvals/test-action", guard, policy("approval.test.high-risk"), wrap(() => {
    return { message: "សកម្មភាពសាកល្បង HIGH-risk (mock — គ្មានផលប៉ះពាល់ពិតប្រាកដ)" };
  }));

  app.post("/api/cidc/write", guard, policy("cidc.scaffold"), notKilled, wrap(async (req) => {
    const { templateId, name } = req.body || {};
    if (!templateId || !name) throw bad("templateId and name are required");
    const out = await cidcWrite({ templateId, name, actor: "ai" });
    return { status: out.status, approvalId: out.approvalId };
  }));

  app.get("/api/approvals", guard, policy("approval.read"), (req, res) => {
    res.json({ approvals: listApprovals({ status: req.query.status }) });
  });

  app.get("/api/approvals/:id", guard, policy("approval.read"), (req, res) => {
    const a = getApproval(req.params.id);
    if (!a) return res.status(404).json({ error: "រកមិនឃើញ approval request" });
    res.json({ approval: a });
  });

  app.post("/api/approvals/:id/approve", guard, policy("approval.decide"), (req, res) => {
    const decidedBy = "human:" + (req.body?.decidedBy || actorOf(req));
    const result = approveRequest(req.params.id, decidedBy, req.body?.reason);
    if (result.error) return res.status(409).json({ error: result.error });
    res.json({ approval: result.request });
  });

  app.post("/api/approvals/:id/reject", guard, policy("approval.decide"), (req, res) => {
    const decidedBy = "human:" + (req.body?.decidedBy || actorOf(req));
    const result = rejectRequest(req.params.id, decidedBy, req.body?.reason);
    if (result.error) return res.status(409).json({ error: result.error });
    res.json({ approval: result.request });
  });

  // ប្រតិបត្តិសំណើដែល APPROVED រួច — verify ម្តងទៀតភ្លាមៗមុនប្រតិបត្តិ (spec 4.8)
  app.post("/api/approvals/:id/execute", guard, policy("approval.execute"), notKilled, wrap(async (req) => {
    const approval = getApproval(req.params.id);
    if (!approval) throw bad("រកមិនឃើញ approval request", 404);
    const check = verifyBeforeExecution(req.params.id, { action: approval.action, target: approval.target });
    if (!check.ok) throw bad("ការអនុញ្ញាតមិនត្រឹមត្រូវសម្រាប់ការប្រតិបត្តិ: " + check.error, 409);

    // Only actions with a real (or intentionally mock, documented) executor may
    // proceed. Everything else fails loudly instead of pretending to succeed.
    if (approval.action === "code.applyPatch") {
      throw bad("សម្រាប់ code.applyPatch សូមប្រើ /api/patch/apply (ត្រូវការ proposalId + approvalId) ជំនួសវិញ", 400);
    }
    if (approval.action === "cidc.write") {
      const out = await cidcWrite({
        templateId: approval.resource, name: cidcBasename(approval.target),
        actor: approval.actor, approvalId: approval.id,
      });
      return { status: out.status, approvalId: approval.id, ...out.result };
    }
    if (approval.action !== "approval.test.high-risk") {
      throw bad(`NO_EXECUTOR_FOR_ACTION: ${approval.action}`, 501);
    }

    emit(approval.id, "EXECUTION_AUTHORIZED", { approvalId: approval.id, action: approval.action });
    emit(approval.id, "EXECUTION_STARTED", { approvalId: approval.id, action: approval.action });
    const outcome = {
      message: "សកម្មភាពសាកល្បង HIGH-risk (mock — គ្មានផលប៉ះពាល់ពិតប្រាកដ, spec 4.13)",
      approvalId: approval.id, action: approval.action,
    };
    markExecuted(approval.id);
    emit(approval.id, "EXECUTION_COMPLETED", { approvalId: approval.id, action: approval.action });
    return outcome;
  }));

  // ---- Patch Dashboard compatibility routes (merged from server.mjs) ----
  app.get("/api/patch/list", guard, policy("patch.read"), (req, res) => {
    res.json({ proposals: listProposals() });
  });

  app.post("/api/patch/:id/approve", guard, policy("approval.decide"), wrap((req) => {
    const proposal = getProposal(req.params.id);
    if (!proposal) throw bad("PROPOSAL_NOT_FOUND", 404);
    const { approvalId, actor = "user", note = "" } = req.body || {};
    const decision = approveRequest(approvalId || proposal.approvalId, "human:" + (actor || actorOf(req)), note);
    return { approval: decision };
  }));

  app.post("/api/patch/:id/reject", guard, policy("approval.decide"), wrap((req) => {
    const proposal = getProposal(req.params.id);
    if (!proposal) throw bad("PROPOSAL_NOT_FOUND", 404);
    const { approvalId, actor = "user", note = "" } = req.body || {};
    const decision = rejectRequest(approvalId || proposal.approvalId, "human:" + (actor || actorOf(req)), note);
    return { approval: decision };
  }));

  app.post("/api/patch/:id/apply", guard, policy("code.applyPatch"), notKilled, wrap((req) => {
    const proposal = getProposal(req.params.id);
    if (!proposal) throw bad("PROPOSAL_NOT_FOUND", 404);
    const { approvalId, actor = "user" } = req.body || {};
    const result = applyPatch(req.params.id, approvalId || proposal.approvalId, actor);
    if (!result.ok) throw bad(result.error, 409);
    return result;
  }));
}
