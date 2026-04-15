import React, { useState, useRef } from "react";

function shuffleArray(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const VISIBLE_SCENARIO_COUNT = 4;

export default function SceneBuilder({ scenarios, models, selectedModel, onModelChange, nsfw, onGenerate, onCompare, generating, comparing, compareProgress, onCancelCompare, lastResult, error, naiKey }) {
  // Pipeline state
  const [step, setStep] = useState("idle"); // idle | scene | tags | ready
  const [sourceScene, setSourceScene] = useState("");
  const [sourceGenre, setSourceGenre] = useState(null);
  const [geminiRaw, setGeminiRaw] = useState(null);

  // Inspiration shuffle
  const [visibleScenarios, setVisibleScenarios] = useState([]);
  const scenariosRef = React.useRef(scenarios);

  React.useEffect(() => {
    if (scenarios.length > 0 && (scenariosRef.current !== scenarios || visibleScenarios.length === 0)) {
      scenariosRef.current = scenarios;
      setVisibleScenarios(shuffleArray(scenarios).slice(0, VISIBLE_SCENARIO_COUNT));
    }
  }, [scenarios]);

  const reshuffleScenarios = () => {
    setVisibleScenarios(shuffleArray(scenarios).slice(0, VISIBLE_SCENARIO_COUNT));
  };

  // Form state
  const [selectedScenario, setSelectedScenario] = useState(null);
  const [base, setBase] = useState("");
  const [charA, setCharA] = useState("");
  const [charB, setCharB] = useState("");
  const [interaction, setInteraction] = useState("");
  const [seed, setSeed] = useState("");
  const refAInput = useRef(null);
  const refBInput = useRef(null);
  const [refAPrev, setRefAPrev] = useState(null);
  const [refBPrev, setRefBPrev] = useState(null);

  const [analysisModel, setAnalysisModel] = useState(null);
  const [analysisTime, setAnalysisTime] = useState(null);
  const [rolling, setRolling] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [showPayload, setShowPayload] = useState(false);

  // Compare mode
  const [compareModels, setCompareModels] = useState(() =>
    ["gemini-2.0-flash", "gemini-2.5-flash"]
  );

  const toggleCompareModel = (key) => {
    setCompareModels(prev =>
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    );
  };

  const handleCompare = () => {
    if (!sourceScene || compareModels.length === 0) return;
    onCompare({
      sourceScene,
      modelKeys: compareModels,
      seed: seed.trim() ? parseInt(seed.trim(), 10) : null,
      refFiles: null,
    });
  };

  const loadScenario = (s) => {
    setSelectedScenario(s.id);
    setBase(s.base);
    const aAction = s.charA.defaultAction ? `, ${s.charA.defaultAction}` : "";
    const bAction = s.charB.defaultAction ? `, ${s.charB.defaultAction}` : "";
    setCharA(s.charA.tags + aAction);
    setCharB(s.charB.tags + bAction);
    setInteraction(s.interaction || "");
    setSourceScene("");
    setSourceGenre(null);
    setGeminiRaw(null);
    setStep("ready");
  };

  const handleRefFile = (e, setter) => {
    const file = e.target.files?.[0];
    setter(file ? URL.createObjectURL(file) : null);
  };

  // Step 1: Roll a random scene
  const handleRoll = async () => {
    setRolling(true);
    setStep("idle");
    setGeminiRaw(null);
    setAnalysisModel(null);
    setAnalysisTime(null);
    setBase(""); setCharA(""); setCharB(""); setInteraction("");
    try {
      const headers = { "Content-Type": "application/json" };
      if (naiKey) headers["X-NovelAI-Key"] = naiKey;
      const res = await fetch("/api/roll-scene", {
        method: "POST", headers,
        body: JSON.stringify({ nsfw }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setSourceScene(data.scene);
      setSourceGenre(data.genre);
      setSelectedScenario("random");
      setStep("scene");
    } catch (e) {
      alert("Roll failed: " + e.message);
    } finally {
      setRolling(false);
    }
  };

  // Step 2: Analyze scene with selected model
  const handleAnalyze = async () => {
    if (!sourceScene) return;
    setAnalyzing(true);
    try {
      const res = await fetch("/api/analyze-scene", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scene: sourceScene, model: selectedModel, nsfw }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setBase(data.base);
      setCharA(data.charA);
      setCharB(data.charB);
      setInteraction(data.interaction || "");
      setGeminiRaw(data.raw);
      setAnalysisModel(data.model);
      setAnalysisTime(data.analysisTime);
      setStep("tags");
    } catch (e) {
      alert("Analysis failed: " + e.message);
    } finally {
      setAnalyzing(false);
    }
  };

  // Step 3: Generate
  const handleSubmit = () => {
    if (!base.trim() || !charA.trim() || !charB.trim()) return;
    const fd = new FormData();
    fd.append("base", base.trim());
    fd.append("charA", charA.trim());
    fd.append("charB", charB.trim());
    if (interaction.trim()) fd.append("interaction", interaction.trim());
    if (seed.trim()) fd.append("seed", seed.trim());
    if (sourceScene) fd.append("sourceScene", sourceScene);
    if (analysisModel) fd.append("analysisModel", analysisModel);
    if (geminiRaw) fd.append("analysisRaw", JSON.stringify(geminiRaw));
    if (nsfw) fd.append("nsfw", "1");
    if (refAInput.current?.files?.[0]) fd.append("refA", refAInput.current.files[0]);
    if (refBInput.current?.files?.[0]) fd.append("refB", refBInput.current.files[0]);
    onGenerate(fd);
  };

  const goCustom = () => {
    setSelectedScenario(null);
    setBase(""); setCharA(""); setCharB(""); setInteraction("");
    setSourceScene(""); setSourceGenre(null); setGeminiRaw(null);
    setStep("ready");
  };

  return (
    <div className="builder-layout">
      {/* Left: form */}
      <div className="form-panel">
        {/* Mode selector */}
        <div className="form-section">
          <label>Need Inspiration?</label>
          <div className="scenario-select">
            {visibleScenarios.map(s => (
              <button key={s.id} className={`scenario-btn ${selectedScenario === s.id ? "active" : ""}`}
                onClick={() => loadScenario(s)}>{s.name}</button>
            ))}
            <button className="scenario-btn shuffle-btn" onClick={reshuffleScenarios}
              title="Show different suggestions">&#x21bb;</button>
          </div>
          <div className="scenario-select" style={{ marginTop: 6 }}>
            <button className={`scenario-btn ${selectedScenario === "random" ? "active" : ""}`}
              onClick={handleRoll} disabled={rolling}>
              {rolling ? "Rolling..." : "Random"}
            </button>
            <button className={`scenario-btn ${selectedScenario === null ? "active" : ""}`}
              onClick={goCustom}>Custom</button>
          </div>
        </div>

        {/* Analysis model selector */}
        <div className="form-section">
          <label>Analysis Model</label>
          <select value={selectedModel} onChange={e => onModelChange(e.target.value)}>
            {models.map(m => (
              <option key={m.key} value={m.key}>{m.label} ({m.provider})</option>
            ))}
            {models.length === 0 && <option value="gemini-2.0-flash">Gemini 2.0 Flash</option>}
          </select>
        </div>

        {/* Step 1: Scene text (random flow) */}
        {sourceScene && (
          <div className="pipeline-step">
            <div className="step-header">
              <span className="step-badge">1</span>
              <span className="step-label">GLM-4-6 Scene {sourceGenre ? `(${sourceGenre})` : ""}</span>
              {nsfw && <span style={{ fontSize: 10, color: "var(--danger)", fontWeight: 600 }}>NSFW</span>}
              <button className="btn-ghost" style={{ marginLeft: "auto", fontSize: 11, padding: "3px 8px" }}
                onClick={handleRoll} disabled={rolling}>{rolling ? "..." : "Reroll"}</button>
            </div>
            <div className="step-content scene-text">{sourceScene}</div>
            {step === "scene" && (
              <button className="btn-primary" style={{ marginTop: 8, width: "100%" }}
                onClick={handleAnalyze} disabled={analyzing}>
                {analyzing ? <><span className="spinner" />Analyzing...</> : `Analyze with ${models.find(m => m.key === selectedModel)?.label || selectedModel}`}
              </button>
            )}
          </div>
        )}

        {/* Step 2: Model analysis result */}
        {geminiRaw && (
          <div className="pipeline-step">
            <div className="step-header">
              <span className="step-badge">2</span>
              <span className="step-label">{analysisModel || "Model"} Analysis</span>
              {analysisTime && <span style={{ fontSize: 11, color: "var(--text-dim)" }}>{analysisTime}ms</span>}
              <button className="btn-ghost" style={{ marginLeft: "auto", fontSize: 11, padding: "3px 8px" }}
                onClick={handleAnalyze} disabled={analyzing}>{analyzing ? "..." : "Re-analyze"}</button>
            </div>
            <div className="step-content">
              <pre className="raw-json">{JSON.stringify(geminiRaw, null, 2)}</pre>
            </div>
          </div>
        )}

        {/* Editable tag fields (always shown when we have tags) */}
        {(step === "tags" || step === "ready" || selectedScenario) && (
          <>
            <div className="form-section">
              <label>Scene (base caption)</label>
              <textarea value={base} onChange={e => setBase(e.target.value)}
                placeholder="environment, lighting, composition tags" rows={2} />
              <span style={{ fontSize: 11, color: "var(--text-dim)" }}>
                Count tags (1girl, 1boy) auto-added from character captions
              </span>
            </div>

            <div className="char-panel">
              <h3>Character A (left, source)</h3>
              <div className="form-section">
                <label>Tags</label>
                <textarea value={charA} onChange={e => setCharA(e.target.value)}
                  placeholder="girl, long red hair, green eyes, source#handshake" rows={2} />
              </div>
              <div className="form-section">
                <label>Reference Image (optional)</label>
                <div className="ref-upload">
                  <input type="file" accept="image/*" ref={refAInput} onChange={e => handleRefFile(e, setRefAPrev)} />
                  {refAPrev && <img src={refAPrev} className="ref-preview" alt="ref A" />}
                </div>
              </div>
            </div>

            <div className="char-panel">
              <h3>Character B (right, target)</h3>
              <div className="form-section">
                <label>Tags</label>
                <textarea value={charB} onChange={e => setCharB(e.target.value)}
                  placeholder="boy, short black hair, leather armor, target#handshake" rows={2} />
              </div>
              <div className="form-section">
                <label>Reference Image (optional)</label>
                <div className="ref-upload">
                  <input type="file" accept="image/*" ref={refBInput} onChange={e => handleRefFile(e, setRefBPrev)} />
                  {refBPrev && <img src={refBPrev} className="ref-preview" alt="ref B" />}
                </div>
              </div>
            </div>

            <div className="form-row">
              <div className="form-section">
                <label>Interaction</label>
                <input value={interaction} onChange={e => setInteraction(e.target.value)}
                  placeholder="hug, fighting, hand_holding..." />
              </div>
              <div className="form-section">
                <label>Seed</label>
                <input value={seed} onChange={e => setSeed(e.target.value)}
                  placeholder="Random" type="number" />
              </div>
            </div>

            <div className="generate-bar">
              <button className="btn-primary"
                disabled={generating || comparing || !base.trim() || !charA.trim() || !charB.trim()}
                onClick={handleSubmit}>
                {generating ? <><span className="spinner" />Generating...</> : "Generate Pair Scene"}
              </button>
            </div>
          </>
        )}

        {/* Compare models section */}
        {sourceScene && (
          <div className="pipeline-step" style={{ borderColor: "var(--accent)" }}>
            <div className="step-header" style={{ marginBottom: 6 }}>
              <span className="step-badge" style={{ background: "var(--success)" }}>vs</span>
              <span className="step-label">Compare Models</span>
            </div>
            <div style={{ fontSize: 12, color: "var(--text-dim)", marginBottom: 8 }}>
              Same scene + same seed, different analysis models. Runs sequentially.
            </div>
            <div className="compare-model-picker">
              {models.map(m => (
                <label key={m.key} className={compareModels.includes(m.key) ? "checked" : ""}>
                  <input type="checkbox" checked={compareModels.includes(m.key)}
                    onChange={() => toggleCompareModel(m.key)} />
                  {m.label}
                </label>
              ))}
            </div>
            {comparing ? (
              <div className="compare-progress" style={{ marginTop: 10 }}>
                <span className="spinner" />
                <span>{compareProgress.model} ({compareProgress.current + 1}/{compareProgress.total})</span>
                <div className="compare-progress-bar">
                  <div className="compare-progress-fill"
                    style={{ width: `${(compareProgress.current / compareProgress.total) * 100}%` }} />
                </div>
                <button className="btn-ghost" style={{ fontSize: 11, padding: "3px 8px" }}
                  onClick={onCancelCompare}>Cancel</button>
              </div>
            ) : (
              <button className="btn-primary" style={{ marginTop: 10, width: "100%" }}
                disabled={compareModels.length < 2 || !sourceScene}
                onClick={handleCompare}>
                Compare {compareModels.length} Models
              </button>
            )}
          </div>
        )}

        {error && (
          <div style={{ color: "var(--danger)", fontSize: 13, padding: "8px 0" }}>{error}</div>
        )}
      </div>

      {/* Right: result + payload inspector */}
      <div className="result-area">
        {lastResult?.url ? (
          <>
            <div className="result-image-wrap">
              <img src={lastResult.url} alt="Generated pair scene" />
              {generating && (
                <div className="generating-overlay">
                  <span className="spinner" /> Generating new image...
                </div>
              )}
              <div className="result-meta">
                <span>
                  Seed: {lastResult.seed}
                  {lastResult.generationTime && <> | {(lastResult.generationTime / 1000).toFixed(1)}s</>}
                </span>
                <button className="btn-ghost" style={{ fontSize: 11, padding: "3px 10px" }}
                  onClick={() => setShowPayload(v => !v)}>
                  {showPayload ? "Hide Payload" : "Show Payload"}
                </button>
              </div>
            </div>
            {showPayload && lastResult.payload && (
              <div className="payload-inspector">
                <h3>Exact NovelAI Payload</h3>
                <pre>{JSON.stringify(lastResult.payload, null, 2)}</pre>
              </div>
            )}
          </>
        ) : (
          <div className="result-placeholder">
            {generating
              ? <><span className="spinner" /> Generating...</>
              : "Select a scenario, roll a random scene, or build custom"
            }
          </div>
        )}
      </div>
    </div>
  );
}
