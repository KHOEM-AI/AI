// Translation questions in chat ("ផ្ទះ ជាភាសាអង់គ្លេសថាម៉េច", "translate house to khmer").
// Answers come from the KHOEM_AI dictionary (/api/dictionary: en, km, zh). Offline, no model.
const LANGS = { "អង់គ្លេស": "en", english: "en", "ខ្មែរ": "km", khmer: "km", "ចិន": "zh", chinese: "zh" };
const NAMES = { en: ["អង់គ្លេស", "English"], km: ["ខ្មែរ", "Khmer"], zh: ["ចិន", "Chinese"] };
const KM = "(អង់គ្លេស|ខ្មែរ|ចិន)";
const EN = "(english|khmer|chinese)";
// loose = an ordinary-looking question: answer only when the dictionary really has the word
const PATTERNS = [
  { re: new RegExp(`^(?:តើ\\s*)?(?:ពាក្យ\\s*)?(.+?)\\s*(?:ជា\\s*)?ភាសា\\s*${KM}\\s*(?:គេ)?\\s*(?:ថា|ហៅថា|និយាយថា|និយាយ|ហៅ)\\s*(?:យ៉ាង)?\\s*(?:ម៉េច|ដូចម្ដេច|ដូចម្តេច|អី|អ្វី)$`) },
  { re: new RegExp(`^(?:សូម\\s*|ជួយ\\s*)?បកប្រែ\\s*(?:ពាក្យ\\s*)?(.+?)\\s*(?:ទៅ|ជា)\\s*(?:ជា\\s*)?(?:ភាសា)?\\s*${KM}$`) },
  { re: new RegExp(`^(?:how\\s+(?:do\\s+(?:you|i)\\s+)?say|translate)\\s+(.+?)\\s+(?:in|to|into)\\s+${EN}$`, "i") },
  { re: new RegExp(`^what(?:'s|\\s+is)\\s+(.+?)\\s+in\\s+${EN}$`, "i"), loose: true },
];

export function parseTranslateAsk(text) {
  const s = String(text ?? "").trim().replace(/[\s?？!.។]+$/u, "").replace(/(?:\s*(?:ប្រូ|បង|ដែរ))+$/u, "");
  if (s.startsWith("/") || s.length > 120) return null;
  for (const { re, loose } of PATTERNS) {
    const m = s.match(re);
    if (!m) continue;
    const word = m[1].trim().replace(/^[«"'“]+|[»"'”]+$/g, "").trim();
    const to = LANGS[m[2].toLowerCase()];
    const from = /[\u1780-\u17FF]/.test(word) ? "km" : /\p{Script=Han}/u.test(word) ? "zh" : "en";
    if (!word || from === to) return null;
    return { word, from, to, loose: Boolean(loose), khmer: /[\u1780-\u17FF]/.test(s) };
  }
  return null;
}

/** Returns a reply, or null to let the other chat answers handle the message. */
export async function translateReply(text, lookup) {
  const ask = parseTranslateAsk(text);
  if (!ask) return null;
  let data;
  try { data = await lookup(ask.word, ask.from, ask.to); } catch { return null; }
  if (!data) return null;
  const target = NAMES[ask.to][ask.khmer ? 0 : 1];
  const found = [...new Set((data.matches ?? []).filter((m) => !m.missing && m.text).map((m) => m.text))];
  if (found.length) {
    return ask.khmer
      ? `«${ask.word}» ជាភាសា${target}៖ ${found.join(" / ")}`
      : `"${ask.word}" in ${target}: ${found.join(" / ")}`;
  }
  if (ask.loose) return null;
  const near = (data.suggestions ?? []).filter((m) => !m.missing && m.text).slice(0, 3)
    .map((m) => `- ${m.original} → ${m.text}`);
  const miss = ask.khmer
    ? `«${ask.word}» មិនទាន់មានក្នុងវចនានុក្រម KHOEM_AI ទេ។`
    : `"${ask.word}" is not in the KHOEM_AI dictionary yet.`;
  return near.length ? `${miss}\n${ask.khmer ? "ពាក្យជិតស្រដៀង៖" : "Close entries:"}\n${near.join("\n")}` : miss;
}
