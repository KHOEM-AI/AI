// 01 Alphabet & Phonetics | អក្សរ និងសំឡេង
// [letter, Khmer approximation of the letter name, IPA of the letter name]
export const ALPHABET: [string, string, string][] = [
  ["A", "ឯ", "/eɪ/"], ["B", "ប៊ី", "/biː/"], ["C", "ស៊ី", "/siː/"], ["D", "ឌី", "/diː/"],
  ["E", "អ៊ី", "/iː/"], ["F", "អេហ្វ", "/ɛf/"], ["G", "ជី", "/dʒiː/"], ["H", "អេច", "/eɪtʃ/"],
  ["I", "អាយ", "/aɪ/"], ["J", "ជេ", "/dʒeɪ/"], ["K", "ខេ", "/keɪ/"], ["L", "អែល", "/ɛl/"],
  ["M", "អែម", "/ɛm/"], ["N", "អែន", "/ɛn/"], ["O", "អូ", "/oʊ/"], ["P", "ភី", "/piː/"],
  ["Q", "គីវ", "/kjuː/"], ["R", "អា", "/ɑːr/"], ["S", "អេស", "/ɛs/"], ["T", "ធី", "/tiː/"],
  ["U", "យូ", "/juː/"], ["V", "វី", "/viː/"], ["W", "ដាប៊លយូ", "/ˈdʌbəl.juː/"], ["X", "អិចស៍", "/ɛks/"],
  ["Y", "វាយ", "/waɪ/"], ["Z", "ហ្ស៊ី", "/ziː/"],
];

export const VOWELS = ["A", "E", "I", "O", "U"];

export const VOWEL_SOUNDS = [
  { letter: "A", short: "cat /æ/", long: "cake /eɪ/" },
  { letter: "E", short: "bed /ɛ/", long: "see /iː/" },
  { letter: "I", short: "sit /ɪ/", long: "bike /aɪ/" },
  { letter: "O", short: "hot /ɒ/", long: "go /oʊ/" },
  { letter: "U", short: "cup /ʌ/", long: "cute /juː/" },
];
