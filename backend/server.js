import "dotenv/config";
import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import multer from "multer";
import https from "https";
import fs from "fs";
import db from "./db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MEDIA_DIR = path.join(__dirname, "media/generated");
const UPLOAD_DIR = "/tmp/pair-scene-uploads";
fs.mkdirSync(MEDIA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const upload = multer({ dest: UPLOAD_DIR, limits: { fileSize: 10 * 1024 * 1024 } });

// --- Load API keys ---
function getNaiKey(byokKey) {
  if (byokKey) return byokKey;
  if (process.env.NOVELAI_API_KEY) return process.env.NOVELAI_API_KEY;
  try {
    const env = fs.readFileSync("/srv/tsf-closet/shared/config/backend.env", "utf8");
    return env.match(/NOVELAI_API_KEY=(.+)/)?.[1]?.trim() || null;
  } catch {}
  return null;
}

function getGeminiKey() {
  if (process.env.MC_GEMINI_API_KEY) return process.env.MC_GEMINI_API_KEY;
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
  try {
    const config = JSON.parse(fs.readFileSync("/root/.openclaw/openclaw.json", "utf8"));
    return config.env?.GEMINI_API_KEY;
  } catch {}
  return null;
}

function getAnthropicKey() {
  if (process.env.ANTHROPIC_API_KEY) return process.env.ANTHROPIC_API_KEY;
  try {
    const config = JSON.parse(fs.readFileSync("/root/.openclaw/openclaw.json", "utf8"));
    return config.env?.ANTHROPIC_API_KEY;
  } catch {}
  return null;
}

function getMinimaxKey() {
  if (process.env.MINIMAX_API_KEY) return process.env.MINIMAX_API_KEY;
  try {
    const config = JSON.parse(fs.readFileSync("/root/.openclaw/openclaw.json", "utf8"));
    return config.env?.MINIMAX_API_KEY;
  } catch {}
  return null;
}

function getOpenAIKey() {
  if (process.env.OPENAI_API_KEY) return process.env.OPENAI_API_KEY;
  try {
    const config = JSON.parse(fs.readFileSync("/root/.openclaw/openclaw.json", "utf8"));
    return config.env?.OPENAI_API_KEY;
  } catch {}
  return null;
}

function getGroqKey() {
  if (process.env.GROQ_API_KEY) return process.env.GROQ_API_KEY;
  return null;
}

// --- Available analysis models ---
const ANALYSIS_MODELS = {
  "gemini-2.5-flash": { provider: "gemini", model: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
  "gemini-2.5-flash-lite": { provider: "gemini", model: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash Lite" },
  "gpt-4o-mini": { provider: "openai", model: "gpt-4o-mini", label: "GPT-4o Mini" },
  "haiku": { provider: "anthropic", model: "claude-haiku-4-5-20251001", label: "Claude Haiku 4.5" },
  "groq-llama": { provider: "groq", model: "llama-3.3-70b-versatile", label: "Groq Llama 3.3 70B" },
  "minimax": { provider: "minimax", model: "MiniMax-M2.7", label: "MiniMax M2.7" },
};

// --- Built-in scenarios ---
const SCENARIOS = [
  {
    id: "handshake-in-tavern",
    name: "Handshake in Tavern",
    base: "medieval tavern, wooden interior, candlelight, warm tones, fantasy, depth of field",
    charA: { tags: "girl, long red hair, green eyes, white blouse, brown corset", defaultAction: "source#handshake" },
    charB: { tags: "boy, short black hair, brown eyes, leather armor, rugged", defaultAction: "target#handshake" },
    interaction: "handshake",
  },
  {
    id: "hug-in-rain",
    name: "Hug in the Rain",
    base: "city street, pouring rain, night, neon reflections, wet pavement, dramatic lighting",
    charA: { tags: "girl, blonde hair, blue eyes, soaked white dress, crying", defaultAction: "source#hug" },
    charB: { tags: "boy, dark hair, tall, black jacket, holding umbrella", defaultAction: "target#hug" },
    interaction: "hug",
  },
  {
    id: "fighting-in-arena",
    name: "Arena Fight",
    base: "colosseum arena, sand floor, dramatic sky, dust clouds, wide shot",
    charA: { tags: "girl, pink hair, ponytail, red eyes, armor, holding sword, aggressive stance", defaultAction: "source#fighting" },
    charB: { tags: "boy, silver hair, scar on cheek, heavy armor, shield, defensive pose", defaultAction: "target#fighting" },
    interaction: "fighting",
  },
  {
    id: "conversation-at-cafe",
    name: "Cafe Conversation",
    base: "outdoor cafe, afternoon, cherry blossoms, dappled sunlight, table between them",
    charA: { tags: "girl, brown hair, bob cut, glasses, casual sweater, sitting, smiling, holding coffee cup", defaultAction: null },
    charB: { tags: "boy, messy blond hair, green eyes, hoodie, sitting across, relaxed, leaning back", defaultAction: null },
    interaction: null,
  },
  {
    id: "hand-holding-sunset",
    name: "Hand Holding at Sunset",
    base: "beach, golden hour, ocean waves, warm orange sky, from behind, wide shot",
    charA: { tags: "girl, long white hair, sundress, barefoot", defaultAction: "source#hand_holding" },
    charB: { tags: "boy, tall, dark skin, linen shirt, rolled sleeves", defaultAction: "target#hand_holding" },
    interaction: "hand_holding",
  },
  {
    id: "rooftop-stargazing",
    name: "Rooftop Stargazing",
    base: "rooftop, night sky, stars, city skyline, blanket on ground, soft lighting, from above",
    charA: { tags: "girl, black hair, twin braids, oversized hoodie, lying down, pointing at sky", defaultAction: null },
    charB: { tags: "boy, brown hair, freckles, t-shirt, lying beside, hands behind head", defaultAction: null },
    interaction: null,
  },
  {
    id: "library-study",
    name: "Library Study Session",
    base: "old library, tall bookshelves, warm lamplight, wooden table, books scattered, quiet atmosphere",
    charA: { tags: "girl, silver hair, reading glasses, school uniform, sitting, holding open book", defaultAction: null },
    charB: { tags: "boy, red hair, messy, rolled sleeves, leaning over notes, pencil in hand", defaultAction: null },
    interaction: null,
  },
  {
    id: "dance-ballroom",
    name: "Ballroom Dance",
    base: "grand ballroom, chandelier, marble floor, golden light, rose petals, elegant",
    charA: { tags: "girl, purple hair, updo, long ball gown, elbow gloves, earrings", defaultAction: "source#dancing" },
    charB: { tags: "boy, black hair, slicked back, white suit, bow tie, tall", defaultAction: "target#dancing" },
    interaction: "dancing",
  },
  {
    id: "train-window",
    name: "Train Window Moment",
    base: "train interior, window seat, countryside passing by, golden hour, motion blur outside, cozy",
    charA: { tags: "girl, auburn hair, headphones around neck, denim jacket, leaning on window, sleepy", defaultAction: null },
    charB: { tags: "boy, dark blue hair, scarf, reading book, sitting across, glancing up", defaultAction: null },
    interaction: null,
  },
  {
    id: "sparring-dojo",
    name: "Dojo Sparring",
    base: "traditional dojo, wooden floor, paper sliding doors, morning light, dynamic angle",
    charA: { tags: "girl, short black hair, gi, red belt, high kick pose, intense expression", defaultAction: "source#fighting" },
    charB: { tags: "boy, buzz cut, gi, black belt, blocking stance, grinning", defaultAction: "target#fighting" },
    interaction: "fighting",
  },
  {
    id: "flower-field-picnic",
    name: "Flower Field Picnic",
    base: "flower field, lavender, bright sunny day, picnic blanket, wicker basket, wide shot, pastoral",
    charA: { tags: "girl, long pink hair, straw hat, white summer dress, sitting, holding flower crown", defaultAction: null },
    charB: { tags: "boy, curly brown hair, linen shirt, suspenders, lying on blanket, relaxed smile", defaultAction: null },
    interaction: null,
  },
  {
    id: "alley-confrontation",
    name: "Alley Confrontation",
    base: "dark alley, brick walls, puddles, single streetlight, tension, noir, dramatic shadows",
    charA: { tags: "girl, white hair, trench coat, serious expression, hands in pockets", defaultAction: null },
    charB: { tags: "boy, black hair, hoodie, leaning against wall, arms crossed, smirking", defaultAction: null },
    interaction: null,
  },
  {
    id: "cooking-together",
    name: "Cooking Together",
    base: "home kitchen, warm lighting, counter with ingredients, flour dust in air, cozy domestic",
    charA: { tags: "girl, green hair, apron, flour on cheek, mixing bowl, laughing", defaultAction: null },
    charB: { tags: "boy, blond hair, tied back, apron, chopping vegetables, focused", defaultAction: null },
    interaction: null,
  },
  {
    id: "snowball-fight",
    name: "Snowball Fight",
    base: "snowy park, pine trees, heavy snowfall, footprints, bright overcast, playful, dynamic",
    charA: { tags: "girl, red hair, twin tails, winter coat, mittens, throwing snowball, excited", defaultAction: "source#fighting" },
    charB: { tags: "boy, gray hair, beanie, puffer jacket, ducking, laughing, snow on face", defaultAction: "target#fighting" },
    interaction: "fighting",
  },
  {
    id: "music-practice",
    name: "Music Room Duet",
    base: "school music room, afternoon sun, sheet music scattered, instruments, acoustic, peaceful",
    charA: { tags: "girl, blue hair, long, sitting, playing violin, eyes closed, serene", defaultAction: null },
    charB: { tags: "boy, black hair, sitting at piano, playing, watching her, gentle smile", defaultAction: null },
    interaction: null,
  },
];

// --- HTTP helpers ---

function httpsPost(hostname, urlPath, headers, body) {
  return new Promise((resolve, reject) => {
    const data = Buffer.from(JSON.stringify(body));
    const req = https.request({
      hostname, path: urlPath, method: "POST",
      headers: { ...headers, "Content-Length": data.length },
    }, res => {
      const chunks = [];
      res.on("data", c => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode, body: Buffer.concat(chunks) }));
    });
    req.on("error", reject);
    req.write(data);
    req.end();
  });
}

// --- GLM-4-6 (NovelAI text) — random scene generator ---

const GENRE_POOL = ["fantasy", "sci-fi", "slice-of-life", "romance", "mystery", "horror", "historical", "comedy", "sports", "music", "school", "supernatural", "cooking", "beach", "winter"];

const RANDOM_SCENE_PROMPT = `Write a short, vivid anime scene (2-3 sentences) featuring EXACTLY two adult characters.
Describe what each character LOOKS like (hair, eyes, clothing, build) and what they are doing.
Focus on VISUAL details an artist could draw — not internal thoughts or backstory.
ALL characters MUST be adults (18+). Never include children or minors.

Respond with valid JSON only:
{
  "scene": "The vivid scene description with both characters and their visual details",
  "genre": "the genre"
}`;

async function generateRandomScene(naiKey, nsfw = false) {
  const key = getNaiKey(naiKey);
  if (!key) throw Object.assign(new Error("NovelAI API key required"), { code: "NAI_KEY_MISSING" });

  const prompt = nsfw ? RANDOM_SCENE_PROMPT_NSFW : RANDOM_SCENE_PROMPT;
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({
      model: "glm-4-6",
      messages: [
        { role: "system", content: prompt },
        { role: "user", content: `Generate a ${GENRE_POOL[Math.floor(Math.random() * GENRE_POOL.length)]} scene.` },
      ],
      max_tokens: 512,
      stream: true,
      response_format: { type: "json_object" },
    });

    const url = new URL("https://text.novelai.net/oa/v1/chat/completions");
    const req = https.request({
      hostname: url.hostname, path: url.pathname, method: "POST",
      headers: {
        "Authorization": `Bearer ${key}`,
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(body),
      },
    }, res => {
      if (res.statusCode === 401 || res.statusCode === 403) {
        reject(Object.assign(new Error("NovelAI API key invalid"), { code: "NAI_AUTH_FAILED" }));
        return;
      }
      let full = "";
      res.on("data", chunk => {
        const lines = chunk.toString().split("\n").filter(l => l.startsWith("data: "));
        for (const line of lines) {
          const payload = line.slice(6).trim();
          if (payload === "[DONE]") continue;
          try {
            const parsed = JSON.parse(payload);
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) full += delta;
          } catch {}
        }
      });
      res.on("end", () => resolve(full));
    });
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

// --- Gemini multi-character composition analysis ---

const GEMINI_MULTI_PROMPT = `You are a visual scene analyst for anime-style image generation with NovelAI.
Given a story scene with two characters, output a JSON object for multi-character image generation.

Your JSON response must have these fields:
{
  "sceneTags": "comma-separated tags for environment only",
  "charA": { "tags": "...", "action": "..." },
  "charB": { "tags": "...", "action": "..." },
  "interaction": "action_name" or null
}

CRITICAL TAG FORMAT RULES:
- Tags use SPACES between words, NOT underscores. Write "long hair" not "long_hair", "blue eyes" not "blue_eyes".
- Tags must be VISUAL and DRAWABLE. Never use abstract/conceptual tags like "information broker", "mysterious", "dangerous". Only things an artist can see.
- Use standard Danbooru/booru tag vocabulary. Examples of good tags: "long hair", "short hair", "blonde hair", "red eyes", "blue eyes", "white shirt", "black dress", "armor", "glasses", "scar", "muscular", "slim", "tall".

Character rules:
- "tags": Start with "girl", "boy", or "other" (NO number prefix like "1girl"). Then list ONLY visible appearance: hair colour and style, eye colour, clothing, body build, visible accessories/features. 6-12 tags per character.
- "action": the character's pose (e.g. "standing, arms crossed", "sitting, leaning forward"). 1-3 tags.
- charA is the first/more prominent character, charB is the second.
- "interaction": if physically interacting, use a simple action noun: "hug", "hand holding", "fighting", "kiss", "handshake", "carrying", "pushing". Set null if just co-present.

sceneTags rules:
- 6-10 tags. Environment, setting, time, weather, lighting, camera angle ONLY.
- No character descriptions, no count tags, no abstract concepts.
- Good examples: "medieval tavern, candlelight, wooden interior, warm tones, night, indoors"
- Bad examples: "tense atmosphere, dramatic confrontation, mysterious setting"

ALL characters must be adults. Never use "child", "loli", "shota".
Output ONLY valid JSON, no markdown, no explanation.`;

const GEMINI_MULTI_PROMPT_NSFW = GEMINI_MULTI_PROMPT.replace(
  "ALL characters must be adults. Never use \"child\", \"loli\", \"shota\".",
  `ALL characters must be adults (18+). Never use "child", "loli", "shota".
You may include NSFW/explicit visual tags when the scene calls for it. Examples of valid NSFW tags: "nude", "topless", "see-through", "underwear", "cleavage", "sweat", "blush", "straddling", "lying on bed". Keep tags visual and drawable — no narrative descriptions.`
);

// --- Random scene prompt variants ---
const RANDOM_SCENE_PROMPT_NSFW = `Write a short, vivid anime scene (2-3 sentences) featuring EXACTLY two adult characters in a romantic or intimate situation.
Describe what each character LOOKS like (hair, eyes, clothing or lack thereof, build) and what they are doing.
Focus on VISUAL details an artist could draw — not internal thoughts or backstory.
The scene may be suggestive or explicit — characters are consenting adults.
ALL characters MUST be adults (18+). Never include children or minors.

Respond with valid JSON only:
{
  "scene": "The vivid scene description with both characters and their visual details",
  "genre": "the genre"
}`;

// --- Multi-model analysis dispatcher ---

function repairJSON(raw) {
  let cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(cleaned);
  } catch (e) {
    console.error("[analyze] JSON parse failed, attempting repair:", cleaned.slice(0, 200));
    const openQuotes = (cleaned.match(/"/g) || []).length;
    if (openQuotes % 2 !== 0) cleaned += '"';
    const openBraces = (cleaned.match(/{/g) || []).length - (cleaned.match(/}/g) || []).length;
    const openBrackets = (cleaned.match(/\[/g) || []).length - (cleaned.match(/]/g) || []).length;
    cleaned = cleaned.replace(/,\s*$/, "");
    for (let i = 0; i < openBrackets; i++) cleaned += "]";
    for (let i = 0; i < openBraces; i++) cleaned += "}";
    try {
      return JSON.parse(cleaned);
    } catch {
      throw new Error(`Failed to parse model response: ${raw.slice(0, 150)}...`);
    }
  }
}

async function analyzeWithGemini(sceneText, systemPrompt, modelId) {
  const key = getGeminiKey();
  if (!key) throw new Error("Gemini API key not configured");

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${key}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ parts: [{ text: `Scene: ${sceneText}` }] }],
        generationConfig: {
          maxOutputTokens: 1200,
          temperature: 0.4,
          thinkingConfig: { thinkingBudget: 0 },
        },
        safetySettings: [
          { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
          { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_NONE" },
          { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
          { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" },
        ],
      }),
      signal: AbortSignal.timeout(20000),
    }
  );
  const data = await res.json();
  const raw = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!raw) {
    console.error("[analyze] Empty Gemini response:", JSON.stringify(data).slice(0, 300));
    throw new Error("Empty Gemini response — model may have blocked content");
  }
  return repairJSON(raw);
}

async function analyzeWithAnthropic(sceneText, systemPrompt) {
  const key = getAnthropicKey();
  if (!key) throw new Error("Anthropic API key not configured — set ANTHROPIC_API_KEY env var");

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 1200,
      temperature: 0.4,
      system: systemPrompt,
      messages: [{ role: "user", content: `Scene: ${sceneText}` }],
    }),
    signal: AbortSignal.timeout(20000),
  });
  const data = await res.json();
  if (data.error) throw new Error(`Anthropic API: ${data.error.message}`);
  const raw = data.content?.[0]?.text?.trim();
  if (!raw) throw new Error("Empty Anthropic response");
  return repairJSON(raw);
}

async function analyzeWithMinimax(sceneText, systemPrompt) {
  const key = getMinimaxKey();
  if (!key) throw new Error("MiniMax API key not configured — set MINIMAX_API_KEY env var");

  const res = await fetch("https://api.minimaxi.chat/v1/text/chatcompletion_v2", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${key}`,
    },
    body: JSON.stringify({
      model: "MiniMax-M2.7",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Scene: ${sceneText}` },
      ],
      max_tokens: 1200,
      temperature: 0.4,
    }),
    signal: AbortSignal.timeout(20000),
  });
  const data = await res.json();
  console.log("[minimax] Response:", JSON.stringify(data).slice(0, 500));
  const raw = data.choices?.[0]?.message?.content?.trim();
  if (!raw) throw new Error(`Empty MiniMax response: ${JSON.stringify(data).slice(0, 200)}`);
  return repairJSON(raw);
}

async function analyzeWithGroq(sceneText, systemPrompt) {
  const key = getGroqKey();
  if (!key) throw new Error("Groq API key not configured — set GROQ_API_KEY env var");

  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${key}`,
    },
    body: JSON.stringify({
      model: "llama-3.3-70b-versatile",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Scene: ${sceneText}` },
      ],
      max_tokens: 1200,
      temperature: 0.4,
    }),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json();
  if (data.error) throw new Error(`Groq API: ${data.error.message}`);
  const raw = data.choices?.[0]?.message?.content?.trim();
  if (!raw) throw new Error("Empty Groq response");
  return repairJSON(raw);
}

async function analyzeWithOpenAI(sceneText, systemPrompt) {
  const key = getOpenAIKey();
  if (!key) throw new Error("OpenAI API key not configured — set OPENAI_API_KEY env var");

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${key}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Scene: ${sceneText}` },
      ],
      max_tokens: 1200,
      temperature: 0.4,
    }),
    signal: AbortSignal.timeout(20000),
  });
  const data = await res.json();
  if (data.error) throw new Error(`OpenAI API: ${data.error.message}`);
  const raw = data.choices?.[0]?.message?.content?.trim();
  if (!raw) throw new Error("Empty OpenAI response");
  return repairJSON(raw);
}

async function analyzeScene(sceneText, modelKey, nsfw) {
  const modelDef = ANALYSIS_MODELS[modelKey];
  if (!modelDef) throw new Error(`Unknown analysis model: ${modelKey}`);

  const systemPrompt = nsfw ? GEMINI_MULTI_PROMPT_NSFW : GEMINI_MULTI_PROMPT;
  console.log(`[analyze] Using ${modelDef.label} (nsfw=${!!nsfw})`);

  switch (modelDef.provider) {
    case "gemini":
      return analyzeWithGemini(sceneText, systemPrompt, modelDef.model);
    case "openai":
      return analyzeWithOpenAI(sceneText, systemPrompt);
    case "groq":
      return analyzeWithGroq(sceneText, systemPrompt);
    case "anthropic":
      return analyzeWithAnthropic(sceneText, systemPrompt);
    case "minimax":
      return analyzeWithMinimax(sceneText, systemPrompt);
    default:
      throw new Error(`Unknown provider: ${modelDef.provider}`);
  }
}

// --- Image generation ---

async function generatePairImage({ base, charA, charB, seed, width, height, refImages, naiKey }) {
  const key = getNaiKey(naiKey);
  if (!key) throw Object.assign(new Error("NovelAI API key required — set your key in the settings panel"), { code: "NAI_KEY_MISSING" });

  const resolvedSeed = seed || Math.floor(Math.random() * 999999999);
  const qualityPrefix = "very aesthetic, masterpiece, no text";
  const negativePrompt = "lowres, artistic error, scan artifacts, worst quality, bad quality, jpeg artifacts, multiple views, very displeasing, too many watermarks, negative space, blank page";

  // Inject "adult" tag to push NovelAI away from young-looking defaults
  if (!/\badult\b/i.test(charA)) charA = charA.replace(/\b(girl|boy|other)\b/i, "$1, adult");
  if (!/\badult\b/i.test(charB)) charB = charB.replace(/\b(girl|boy|other)\b/i, "$1, adult");

  // Count tags in base_caption per NovelAI docs
  const charACount = charA.match(/\b(girl|boy|other)\b/i)?.[0];
  const charBCount = charB.match(/\b(girl|boy|other)\b/i)?.[0];
  const countTags = [
    charACount ? `1${charACount.toLowerCase()}` : null,
    charBCount ? `1${charBCount.toLowerCase()}` : null,
  ].filter(Boolean).join(", ");

  const baseCaption = [countTags, base, qualityPrefix].filter(Boolean).join(", ");

  const charCaptions = [
    { char_caption: charA, centers: [{ x: 0.33, y: 0.5 }] },
    { char_caption: charB, centers: [{ x: 0.67, y: 0.5 }] },
  ];

  const params = {
    width: width || 1216,
    height: height || 832,
    steps: 23,
    scale: 5.0,
    sampler: "k_euler_ancestral",
    seed: resolvedSeed,
    n_samples: 1,
    negative_prompt: negativePrompt,
    ucPreset: 1,
    qualityToggle: true,
    v4_prompt: {
      caption: { base_caption: baseCaption, char_captions: charCaptions },
      use_coords: true,
      use_order: true,
    },
    v4_negative_prompt: {
      caption: { base_caption: negativePrompt, char_captions: [] },
      legacy_uc: false,
    },
    sm: false,
    sm_dyn: false,
    autoSmea: false,
    dynamic_thresholding: false,
    cfg_rescale: 0.0,
    noise_schedule: "karras",
    legacy: false,
    legacy_uc: false,
    legacy_v3_extend: false,
    deliberate_euler_ancestral_bug: false,
    prefer_brownian: true,
    add_original_image: true,
    inpaintImg2ImgStrength: 1.0,
    controlnet_strength: 1.0,
    normalize_reference_strength_multiple: false,
    characterPrompts: [],
    params_version: 3,
    use_coords: true,
  };

  // Director reference images for character consistency
  if (refImages && refImages.length > 0) {
    params.director_reference_images = refImages;
    params.director_reference_information_extracted = refImages.map(() => 1);
    params.director_reference_strength_values = refImages.map(() => 0.0);
    params.director_reference_secondary_strength_values = refImages.map(() => 0.0);
  }

  const payload = {
    action: "generate",
    input: base,
    model: "nai-diffusion-4-5-full",
    use_new_shared_trial: true,
    parameters: params,
  };

  const res = await httpsPost(
    "image.novelai.net",
    "/ai/generate-image",
    {
      "Authorization": `Bearer ${key}`,
      "Content-Type": "application/json",
      "Accept": "image/png",
    },
    payload
  );

  if (res.status === 401 || res.status === 403) {
    throw Object.assign(new Error("NovelAI API key invalid or expired"), { code: "NAI_AUTH_FAILED" });
  }
  if (res.status !== 200) {
    throw new Error(`NovelAI API error ${res.status}: ${res.body.toString().slice(0, 200)}`);
  }

  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(res.body);
  const entry = zip.file("image_0.png") || Object.values(zip.files).find(f => !f.dir);
  if (!entry) throw new Error("No image in zip response");
  const pngBuffer = await entry.async("nodebuffer");

  const ts = new Date().toISOString().replace(/[:.T]/g, "-").slice(0, 19);
  const slug = base.slice(0, 30).replace(/[^a-z0-9]/gi, "-").toLowerCase();
  const filename = `pair-${ts}--${slug}--s${resolvedSeed}.png`;
  fs.writeFileSync(path.join(MEDIA_DIR, filename), pngBuffer);

  // Return the exact payload sent (minus the auth key) for debugging
  const debugPayload = {
    ...payload,
    parameters: {
      ...payload.parameters,
      // Strip ref images from debug (too large)
      director_reference_images: payload.parameters.director_reference_images
        ? payload.parameters.director_reference_images.map((_, i) => `<ref_image_${i}: ${Math.round(_.length * 0.75 / 1024)}KB>`)
        : undefined,
    },
  };

  return { filename, seed: resolvedSeed, debugPayload };
}

// --- Vision analysis (character tag extraction from images) ---

const VISION_PROMPT = `Analyze this character image and output ONLY a comma-separated list of Danbooru-style NovelAI image generation tags describing the character's visual appearance.

CRITICAL TAG FORMAT RULES:
- Tags use SPACES between words, NOT underscores. Write "long hair" not "long_hair".
- Tags must be VISUAL and DRAWABLE. Only things an artist can see.
- Use standard Danbooru/booru vocabulary.

Focus on: hair color, hair length/style, eye color, body type, clothing/outfit, accessories, any distinctive visual features.
Start with "1girl" or "1boy" based on the character.
Output 8-15 tags, comma-separated.
Output ONLY the tags — no explanation, no other text.`;

const VISION_MODELS = {
  "gemini-2.5-flash": { provider: "gemini", model: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
  "gemini-2.5-flash-lite": { provider: "gemini", model: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash Lite" },
  "gpt-4o-mini": { provider: "openai", model: "gpt-4o-mini", label: "GPT-4o Mini" },
  "haiku": { provider: "anthropic", model: "claude-haiku-4-5-20251001", label: "Claude Haiku 4.5" },
  "groq-llama-vision": { provider: "groq", model: "llama-3.2-90b-vision-preview", label: "Groq Llama 3.2 90B Vision" },
};

async function visionGemini(imageB64, mimeType, modelId) {
  const key = getGeminiKey();
  if (!key) throw new Error("Gemini API key not configured");
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${key}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [
          { text: VISION_PROMPT },
          { inline_data: { mime_type: mimeType, data: imageB64 } },
        ]}],
        generationConfig: { maxOutputTokens: 500, temperature: 0.3, thinkingConfig: { thinkingBudget: 0 } },
        safetySettings: [
          { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
          { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_NONE" },
          { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
          { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" },
        ],
      }),
      signal: AbortSignal.timeout(20000),
    }
  );
  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!text) throw new Error("Empty Gemini vision response");
  return text;
}

async function visionOpenAI(imageB64, mimeType) {
  const key = getOpenAIKey();
  if (!key) throw new Error("OpenAI API key not configured");
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${key}` },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      messages: [{
        role: "user",
        content: [
          { type: "text", text: VISION_PROMPT },
          { type: "image_url", image_url: { url: `data:${mimeType};base64,${imageB64}` } },
        ],
      }],
      max_tokens: 500,
      temperature: 0.3,
    }),
    signal: AbortSignal.timeout(20000),
  });
  const data = await res.json();
  if (data.error) throw new Error(`OpenAI: ${data.error.message}`);
  return data.choices?.[0]?.message?.content?.trim() || "Empty response";
}

async function visionAnthropic(imageB64, mimeType) {
  const key = getAnthropicKey();
  if (!key) throw new Error("Anthropic API key not configured");
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 500,
      temperature: 0.3,
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mimeType, data: imageB64 } },
          { type: "text", text: VISION_PROMPT },
        ],
      }],
    }),
    signal: AbortSignal.timeout(20000),
  });
  const data = await res.json();
  if (data.error) throw new Error(`Anthropic: ${data.error.message}`);
  return data.content?.[0]?.text?.trim() || "Empty response";
}

async function visionGroq(imageB64, mimeType) {
  const key = getGroqKey();
  if (!key) throw new Error("Groq API key not configured");
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${key}` },
    body: JSON.stringify({
      model: "llama-3.2-90b-vision-preview",
      messages: [{
        role: "user",
        content: [
          { type: "text", text: VISION_PROMPT },
          { type: "image_url", image_url: { url: `data:${mimeType};base64,${imageB64}` } },
        ],
      }],
      max_tokens: 500,
      temperature: 0.3,
    }),
    signal: AbortSignal.timeout(20000),
  });
  const data = await res.json();
  if (data.error) throw new Error(`Groq: ${data.error.message}`);
  return data.choices?.[0]?.message?.content?.trim() || "Empty response";
}

async function analyzeVision(imageB64, mimeType, modelKey) {
  const modelDef = VISION_MODELS[modelKey];
  if (!modelDef) throw new Error(`Unknown vision model: ${modelKey}`);
  switch (modelDef.provider) {
    case "gemini": return visionGemini(imageB64, mimeType, modelDef.model);
    case "openai": return visionOpenAI(imageB64, mimeType);
    case "anthropic": return visionAnthropic(imageB64, mimeType);
    case "groq": return visionGroq(imageB64, mimeType);
    default: throw new Error(`No vision support for provider: ${modelDef.provider}`);
  }
}

// --- Express app ---

const app = express();
app.use(cors());
app.use(express.json({ limit: "20mb" }));
app.use("/media/generated", express.static(MEDIA_DIR));

// Validate NovelAI API key
app.post("/api/nai/validate", async (req, res) => {
  const naiKey = req.headers["x-novelai-key"] || null;
  if (!naiKey) {
    return res.json({ valid: false, error: "No API key provided" });
  }
  try {
    const body = JSON.stringify({
      model: "glm-4-6",
      messages: [{ role: "user", content: "test" }],
      max_tokens: 1,
      stream: false,
    });
    const result = await new Promise((resolve, reject) => {
      const req = https.request({
        hostname: "text.novelai.net",
        path: "/v1/chat/completions",
        method: "POST",
        headers: {
          "Authorization": `Bearer ${naiKey}`,
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
        },
      }, (response) => {
        response.resume();
        resolve(response.statusCode);
      });
      req.on("error", reject);
      req.setTimeout(10000, () => { req.destroy(); reject(new Error("timeout")); });
      req.write(body);
      req.end();
    });
    if (result === 401 || result === 403) {
      return res.json({ valid: false, error: "API key rejected by NovelAI" });
    }
    res.json({ valid: true });
  } catch (err) {
    res.json({ valid: false, error: err.message });
  }
});

// List built-in scenarios
app.get("/api/scenarios", (_req, res) => {
  res.json(SCENARIOS);
});

// List available analysis models
app.get("/api/models", (_req, res) => {
  const models = Object.entries(ANALYSIS_MODELS).map(([key, m]) => ({ key, label: m.label, provider: m.provider }));
  res.json(models);
});

// Vision models list
app.get("/api/vision-models", (_req, res) => {
  const models = Object.entries(VISION_MODELS).map(([key, m]) => ({ key, label: m.label, provider: m.provider }));
  res.json(models);
});

// Vision analysis — single model
app.post("/api/vision/analyze", upload.single("image"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "No image uploaded" });
    const modelKey = req.body.model;
    if (!modelKey) return res.status(400).json({ error: "model is required" });

    const imageB64 = fs.readFileSync(req.file.path).toString("base64");
    const mimeType = req.file.mimetype || "image/jpeg";
    fs.unlinkSync(req.file.path);

    console.log(`[vision] Analyzing with ${modelKey}...`);
    const t0 = Date.now();
    const tags = await analyzeVision(imageB64, mimeType, modelKey);
    const elapsed = Date.now() - t0;
    console.log(`[vision] ${modelKey}: ${elapsed}ms — ${tags.slice(0, 80)}...`);

    res.json({ model: modelKey, tags, time: elapsed });
  } catch (err) {
    console.error("[vision]", err.message);
    res.status(500).json({ error: err.message });
  }
});

// Step 1: Roll a random scene via GLM-4-6
app.post("/api/roll-scene", async (req, res) => {
  try {
    const naiKey = req.headers["x-novelai-key"] || null;
    const nsfw = req.body?.nsfw || false;
    console.log(`[roll] Generating scene via GLM-4-6 (nsfw=${nsfw})...`);
    const rawScene = await generateRandomScene(naiKey, nsfw);

    if (!rawScene || !rawScene.trim()) {
      throw new Error("Empty response from GLM-4-6 — check your NovelAI API key");
    }

    // Try JSON parse, fall back to treating raw text as the scene
    let scene, genre;
    try {
      const cleaned = rawScene.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
      const parsed = JSON.parse(cleaned);
      scene = parsed.scene;
      genre = parsed.genre || null;
    } catch {
      console.log("[roll] GLM returned non-JSON, using raw text as scene");
      scene = rawScene.trim();
      genre = null;
    }

    if (!scene) throw new Error("GLM returned empty scene");
    console.log(`[roll] Scene (${genre || "unknown"}): ${scene.slice(0, 100)}...`);

    res.json({ scene, genre });
  } catch (err) {
    console.error("[roll]", err.message);
    const status = err.code === "NAI_KEY_MISSING" ? 400 : err.code === "NAI_AUTH_FAILED" ? 401 : 500;
    res.status(status).json({ error: err.message });
  }
});

// Step 2: Analyze a scene with selected model into structured tags
app.post("/api/analyze-scene", async (req, res) => {
  try {
    const { scene, model: modelKey, nsfw } = req.body;
    if (!scene) return res.status(400).json({ error: "scene text is required" });

    const selectedModel = modelKey || "gemini-2.5-flash";
    console.log(`[analyze] Analyzing with ${selectedModel} (nsfw=${!!nsfw})...`);
    const t0 = Date.now();
    const analysis = await analyzeScene(scene, selectedModel, nsfw);
    const analysisTime = Date.now() - t0;
    console.log(`[analyze] Completed in ${analysisTime}ms`);

    // Build char captions with interaction tags
    const interaction = analysis.interaction || null;
    const charAAction = analysis.charA?.action || "";
    const charBAction = analysis.charB?.action || "";
    const charAInteraction = interaction ? `source#${interaction}` : "";
    const charBInteraction = interaction ? `target#${interaction}` : "";

    const charA = [analysis.charA?.tags, charAAction, charAInteraction].filter(Boolean).join(", ");
    const charB = [analysis.charB?.tags, charBAction, charBInteraction].filter(Boolean).join(", ");
    const base = analysis.sceneTags || "";

    console.log(`[analyze] charA: ${charA.slice(0, 80)}`);
    console.log(`[analyze] charB: ${charB.slice(0, 80)}`);
    console.log(`[analyze] scene: ${base.slice(0, 80)}`);
    console.log(`[analyze] interaction: ${interaction || "none"}`);

    res.json({
      base,
      charA,
      charB,
      interaction,
      model: selectedModel,
      analysisTime,
      raw: analysis,
    });
  } catch (err) {
    console.error("[analyze]", err.message);
    res.status(500).json({ error: err.message });
  }
});

// Generate a pair scene image
app.post("/api/generate", upload.fields([
  { name: "refA", maxCount: 1 },
  { name: "refB", maxCount: 1 },
]), async (req, res) => {
  try {
    const body = req.body;
    const naiKey = req.headers["x-novelai-key"] || null;
    const base = body.base;
    const charA = body.charA;
    const charB = body.charB;

    if (!base || !charA || !charB) {
      return res.status(400).json({ error: "base, charA, and charB are required" });
    }

    const seed = body.seed ? parseInt(body.seed, 10) : null;
    const width = body.width ? parseInt(body.width, 10) : 1216;
    const height = body.height ? parseInt(body.height, 10) : 832;

    // Load director reference images from uploads
    const refImages = [];
    if (req.files?.refA?.[0]) {
      refImages.push(fs.readFileSync(req.files.refA[0].path).toString("base64"));
      fs.unlinkSync(req.files.refA[0].path);
    }
    if (req.files?.refB?.[0]) {
      refImages.push(fs.readFileSync(req.files.refB[0].path).toString("base64"));
      fs.unlinkSync(req.files.refB[0].path);
    }

    const t0 = Date.now();
    const result = await generatePairImage({
      base, charA, charB, seed, width, height, naiKey,
      refImages: refImages.length > 0 ? refImages : null,
    });
    const genTime = Date.now() - t0;

    // Save to history with full context
    db.prepare(`INSERT INTO runs (base, char_a, char_b, interaction, seed, width, height, has_refs, image_filename, source_scene, analysis_model, analysis_raw, nai_payload, nsfw, generation_time_ms)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      base, charA, charB, body.interaction || null,
      result.seed, width, height,
      refImages.length > 0 ? 1 : 0,
      result.filename,
      body.sourceScene || null,
      body.analysisModel || null,
      body.analysisRaw || null,
      JSON.stringify(result.debugPayload),
      body.nsfw ? 1 : 0,
      genTime
    );

    res.json({
      filename: result.filename,
      seed: result.seed,
      url: `/media/generated/${result.filename}`,
      payload: result.debugPayload,
      generationTime: genTime,
    });
  } catch (err) {
    console.error("[generate]", err.message);
    const status = err.code === "NAI_KEY_MISSING" ? 400 : err.code === "NAI_AUTH_FAILED" ? 401 : 500;
    res.status(status).json({ error: err.message });
  }
});

// History
app.get("/api/runs", (_req, res) => {
  const runs = db.prepare("SELECT * FROM runs ORDER BY created_at DESC LIMIT 100").all();
  res.json(runs);
});

app.delete("/api/runs/:id", (req, res) => {
  const run = db.prepare("SELECT * FROM runs WHERE id = ?").get(req.params.id);
  if (!run) return res.status(404).json({ error: "Not found" });
  try { fs.unlinkSync(path.join(MEDIA_DIR, run.image_filename)); } catch {}
  db.prepare("DELETE FROM runs WHERE id = ?").run(req.params.id);
  res.json({ ok: true });
});

app.patch("/api/runs/:id/favorite", (req, res) => {
  const run = db.prepare("SELECT * FROM runs WHERE id = ?").get(req.params.id);
  if (!run) return res.status(404).json({ error: "Not found" });
  db.prepare("UPDATE runs SET favorited = ? WHERE id = ?").run(run.favorited ? 0 : 1, req.params.id);
  res.json({ favorited: !run.favorited });
});

app.patch("/api/runs/:id/notes", (req, res) => {
  const run = db.prepare("SELECT * FROM runs WHERE id = ?").get(req.params.id);
  if (!run) return res.status(404).json({ error: "Not found" });
  db.prepare("UPDATE runs SET notes = ? WHERE id = ?").run(req.body.notes || "", req.params.id);
  res.json({ ok: true });
});

app.patch("/api/runs/:id/rating", (req, res) => {
  const run = db.prepare("SELECT * FROM runs WHERE id = ?").get(req.params.id);
  if (!run) return res.status(404).json({ error: "Not found" });
  const rating = Math.max(0, Math.min(5, parseInt(req.body.rating, 10) || 0));
  db.prepare("UPDATE runs SET rating = ? WHERE id = ?").run(rating, req.params.id);
  res.json({ ok: true, rating });
});

app.patch("/api/runs/:id/tag-issues", (req, res) => {
  const run = db.prepare("SELECT * FROM runs WHERE id = ?").get(req.params.id);
  if (!run) return res.status(404).json({ error: "Not found" });
  // tag_issues is an array of { tag, issue, severity }
  const issues = Array.isArray(req.body.issues) ? req.body.issues : [];
  db.prepare("UPDATE runs SET tag_issues = ? WHERE id = ?").run(JSON.stringify(issues), req.params.id);
  res.json({ ok: true, tag_issues: issues });
});

// Aggregate all tag issues across runs for pattern analysis
app.get("/api/tag-issues", (_req, res) => {
  const rows = db.prepare("SELECT id, rating, tag_issues, analysis_model, char_a, char_b, base, nsfw, created_at FROM runs WHERE tag_issues != '[]' ORDER BY created_at DESC").all();
  // Build a tag → occurrences map
  const tagMap = {};
  for (const row of rows) {
    let issues;
    try { issues = JSON.parse(row.tag_issues); } catch { continue; }
    for (const issue of issues) {
      if (!issue.tag) continue;
      if (!tagMap[issue.tag]) {
        tagMap[issue.tag] = { tag: issue.tag, count: 0, issues: [], runs: [] };
      }
      tagMap[issue.tag].count++;
      tagMap[issue.tag].issues.push(issue.issue || "");
      tagMap[issue.tag].runs.push({
        id: row.id, rating: row.rating, model: row.analysis_model,
        nsfw: row.nsfw, created_at: row.created_at,
      });
    }
  }
  // Sort by frequency
  const sorted = Object.values(tagMap).sort((a, b) => b.count - a.count);
  res.json({ tags: sorted, totalRuns: rows.length });
});

// Get full run detail with all context for analysis
app.get("/api/runs/:id", (req, res) => {
  const run = db.prepare("SELECT * FROM runs WHERE id = ?").get(req.params.id);
  if (!run) return res.status(404).json({ error: "Not found" });
  // Parse JSON fields
  try { run.tag_issues = JSON.parse(run.tag_issues); } catch { run.tag_issues = []; }
  try { run.nai_payload = JSON.parse(run.nai_payload); } catch { run.nai_payload = null; }
  try { run.analysis_raw = JSON.parse(run.analysis_raw); } catch {}
  res.json(run);
});

const PORT = process.env.PORT || 3004;
app.listen(PORT, '127.0.0.1', () => console.log(`Pair-scene experiment running on 127.0.0.1:${PORT}`));
