// Reads pasted Termux output and explains the problems in Khmer. Rule-based, offline.
// It only reads text: it never runs a command and never suggests a destructive one.
const TERMINAL = /^\s*(?:[^\n$]{0,80}~[^\n$]{0,80}\$ |[✔✘⚠✓✖❯] |npm (?:ERR!|error)|> [\w@.-]+@\d|remote: |fatal: |error: |\$ [\w.\/~-]|[A-Z]?[a-z]*Error: |curl: |\s+at [\w.<>]+ \()/m;
const SECRET = /\b(?:ghp_|gho_|github_pat_|sk-)[\w-]{8,}|\b\d{8,10}:[\w-]{30,}|((?:token|key|secret|password)["']?\s*[=:]\s*)\S+|(Bearer\s+)\S+/gi;

const RULES = [
  { re: /EADDRINUSE|address already in use/i, title: "Port មានគេប្រើរួចហើយ (EADDRINUSE)",
    help: "មានកម្មវិធីមួយទៀតកំពុងកាន់ port នេះ។ រកមើលវាដោយ: ps -ef | grep node" },
  { re: /got 000|ERR_CONNECTION_REFUSED|ECONNREFUSED|Connection refused/i, title: "ភ្ជាប់ទៅ service មិនបាន",
    help: "service នោះមិនទាន់ដំណើរការ ឬបានឈប់។ បើកវាដោយ: ai ឬ bash ~/ai-project/AI/ai.sh" },
  { re: /got 502|\b502 Bad Gateway/i, title: "502: service ខាងក្រោយមិនឆ្លើយ",
    help: "service ដែលត្រូវបញ្ជូនបន្តទៅ មិនដំណើរការ។ ពិនិត្យ log របស់វា។" },
  { re: /got 40[13]\b|\b40[13] (?:Unauthorized|Forbidden)/i, title: "401/403: គ្មានសិទ្ធិ",
    help: "ពិនិត្យថា .env មាន token ត្រឹមត្រូវ។ កុំ paste token ចូល chat។" },
  { re: /got 404\b/i, title: "404: រកមិនឃើញ",
    help: "ផ្លូវ (URL) ខុស ឬមានកម្មវិធីផ្សេងកំពុងកាន់ port នោះ។" },
  { re: /Cannot find (?:module|package)|ERR_MODULE_NOT_FOUND/i, title: "ខ្វះ package ឬ file",
    help: "ចូល folder របស់ project រួច run: npm install" },
  { re: /command not found/i, title: "រកមិនឃើញ command",
    help: "ពិនិត្យអក្ខរាវិរុទ្ធ ឬកម្មវិធីនោះមិនទាន់បានដំឡើង (pkg install ...)។" },
  { re: /No such file or directory|\bENOENT\b/i, title: "រកមិនឃើញ file ឬ folder",
    help: "ពិនិត្យ path ដោយ: ls" },
  { re: /No test suite found/i, title: "vitest រក test មិនឃើញ",
    help: "file test នោះប្រហែលប្រើ node:test ជំនួស vitest។" },
  { re: /signal 9/i, title: "Android បានបិទដំណើរការ (signal 9)",
    help: "ប្រព័ន្ធទូរស័ព្ទបានសម្លាប់វា។ សាកបើក service តិចជាងមុន។" },
  { re: /^fatal:|^error: (?:patch|failed)|CONFLICT \(|\[rejected\]/im, title: "Git មានបញ្ហា",
    help: "run: git status ហើយកុំប្រើ --force ឬ --no-verify។" },
  { general: true, re: /(?:Tests?\s+|ℹ fail |# fail )[1-9]\d*\s*(?:failed)?$|Failed (?:Suites|Tests) [1-9]|✘|\bFAIL\b/m, title: "មាន test ឬការពិនិត្យបរាជ័យ",
    help: "មើលបន្ទាត់ខាងក្រោម ដើម្បីដឹងថាមួយណាបរាជ័យ។" },
];

const redact = (line) => line.replace(SECRET, (_m, a, b) => (a || b || "") + "[លាក់]");

export function analyzeLog(text) {
  const s = String(text ?? "");
  if (s.split("\n").length < 3 || /^\s*(?:\/|#)/.test(s) || !TERMINAL.test(s)) return null;
  const lines = s.split("\n").map((l) => l.trim()).filter(Boolean);
  const found = [];
  const explained = new Set();
  for (const rule of RULES) {
    // the general "something failed" rule only reports lines no other rule explained
    const hits = lines.filter((l) => rule.re.test(l) && !(rule.general && explained.has(l)));
    hits.forEach((l) => explained.add(l));
    if (hits.length) found.push({ ...rule, count: hits.length, samples: [...new Set(hits)].slice(0, 3).map((l) => redact(l).slice(0, 160)) });
  }
  return found;
}

/** Returns a reply, or null when the message is not terminal output. */
export function logReply(text) {
  const found = analyzeLog(text);
  if (found === null) return null;
  if (!found.length) return "ខ្ញុំបានអានលទ្ធផលនេះ ហើយមិនឃើញកំហុសដែលខ្ញុំស្គាល់ទេ។";
  const parts = found.map((f, i) =>
    `${i + 1}. ${f.title} (${f.count} បន្ទាត់)\n${f.samples.map((l) => "   > " + l).join("\n")}\n   👉 ${f.help}`);
  return `ឃើញបញ្ហា ${found.length} ប្រភេទ៖\n\n${parts.join("\n\n")}`;
}
