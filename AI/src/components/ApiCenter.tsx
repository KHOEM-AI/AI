import { useEffect, useMemo, useState } from "react";
import { useT, pickText, useLanguageCode } from "../i18n";
import { api } from "../api/client";
import KiRegistry from "./KiRegistry";
import { ROUTES } from "../routes.generated";

type R = { method: string; path: string };
type Kind = "ok" | "need" | "deny" | "bad";
type Probe = { kind: Kind; code: string; ms: number };

const SLOW_MS = 1500;
const ICON: Record<Kind, string> = { ok: "✅", need: "⚠️", deny: "🔒", bad: "❌" };
const groupOf = (p: string) => p.split("/")[2] || "api";
const hasParam = (p: string) => /:[A-Za-z_]+/.test(p);
const errText = (e: any) =>
  `❌ ${e?.status ?? ""} ${typeof e?.message === "string" ? e.message : JSON.stringify(e?.message)}`;

async function probe(path: string): Promise<Probe> {
  const t0 = performance.now();
  const took = () => Math.round(performance.now() - t0);
  let timer: any;
  const timeout = new Promise<never>((_, rej) => {
    timer = setTimeout(() => rej({ status: "timeout" }), 8000);
  });
  const call = api(path);
  call.catch(() => {});
  try {
    const body: any = await Promise.race([call, timeout]);
    const hasErr = body && typeof body === "object" && !Array.isArray(body) && "error" in body && !body.ok;
    return { kind: hasErr ? "bad" : "ok", code: hasErr ? "error" : "200", ms: took() };
  } catch (e: any) {
    const s = e?.status;
    const kind: Kind = s === 400 ? "need" : s === 401 || s === 403 ? "deny" : "bad";
    return { kind, code: String(s ?? "ERR"), ms: took() };
  } finally {
    clearTimeout(timer);
  }
}

export default function ApiCenter({ onClose }: { onClose: () => void }) {
  const t = useT();
  const lang = useLanguageCode();
  const [routes, setRoutes] = useState<R[]>([]);
  const [source, setSource] = useState<string>("backend");
  const [group, setGroup] = useState("");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<R | null>(null);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
  const [body, setBody] = useState("{}");
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);
  const [probes, setProbes] = useState<Record<string, Probe>>({});
  const [copied, setCopied] = useState("");

  useEffect(() => {
    api<{ routes: R[] }>("/api/routes/all")
      .then((r) => setRoutes(r.routes))
      .catch((e) => setResult(errText(e)));
  }, []);

  const projects = Object.keys(ROUTES);
  const scanTotal = projects.reduce((n, p) => n + ROUTES[p].length, 0);

  const base: R[] = useMemo(
    () => (source === "backend"
      ? routes
      : source === "ALL"
        ? projects.flatMap((p) => ROUTES[p])
        : (ROUTES[source] ?? [])),
    [source, routes]
  );

  const groups = useMemo(() => [...new Set(base.map((r) => groupOf(r.path)))], [base]);
  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return base.filter((r) =>
      (!group || groupOf(r.path) === group) && (!n || r.path.toLowerCase().includes(n)));
  }, [base, group, q]);

  const isBackend = source === "backend";
  const params = sel ? sel.path.match(/:[A-Za-z_]+/g) ?? [] : [];

  const buildUrl = (r: R) => {
    let u = r.path;
    for (const p of r.path.match(/:[A-Za-z_]+/g) ?? []) u = u.replace(p, encodeURIComponent(vals[p] ?? ""));
    return query.trim() ? `${u}?${query.trim().replace(/^\?/, "")}` : u;
  };

  async function run() {
    if (!sel) return;
    if (sel.method !== "GET" &&
      !window.confirm(`${sel.method} ${buildUrl(sel)}\n${pickText(lang, "បញ្ជាក់ការហៅនេះ?", "Confirm this call?")}`)) return;
    setBusy(true);
    try {
      const opts: RequestInit = { method: sel.method };
      if (sel.method !== "GET") opts.body = body;
      setResult(JSON.stringify(await api(buildUrl(sel), opts), null, 2));
    } catch (e) { setResult(errText(e)); }
    finally { setBusy(false); }
  }

  async function checkAll() {
    const todo = shown.filter((r) => r.method === "GET" && !hasParam(r.path)).slice(0, 200);
    let i = 0;
    setBusy(true);
    setProbes({});
    const worker = async () => {
      while (i < todo.length) {
        const r = todo[i++];
        const p = await probe(r.path);
        setProbes((o) => ({ ...o, [r.path]: p }));
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    setBusy(false);
  }

  const list = Object.values(probes);
  const n = (k: Kind) => list.filter((p) => p.kind === k).length;

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      setTimeout(() => setCopied(""), 1200);
    } catch { /* ignore */ }
  };

  return (
    <div className="status-overlay">
      <style>{`
        .kic-box{border:1px solid rgba(128,128,128,.35);background:rgba(128,128,128,.10);color:inherit;border-radius:10px;padding:10px 12px;font-size:14px;width:100%;margin-top:8px}
        .kic-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center;padding:8px 4px;border-bottom:1px solid rgba(128,128,128,.2);font:13px monospace;cursor:pointer}
        .kic-m{font-weight:700;min-width:52px}
        .kic-p{flex:1;word-break:break-all}
        .kic-s{font-size:11px;opacity:.85;white-space:nowrap}
        .kic-btn{border:1px solid currentColor;background:transparent;color:inherit;border-radius:10px;padding:10px 12px;font-size:14px;width:100%;margin-top:8px;opacity:.95}
        .kic-btn:disabled{opacity:.5}
        .kic-pre{white-space:pre-wrap;word-break:break-all;font:12px monospace;max-height:40vh;overflow:auto;margin:8px 0 0;padding:10px;border-radius:10px;background:rgba(128,128,128,.12)}
      `}</style>

      <div className="status-panel">
        <div className="status-panel__head">
          <div>
            <div className="status-panel__ai-name">API Center</div>
            <div className="status-panel__meta">
              {pickText(lang, "route ទាំងអស់", "all routes")} · backend ({routes.length}) · {pickText(lang, "ស្កេនគម្រោង", "project scan")} ({scanTotal})
            </div>
          </div>
          <button className="status-panel__close" onClick={onClose} aria-label={t.close}>✕</button>
        </div>

        <select className="kic-box" value={source} onChange={(e) => { setSource(e.target.value); setGroup(""); setSel(null); setProbes({}); }}>
          <option value="backend">AI backend ({routes.length})</option>
          <option value="ALL">{pickText(lang, "គ្រប់គម្រោង", "All projects")} ({scanTotal})</option>
          {projects.map((p) => <option key={p} value={p}>{p} ({ROUTES[p].length})</option>)}
        </select>

        <select className="kic-box" value={group} onChange={(e) => setGroup(e.target.value)}>
          <option value="">{pickText(lang, "ក្រុមទាំងអស់", "All groups")}</option>
          {groups.map((g) => <option key={g} value={g}>{g}</option>)}
        </select>

        <input className="kic-box" placeholder={pickText(lang, "ស្វែងរក /api/...", "Search /api/...")} value={q} onChange={(e) => setQ(e.target.value)} />

        {isBackend && (
          <button className="kic-btn" disabled={busy} onClick={checkAll}>
            {busy ? "…" : pickText(lang, "ពិនិត្យ GET ទាំងអស់", "Check all GET")}
          </button>
        )}

        {list.length > 0 && (
          <div className="status-panel__meta" style={{ marginTop: 8 }}>
            {list.length} · ✅ {n("ok")} ⚠️ {n("need")} 🔒 {n("deny")} ❌ {n("bad")} · 🐢 {list.filter((p) => p.ms > SLOW_MS).length}
          </div>
        )}

        <KiRegistry />

        <div style={{ marginTop: 10 }}>
          {shown.map((r, i) => {
            const p = probes[r.path];
            const on = sel && sel.path === r.path && sel.method === r.method;
            return (
              <div key={r.method + r.path + i}>
                <div className="kic-row" onClick={() => {
                  if (isBackend) { setSel(r); setVals({}); setQuery(""); setResult(""); }
                  else copy(r.path);
                }}>
                  <span className="kic-m">{r.method}</span>
                  <span className="kic-p">{r.path}</span>
                  {p && <span className="kic-s">{ICON[p.kind]} {p.code} · {p.ms}ms{p.ms > SLOW_MS ? " 🐢" : ""}</span>}
                  {!isBackend && copied === r.path && <span className="kic-s">copied</span>}
                </div>
                {on && (
                  <div style={{ padding: "4px 4px 12px" }}>
                    {params.map((k) => (
                      <input key={k} className="kic-box" placeholder={k.slice(1)} value={vals[k] ?? ""} onChange={(e) => setVals((o) => ({ ...o, [k]: e.target.value }))} />
                    ))}
                    <input className="kic-box" placeholder="query: a=1&b=2" value={query} onChange={(e) => setQuery(e.target.value)} />
                    {r.method !== "GET" && (
                      <textarea className="kic-box" rows={3} value={body} onChange={(e) => setBody(e.target.value)} />
                    )}
                    <button className="kic-btn" disabled={busy} onClick={run}>
                      {busy ? "…" : `${pickText(lang, "សាក", "Run")} ${r.method} ${buildUrl(r)}`}
                    </button>
                    {result && <pre className="kic-pre">{result}</pre>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
