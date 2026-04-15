import React, { useState } from "react";

function StarRating({ value, onChange }) {
  return (
    <div style={{ display: "inline-flex", gap: 2 }}>
      {[1, 2, 3, 4, 5].map(n => (
        <button key={n} onClick={() => onChange(value === n ? 0 : n)}
          style={{
            background: "none", border: "none", padding: 0, cursor: "pointer",
            fontSize: 16, color: n <= value ? "#f5c542" : "var(--border)",
          }}>
          {n <= value ? "\u2605" : "\u2606"}
        </button>
      ))}
    </div>
  );
}

function TagIssueEditor({ issues, onSave }) {
  const [items, setItems] = useState(issues || []);
  const [newTag, setNewTag] = useState("");
  const [newIssue, setNewIssue] = useState("");

  const add = () => {
    if (!newTag.trim()) return;
    const updated = [...items, { tag: newTag.trim(), issue: newIssue.trim(), severity: "warn" }];
    setItems(updated);
    onSave(updated);
    setNewTag("");
    setNewIssue("");
  };

  const remove = (idx) => {
    const updated = items.filter((_, i) => i !== idx);
    setItems(updated);
    onSave(updated);
  };

  return (
    <div style={{ marginTop: 6 }}>
      {items.map((item, i) => (
        <div key={i} style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 4,
          background: "var(--surface2)", borderRadius: 4, padding: "4px 8px", fontSize: 12 }}>
          <span style={{ color: "var(--danger)", fontWeight: 600 }}>{item.tag}</span>
          <span style={{ color: "var(--text-dim)", flex: 1 }}>{item.issue}</span>
          <button className="btn-ghost" style={{ fontSize: 10, padding: "2px 6px" }}
            onClick={() => remove(i)}>x</button>
        </div>
      ))}
      <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
        <input value={newTag} onChange={e => setNewTag(e.target.value)}
          placeholder="Tag name" style={{ width: 100, fontSize: 12, padding: "4px 6px" }} />
        <input value={newIssue} onChange={e => setNewIssue(e.target.value)}
          placeholder="Issue (e.g. too strong, wrong style)" style={{ flex: 1, fontSize: 12, padding: "4px 6px" }}
          onKeyDown={e => e.key === "Enter" && add()} />
        <button className="btn-primary" style={{ fontSize: 11, padding: "4px 8px" }} onClick={add}>Flag</button>
      </div>
    </div>
  );
}

export default function RunHistory({ runs, onRefresh }) {
  const [lightbox, setLightbox] = useState(null);
  const [expanded, setExpanded] = useState(null);
  const [favOnly, setFavOnly] = useState(false);
  const [editingNotes, setEditingNotes] = useState(null);
  const [showTagIssues, setShowTagIssues] = useState(null);
  const [tagReport, setTagReport] = useState(null);

  const deleteRun = async (id) => {
    await fetch(`/api/runs/${id}`, { method: "DELETE" });
    onRefresh();
  };

  const toggleFav = async (id) => {
    await fetch(`/api/runs/${id}/favorite`, { method: "PATCH" });
    onRefresh();
  };

  const saveNotes = async (id, notes) => {
    await fetch(`/api/runs/${id}/notes`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notes }),
    });
    setEditingNotes(null);
    onRefresh();
  };

  const setRating = async (id, rating) => {
    await fetch(`/api/runs/${id}/rating`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rating }),
    });
    onRefresh();
  };

  const saveTagIssues = async (id, issues) => {
    await fetch(`/api/runs/${id}/tag-issues`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ issues }),
    });
    onRefresh();
  };

  const loadTagReport = async () => {
    try {
      const r = await fetch("/api/tag-issues");
      setTagReport(await r.json());
    } catch {}
  };

  const displayed = favOnly ? runs.filter(r => r.favorited) : runs;

  if (!runs.length) return <div className="empty-state">No runs yet -- generate something!</div>;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span style={{ fontSize: 13, color: "var(--text-dim)" }}>{displayed.length} runs</span>
          <button
            className={`btn-ghost ${favOnly ? "active" : ""}`}
            style={favOnly ? { borderColor: "var(--accent)", color: "var(--accent)" } : {}}
            onClick={() => setFavOnly(v => !v)}
          >
            Favourites
          </button>
          <button className="btn-ghost" onClick={() => { loadTagReport(); setShowTagIssues(null); }}>
            Tag Report
          </button>
        </div>
        <button className="btn-ghost" onClick={onRefresh}>Refresh</button>
      </div>

      {/* Tag issues aggregate report */}
      {tagReport && (
        <div style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10,
          padding: 14, marginBottom: 16 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <h3 style={{ fontSize: 14 }}>Tag Issue Report ({tagReport.totalRuns} runs with flagged tags)</h3>
            <button className="btn-ghost" style={{ fontSize: 11, padding: "3px 8px" }}
              onClick={() => setTagReport(null)}>Close</button>
          </div>
          {tagReport.tags.length === 0 ? (
            <div style={{ color: "var(--text-dim)", fontSize: 13 }}>No tags flagged yet. Use the tag flag tool on run cards to report issues.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {tagReport.tags.map(t => (
                <div key={t.tag} style={{ background: "var(--surface2)", borderRadius: 6, padding: "8px 12px" }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <span style={{ color: "var(--danger)", fontWeight: 600, fontSize: 13 }}>{t.tag}</span>
                    <span style={{ fontSize: 11, color: "var(--text-dim)" }}>flagged {t.count}x</span>
                    <span style={{ fontSize: 11, color: "var(--text-dim)" }}>
                      models: {[...new Set(t.runs.map(r => r.model).filter(Boolean))].join(", ") || "n/a"}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 2 }}>
                    {[...new Set(t.issues.filter(Boolean))].join(" | ")}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {favOnly && displayed.length === 0 && (
        <div className="empty-state">No favourites yet</div>
      )}

      <div className="history-grid">
        {displayed.map(run => {
          let tagIssues = [];
          try { tagIssues = typeof run.tag_issues === "string" ? JSON.parse(run.tag_issues) : (run.tag_issues || []); } catch {}

          return (
            <div key={run.id} className="history-card">
              {run.image_filename ? (
                <img
                  src={`/media/generated/${run.image_filename}`}
                  alt=""
                  onClick={() => setLightbox(run)}
                />
              ) : (
                <div style={{ aspectRatio: "3/2", background: "var(--surface2)", display: "flex",
                  alignItems: "center", justifyContent: "center", color: "var(--text-dim)", fontSize: 12 }}>
                  No image
                </div>
              )}

              <div className="history-card-body">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <strong>Seed:</strong> {run.seed}
                    {run.has_refs ? " | refs" : ""}
                    {run.interaction ? ` | ${run.interaction}` : ""}
                  </div>
                  <StarRating value={run.rating || 0} onChange={v => setRating(run.id, v)} />
                </div>
                <div style={{ fontSize: 11, color: "var(--text-dim)", marginTop: 2 }}>
                  {run.analysis_model && <span>{run.analysis_model}</span>}
                  {run.generation_time_ms && <span> | {(run.generation_time_ms / 1000).toFixed(1)}s</span>}
                  {run.nsfw ? <span style={{ color: "var(--danger)" }}> | NSFW</span> : null}
                </div>
                <div className="tags"><strong>A:</strong> {run.char_a}</div>
                <div className="tags"><strong>B:</strong> {run.char_b}</div>

                {tagIssues.length > 0 && (
                  <div style={{ marginTop: 4 }}>
                    {tagIssues.map((ti, i) => (
                      <span key={i} style={{ display: "inline-block", background: "rgba(224,82,82,0.15)",
                        color: "var(--danger)", fontSize: 10, padding: "1px 6px", borderRadius: 4,
                        marginRight: 4, marginBottom: 2 }}>
                        {ti.tag}
                      </span>
                    ))}
                  </div>
                )}

                {expanded === run.id && (
                  <div style={{ marginTop: 8, lineHeight: 1.6 }}>
                    {run.source_scene && (
                      <div style={{ background: "var(--surface2)", borderRadius: 6, padding: 8, marginBottom: 6, fontSize: 12, color: "var(--text)" }}>
                        <strong>Source Scene:</strong> {run.source_scene}
                      </div>
                    )}
                    <div><strong>Base:</strong> {run.base}</div>
                    <div><strong>Size:</strong> {run.width}x{run.height}</div>

                    {/* Tag issue editor */}
                    <div style={{ marginTop: 8 }}>
                      <strong style={{ fontSize: 12, color: "var(--danger)" }}>Flag Tag Issues:</strong>
                      <TagIssueEditor issues={tagIssues} onSave={issues => saveTagIssues(run.id, issues)} />
                    </div>

                    <div className="history-notes">
                      <strong>Notes:</strong>
                      {editingNotes === run.id ? (
                        <div style={{ marginTop: 4 }}>
                          <textarea
                            defaultValue={run.notes || ""}
                            id={`notes-${run.id}`}
                            rows={2}
                          />
                          <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
                            <button className="btn-ghost" style={{ fontSize: 11, padding: "3px 8px" }}
                              onClick={() => {
                                const val = document.getElementById(`notes-${run.id}`).value;
                                saveNotes(run.id, val);
                              }}>Save</button>
                            <button className="btn-ghost" style={{ fontSize: 11, padding: "3px 8px" }}
                              onClick={() => setEditingNotes(null)}>Cancel</button>
                          </div>
                        </div>
                      ) : (
                        <span onClick={() => setEditingNotes(run.id)} style={{ cursor: "pointer", marginLeft: 4 }}>
                          {run.notes || "(click to add)"}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="history-card-actions">
                <button className="btn-ghost"
                  onClick={() => setExpanded(expanded === run.id ? null : run.id)}>
                  {expanded === run.id ? "Less" : "Details"}
                </button>
                <button className={`fav-star ${run.favorited ? "active" : ""}`}
                  onClick={() => toggleFav(run.id)}>
                  {run.favorited ? "Fav'd" : "Fav"}
                </button>
                <button className="btn-danger" onClick={() => deleteRun(run.id)}>Delete</button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Lightbox */}
      {lightbox && (
        <div onClick={() => setLightbox(null)} style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.92)", zIndex: 100,
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
          padding: 16, cursor: "pointer"
        }}>
          <img
            src={`/media/generated/${lightbox.image_filename}`}
            alt=""
            style={{ maxWidth: "95vw", maxHeight: "75vh", objectFit: "contain", borderRadius: 8, marginBottom: 16 }}
          />
          <div style={{ background: "var(--surface)", borderRadius: 10, padding: 14,
            maxWidth: 600, width: "100%", fontSize: 12, color: "var(--text-dim)" }}
            onClick={e => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <div>
                <strong>Seed:</strong> {lightbox.seed}
                {lightbox.interaction && <> | <strong>Interaction:</strong> {lightbox.interaction}</>}
                {lightbox.generation_time_ms && <> | {(lightbox.generation_time_ms / 1000).toFixed(1)}s</>}
              </div>
              <StarRating value={lightbox.rating || 0} onChange={v => { setRating(lightbox.id, v); setLightbox({ ...lightbox, rating: v }); }} />
            </div>
            {lightbox.analysis_model && <div><strong>Model:</strong> {lightbox.analysis_model}</div>}
            <div><strong>Base:</strong> {lightbox.base}</div>
            <div style={{ marginTop: 4 }}><strong>Char A:</strong> {lightbox.char_a}</div>
            <div><strong>Char B:</strong> {lightbox.char_b}</div>
            {lightbox.notes && <div style={{ marginTop: 6, color: "var(--text)" }}>{lightbox.notes}</div>}
          </div>
        </div>
      )}
    </div>
  );
}
