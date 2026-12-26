// npx vitest run src/ai/cai-knowledge.test.mjs · the AI answers about the CAI app, but only when the question names it
import { test } from "vitest";
import assert from "node:assert/strict";
import { searchAllKnowledge, searchCaiApp, CAI_APP_DB } from "./knowledge.mjs";
const has = (q, ...words) => { const r = searchAllKnowledge(q); assert.ok(r, q + " → no answer"); for (const w of words) assert.ok(r.includes(w), q + " is missing «" + w + "»"); return r; };
test("overview when the question just names CAI", () => {
  has("CAI ជាអ្វី", "KHOEM-AI", "Vision · Count · Locate");
  has("what is CAI?", "Camera", "Share");
  has("បងអាចប្រាប់ពីកម្មវិធី CAI បានទេ", "360° Scan");
  has("tell me about the khoem-ai app", "Vision · Count · Locate");
  has("CAI ប្រាប់ខ្ញុំអំពីកម្មវិធីនេះ", "Camera");   // ប្រាប់ (tell) must not trigger the counting entry
});
test("a keyword inside a longer word does not count", () => {
  assert.ok(searchCaiApp("CAI ប្រាប់ពីរបៀបដំណើរការ").includes("./ai.sh"), "run entry, not counting");
  has("CAI counting objects", "COCO-SSD");
  assert.ok(!searchCaiApp("CAI prune the tree").includes("./ai.sh"), "run is not inside prune");
});
test("feature questions reach the right entry", () => {
  has("CAI រាប់វត្ថុបានទេ", "COCO-SSD");
  has("CAI 360 scan ធ្វើយ៉ាងម៉េច", "បង្វិលខ្លួនជុំវិញ");
  has("តើ CAI ចែករំលែកទីតាំងយ៉ាងដូចម្តេច", "Google", "យល់ព្រម");
  has("CAI តាមដានតាមលេខទូរសព្ទបានទេ", "ម្ចាស់លេខ", "tunnel");
  has("CAI ឯកជនភាព", "OpenStreetMap");
  has("CAI ភាសា", "日本語");
  has("CAI ដំណើរការយ៉ាងម៉េច", "./ai.sh");
  has("CAI ប្រវត្តិ", "CSV");
  has("CAI gps ក្នុងរូប", "EXIF", "Files");
});
test("ordinary questions are never hijacked by the CAI entries", () => {
  assert.equal(searchCaiApp("ភ្នំពេញ"), null);
  assert.equal(searchCaiApp("gps ជាអ្វី"), null);
  assert.equal(searchCaiApp("hello khoem-ai bot"), null);
  assert.equal(searchCaiApp("pacaific ocean"), null);
  const r = searchAllKnowledge("ភ្នំពេញ"); assert.ok(r && !r.includes("Vision · Count"));
});
test("every entry is complete", () => {
  for (const e of CAI_APP_DB) { assert.ok(e.id && e.info.length > 60, e.id); assert.ok(Array.isArray(e.keywords)); }
  assert.equal(CAI_APP_DB[0].id, "overview");
});
