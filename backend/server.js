import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import { nanoid } from "nanoid";
import multer from "multer";
import https from "https";
import fs from "fs";
import { exec } from "child_process";
import { promisify } from "util";
import db from "./db.js";

const execAsync = promisify(exec);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MEDIA_DIR = path.join(__dirname, "media/generated");
const UPLOAD_DIR = "/tmp/marie-labs-uploads";
fs.mkdirSync(MEDIA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const upload = multer({ dest: UPLOAD_DIR });

// --- Load keys ---
let ANTHROPIC_KEY, NOVELAI_KEY, GEMINI_KEY;
try {
  const profiles = JSON.parse(fs.readFileSync("/root/.openclaw/agents/main/agent/auth-profiles.json", "utf8"));
  const p = profiles.profiles || profiles;
  ANTHROPIC_KEY = Object.values(p).find(v => v?.token?.startsWith("sk-ant-"))?.token;
} catch {}
try {
  const config = JSON.parse(fs.readFileSync("/root/.openclaw/openclaw.json", "utf8"));
  GEMINI_KEY = config.env?.GEMINI_API_KEY;
} catch {}
try {
  const env = fs.readFileSync("/srv/tsf-closet/shared/config/backend.env", "utf8");
  NOVELAI_KEY = env.match(/NOVELAI_API_KEY=(.+)/)?.[1]?.trim();
} catch {}

const NOVELAI_SCRIPT = "/root/.openclaw/workspace/resources/scripts/novelai-generate-sdk.sh";

const app = express();
app.use(cors());
app.use(express.json());
app.use("/media/generated", express.static(MEDIA_DIR));

// --- Suggest tags via Sonnet ---
app.post("/api/suggest", async (req, res) => {
  const { sceneDescription, characterTags } = req.body;
  if (!sceneDescription) return res.status(400).json({ error: "sceneDescription required" });

  const hasCharTags = characterTags && characterTags.trim().length > 0;
  const body = JSON.stringify({
    model: "claude-haiku-4-5",
    max_tokens: 500,
    system: `You are a NovelAI prompt expert. Given a scene description, output Danbooru tag lists for image generation.
Output valid JSON only — no markdown, no explanation:
{
  ${!hasCharTags ? '"characterTags": "1girl or 1boy, hair color+length+style, eye color, clothing description, body type — visual appearance tags only",' : ""}
  "sceneTags": "environment, lighting, atmosphere tags, plus any NPC/creature tags if mentioned in scene",
  "compositionTags": "camera angle, spatial layout, depth of field tags",
  "negativePrompt": "worst quality, low quality, blurry, bad anatomy"
}`,
    messages: [{ role: "user", content: `${hasCharTags ? `Character tags already set: ${characterTags}\n\n` : ""}Scene: ${sceneDescription}` }]
  });

  const result = await callAnthropic(body);
  console.log("Suggest raw result:", result?.slice(0, 200));
  try {
    const clean = result.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
    const start = clean.indexOf("{"); const end = clean.lastIndexOf("}");
    if (start === -1) throw new Error("No JSON found");
    res.json(JSON.parse(clean.slice(start, end + 1)));
  } catch (e) {
    console.error("Suggest parse error:", e.message, "raw:", result?.slice(0, 100));
    res.json({ sceneTags: "", compositionTags: "", negativePrompt: "worst quality, low quality, blurry" });
  }
});

// --- Analyse reference image via Gemini ---
app.post("/api/analyze", upload.single("image"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No image" });
  try {
    const imageBytes = fs.readFileSync(req.file.path);
    const b64 = imageBytes.toString("base64");
    const mime = req.file.mimetype || "image/jpeg";

    const body = JSON.stringify({
      contents: [{ parts: [
        { text: "Analyze this character and output ONLY comma-separated Danbooru-style NovelAI tags for their visual appearance (hair, eyes, clothing, body type etc). Output tags only, no explanation." },
        { inline_data: { mime_type: mime, data: b64 } }
      ]}]
    });

    const tags = await callGemini(body);
    res.json({ characterTags: tags.trim() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- Generate image ---
app.post("/api/generate", async (req, res) => {
  const { sceneDescription, characterTags, sceneTags, compositionTags, negativePrompt,
          seed, steps, guidance, sampler } = req.body;

  const fullPrompt = [characterTags, sceneTags, compositionTags, "detailed, high quality"]
    .filter(Boolean).join(", ");

  const usedSeed = seed || Math.floor(Math.random() * 9999999);

  try {
    const args = [
      `--prompt ${JSON.stringify(fullPrompt)}`,
      `--output-dir "${MEDIA_DIR}"`,
      `--size portrait`,
      `--seed ${usedSeed}`,
      steps ? `--steps ${steps}` : "",
      guidance ? `--scale ${guidance}` : "",
      sampler ? `--sampler ${sampler}` : "",
      negativePrompt ? `--negative ${JSON.stringify(negativePrompt)}` : ""
    ].filter(Boolean).join(" ");

    const { stdout } = await execAsync(`bash "${NOVELAI_SCRIPT}" ${args}`, { timeout: 90000 });
    const mediaMatch = stdout.match(/MEDIA:(.+)/);
    const pngMatch = stdout.match(/(\S+\.(?:png|jpg|jpeg|webp))/g);
    const filename = mediaMatch
      ? path.basename(mediaMatch[1].trim())
      : pngMatch ? path.basename(pngMatch[pngMatch.length - 1]) : null;

    const runId = nanoid();
    db.prepare(`INSERT INTO runs (id, scene_description, character_tags, scene_tags, composition_tags,
      negative_prompt, seed, steps, guidance, sampler, full_prompt, image_filename)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(runId, sceneDescription, characterTags, sceneTags, compositionTags,
        negativePrompt, usedSeed, steps || 23, guidance || 5.0, sampler || "k_euler_ancestral",
        fullPrompt, filename);

    res.json({ runId, imageUrl: filename ? `/media/generated/${filename}` : null,
      seed: usedSeed, fullPrompt });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// --- Get run history ---
app.get("/api/runs", (req, res) => {
  const runs = db.prepare("SELECT * FROM runs ORDER BY created_at DESC LIMIT 50").all();
  res.json(runs.map(r => ({ ...r, imageUrl: r.image_filename ? `/media/generated/${r.image_filename}` : null })));
});

app.delete("/api/runs/:id", (req, res) => {
  db.prepare("DELETE FROM runs WHERE id = ?").run(req.params.id);
  res.json({ ok: true });
});

app.patch("/api/runs/:id/favorite", (req, res) => {
  const run = db.prepare("SELECT favorited FROM runs WHERE id = ?").get(req.params.id);
  if (!run) return res.status(404).json({ error: "Not found" });
  const newVal = run.favorited ? 0 : 1;
  db.prepare("UPDATE runs SET favorited = ? WHERE id = ?").run(newVal, req.params.id);
  res.json({ favorited: newVal });
});

// --- Helpers ---
function callAnthropic(bodyObj) {
  return new Promise((resolve, reject) => {
    const bodyStr = typeof bodyObj === "string" ? bodyObj : JSON.stringify(bodyObj);
    const options = {
      hostname: "api.anthropic.com", path: "/v1/messages", method: "POST",
      headers: {
        "x-api-key": ANTHROPIC_KEY,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
        "content-length": Buffer.byteLength(bodyStr)
      }
    };
    const req = https.request(options, res => {
      let d = ""; res.on("data", c => d += c);
      res.on("end", () => {
        try {
          const json = JSON.parse(d);
          if (json.error) { console.error("Anthropic API error:", json.error); resolve(""); return; }
          resolve(json.content?.[0]?.text || "");
        } catch (e) { console.error("Anthropic parse error:", e.message, d.slice(0,100)); resolve(""); }
      });
    });
    req.on("error", e => { console.error("Anthropic request error:", e.message); resolve(""); });
    req.setTimeout(30000, () => { req.destroy(); resolve(""); });
    req.write(bodyStr); req.end();
  });
}

function callGemini(body) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: "generativelanguage.googleapis.com",
      path: `/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_KEY}`,
      method: "POST",
      headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) }
    };
    const req = https.request(options, res => {
      let d = ""; res.on("data", c => d += c);
      res.on("end", () => {
        try {
          const json = JSON.parse(d);
          resolve(json.candidates?.[0]?.content?.parts?.[0]?.text || "");
        } catch { resolve(""); }
      });
    });
    req.on("error", reject); req.setTimeout(20000, () => { req.destroy(); reject(new Error("timeout")); });
    req.write(body); req.end();
  });
}

const PORT = 3004;
app.listen(PORT, () => console.log(`Marie Labs backend running on port ${PORT}`));
