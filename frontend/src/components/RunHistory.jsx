import React, { useState } from "react";

export default function RunHistory({ runs, onRefresh }) {
  const [lightbox, setLightbox] = useState(null);
  const [expanded, setExpanded] = useState(null);
  const [favOnly, setFavOnly] = useState(false);

  const deleteRun = async (id) => {
    await fetch(`/api/runs/${id}`, { method: "DELETE" });
    onRefresh();
  };

  const toggleFav = async (id) => {
    await fetch(`/api/runs/${id}/favorite`, { method: "PATCH" });
    onRefresh();
  };

  const displayed = favOnly ? runs.filter(r => r.favorited) : runs;

  if (!runs.length) return (
    <div style={{ padding: 32, textAlign: "center", color: "var(--muted)" }}>
      No runs yet — generate something!
    </div>
  );

  return (
    <div style={{ padding: "0 16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <div style={{ display: "flex", gap: 8 }}>
          <span style={{ fontSize: 13, color: "var(--muted)" }}>{displayed.length} runs</span>
          <button onClick={() => setFavOnly(v => !v)} style={{
            fontSize: 12, padding: "3px 10px", borderRadius: 8, border: "1px solid var(--border)",
            background: favOnly ? "var(--rose)" : "none",
            color: favOnly ? "white" : "var(--muted)"
          }}>
            ♥ Favourites
          </button>
        </div>
        <button onClick={onRefresh} style={{ fontSize: 12, color: "var(--rose-light)", background: "none",
          border: "1px solid var(--border)", padding: "4px 10px", borderRadius: 8 }}>↻ Refresh</button>
      </div>

      {favOnly && displayed.length === 0 && (
        <div style={{ padding: 24, textAlign: "center", color: "var(--muted)" }}>No favourites yet — heart some runs!</div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        {displayed.map(run => (
          <div key={run.id} style={{ background: "var(--surface)", borderRadius: 12,
            border: "1px solid var(--border)", overflow: "hidden" }}>
            {run.imageUrl ? (
              <img src={run.imageUrl} alt="" onClick={() => setLightbox(run)}
                style={{ width: "100%", aspectRatio: "2/3", objectFit: "cover", cursor: "pointer" }} />
            ) : (
              <div style={{ width: "100%", aspectRatio: "2/3", background: "var(--border)",
                display: "flex", alignItems: "center", justifyContent: "center", color: "var(--muted)", fontSize: 11 }}>
                No image
              </div>
            )}
            <div style={{ padding: "8px 10px" }}>
              <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 4 }}>
                Seed: <span style={{ color: "var(--text)" }}>{run.seed}</span>
              </div>
              <div style={{ fontSize: 11, color: "var(--muted)", overflow: "hidden",
                whiteSpace: "nowrap", textOverflow: "ellipsis", marginBottom: 6 }}>
                {run.scene_description || run.full_prompt?.slice(0, 40) + "..."}
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <button onClick={() => setExpanded(expanded === run.id ? null : run.id)}
                  style={{ flex: 1, fontSize: 11, padding: "4px 6px", borderRadius: 6,
                    background: "var(--border)", color: "var(--text)" }}>
                  {expanded === run.id ? "▲" : "▼"} Details
                </button>
                <button onClick={() => toggleFav(run.id)}
                  style={{ fontSize: 14, padding: "4px 8px", borderRadius: 6,
                    background: run.favorited ? "var(--rose)" : "none",
                    color: run.favorited ? "white" : "var(--muted)",
                    border: "1px solid var(--border)" }}>
                  ♥
                </button>
                <button onClick={() => deleteRun(run.id)}
                  style={{ fontSize: 11, padding: "4px 8px", borderRadius: 6,
                    background: "none", color: "var(--muted)", border: "1px solid var(--border)" }}>
                  🗑
                </button>
              </div>
              {expanded === run.id && (
                <div style={{ marginTop: 8, fontSize: 11, color: "var(--muted)", lineHeight: 1.6 }}>
                  {run.character_tags && <div><strong>Char:</strong> {run.character_tags}</div>}
                  {run.scene_tags && <div><strong>Scene:</strong> {run.scene_tags}</div>}
                  {run.composition_tags && <div><strong>Comp:</strong> {run.composition_tags}</div>}
                  <div><strong>Steps:</strong> {run.steps} · <strong>Guidance:</strong> {run.guidance}</div>
                  <div><strong>Sampler:</strong> {run.sampler}</div>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Lightbox */}
      {lightbox && (
        <div onClick={() => setLightbox(null)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.9)", zIndex: 100,
            display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
            padding: 16 }}>
          <img src={lightbox.imageUrl} alt=""
            style={{ maxWidth: "95vw", maxHeight: "70vh", objectFit: "contain", borderRadius: 8, marginBottom: 12 }} />
          <div style={{ background: "var(--surface)", borderRadius: 10, padding: 12,
            maxWidth: 400, width: "100%", fontSize: 12, color: "var(--muted)" }}>
            <div style={{ color: "var(--text)", fontWeight: 700, marginBottom: 4 }}>Seed: {lightbox.seed}</div>
            <div style={{ wordBreak: "break-word", lineHeight: 1.5 }}>{lightbox.full_prompt}</div>
          </div>
        </div>
      )}
    </div>
  );
}
