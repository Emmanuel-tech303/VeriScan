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
const TOTAL_SECONDS = 36;
const VOICE_START_SEC = 3.2; // Pure music intro from 0s to 3.2s, music outro after voice ends!
const SAMPLE_RATE = 24000;

const VOICE_SCRIPT = [
  "Fake skincare, supplements, and everyday products are getting harder to spot, even when the wrapper looks identical.",
  "Meet VeriScan. Point your phone camera at any barcode to check if it is real in seconds.",
  "Snap a quick photo of the front and back packaging to compare every ingredient against the original, decode batch dates, and verify with GS1 and NAFDAC.",
  "If a product claims to be a major brand while its barcode says something else, VeriScan catches it immediately.",
  "Install VeriScan straight to your phone with no app store needed. Verify before you buy.",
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
 * Generates a warm, modern upbeat product-launch instrumental track
 * (Cmaj9 -> Am9 -> Fmaj7 -> G6 at 112 BPM with soft kick, clap, bass, and pluck arp).
 */
function synthesizeBackgroundMusic(totalSeconds, sampleRate = SAMPLE_RATE) {
  const totalSamples = Math.floor(totalSeconds * sampleRate);
  const out = new Float32Array(totalSamples);

  const bpm = 112;
  const beatDur = 60 / bpm;
  const barDur = beatDur * 4;

  // Warm modern chord progression (Hz)
  const chords = [
    [261.63, 329.63, 392.0, 493.88, 587.33], // Cmaj9
    [220.0, 261.63, 329.63, 392.0, 493.88], // Am9
    [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj7
    [196.0, 246.94, 293.66, 329.63, 392.0], // G6
  ];
  const bassNotes = [130.81, 110.0, 87.31, 98.0];

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const barIdx = Math.floor(t / barDur) % chords.length;
    const chord = chords[barIdx];
    const bassFreq = bassNotes[barIdx];

    const beatPos = (t % beatDur) / beatDur;
    const eighthPos = (t % (beatDur / 2)) / (beatDur / 2);
    const stepIdx = Math.floor(t / (beatDur / 2)) % 8;

    // 1. Warm electric pad chord (soft sine + gentle 2nd harmonic)
    let pad = 0;
    for (let c = 0; c < chord.length; c++) {
      const f = chord[c];
      pad += Math.sin(2 * Math.PI * f * t) * 0.055;
      pad += Math.sin(2 * Math.PI * f * 2 * t) * 0.01;
    }

    // 2. Deep warm sub-bass pulsing on each beat
    const bassEnv = Math.exp(-beatPos * 3.8);
    const bass = Math.sin(2 * Math.PI * bassFreq * t) * 0.22 * bassEnv;

    // 3. Soft punchy kick drum on beats 1 and 3
    const beatInBar = Math.floor((t % barDur) / beatDur);
    let kick = 0;
    if (beatInBar === 0 || beatInBar === 2) {
      const kickEnv = Math.exp(-beatPos * 14);
      const kickPitch = 52 + 95 * Math.exp(-beatPos * 28);
      kick = Math.sin(2 * Math.PI * kickPitch * (t % beatDur)) * 0.34 * kickEnv;
    }

    // 4. Crisp hi-hat tick on off-beats
    const hatEnv = Math.exp(-eighthPos * 32);
    const noise = Math.sin(i * 12.9898) * 43758.5453;
    const white = (noise - Math.floor(noise)) * 2 - 1;
    const hat = stepIdx % 2 === 1 ? white * 0.045 * hatEnv : 0;

    // 5. Bright marimba/pluck arpeggio
    const arpFreq = chord[stepIdx % chord.length] * 2;
    const arpEnv = Math.exp(-eighthPos * 9.5);
    const arp = Math.sin(2 * Math.PI * arpFreq * t) * 0.075 * arpEnv;

    // Global gentle fade-in (0.4s) & fade-out (1.8s)
    const fadeIn = Math.min(1, t / 0.4);
    const fadeOut = Math.min(1, Math.max(0, (totalSeconds - t) / 1.8));

    out[i] = (pad + bass + kick + hat + arp) * fadeIn * fadeOut;
  }

  return out;
}

/**
 * Generates real voiceover PCM (Float32 @ 24kHz) using Gemini 2.5 Flash TTS from .env.local.
 */
async function generateGeminiVoiceoverPcm() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing in .env.local");
  }

  console.log("Generating voiceover with Gemini 2.5 Flash TTS...");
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
                text: `Speak this 28-second WhatsApp product announcement in an energetic, warm, trustworthy, natural voice at a crisp social-media pace:\n\n${VOICE_SCRIPT}`,
              },
            ],
          },
        ],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: "Kore" },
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

  const voiceSeconds = (count / SAMPLE_RATE).toFixed(2);
  console.log(`Gemini TTS voiceover ready (${voiceSeconds}s).`);
  return floatSamples;
}

/**
 * Mixes background music + Gemini voiceover with automatic smart ducking:
 * Music plays loud (0.72) when nobody is talking (intro, pauses, outro)
 * and smoothly ducks down (0.16) whenever voiceover energy is detected!
 */
function mixWithSmartDucking(music, voice, voiceStartSec, sampleRate = SAMPLE_RATE) {
  const mixed = new Float32Array(music.length);
  const startOffset = Math.floor(voiceStartSec * sampleRate);

  // Build smoothed voice activity envelope
  let env = 0;
  const attack = 0.004;
  const release = 0.00035;

  for (let i = 0; i < music.length; i++) {
    const vIdx = i - startOffset;
    const vSample = vIdx >= 0 && vIdx < voice.length ? voice[vIdx] : 0;
    const absV = Math.abs(vSample);

    if (absV > env) {
      env += (absV - env) * attack;
    } else {
      env += (absV - env) * release;
    }

    // Smooth duck factor: 0 = silent (full music), 1 = talking (ducked music)
    const speechFactor = Math.min(1, env * 14);
    const musicGain = 0.72 * (1 - speechFactor) + 0.16 * speechFactor;

    // Soft limiter
    const sum = music[i] * musicGain + vSample * 0.96;
    mixed[i] = Math.tanh(sum);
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

  // 1. Reuse existing Gemini voiceover + music mix if already generated (pass --regen-audio to regenerate)
  const mixWavPath = path.join(AUDIO_DIR, "final-mix.wav");
  const forceRegen = process.argv.includes("--regen-audio");

  if (!fs.existsSync(mixWavPath) || forceRegen) {
    const musicSamples = synthesizeBackgroundMusic(TOTAL_SECONDS, SAMPLE_RATE);
    let voiceSamples = new Float32Array(0);
    try {
      voiceSamples = await generateGeminiVoiceoverPcm();
      writeWav(path.join(AUDIO_DIR, "voiceover.wav"), voiceSamples, SAMPLE_RATE);
    } catch (err) {
      console.warn(
        "Warning: Gemini TTS unavailable, rendering with music only:",
        err.message
      );
    }

    const mixedSamples = mixWithSmartDucking(
      musicSamples,
      voiceSamples,
      VOICE_START_SEC,
      SAMPLE_RATE
    );
    writeWav(mixWavPath, mixedSamples, SAMPLE_RATE);
    console.log("Mixed audio track saved to promo-video/audio/final-mix.wav");
  } else {
    console.log("Reusing existing Gemini voiceover + music mix (promo-video/audio/final-mix.wav)");
  }

  // 2. Launch headless Chrome & pipe 1080x1920 frames straight into ffmpeg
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
      "--allow-file-access-from-files",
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

  const totalFrames = TOTAL_SECONDS * FPS;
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
      "19",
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

  console.log(`Rendering ${totalFrames} 3D WebGL frames (${TOTAL_SECONDS}s)...`);
  for (let frame = 0; frame < totalFrames; frame++) {
    const t = frame / FPS;
    await page.evaluate((time) => {
      if (typeof window.__RENDER_FRAME__ === "function") {
        window.__RENDER_FRAME__(time);
      } else {
        window.__VERISCAN_TL__.seek(time, false);
      }
    }, t);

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
  console.log(`\nSUCCESS! WhatsApp Status video rendered:`);
  console.log(`  ${OUTPUT_MP4} (${sizeMb} MB, 1080x1920, 30fps, H.264 + AAC)`);
}

renderVideo().catch((err) => {
  console.error("Render failed:", err);
  process.exit(1);
});
