// Translation questions in chat ("ផ្ទះ ជាភាសាអង់គ្លេសថាម៉េច", "translate house to khmer").
// Answers come from the KHOEM_AI dictionary (/api/dictionary). Offline, no model.
// en, km, zh have words, phrases and colors; the other languages mostly have app (UI) words.
// code, Khmer name, English name — the 53 languages that have translation data in KHOEM_AI.
const TABLE = `
en អង់គ្លេស English|km ខ្មែរ Khmer|zh ចិន Chinese|ja ជប៉ុន Japanese|ko កូរ៉េ Korean|th ថៃ Thai
vi វៀតណាម Vietnamese|lo ឡាវ Lao|my ភូមា Burmese|id ឥណ្ឌូណេស៊ី Indonesian|ms ម៉ាឡេ Malay|fil ហ្វីលីពីន Filipino
hi ហិណ្ឌី Hindi|bn បង់ក្លាដែស Bengali|ta តាមីល Tamil|ur អ៊ូរឌូ Urdu|ne នេប៉ាល់ Nepali|si ស៊ីនហាឡា Sinhala
ar អារ៉ាប់ Arabic|he ហេប្រូ Hebrew|fa ពែរ្ស Persian|tr ទួរគី Turkish|ru រុស្ស៊ី Russian|uk អ៊ុយក្រែន Ukrainian
fr បារាំង French|de អាល្លឺម៉ង់ German|es អេស្ប៉ាញ Spanish|pt ព័រទុយហ្គាល់ Portuguese|it អ៊ីតាលី Italian|nl ហូឡង់ Dutch
sv ស៊ុយអែត Swedish|da ដាណឺម៉ាក Danish|nb ន័រវេស Norwegian|fi ហ្វាំងឡង់ Finnish|pl ប៉ូឡូញ Polish|cs ឆែក Czech
sk ស្លូវ៉ាគី Slovak|sl ស្លូវេនី Slovenian|hr ក្រូអាត Croatian|sr ស៊ែប៊ី Serbian|bg ប៊ុលហ្គារី Bulgarian|ro រូម៉ានី Romanian
hu ហុងគ្រី Hungarian|el ក្រិក Greek|lt លីទុយអានី Lithuanian|lv ឡាតវី Latvian|et អេស្តូនី Estonian|ka ហ្សកហ្ស៊ី Georgian
hy អាមេនី Armenian|kk កាហ្សាក់ Kazakh|uz អ៊ូសបេគ Uzbek|mn ម៉ុងហ្គោល Mongolian|sw ស្វាហ៊ីលី Swahili
`.trim().split(/[|\n]/).map((row) => row.split(" "));
const LANGS = Object.fromEntries(TABLE.flatMap(([code, km, en]) => [[km, code], [en.toLowerCase(), code]]));
const NAMES = Object.fromEntries(TABLE.map(([code, km, en]) => [code, [km, en]]));
// longest first, so a short name never wins over a longer one that starts the same way
const alt = (i) => `(${TABLE.map((row) => row[i]).sort((a, b) => b.length - a.length).join("|")})`;
const KM = alt(1);
const EN = alt(2);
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
