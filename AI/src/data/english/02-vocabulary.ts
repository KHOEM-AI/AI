// 02 Vocabulary | វាក្យសព្ទ និងនិយមន័យ
export interface VocabItem { en: string; km: string; pos: string; definition: string; }

export const VOCABULARY: VocabItem[] = [
  { en: "hello", km: "សួស្តី", pos: "interjection", definition: "a greeting used when meeting someone" },
  { en: "thank you", km: "អរគុណ", pos: "phrase", definition: "words used to show you are grateful" },
  { en: "water", km: "ទឹក", pos: "noun", definition: "a clear liquid people drink" },
  { en: "house", km: "ផ្ទះ", pos: "noun", definition: "a building where people live" },
  { en: "school", km: "សាលា", pos: "noun", definition: "a place where students learn" },
  { en: "friend", km: "មិត្តភក្តិ", pos: "noun", definition: "a person you like and trust" },
  { en: "family", km: "គ្រួសារ", pos: "noun", definition: "parents, children and close relatives" },
  { en: "book", km: "សៀវភៅ", pos: "noun", definition: "pages with writing that you read" },
  { en: "teacher", km: "គ្រូ", pos: "noun", definition: "a person who teaches students" },
  { en: "student", km: "សិស្ស", pos: "noun", definition: "a person who studies at a school" },
  { en: "work", km: "ការងារ", pos: "noun", definition: "a job or activity you do for pay" },
  { en: "day", km: "ថ្ងៃ", pos: "noun", definition: "the time when it is light" },
  { en: "night", km: "យប់", pos: "noun", definition: "the time when it is dark" },
  { en: "eat", km: "ញ៉ាំ", pos: "verb", definition: "to put food in your mouth and swallow" },
  { en: "drink", km: "ផឹក", pos: "verb", definition: "to take liquid into your mouth and swallow" },
  { en: "go", km: "ទៅ", pos: "verb", definition: "to move from one place to another" },
  { en: "come", km: "មក", pos: "verb", definition: "to move toward the speaker" },
  { en: "good", km: "ល្អ", pos: "adjective", definition: "of high quality or pleasant" },
  { en: "big", km: "ធំ", pos: "adjective", definition: "large in size" },
  { en: "small", km: "តូច", pos: "adjective", definition: "little in size" },
];
