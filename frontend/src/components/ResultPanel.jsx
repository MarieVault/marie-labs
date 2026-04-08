import React from "react";

export default function ResultPanel({ result }) {
  if (!result) return null;
  return (
    <div style={{ margin: "16px 16px 0", background: "var(--surface)", borderRadius: 14,
      border: "1px solid var(--border)", overflow: "hidden" }}>
      {result.imageUrl ? (
        <img src={result.imageUrl} alt="Generated" style={{ width: "100%", display: "block" }} />
      ) : (
        <div style={{ padding: 20, textAlign: "center", color: "var(--muted)" }}>No image generated</div>
      )}
      <div style={{ padding: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
          <span style={{ fontSize: 12, color: "var(--muted)" }}>Seed: <strong style={{ color: "var(--text)" }}>{result.seed}</strong></span>
          <button onClick={() => navigator.clipboard.writeText(result.seed?.toString())}
            style={{ fontSize: 11, color: "var(--rose-light)", background: "none", padding: "2px 8px",
              border: "1px solid var(--border)", borderRadius: 6 }}>
            Copy seed
          </button>
        </div>
        <div style={{ fontSize: 11, color: "var(--muted)", lineHeight: 1.5, wordBreak: "break-word" }}>
          <strong style={{ color: "var(--text)" }}>Full prompt:</strong> {result.fullPrompt}
        </div>
      </div>
    </div>
  );
}
