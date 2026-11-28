import { useEffect, useState } from "react";
import { iqaiContentUrl, listMedia, type IqaiMedia } from "../api/client";

type Cast = { name: string; voice: string; imageId: string };
type Ep = { title: string; script: string };
const AGES = ["toddler", "child", "nephew", "younger", "young", "older", "middle", "uncle", "elder"];
const VOICES = ["male", "female"].flatMap((g) => AGES.flatMap((a) => ["soft", "firm"].map((c) => `${g}_${a}_${c}`)));
const KEY = "khoem-series-v1";
const W = 720, H = 1280;
const pick = (j: any) => (j && j.data !== undefined ? j.data : j);

async function call(method: string, path: string, body?: unknown) {
  const r = await fetch("/iqai" + path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(String(j?.error?.message ?? j?.error ?? "HTTP " + r.status));
  return pick(j);
}

async function job(type: string, params: object, label: string, log: (s: string) => void) {
  const j = await call("POST", "/jobs", { type, params });
  for (;;) {
    await new Promise((r) => setTimeout(r, 3000));
    const s = await call("GET", "/jobs/" + j.id);
    log(`${label}: ${Math.round((s.progress || 0) * 100)}%`);
    if (s.status === "done") return s.result.mediaId as string;
    if (s.status === "failed" || s.status === "cancelled") throw new Error(`${label}: ${s.error?.message ?? s.status}`);
  }
}

function scenesOf(ep: Ep, cast: Cast[]) {
  const out: object[] = [];
  for (const raw of ep.script.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(/^([^:：]{1,30})[:：]\s*(.+)$/);
    const c = m ? cast.find((x) => x.name.trim() && x.name.trim() === m[1].trim()) : undefined;
    const say = c && m ? m[2] : line;
    out.push({ ...(c?.imageId ? { imageId: c.imageId } : {}), text: say, say, voice: c?.voice, seconds: 4 });
  }
  return out;
}

const box: React.CSSProperties = { background: "rgba(255,255,255,0.06)", borderRadius: 10, padding: 12, marginBottom: 12 };
const btn: React.CSSProperties = { padding: "8px 14px", borderRadius: 8, border: "none", background: "#4f7cff", color: "#fff", fontSize: 15 };
const fld: React.CSSProperties = { width: "100%", boxSizing: "border-box", borderRadius: 8, padding: 8, fontSize: 15, marginBottom: 6 };

export default function SeriesStudio({ onBack }: { onBack: () => void }) {
  const saved = (() => { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch { return null; } })();
  const [cast, setCast] = useState<Cast[]>(saved?.cast ?? [{ name: "", voice: "male_young_firm", imageId: "" }]);
  const [eps, setEps] = useState<Ep[]>(saved?.eps ?? [{ title: "ភាគ 1", script: "" }]);
  const [images, setImages] = useState<IqaiMedia[]>([]);
  const [log, setLog] = useState("");
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<{ title: string; id: string }[]>([]);

  useEffect(() => {
    listMedia().then((l) => setImages(l.filter((m) => m.type === "image"))).catch(() => setLog("⚠️ មិនអាចភ្ជាប់ IQ-AI"));
  }, []);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify({ cast, eps })); } catch { /* optional */ } }, [cast, eps]);

  const setC = (i: number, p: Partial<Cast>) => setCast((o) => o.map((c, k) => (k === i ? { ...c, ...p } : c)));
  const setE = (i: number, p: Partial<Ep>) => setEps((o) => o.map((e, k) => (k === i ? { ...e, ...p } : e)));

  async function render() {
    setBusy(true); setOut([]);
    try {
      const ids: string[] = [];
      const done: { title: string; id: string }[] = [];
      for (const [i, ep] of eps.entries()) {
        const scenes = scenesOf(ep, cast);
        if (!scenes.length) continue;
        if (scenes.length > 30) throw new Error(`ភាគ ${i + 1}: ${scenes.length} ឈុត (អតិបរមា 30)`);
        const id = await job("video.story", { scenes, width: W, height: H }, `ភាគ ${i + 1}`, setLog);
        ids.push(id); done.push({ title: ep.title || `ភាគ ${i + 1}`, id }); setOut([...done]);
      }
      if (ids.length > 1) {
        let level = ids;
        while (level.length > 1) {
          const next: string[] = [];
          for (let k = 0; k < level.length; k += 10) {
            const g = level.slice(k, k + 10);
            next.push(g.length === 1 ? g[0] : await job("video.merge", { ids: g, width: W, height: H }, "merge", setLog));
          }
          level = next;
        }
        done.push({ title: "ទាំងអស់ · Full", id: level[0] }); setOut([...done]);
      }
      setLog(ids.length ? "✔ រួចរាល់" : "គ្មានឈុតសម្រាប់ render");
    } catch (e) { setLog("⚠️ " + (e instanceof Error ? e.message : String(e))); }
    setBusy(false);
  }

  return (
    <div style={{ padding: 12, color: "#eee", maxWidth: 720, margin: "0 auto" }}>
      <button style={{ ...btn, background: "#444", marginBottom: 12 }} onClick={onBack}>← Home</button>
      <h3>🎭 Series Studio · រឿងភាគ</h3>

      <div style={box}>
        <b>១. តួអង្គ · Cast</b>
        {cast.map((c, i) => (
          <div key={i} style={{ marginTop: 8 }}>
            <input style={fld} placeholder="ឈ្មោះ" value={c.name} onChange={(e) => setC(i, { name: e.target.value })} />
            <select style={fld} value={c.voice} onChange={(e) => setC(i, { voice: e.target.value })}>
              {VOICES.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
            <select style={fld} value={c.imageId} onChange={(e) => setC(i, { imageId: e.target.value })}>
              <option value="">(គ្មានរូប · text card)</option>
              {images.map((m) => <option key={m.id} value={m.id}>{m.filename}</option>)}
            </select>
            <button style={{ ...btn, background: "#444" }} onClick={() => setCast((o) => o.filter((_, k) => k !== i))}>លុប</button>
          </div>
        ))}
        <div><button style={{ ...btn, marginTop: 8 }} onClick={() => setCast((o) => [...o, { name: "", voice: "female_young_soft", imageId: "" }])}>+ តួអង្គ</button></div>
      </div>

      <div style={box}>
        <b>២. ភាគ · Episodes</b>
        {eps.map((ep, i) => (
          <div key={i} style={{ marginTop: 8 }}>
            <input style={fld} value={ep.title} onChange={(e) => setE(i, { title: e.target.value })} />
            <textarea style={fld} rows={6} placeholder={"ឈ្មោះ: ឃ្លា\nបន្ទាត់គ្មានឈ្មោះ = អ្នកនិទាន"} value={ep.script} onChange={(e) => setE(i, { script: e.target.value })} />
            <button style={{ ...btn, background: "#444" }} onClick={() => setEps((o) => o.filter((_, k) => k !== i))}>លុបភាគ</button>
          </div>
        ))}
        <div><button style={{ ...btn, marginTop: 8 }} onClick={() => setEps((o) => [...o, { title: `ភាគ ${o.length + 1}`, script: "" }])}>+ ភាគ</button></div>
      </div>

      <button style={btn} disabled={busy} onClick={render}>🎬 Render</button>
      {log && <div style={{ margin: "8px 0" }}>{log}</div>}
      {out.map((o) => (
        <div key={o.id} style={box}>
          <b>{o.title}</b>
          <video src={iqaiContentUrl(o.id)} controls style={{ width: "100%", borderRadius: 8, marginTop: 6 }} />
        </div>
      ))}
    </div>
  );
}
