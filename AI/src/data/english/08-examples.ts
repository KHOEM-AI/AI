// 08 Examples & Learning | ឧទាហរណ៍ និងការរៀន
export const LEVELS = [
  { id: "beginner", en: "Beginner", km: "កម្រិតដំបូង", goal: "alphabet, greetings, 100 basic words" },
  { id: "elementary", en: "Elementary", km: "កម្រិតបឋម", goal: "simple sentences, present and past tense" },
  { id: "intermediate", en: "Intermediate", km: "កម្រិតមធ្យម", goal: "everyday conversation, longer texts" },
];

export interface QuizItem { question: string; choices: string[]; answer: number; }

export const QUIZ: QuizItem[] = [
  { question: "Which word means ទឹក?", choices: ["water", "house", "book"], answer: 0 },
  { question: "She ___ rice every day.", choices: ["eat", "eats", "eating"], answer: 1 },
  { question: "Choose the correct past tense of go.", choices: ["goed", "went", "gone"], answer: 1 },
  { question: "Which is a question?", choices: ["I read a book.", "Do you like tea?", "Please sit down."], answer: 1 },
];

export const STUDY_PLAN = ["Learn 5 new words", "Read 3 example sentences", "Say one dialogue aloud", "Take the quiz"];
