import React, { useState } from "react";

const SAMPLERS = ["k_euler_ancestral", "k_euler", "k_dpmpp_2s_ancestral", "k_dpmpp_2m", "k_dpmpp_sde"];

export default function PromptPanel({ onGenerate, generating }) {
  const [scene, setScene] = useState("");
  const [charTags, setCharTags] = useState("");
  const [sceneTags, setSceneTags] = useState("");
  const [compTags, setCompTags] = useState("");
  const [negPrompt, setNegPrompt] = useState("worst quality, low quality, blurry, bad anatomy");
  const [seed, setSeed] = useState("");
  const [lockSeed, setLockSeed] = useState(false);
  const [steps, setSteps] = useState(23);
  const [guidance, setGuidance] = useState(5.0);
  const [sampler, setSampler] = useState("k_euler_ancestral");
  const [suggesting, setSuggesting] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [showParams, setShowParams] = useState(false);

  const handleSuggest = async () => {
    if (!scene.trim()) return;
    setSuggesting(true);
    try {
      const res = await fetch("/api/suggest", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sceneDescription: scene, characterTags: charTags })
      });
      const data = await res.json();
      if (data.characterTags && !charTags.trim()) setCharTags(data.characterTags);
      if (data.sceneTags) setSceneTags(data.sceneTags);
      if (data.compositionTags) setCompTags(data.compositionTags);
      if (data.negativePrompt) setNegPrompt(data.negativePrompt);
    } finally { setSuggesting(false); }
  };

  const handleAnalyze = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAnalyzing(true);
    try {
      const form = new FormData();
      form.append("image", file);
      const res = await fetch("/api/analyze", { method: "POST", body: form });
      const data = await res.json();
      if (data.characterTags) setCharTags(data.characterTags);
    } finally { setAnalyzing(false); }
  };

  const handleGenerate = () => {
    onGenerate({
      sceneDescription: scene, characterTags: charTags,
      sceneTags, compositionTags: compTags, negativePrompt: negPrompt,
      seed: lockSeed && seed ? parseInt(seed) : null,
      steps, guidance, sampler
    });
  };

  return (
    <div style={{ padding: "0 16px" }}>

      {/* Scene description */}
      <Section label="Scene Description">
        <textarea value={scene} onChange={e => setScene(e.target.value)} rows={3}
          placeholder="Describe what's happening in this scene..."
          style={textareaStyle} />
        <button onClick={handleSuggest} disabled={suggesting || !scene.trim()}
          style={{ ...btnStyle, background: "var(--surface)", color: "var(--rose-light)",
            border: "1px solid var(--border)", marginTop: 8, width: "100%",
            opacity: (suggesting || !scene.trim()) ? 0.5 : 1 }}>
          {suggesting ? "✨ Asking Sonnet..." : "✨ Suggest Tags"}
        </button>
      </Section>

      {/* Character tags */}
      <Section label="Character Tags" hint="Locked per session for consistency">
        <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
          <label style={{ ...btnStyle, background: "var(--surface)", border: "1px solid var(--border)",
            color: analyzing ? "var(--muted)" : "var(--text)", flex: 1, textAlign: "center" }}>
            {analyzing ? "🔍 Analysing..." : "📷 Upload Reference"}
            <input type="file" accept="image/*" onChange={handleAnalyze} style={{ display: "none" }} />
          </label>
        </div>
        <textarea value={charTags} onChange={e => setCharTags(e.target.value)} rows={3}
          placeholder="1girl, long pink hair, blue eyes, white dress..."
          style={textareaStyle} />
      </Section>

      {/* Scene tags */}
      <Section label="Scene Tags">
        <textarea value={sceneTags} onChange={e => setSceneTags(e.target.value)} rows={2}
          placeholder="forest, night, moonlight, fog..."
          style={textareaStyle} />
      </Section>

      {/* Composition tags */}
      <Section label="Composition Tags">
        <textarea value={compTags} onChange={e => setCompTags(e.target.value)} rows={2}
          placeholder="eye level, wide shot, shallow depth of field..."
          style={textareaStyle} />
      </Section>

      {/* Negative prompt */}
      <Section label="Negative Prompt">
        <textarea value={negPrompt} onChange={e => setNegPrompt(e.target.value)} rows={2}
          style={textareaStyle} />
      </Section>

      {/* Parameters (collapsible) */}
      <button onClick={() => setShowParams(v => !v)}
        style={{ ...btnStyle, background: "none", color: "var(--muted)", fontSize: 13,
          marginBottom: 8, width: "100%", textAlign: "left" }}>
        {showParams ? "▲" : "▼"} Generation Parameters
      </button>

      {showParams && (
        <div style={{ background: "var(--surface)", borderRadius: 12, padding: 14,
          border: "1px solid var(--border)", marginBottom: 16 }}>
          <Row label="Seed">
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input value={seed} onChange={e => setSeed(e.target.value)}
                placeholder="Random" type="number"
                style={{ ...inputStyle, flex: 1 }} />
              <button onClick={() => setLockSeed(v => !v)}
                style={{ ...btnStyle, padding: "8px 12px",
                  background: lockSeed ? "var(--rose)" : "var(--border)",
                  color: "white", fontSize: 12, borderRadius: 8 }}>
                {lockSeed ? "🔒 Locked" : "🔓 Free"}
              </button>
            </div>
          </Row>
          <Row label={`Steps: ${steps}`}>
            <input type="range" min={10} max={50} value={steps}
              onChange={e => setSteps(+e.target.value)} style={{ width: "100%" }} />
          </Row>
          <Row label={`Guidance: ${guidance}`}>
            <input type="range" min={1} max={10} step={0.5} value={guidance}
              onChange={e => setGuidance(+e.target.value)} style={{ width: "100%" }} />
          </Row>
          <Row label="Sampler">
            <select value={sampler} onChange={e => setSampler(e.target.value)}
              style={{ ...inputStyle, width: "100%" }}>
              {SAMPLERS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </Row>
        </div>
      )}

      {/* Full prompt preview */}
      <div style={{ background: "var(--surface)", borderRadius: 10, padding: 12,
        border: "1px solid var(--border)", marginBottom: 16, fontSize: 12, color: "var(--muted)" }}>
        <div style={{ fontWeight: 700, marginBottom: 4, color: "var(--text)" }}>Full Prompt Preview</div>
        <div style={{ wordBreak: "break-word", lineHeight: 1.5 }}>
          {[charTags, sceneTags, compTags, "detailed, high quality"].filter(Boolean).join(", ") || "—"}
        </div>
      </div>

      <button onClick={handleGenerate} disabled={generating || !charTags}
        style={{ ...btnStyle, width: "100%", padding: 16, fontSize: 17, fontWeight: 800,
          background: generating ? "var(--border)" : "var(--rose)",
          color: "white", borderRadius: 14,
          opacity: (!charTags) ? 0.4 : 1 }}>
        {generating ? "⏳ Generating..." : "🎨 Generate"}
      </button>
      {!charTags && <p style={{ fontSize:12, color:"var(--muted)", textAlign:"center", marginTop:6 }}>Add character tags to generate</p>}
    </div>
  );
}

function Section({ label, hint, children }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: "var(--rose-light)", textTransform: "uppercase", letterSpacing: "0.5px" }}>{label}</span>
        {hint && <span style={{ fontSize: 11, color: "var(--muted)" }}>{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function Row({ label, children }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 4 }}>{label}</div>
      {children}
    </div>
  );
}

const textareaStyle = {
  width: "100%", padding: "10px 12px", borderRadius: 10,
  border: "1px solid var(--border)", background: "var(--bg)",
  color: "var(--text)", fontSize: 13, resize: "vertical", lineHeight: 1.5
};

const inputStyle = {
  padding: "8px 12px", borderRadius: 8,
  border: "1px solid var(--border)", background: "var(--bg)",
  color: "var(--text)", fontSize: 13
};

const btnStyle = {
  padding: "10px 16px", borderRadius: 10, fontSize: 14,
  fontWeight: 600, transition: "opacity 0.15s"
};
