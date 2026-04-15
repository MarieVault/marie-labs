import React, { useState, useEffect, useRef } from "react";

export default function VisionLab() {
  const [models, setModels] = useState([]);
  const [selectedModels, setSelectedModels] = useState(["gemini-2.0-flash", "gpt-4o-mini", "haiku"]);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [results, setResults] = useState([]);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0, model: "" });
  const fileRef = useRef(null);
  const abortRef = useRef(false);

  useEffect(() => {
    fetch("/api/vision-models").then(r => r.json()).then(setModels).catch(() => {});
  }, []);

  const toggleModel = (key) => {
    setSelectedModels(prev =>
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    );
  };

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    setResults([]);
  };

  const handleCompare = async () => {
    if (!imageFile || selectedModels.length === 0) return;
    abortRef.current = false;
    setRunning(true);
    setResults([]);
    setProgress({ current: 0, total: selectedModels.length, model: "" });

    const collected = [];

    for (let i = 0; i < selectedModels.length; i++) {
      if (abortRef.current) break;
      const modelKey = selectedModels[i];
      const modelLabel = models.find(m => m.key === modelKey)?.label || modelKey;
      setProgress({ current: i, total: selectedModels.length, model: modelLabel });

      // Add placeholder
      setResults(prev => [...prev, { model: modelKey, modelLabel, status: "running" }]);

      try {
        const fd = new FormData();
        fd.append("image", imageFile);
        fd.append("model", modelKey);

        const res = await fetch("/api/vision/analyze", { method: "POST", body: fd });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Analysis failed");

        const result = { model: modelKey, modelLabel, tags: data.tags, time: data.time };
        collected.push(result);
        setResults([...collected]);
      } catch (e) {
        const errResult = { model: modelKey, modelLabel, error: e.message };
        collected.push(errResult);
        setResults([...collected]);
      }
    }

    setProgress({ current: selectedModels.length, total: selectedModels.length, model: "Done" });
    setRunning(false);
  };

  // Parse tags string into array for comparison
  const parseTags = (tagStr) => {
    if (!tagStr) return [];
    return tagStr.split(",").map(t => t.trim()).filter(Boolean);
  };

  // Find tags unique to a result vs others
  const getUniqueTags = (resultIdx) => {
    if (!results[resultIdx]?.tags) return new Set();
    const myTags = new Set(parseTags(results[resultIdx].tags).map(t => t.toLowerCase()));
    const otherTags = new Set();
    results.forEach((r, i) => {
      if (i !== resultIdx && r.tags) {
        parseTags(r.tags).forEach(t => otherTags.add(t.toLowerCase()));
      }
    });
    return new Set([...myTags].filter(t => !otherTags.has(t)));
  };

  return (
    <div>
      <div style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 16, marginBottom: 4 }}>Vision Lab</h2>
        <p style={{ fontSize: 13, color: "var(--text-dim)", margin: 0 }}>
          Upload a character image and compare how different models extract appearance tags.
          These tags are used in maries-choice to lock character appearance across an entire CYOA story.
        </p>
      </div>

      <div className="vision-layout">
        {/* Left: controls */}
        <div className="form-panel">
          <div className="form-section">
            <label>Character Image</label>
            <div className="ref-upload" style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}>
              <input type="file" accept="image/*" ref={fileRef} onChange={handleFile}
                style={{ width: "100%" }} />
              {imagePreview && (
                <img src={imagePreview} alt="Preview"
                  style={{ width: "100%", maxHeight: 300, objectFit: "contain", borderRadius: 8, border: "1px solid var(--border)" }} />
              )}
            </div>
          </div>

          <div className="form-section">
            <label>Models to Compare</label>
            <div className="compare-model-picker">
              {models.map(m => (
                <label key={m.key} className={selectedModels.includes(m.key) ? "checked" : ""}>
                  <input type="checkbox" checked={selectedModels.includes(m.key)}
                    onChange={() => toggleModel(m.key)} />
                  {m.label}
                </label>
              ))}
            </div>
          </div>

          {running ? (
            <div className="compare-progress">
              <span className="spinner" />
              <span>{progress.model} ({progress.current + 1}/{progress.total})</span>
              <div className="compare-progress-bar">
                <div className="compare-progress-fill"
                  style={{ width: `${(progress.current / progress.total) * 100}%` }} />
              </div>
              <button className="btn-ghost" style={{ fontSize: 11, padding: "3px 8px" }}
                onClick={() => { abortRef.current = true; }}>Cancel</button>
            </div>
          ) : (
            <button className="btn-primary" style={{ width: "100%" }}
              disabled={!imageFile || selectedModels.length === 0}
              onClick={handleCompare}>
              Compare {selectedModels.length} Models
            </button>
          )}
        </div>

        {/* Right: results */}
        <div className="vision-results">
          {results.length === 0 && !running && (
            <div className="result-placeholder">
              Upload a character image and select models to compare
            </div>
          )}

          {results.length > 0 && (
            <div className="vision-grid" style={{ gridTemplateColumns: `repeat(${Math.min(results.length, 3)}, 1fr)` }}>
              {results.map((r, i) => {
                const uniqueTags = getUniqueTags(i);
                const tags = parseTags(r.tags);

                return (
                  <div key={r.model} className="compare-card">
                    <div className="compare-card-header">
                      <span className="compare-model-label">{r.modelLabel}</span>
                      {r.time && (
                        <span style={{ fontSize: 11, color: "var(--text-dim)" }}>{r.time}ms</span>
                      )}
                    </div>

                    {r.error ? (
                      <div className="compare-error">{r.error}</div>
                    ) : r.status === "running" ? (
                      <div className="compare-pending">
                        <span className="spinner" /> Analyzing...
                      </div>
                    ) : (
                      <div className="vision-tags-area">
                        <div className="vision-tag-count">
                          {tags.length} tags
                        </div>
                        <div className="vision-tags">
                          {tags.map((tag, ti) => (
                            <span key={ti} className={`vision-tag ${uniqueTags.has(tag.toLowerCase()) ? "unique" : ""}`}>
                              {tag}
                            </span>
                          ))}
                        </div>
                        <div className="vision-raw">
                          <pre style={{ margin: 0, whiteSpace: "pre-wrap", fontSize: 11, color: "var(--text-dim)" }}>
                            {r.tags}
                          </pre>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
