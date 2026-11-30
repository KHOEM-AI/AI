// KEI English knowledge base - 8 sections
import { EnglishSection } from "./types";

export * from "./types";
export * from "./01-alphabet";
export * from "./02-vocabulary";
export * from "./03-grammar";
export * from "./04-sentences";
export * from "./05-conversation";
export * from "./06-pronunciation";
export * from "./07-translation";
export * from "./08-examples";

export const ENGLISH_SECTIONS: EnglishSection[] = [
  { id: "alphabet", titleEn: "Alphabet & Phonetics", titleKm: "អក្សរ និងសំឡេង" },
  { id: "vocabulary", titleEn: "Vocabulary", titleKm: "វាក្យសព្ទ និងនិយមន័យ" },
  { id: "grammar", titleEn: "Grammar", titleKm: "វេយ្យាករណ៍" },
  { id: "sentences", titleEn: "Sentences", titleKm: "ប្រយោគ និងរចនាសម្ព័ន្ធ" },
  { id: "conversation", titleEn: "Conversation", titleKm: "ការសន្ទនា" },
  { id: "pronunciation", titleEn: "Pronunciation", titleKm: "ការបញ្ចេញសំឡេង" },
  { id: "translation", titleEn: "Translation", titleKm: "ការបកប្រែ" },
  { id: "examples", titleEn: "Examples & Learning", titleKm: "ឧទាហរណ៍ និងការរៀន" },
];
