import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({ search: vi.fn(), scaffold: vi.fn() }));
vi.mock("../cidc.mjs", () => ({
  cidcClient: () => ({ search: m.search, scaffold: m.scaffold }),
  saveFiles: vi.fn(),
}));

import "../toolRegistry.bootstrap.mjs";
import { executeTool } from "../toolExecutor.mjs";
import { cleanSearchInput, searchRaw, scaffoldRaw } from "../cidcTools.mjs";

beforeEach(() => { m.search.mockReset(); m.scaffold.mockReset(); });

describe("cleanSearchInput", () => {
  it("requires a valid collection", () => {
    for (const bad of [undefined, "", "../x", "a b", 5]) expect(() => cleanSearchInput({ collection: bad })).toThrow();
  });
  it("keeps only allowed string filters", () => {
    const { filters } = cleanSearchInput({ collection: "templates", category: "web", evil: "x", query: 5 });
    expect(filters.category).toBe("web");
    expect(filters.evil).toBeUndefined();
    expect(filters.query).toBeUndefined();
  });
  it("clamps limit", () => {
    expect(cleanSearchInput({ collection: "tools" }).filters.limit).toBe(20);
    expect(cleanSearchInput({ collection: "tools", limit: 9999 }).filters.limit).toBe(50);
    expect(cleanSearchInput({ collection: "tools", limit: -3 }).filters.limit).toBe(1);
  });
});

describe("runners", () => {
  it("searchRaw returns ok:true with results", async () => {
    m.search.mockResolvedValue({ count: 1, items: [{ template_id: "web-static" }] });
    const r = await searchRaw({ collection: "templates", category: "web" });
    expect(r.ok).toBe(true);
    expect(m.search).toHaveBeenCalledWith("templates", { category: "web", limit: 20 });
  });
  it("scaffoldRaw validates names and returns files", async () => {
    m.scaffold.mockResolvedValue({ template_id: "web-static", files: [{ path: "index.html", content: "x" }] });
    await expect(scaffoldRaw({ templateId: "web-static", name: "../x" })).rejects.toThrow(/invalid project name/);
    await expect(scaffoldRaw({ templateId: "Bad Id", name: "ok" })).rejects.toThrow(/templateId/);
    const r = await scaffoldRaw({ templateId: "web-static", name: "my-site" });
    expect(r.ok).toBe(true);
    expect(r.files).toHaveLength(1);
  });
  it("runs through executeTool with policy ALLOW", async () => {
    m.search.mockResolvedValue({ count: 0, items: [] });
    const out = await executeTool({
      toolId: "cidc-search",
      input: { collection: "templates" },
      execute: () => searchRaw({ collection: "templates" }),
    });
    expect(out.status).toBe("EXECUTED");
  });
});
