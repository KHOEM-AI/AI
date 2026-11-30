import { useState } from "react";
import { useT, pickText, useLanguageCode } from "../i18n";
import {
  ENGLISH_SECTIONS, ALPHABET, VOWEL_SOUNDS, VOCABULARY, PARTS_OF_SPEECH, TENSES,
  SENTENCE_PATTERNS, DIALOGUES, PRONUNCIATION_TIPS, PHRASES, TRANSLATION_TIPS,
  LEVELS, QUIZ, STUDY_PLAN,
} from "../data/english";

const ROW = { padding: "6px 0", borderBottom: "1px solid rgba(128,128,128,.25)" } as const;

export default function EnglishCenter({ onClose }: { onClose: () => void }) {
  const t = useT();
  const lang = useLanguageCode();
  const [sec, setSec] = useState<string>(ENGLISH_SECTIONS[0].id);
  const [picked, setPicked] = useState<Record<number, number>>({});

  function body() {
    switch (sec) {
      case "alphabet":
        return (<div>
          {ALPHABET.map(([l, km, ipa]) => <div key={l} style={ROW}><b>{l}</b> - {km} - {ipa}</div>)}
          <div style={{ marginTop: 12 }}><b>Vowels</b></div>
          {VOWEL_SOUNDS.map((v) => <div key={v.letter} style={ROW}>{v.letter}: {v.short} | {v.long}</div>)}
        </div>);
      case "vocabulary":
        return (<div>{VOCABULARY.map((v) => (
          <div key={v.en} style={ROW}><b>{v.en}</b> ({v.pos}) - {v.km}<div>{v.definition}</div></div>
        ))}</div>);
      case "grammar":
        return (<div>
          {PARTS_OF_SPEECH.map((p) => <div key={p.en} style={ROW}><b>{p.en}</b> - {p.km} - {p.example}</div>)}
          <div style={{ marginTop: 12 }}><b>Tenses</b></div>
          {TENSES.map((x) => <div key={x.name} style={ROW}><b>{x.name}</b>: {x.rule}<div>{x.en} / {x.km}</div></div>)}
        </div>);
      case "sentences":
        return (<div>{SENTENCE_PATTERNS.map((s) => (
          <div key={s.type} style={ROW}><b>{s.type}</b>: {s.pattern}<div>{s.en} / {s.km}</div></div>
        ))}</div>);
      case "conversation":
        return (<div>{DIALOGUES.map((d) => (
          <div key={d.id} style={ROW}><b>{pickText(lang, d.titleKm, d.titleEn)}</b>
            {d.lines.map((l, i) => <div key={i}>{l.speaker}: {l.en} / {l.km}</div>)}
          </div>
        ))}</div>);
      case "pronunciation":
        return (<div>{PRONUNCIATION_TIPS.map((p) => (
          <div key={p.sound} style={ROW}><b>{p.sound}</b> {p.ipa}
            <div>{pickText(lang, p.tipKm, p.tipEn)}</div><div>{p.words.join(" - ")}</div>
          </div>
        ))}</div>);
      case "translation":
        return (<div>
          {PHRASES.map((p) => <div key={p.en} style={ROW}>{p.en} -&gt; {p.km}</div>)}
          <div style={{ marginTop: 12 }}><b>Tips</b></div>
          {TRANSLATION_TIPS.map((x, i) => <div key={i} style={ROW}>{pickText(lang, x.km, x.en)} ({x.example})</div>)}
        </div>);
      case "examples":
        return (<div>
          {LEVELS.map((l) => <div key={l.id} style={ROW}><b>{pickText(lang, l.km, l.en)}</b> - {l.goal}</div>)}
          <div style={{ marginTop: 12 }}><b>Quiz</b></div>
          {QUIZ.map((q, qi) => (
            <div key={qi} style={ROW}>{q.question}
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {q.choices.map((c, ci) => (
                  <button key={ci} onClick={() => setPicked((p) => ({ ...p, [qi]: ci }))}>
                    {c} {picked[qi] === undefined ? "" : ci === q.answer ? "\u2713" : picked[qi] === ci ? "\u2717" : ""}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div style={{ marginTop: 12 }}><b>Study plan</b></div>
          {STUDY_PLAN.map((s, i) => <div key={i} style={ROW}>{i + 1}. {s}</div>)}
        </div>);
      default:
        return null;
    }
  }

  return (
    <div className="status-overlay" role="dialog" aria-label="English Learning">
      <div className="status-panel">
        <div className="status-panel__head">
          <div><div className="status-panel__ai-name">{pickText(lang, "រៀនភាសាអង់គ្លេស", "English Learning")}</div></div>
          <button className="status-panel__close" onClick={onClose} aria-label={t.close}>{"\u2715"}</button>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, margin: "12px 0" }}>
          {ENGLISH_SECTIONS.map((s, i) => (
            <button key={s.id} onClick={() => setSec(s.id)} style={{ fontWeight: sec === s.id ? 700 : 400 }}>
              {i + 1}. {pickText(lang, s.titleKm, s.titleEn)}
            </button>
          ))}
        </div>
        <div className="status-panel__meta">{body()}</div>
      </div>
    </div>
  );
}
