import { describe, it, expect } from "vitest";
import { analyzeLog, logReply } from "../logHelp.mjs";

const out = (...l) => l.join("\n");

describe("pasted terminal output", () => {
  it("ignores chat, commands, documents and short messages", () => {
    for (const t of ["សួស្តី", "what does EADDRINUSE mean?", "/patch a.mjs\nerror: x\ny",
      "# notes\n- EADDRINUSE on :8790\n- got 000", "line one\nline two\nline three"]) {
      expect(logReply(t)).toBe(null);
    }
  });
  it("explains a port clash and services that are down", () => {
    const r = logReply(out("~/ai-project $ ai check", "  ✘ KI healthz   got 000, want 200", "  code: 'EADDRINUSE',"));
    expect(r.includes("EADDRINUSE")).toBe(true);
    expect(r.includes("ភ្ជាប់ទៅ service មិនបាន")).toBe(true);
  });
  it("says when a passing run has no known problem", () => {
    const t = out("~/KI $ npm test", "✔ healthz (2ms)", "ℹ tests 129", "ℹ fail 0");
    expect(analyzeLog(t).length).toBe(0);
  });
  it("never repeats secrets", () => {
    const r = logReply(out("~ $ run", "error: push failed token=abc123secret", "fatal: ghp_abcdefghij1234567890"));
    expect(r.includes("abc123secret")).toBe(false);
    expect(r.includes("ghp_abcdefghij")).toBe(false);
  });
});

it("recognises output pasted without a Termux ~ prompt", () => {
  const out = logReply("$ npm start\nError: listen EADDRINUSE: address already in use :::8790\ncurl: got 000");
  expect(out).toContain("EADDRINUSE");
  expect(out).toContain("ភ្ជាប់ទៅ service មិនបាន");
});
