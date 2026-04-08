import React, { useState, useEffect } from "react";
import PromptPanel from "./components/PromptPanel.jsx";
import ResultPanel from "./components/ResultPanel.jsx";
import RunHistory from "./components/RunHistory.jsx";

export default function App() {
  const [tab, setTab] = useState("prompt"); // prompt | history
  const [lastResult, setLastResult] = useState(null);
  const [runs, setRuns] = useState([]);
  const [generating, setGenerating] = useState(false);

  const fetchRuns = async () => {
    const r = await fetch("/api/runs");
    setRuns(await r.json());
  };

  useEffect(() => { fetchRuns(); }, []);

  const handleGenerate = async (params) => {
    setGenerating(true);
    try {
      const res = await fetch("/api/generate", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params)
      });
      const data = await res.json();
      setLastResult(data);
      fetchRuns();
    } catch (e) {
      console.error(e);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div style={{ maxWidth: 600, margin: "0 auto", padding: "0 0 40px" }}>
      {/* Header */}
      <div style={{ padding: "16px 16px 0", borderBottom: "1px solid var(--border)", marginBottom: 16 }}>
        <div style={{ fontSize: 22, fontWeight: 800, color: "var(--rose-light)", marginBottom: 12 }}>
          🧪 Marie Labs
        </div>
        <div style={{ display: "flex", gap: 8, paddingBottom: 0 }}>
          {["prompt", "history"].map(t => (
            <button key={t} onClick={() => setTab(t)} style={{
              padding: "8px 18px", borderRadius: "10px 10px 0 0",
              background: tab === t ? "var(--surface)" : "transparent",
              color: tab === t ? "var(--rose-light)" : "var(--muted)",
              fontWeight: 700, fontSize: 14, borderBottom: tab === t ? "2px solid var(--rose)" : "none"
            }}>
              {t === "prompt" ? "⚗️ Prompt Studio" : `📂 History (${runs.length})`}
            </button>
          ))}
        </div>
      </div>

      {tab === "prompt" && (
        <>
          <PromptPanel onGenerate={handleGenerate} generating={generating} />
          {lastResult && <ResultPanel result={lastResult} />}
        </>
      )}

      {tab === "history" && (
        <RunHistory runs={runs} onRefresh={fetchRuns} />
      )}
    </div>
  );
}
