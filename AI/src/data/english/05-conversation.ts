// 05 Conversation | ការសន្ទនា
export interface DialogueLine { speaker: "A" | "B"; en: string; km: string; }
export interface Dialogue { id: string; titleEn: string; titleKm: string; lines: DialogueLine[]; }

export const DIALOGUES: Dialogue[] = [
  { id: "greeting", titleEn: "Greeting", titleKm: "ការស្វាគមន៍", lines: [
    { speaker: "A", en: "Hello! How are you?", km: "សួស្តី! អ្នកសុខសប្បាយទេ?" },
    { speaker: "B", en: "I am fine, thank you. And you?", km: "ខ្ញុំសុខសប្បាយ អរគុណ។ ចុះអ្នកវិញ?" },
  ] },
  { id: "introduction", titleEn: "Introduction", titleKm: "ការណែនាំខ្លួន", lines: [
    { speaker: "A", en: "What is your name?", km: "តើអ្នកឈ្មោះអ្វី?" },
    { speaker: "B", en: "My name is Sok. Nice to meet you.", km: "ខ្ញុំឈ្មោះសុខ។ រីករាយដែលបានស្គាល់អ្នក។" },
  ] },
  { id: "help", titleEn: "Asking for help", titleKm: "ស្នើសុំជំនួយ", lines: [
    { speaker: "A", en: "Excuse me, can you help me?", km: "សូមទោស តើអ្នកអាចជួយខ្ញុំបានទេ?" },
    { speaker: "B", en: "Of course.", km: "ប្រាកដណាស់។" },
  ] },
  { id: "shopping", titleEn: "Shopping", titleKm: "ការទិញទំនិញ", lines: [
    { speaker: "A", en: "How much is this?", km: "នេះថ្លៃប៉ុន្មាន?" },
    { speaker: "B", en: "It is five dollars.", km: "វាថ្លៃប្រាំដុល្លារ។" },
  ] },
];
