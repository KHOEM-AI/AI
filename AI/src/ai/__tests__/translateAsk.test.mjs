import { describe, it, expect } from "vitest";
import { parseTranslateAsk, translateReply } from "../translateAsk.mjs";

const hit = async () => ({ matches: [{ text: "house", missing: false }], suggestions: [] });
const none = async () => ({ matches: [], suggestions: [] });

describe("translate questions", () => {
  it("reads Khmer and English forms", () => {
    expect(parseTranslateAsk("ផ្ទះ ជាភាសាអង់គ្លេសថាម៉េច?").word).toBe("ផ្ទះ");
    expect(parseTranslateAsk("ផ្ទះជាភាសាចិនហៅថាអីបង").to).toBe("zh");
    expect(parseTranslateAsk("បកប្រែ water ទៅភាសាខ្មែរ").to).toBe("km");
    expect(parseTranslateAsk("translate house to khmer").word).toBe("house");
    expect(parseTranslateAsk("how do you say water in Chinese?").from).toBe("en");
  });
  it("leaves ordinary messages alone", () => {
    for (const t of ["សួស្តី", "ភាសាខ្មែរមានអក្សរប៉ុន្មាន", "Python ជាភាសាអ្វី", "/translate x to khmer", "what is CAI?"]) {
      expect(parseTranslateAsk(t)).toBe(null);
    }
  });
  it("answers from the dictionary", async () => {
    expect(await translateReply("ផ្ទះ ជាភាសាអង់គ្លេសថាម៉េច", hit)).toBe("«ផ្ទះ» ជាភាសាអង់គ្លេស៖ house");
  });
  it("says so when the word is missing, but lets loose questions pass", async () => {
    expect((await translateReply("translate zzz to khmer", none)).includes("not in the KHOEM_AI dictionary")).toBe(true);
    expect(await translateReply("what is popular in chinese", none)).toBe(null);
  });
  it("falls through when the service is down", async () => {
    expect(await translateReply("translate house to khmer", async () => { throw new Error("down"); })).toBe(null);
  });
  it("understands many target languages", () => {
    expect(parseTranslateAsk("បកប្រែ រក្សាទុក ទៅភាសាបារាំង").to).toBe("fr");
    expect(parseTranslateAsk("Save ជាភាសាជប៉ុនថាម៉េច").to).toBe("ja");
    expect(parseTranslateAsk("translate cancel to Spanish").to).toBe("es");
  });
});
