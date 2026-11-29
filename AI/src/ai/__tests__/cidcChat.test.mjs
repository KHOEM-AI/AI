import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => {
  process.env.CIDC_OUT_ROOT = "/nonexistent-cidc-test-root";
  return { search: vi.fn(), scaffold: vi.fn(), saveFiles: vi.fn() };
});
vi.mock("../cidc.mjs", () => ({
  cidcClient: () => ({ search: m.search, scaffold: m.scaffold }),
  saveFiles: m.saveFiles,
}));

import { cidcChatReply } from "../cidcChat.mjs";
import { khoemReply } from "../khoem.mjs";
import { createApprovalRequest, getApproval } from "../approvals.mjs";

const files = [{ path: "index.html", content: "x" }, { path: "style.css", content: "y" }];
const idOf = (reply) => reply.match(/[0-9a-f]{8}-[0-9a-f-]{27}/)?.[0];

beforeEach(() => {
  m.search.mockReset();
  m.scaffold.mockReset();
  m.saveFiles.mockReset();
  m.scaffold.mockResolvedValue({ template_id: "web-static", files, run: "python3 -m http.server 8000" });
  m.saveFiles.mockResolvedValue(files.length);
});

describe("/cidc usage and routing", () => {
  it("shows usage for bare and unknown subcommands", async () => {
    expect(await cidcChatReply("/cidc")).toContain("/cidc search");
    expect(await cidcChatReply("/cidc zzz")).toContain("/cidc new");
  });
  it("khoemReply routes /cidc", async () => {
    const r = await khoemReply([{ role: "user", content: "/cidc" }]);
    expect(r).toContain("/cidc search");
  });
});

describe("/cidc search", () => {
  it("lists results through the gateway client", async () => {
    m.search.mockResolvedValue({ count: 2, items: [
      { template_id: "web-static", name: "Static website", category: "web" },
      { template_id: "web-vue-vite", name: "Vue", category: "web" },
    ] });
    const r = await cidcChatReply("/cidc search templates web");
    expect(r).toContain("web-static");
    expect(r).toContain("Static website");
    expect(m.search).toHaveBeenCalledWith("templates", expect.objectContaining({ query: "web", limit: 10 }));
  });
  it("rejects unknown collections without calling the gateway", async () => {
    const r = await cidcChatReply("/cidc search ../x");
    expect(r).toContain("❌");
    expect(m.search).not.toHaveBeenCalled();
  });
});

describe("/cidc new + approve", () => {
  it("writes nothing until a human approves", async () => {
    const r = await cidcChatReply("/cidc new web-static my-site");
    expect(r).toContain("/cidc approve");
    expect(m.saveFiles).not.toHaveBeenCalled();

    const id = idOf(r);
    const done = await cidcChatReply("/cidc approve " + id);
    expect(done).toContain("✅");
    expect(m.saveFiles).toHaveBeenCalledTimes(1);
    expect(m.saveFiles.mock.calls[0][1]).toBe("/nonexistent-cidc-test-root/my-site");

    const again = await cidcChatReply("/cidc approve " + id);
    expect(again).toContain("❌");
    expect(m.saveFiles).toHaveBeenCalledTimes(1);
  });
  it("reject prevents the write", async () => {
    const id = idOf(await cidcChatReply("/cidc new web-static other-site"));
    expect(await cidcChatReply("/cidc reject " + id)).toContain("✅");
    expect(await cidcChatReply("/cidc approve " + id)).toContain("❌");
    expect(m.saveFiles).not.toHaveBeenCalled();
  });
  it("invalid names never reach the gateway", async () => {
    const r = await cidcChatReply("/cidc new web-static ../evil");
    expect(r).toContain("❌");
    expect(m.scaffold).not.toHaveBeenCalled();
  });
  it("unknown template stops before an approval is created", async () => {
    m.scaffold.mockRejectedValue(new Error("CIDC /scaffold -> 400"));
    const r = await cidcChatReply("/cidc new nope my-site");
    expect(r).toContain("❌");
    expect(r).not.toContain("/cidc approve");
  });
  it("cannot approve requests for other actions", async () => {
    const req = createApprovalRequest({ action: "code.applyPatch", actor: "someone", permission: "code.write", risk: "HIGH" });
    const r = await cidcChatReply("/cidc approve " + req.id);
    expect(r).toContain("❌");
    expect(getApproval(req.id).status).toBe("PENDING_APPROVAL");
  });
});
