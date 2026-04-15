import React, { useState, useEffect, useRef } from "react";
import SceneBuilder from "./components/SceneBuilder.jsx";
import RunHistory from "./components/RunHistory.jsx";
import CompareView from "./components/CompareView.jsx";
import VisionLab from "./components/VisionLab.jsx";

const STORAGE_KEY = "pair-scene-lab-nai-key";
const NSFW_KEY = "pair-scene-lab-nsfw";
const MODEL_KEY = "pair-scene-lab-model";

export default function App() {
  const [tab, setTab] = useState("build");
  const [scenarios, setScenarios] = useState([]);
  const [models, setModels] = useState([]);
  const [selectedModel, setSelectedModel] = useState(() => localStorage.getItem(MODEL_KEY) || "gemini-2.0-flash");
  const [nsfw, setNsfw] = useState(() => localStorage.getItem(NSFW_KEY) === "true");
  const [lastResult, setLastResult] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [runs, setRuns] = useState([]);
  const [error, setError] = useState(null);
  const [naiKey, setNaiKey] = useState(() => localStorage.getItem(STORAGE_KEY) || "");
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [keyStatus, setKeyStatus] = useState(null);
  const [keyError, setKeyError] = useState(null);

  // Compare mode
  const [compareResults, setCompareResults] = useState(null);
  const [compareScene, setCompareScene] = useState(null);
  const [comparing, setComparing] = useState(false);
  const [compareProgress, setCompareProgress] = useState({ current: 0, total: 0, model: "" });
  const abortRef = useRef(false);

  const saveKey = (key) => {
    setNaiKey(key);
    setKeyStatus(null);
    setKeyError(null);
    if (key) {
      localStorage.setItem(STORAGE_KEY, key);
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  };

  const testKey = async () => {
    if (!naiKey) return;
    setKeyStatus("testing");
    setKeyError(null);
    try {
      const res = await fetch("/api/nai/validate", {
        method: "POST",
        headers: { "X-NovelAI-Key": naiKey },
      });
      const data = await res.json();
      if (data.valid) {
        setKeyStatus("valid");
      } else {
        setKeyStatus("invalid");
        setKeyError(data.error || "Key rejected");
      }
    } catch (e) {
      setKeyStatus("invalid");
      setKeyError(e.message);
    }
  };

  const fetchRuns = async () => {
    try {
      const r = await fetch("/api/runs");
      setRuns(await r.json());
    } catch {}
  };

  const fetchScenarios = async () => {
    try {
      const r = await fetch("/api/scenarios");
      setScenarios(await r.json());
    } catch {}
  };

  const fetchModels = async () => {
    try {
      const r = await fetch("/api/models");
      setModels(await r.json());
    } catch {}
  };

  const toggleNsfw = (val) => {
    setNsfw(val);
    localStorage.setItem(NSFW_KEY, val ? "true" : "false");
  };

  const changeModel = (key) => {
    setSelectedModel(key);
    localStorage.setItem(MODEL_KEY, key);
  };

  useEffect(() => { fetchScenarios(); fetchRuns(); fetchModels(); }, []);

  const handleGenerate = async (formData) => {
    setGenerating(true);
    setError(null);
    try {
      const headers = {};
      if (naiKey) headers["X-NovelAI-Key"] = naiKey;
      const res = await fetch("/api/generate", { method: "POST", body: formData, headers });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Generation failed");
      setLastResult(data);
      fetchRuns();
    } catch (e) {
      setError(e.message);
    } finally {
      setGenerating(false);
    }
  };

  const handleCompare = async ({ sourceScene, modelKeys, seed, refFiles }) => {
    abortRef.current = false;
    setComparing(true);
    setCompareScene(sourceScene);
    setCompareResults([]);
    setCompareProgress({ current: 0, total: modelKeys.length, model: "" });
    setTab("build"); // stay on build tab

    const fixedSeed = seed || Math.floor(Math.random() * 999999999);
    const results = [];

    for (let i = 0; i < modelKeys.length; i++) {
      if (abortRef.current) break;
      const modelKey = modelKeys[i];
      const modelLabel = models.find(m => m.key === modelKey)?.label || modelKey;
      setCompareProgress({ current: i, total: modelKeys.length, model: modelLabel });

      // Add a placeholder
      const placeholder = { model: modelKey, modelLabel, status: "running" };
      setCompareResults(prev => [...prev, placeholder]);

      try {
        // Step 1: Analyze
        const analyzeRes = await fetch("/api/analyze-scene", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ scene: sourceScene, model: modelKey, nsfw }),
        });
        const analyzeData = await analyzeRes.json();
        if (!analyzeRes.ok) throw new Error(analyzeData.error || "Analysis failed");

        // Step 2: Generate with analyzed tags
        const fd = new FormData();
        fd.append("base", analyzeData.base);
        fd.append("charA", analyzeData.charA);
        fd.append("charB", analyzeData.charB);
        if (analyzeData.interaction) fd.append("interaction", analyzeData.interaction);
        fd.append("seed", String(fixedSeed));
        fd.append("sourceScene", sourceScene);
        fd.append("analysisModel", modelKey);
        fd.append("analysisRaw", JSON.stringify(analyzeData.raw));
        if (nsfw) fd.append("nsfw", "1");

        const genHeaders = {};
        if (naiKey) genHeaders["X-NovelAI-Key"] = naiKey;
        const genRes = await fetch("/api/generate", { method: "POST", body: fd, headers: genHeaders });
        const genData = await genRes.json();
        if (!genRes.ok) throw new Error(genData.error || "Generation failed");

        const result = {
          model: modelKey,
          modelLabel,
          analysis: analyzeData,
          analysisTime: analyzeData.analysisTime,
          url: genData.url,
          seed: genData.seed,
          generationTime: genData.generationTime,
          payload: genData.payload,
        };
        results.push(result);
        setCompareResults([...results]);
      } catch (e) {
        const errResult = { model: modelKey, modelLabel, error: e.message };
        results.push(errResult);
        setCompareResults([...results]);
      }
    }

    setCompareProgress({ current: modelKeys.length, total: modelKeys.length, model: "Done" });
    setComparing(false);
    fetchRuns();
  };

  const cancelCompare = () => {
    abortRef.current = true;
  };

  return (
    <div className={`app ${compareResults && compareResults.length > 0 ? "app-wide" : ""}`}>
      <div className="app-header">
        <div>
          <h1>Pair Scene Lab</h1>
          <span className="subtitle">NovelAI V4 multi-character experiment</span>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <label style={{ display: "flex", alignItems: "center", gap: 4, margin: 0, cursor: "pointer", fontSize: 12, textTransform: "none", letterSpacing: 0 }}>
            <input type="checkbox" checked={nsfw} onChange={e => toggleNsfw(e.target.checked)}
              style={{ width: "auto", accentColor: "var(--danger)" }} />
            <span style={{ color: nsfw ? "var(--danger)" : "var(--text-dim)" }}>NSFW</span>
          </label>
          <button
            className="btn-ghost"
            onClick={() => setShowKeyInput(v => !v)}
            style={naiKey ? { borderColor: "var(--success)", color: "var(--success)" } : {}}
          >
            {naiKey ? "Key Set" : "Set NAI Key"}
          </button>
          <div className="tabs">
            <button className={`tab ${tab === "build" ? "active" : ""}`} onClick={() => setTab("build")}>
              Builder
            </button>
            <button className={`tab ${tab === "vision" ? "active" : ""}`} onClick={() => setTab("vision")}>
              Vision
            </button>
            <button className={`tab ${tab === "history" ? "active" : ""}`} onClick={() => setTab("history")}>
              History ({runs.length})
            </button>
          </div>
        </div>
      </div>

      {showKeyInput && (
        <div style={{
          background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10,
          padding: 14, marginBottom: 16
        }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <label style={{ margin: 0, whiteSpace: "nowrap" }}>NovelAI API Key</label>
            <input
              type="password"
              value={naiKey}
              onChange={e => saveKey(e.target.value)}
              placeholder="pst-..."
              style={{ flex: 1 }}
            />
            <button
              className="btn-primary"
              onClick={testKey}
              disabled={!naiKey || keyStatus === "testing"}
              style={{ whiteSpace: "nowrap", padding: "8px 14px" }}
            >
              {keyStatus === "testing" ? "Testing..." : "Test Key"}
            </button>
            {naiKey && (
              <button className="btn-ghost" onClick={() => saveKey("")} style={{ whiteSpace: "nowrap" }}>
                Clear
              </button>
            )}
            <button className="btn-ghost" onClick={() => setShowKeyInput(false)}>Done</button>
          </div>
          {keyStatus === "valid" && (
            <div style={{ marginTop: 8, fontSize: 13, color: "var(--success)" }}>
              Key is valid
            </div>
          )}
          {keyStatus === "invalid" && (
            <div style={{ marginTop: 8, fontSize: 13, color: "var(--danger)" }}>
              Key invalid: {keyError}
            </div>
          )}
        </div>
      )}

      {tab === "build" && (
        <>
          <SceneBuilder
            scenarios={scenarios}
            models={models}
            selectedModel={selectedModel}
            onModelChange={changeModel}
            nsfw={nsfw}
            onGenerate={handleGenerate}
            onCompare={handleCompare}
            generating={generating}
            comparing={comparing}
            compareProgress={compareProgress}
            onCancelCompare={cancelCompare}
            lastResult={lastResult}
            error={error}
            naiKey={naiKey}
          />
          {compareResults && compareResults.length > 0 && (
            <CompareView
              results={compareResults}
              sourceScene={compareScene}
              onClose={() => setCompareResults(null)}
            />
          )}
        </>
      )}

      {tab === "vision" && (
        <VisionLab />
      )}

      {tab === "history" && (
        <RunHistory runs={runs} onRefresh={fetchRuns} />
      )}
    </div>
  );
}
