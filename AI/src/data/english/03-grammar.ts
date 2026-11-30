// 03 Grammar | វេយ្យាករណ៍
export const PARTS_OF_SPEECH = [
  { en: "noun", km: "នាម", example: "book" },
  { en: "pronoun", km: "សព្វនាម", example: "he" },
  { en: "verb", km: "កិរិយាសព្ទ", example: "read" },
  { en: "adjective", km: "គុណនាម", example: "big" },
  { en: "adverb", km: "កិរិយាវិសេសន៍", example: "quickly" },
  { en: "preposition", km: "បុព្វបទ", example: "on" },
  { en: "conjunction", km: "ឈ្នាប់", example: "and" },
];

export const TENSES = [
  { name: "Present simple", rule: "subject + verb (add -s for he/she/it)", en: "She eats rice.", km: "នាងញ៉ាំបាយ។" },
  { name: "Present continuous", rule: "subject + am/is/are + verb-ing", en: "She is eating rice.", km: "នាងកំពុងញ៉ាំបាយ។" },
  { name: "Past simple", rule: "subject + verb-ed (or irregular form)", en: "She ate rice.", km: "នាងបានញ៉ាំបាយ។" },
  { name: "Future simple", rule: "subject + will + base verb", en: "She will eat rice.", km: "នាងនឹងញ៉ាំបាយ។" },
];
