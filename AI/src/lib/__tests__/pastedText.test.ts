import { describe, it, expect } from "vitest";
import { isLongText, combineMessage, PASTE_MIN_CHARS, PASTE_MIN_LINES } from "../pastedText";

describe("pastedText", () => {
  it("keeps short text in the input", () => {
    expect(isLongText("សួស្តី")).toBe(false);
    expect(isLongText("a".repeat(PASTE_MIN_CHARS - 1))).toBe(false);
  });
  it("treats many characters or many lines as long", () => {
    expect(isLongText("a".repeat(PASTE_MIN_CHARS))).toBe(true);
    expect(isLongText(Array(PASTE_MIN_LINES).fill("x").join("\n"))).toBe(true);
  });
  it("joins typed text and pastes, skipping empty parts", () => {
    expect(combineMessage(" hi ", ["one", "two"])).toBe("hi\n\none\n\ntwo");
    expect(combineMessage("", ["one"])).toBe("one");
    expect(combineMessage("  ", [])).toBe("");
  });
});
