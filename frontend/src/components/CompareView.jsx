import React, { useState } from "react";

export default function CompareView({ results, onClose, sourceScene }) {
  const [expandedPayload, setExpandedPayload] = useState(null);

  if (!results || results.length === 0) return null;

  return (
    <div className="compare-view">
      <div className="compare-header">
        <h2>Model Comparison ({results.length} results)</h2>
        {sourceScene && (
          <div className="compare-scene">{sourceScene}</div>
        )}
        <button className="btn-ghost" onClick={onClose}>Close</button>
      </div>

      <div className="compare-grid" style={{ gridTemplateColumns: `repeat(${results.length}, 1fr)` }}>
        {results.map((r, i) => (
          <div key={i} className="compare-card">
            <div className="compare-card-header">
              <span className="compare-model-label">{r.modelLabel || r.model || "Raw Tags"}</span>
              {r.error ? (
                <span style={{ fontSize: 11, color: "var(--danger)" }}>Failed</span>
              ) : (
                <span style={{ fontSize: 11, color: "var(--text-dim)" }}>
                  {r.analysisTime && `${r.analysisTime}ms analysis`}
                  {r.analysisTime && r.generationTime && " + "}
                  {r.generationTime && `${(r.generationTime / 1000).toFixed(1)}s gen`}
                </span>
              )}
            </div>

            {r.error ? (
              <div className="compare-error">{r.error}</div>
            ) : r.url ? (
              <div className="compare-image-wrap">
                <img src={r.url} alt={`${r.model} result`} />
              </div>
            ) : (
              <div className="compare-pending">
                <span className="spinner" /> Generating...
              </div>
            )}

            {/* Analysis output */}
            {r.analysis && (
              <div className="compare-tags">
                <div className="compare-tag-row">
                  <strong>Base:</strong> <span>{r.analysis.base}</span>
                </div>
                <div className="compare-tag-row">
                  <strong>A:</strong> <span>{r.analysis.charA}</span>
                </div>
                <div className="compare-tag-row">
                  <strong>B:</strong> <span>{r.analysis.charB}</span>
                </div>
                {r.analysis.interaction && (
                  <div className="compare-tag-row">
                    <strong>Inter:</strong> <span>{r.analysis.interaction}</span>
                  </div>
                )}
              </div>
            )}

            {/* Seed + payload toggle */}
            {r.seed && (
              <div className="compare-meta">
                <span>Seed: {r.seed}</span>
                {r.payload && (
                  <button className="btn-ghost" style={{ fontSize: 10, padding: "2px 6px" }}
                    onClick={() => setExpandedPayload(expandedPayload === i ? null : i)}>
                    {expandedPayload === i ? "Hide" : "Payload"}
                  </button>
                )}
              </div>
            )}

            {expandedPayload === i && r.payload && (
              <pre className="compare-payload">{JSON.stringify(r.payload, null, 2)}</pre>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
