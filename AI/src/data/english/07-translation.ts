// 07 Translation | ការបកប្រែ
export interface PhrasePair { en: string; km: string; }

export const PHRASES: PhrasePair[] = [
  { en: "Good morning.", km: "អរុណសួស្តី។" },
  { en: "Thank you very much.", km: "អរគុណច្រើន។" },
  { en: "I do not understand.", km: "ខ្ញុំមិនយល់ទេ។" },
  { en: "Please speak slowly.", km: "សូមនិយាយយឺតៗ។" },
  { en: "Where is the toilet?", km: "បន្ទប់ទឹកនៅឯណា?" },
  { en: "I am hungry.", km: "ខ្ញុំឃ្លាន។" },
  { en: "I love you.", km: "ខ្ញុំស្រលាញ់អ្នក។" },
  { en: "See you tomorrow.", km: "ជួបគ្នាថ្ងៃស្អែក។" },
];

export const TRANSLATION_TIPS = [
  { en: "English adjective comes before the noun; Khmer after it.", km: "ភាសាអង់គ្លេសដាក់គុណនាមមុននាម ភាសាខ្មែរដាក់ពីក្រោយ។", example: "big house = ផ្ទះធំ" },
  { en: "Khmer verbs do not change form; use បាន, កំពុង, នឹង for tense.", km: "កិរិយាសព្ទខ្មែរមិនប្ដូររូប ប្រើ បាន កំពុង នឹង ដើម្បីបង្ហាញកាល។", example: "ate = បានញ៉ាំ" },
];
