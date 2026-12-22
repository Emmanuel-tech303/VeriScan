import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import ffmpegPath from "ffmpeg-static";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const AUDIO_DIR = path.join(__dirname, "audio");
const OUTPUT_DIR = path.join(__dirname, "output");
const OUTPUT_MP4 = path.join(OUTPUT_DIR, "veriscan-whatsapp-status.mp4");

const WIDTH = 1080;
const HEIGHT = 1920;
const FPS = 30;
const BASE_TIMELINE_DURATION = 36;
const INTRO_MUSIC_SEC = 3.2; // Quiet piano opening before the narrator speaks
const OUTRO_MUSIC_SEC = 4.0; // Piano carries the end card after the narrator finishes
const SAMPLE_RATE = 24000;

// Illustrative, reflective narration (Anthropic-style storytelling, not a step-by-step demo)
const VOICE_SCRIPT = [
  "There was a time when trust was simple.",
  "You picked something up, and you knew what you were holding.",
  "Today, a copy can look exactly like the real thing. Same box. Same label. Same promise.",
  "So how do you know?",
  "VeriScan looks beneath the surface.",
  "It reads the barcode, studies the ingredients, and understands the batch, so the truth is never hidden in plain sight.",
  "And when something isn't what it claims to be, you'll see it. Clearly.",
  "VeriScan. Clarity, before you buy.",
].join(" ");

function loadEnvLocal() {
  const envPath = path.join(ROOT_DIR, ".env.local");
  if (fs.existsSync(envPath)) {
    process.loadEnvFile(envPath);
  }
}

function findBrowserExecutable() {
  const candidates = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error("Could not find Chrome or Edge executable on this machine.");
}

function writeWav(filePath, float32Samples, sampleRate = SAMPLE_RATE) {
  const pcm = Buffer.alloc(float32Samples.length * 2);
  for (let i = 0; i < float32Samples.length; i++) {
    const s = Math.max(-1, Math.min(1, float32Samples[i]));
    pcm.writeInt16LE(Math.round(s * 32767), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  fs.writeFileSync(filePath, Buffer.concat([header, pcm]));
}

/**
 * Calm, contemplative piano score (Anthropic-style): soft felt-piano notes
 * over a warm string-like pad. Dmaj7 -> Bm9 -> Gmaj9 -> Aadd9 at 72 BPM.
 * No drums; just space, warmth, and a gentle rising arpeggio.
 */
function pianoNote(freq, tSinceStrike) {
  if (tSinceStrike < 0) return 0;
  const env = Math.exp(-tSinceStrike * 1.6) * Math.min(1, tSinceStrike * 220);
  const w = 2 * Math.PI * freq * tSinceStrike;
  return (
    Math.sin(w) * 0.6 +
    Math.sin(w * 2) * 0.22 * Math.exp(-tSinceStrike * 2.5) +
    Math.sin(w * 3) * 0.08 * Math.exp(-tSinceStrike * 4) +
    Math.sin(w * 4.01) * 0.04 * Math.exp(-tSinceStrike * 6)
  ) * env;
}

function synthesizeBackgroundMusic(totalSeconds, sampleRate = SAMPLE_RATE) {
  const totalSamples = Math.floor(totalSeconds * sampleRate);
  const out = new Float32Array(totalSamples);

  const bpm = 72;
  const beatDur = 60 / bpm;
  const barDur = beatDur * 4;

  const chords = [
    [146.83, 220.0, 277.18, 369.99], // Dmaj7
    [123.47, 220.0, 293.66, 369.99], // Bm9
    [98.0, 246.94, 293.66, 369.99], // Gmaj9
    [110.0, 246.94, 277.18, 329.63], // Aadd9
  ];
  // Gentle melodic arpeggio pattern (indexes into chord, octave up)
  const arpPattern = [1, 2, 3, 2, 1, 3, 2, 3];

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const barIdx = Math.floor(t / barDur) % chords.length;
    const chord = chords[barIdx];
    const barStart = Math.floor(t / barDur) * barDur;
    const tInBar = t - barStart;

    // 1. Warm string pad (slow swell per bar)
    let pad = 0;
    const swell = Math.sin(Math.min(1, tInBar / barDur) * Math.PI) * 0.7 + 0.3;
    for (const f of chord) {
      pad += Math.sin(2 * Math.PI * f * t) * 0.03;
      pad += Math.sin(2 * Math.PI * (f * 1.004) * t) * 0.018;
    }
    pad *= swell;

    // 2. Soft low piano chord struck at the start of every bar
    let chordHit = 0;
    for (const f of chord) chordHit += pianoNote(f, tInBar) * 0.07;

    // 3. Felt-piano arpeggio on eighth notes
    const eighth = beatDur / 2;
    const stepIdx = Math.floor(tInBar / eighth) % arpPattern.length;
    const tStep = tInBar - Math.floor(tInBar / eighth) * eighth;
    const arpFreq = chord[arpPattern[stepIdx]] * 2;
    const arp = pianoNote(arpFreq, tStep) * 0.085;

    const fadeIn = Math.min(1, t / 1.2);
    const fadeOut = Math.min(1, Math.max(0, (totalSeconds - t) / 2.6));

    out[i] = (pad + chordHit + arp) * fadeIn * fadeOut;
  }

  return out;
}

async function generateGeminiVoiceoverPcm() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing in .env.local");
  }

  console.log("Generating male narrator voiceover with Gemini 2.5 Flash TTS (Charon)...");
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(60000),
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: `Narrate this as a calm, warm, thoughtful male narrator in the style of a reflective brand film. Speak slowly and gently, with natural pauses between sentences and a quiet sense of wonder. Never sound like an advertisement:\n\n${VOICE_SCRIPT}`,
              },
            ],
          },
        ],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: "Charon" },
            },
          },
        },
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Gemini TTS failed (${res.status}): ${errText.slice(0, 260)}`);
  }

  const data = await res.json();
  const inlineData =
    data?.candidates?.[0]?.content?.parts?.[0]?.inlineData ||
    data?.candidates?.[0]?.content?.parts?.[0]?.inline_data;

  if (!inlineData?.data) {
    throw new Error("Gemini TTS response did not include audio data");
  }

  const pcmBytes = Buffer.from(inlineData.data, "base64");
  const count = Math.floor(pcmBytes.length / 2);
  const floatSamples = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    floatSamples[i] = pcmBytes.readInt16LE(i * 2) / 32768;
  }

  console.log(`Gemini TTS voiceover ready (${(count / SAMPLE_RATE).toFixed(2)}s).`);
  return floatSamples;
}

function mixWithSmartDucking(music, voice, voiceStartSec, sampleRate = SAMPLE_RATE) {
  const mixed = new Float32Array(music.length);
  const startOffset = Math.floor(voiceStartSec * sampleRate);

  let env = 0;
  const attack = 0.0045;
  const release = 0.00038;

  for (let i = 0; i < music.length; i++) {
    const vIdx = i - startOffset;
    const vSample = vIdx >= 0 && vIdx < voice.length ? voice[vIdx] : 0;
    const absV = Math.abs(vSample);

    if (absV > env) env += (absV - env) * attack;
    else env += (absV - env) * release;

    const speechFactor = Math.min(1, env * 15);
    const musicGain = 0.85 * (1 - speechFactor) + 0.28 * speechFactor;

    mixed[i] = Math.tanh(music[i] * musicGain + vSample * 0.98);
  }

  return mixed;
}

function startLocalServer(rootDir) {
  const mimeTypes = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
  };
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqPath = (req.url || "/").split("?")[0];
      const filePath = path.join(rootDir, reqPath === "/" ? "index.html" : reqPath);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, { "Content-Type": mimeTypes[ext] || "application/octet-stream" });
        fs.createReadStream(filePath).pipe(res);
      } else {
        res.writeHead(404);
        res.end("Not found");
      }
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

async function renderVideo() {
  loadEnvLocal();
  fs.mkdirSync(AUDIO_DIR, { recursive: true });
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  // 1. Generate demonstrative Gemini TTS voiceover & dynamically match total video duration!
  let voiceSamples = new Float32Array(0);
  try {
    voiceSamples = await generateGeminiVoiceoverPcm();
    writeWav(path.join(AUDIO_DIR, "voiceover.wav"), voiceSamples, SAMPLE_RATE);
  } catch (err) {
    console.warn("Warning: Gemini TTS unavailable, rendering with music only:", err.message);
  }

  const voiceSec = voiceSamples.length > 0 ? voiceSamples.length / SAMPLE_RATE : 29;
  const totalSeconds = Math.ceil(INTRO_MUSIC_SEC + voiceSec + OUTRO_MUSIC_SEC);
  console.log(
    `Timeline duration synced to audio: ${totalSeconds}s (intro ${INTRO_MUSIC_SEC}s + voice ${voiceSec.toFixed(1)}s + outro ${OUTRO_MUSIC_SEC}s)`
  );

  const musicSamples = synthesizeBackgroundMusic(totalSeconds, SAMPLE_RATE);
  const mixedSamples = mixWithSmartDucking(
    musicSamples,
    voiceSamples,
    INTRO_MUSIC_SEC,
    SAMPLE_RATE
  );
  const mixWavPath = path.join(AUDIO_DIR, "final-mix.wav");
  writeWav(mixWavPath, mixedSamples, SAMPLE_RATE);
  console.log("Mixed audio track saved to promo-video/audio/final-mix.wav");

  // 2. Render 1080x1920 3D WebGL frames deterministically
  const browserPath = findBrowserExecutable();
  console.log(`Launching Chrome (${browserPath}) at ${WIDTH}x${HEIGHT} @ ${FPS}fps...`);

  const browser = await puppeteer.launch({
    executablePath: browserPath,
    headless: true,
    args: [
      `--window-size=${WIDTH},${HEIGHT}`,
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
    ],
  });

  const { server, url: localUrl } = await startLocalServer(__dirname);
  const page = await browser.newPage();
  page.on("pageerror", (err) => console.error("Page error:", err));
  await page.setViewport({ width: WIDTH, height: HEIGHT, deviceScaleFactor: 1 });
  await page.goto(localUrl, { waitUntil: "networkidle0" });
  await page.waitForFunction(() => typeof window.__RENDER_FRAME__ === "function", {
    timeout: 15000,
  });

  const totalFrames = totalSeconds * FPS;
  const ffmpeg = spawn(
    ffmpegPath,
    [
      "-y",
      "-f",
      "image2pipe",
      "-vcodec",
      "mjpeg",
      "-framerate",
      String(FPS),
      "-i",
      "-",
      "-i",
      mixWavPath,
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-profile:v",
      "main",
      "-crf",
      "18",
      "-preset",
      "medium",
      "-c:a",
      "aac",
      "-b:a",
      "160k",
      "-movflags",
      "+faststart",
      "-shortest",
      OUTPUT_MP4,
    ],
    { stdio: ["pipe", "inherit", "pipe"] }
  );

  let ffmpegErr = "";
  ffmpeg.stderr.on("data", (chunk) => {
    ffmpegErr += chunk.toString();
  });

  const ffmpegDone = new Promise((resolve, reject) => {
    ffmpeg.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited with code ${code}:\n${ffmpegErr.slice(-600)}`));
    });
  });

  console.log(`Rendering ${totalFrames} 3D WebGL frames (${totalSeconds}s)...`);
  for (let frame = 0; frame < totalFrames; frame++) {
    const progress = frame / totalFrames;
    const timelineTime = progress * BASE_TIMELINE_DURATION;

    await page.evaluate((t) => {
      window.__RENDER_FRAME__(t);
    }, timelineTime);

    const jpgBuffer = await page.screenshot({
      type: "jpeg",
      quality: 92,
      encoding: "binary",
    });

    if (!ffmpeg.stdin.write(jpgBuffer)) {
      await new Promise((r) => ffmpeg.stdin.once("drain", r));
    }

    if ((frame + 1) % 150 === 0 || frame === totalFrames - 1) {
      const pct = Math.round(((frame + 1) / totalFrames) * 100);
      console.log(`  Rendered ${frame + 1}/${totalFrames} frames (${pct}%)`);
    }
  }

  ffmpeg.stdin.end();
  await ffmpegDone;
  await browser.close();
  server.close();

  const stats = fs.statSync(OUTPUT_MP4);
  const sizeMb = (stats.size / (1024 * 1024)).toFixed(2);
  console.log(`\nSUCCESS! Illustrative 3D WhatsApp Status film rendered:`);
  console.log(`  ${OUTPUT_MP4} (${sizeMb} MB, ${totalSeconds}s, 1080x1920, 30fps, H.264 + AAC)`);
}

renderVideo().catch((err) => {
  console.error("Render failed:", err);
  process.exit(1);
});
