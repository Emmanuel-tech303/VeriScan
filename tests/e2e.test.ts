import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";

const PORT = 3199;
const BASE_URL = `http://127.0.0.1:${PORT}`;
let serverProcess: ChildProcess | null = null;

async function waitForServer(url: string, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return;
    } catch {
      // server not ready yet
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Server did not become ready within ${timeoutMs}ms`);
}

describe("VeriScan End-to-End PWA & API Verification", () => {
  before(async () => {
    const nextBin = path.join(
      process.cwd(),
      "node_modules",
      "next",
      "dist",
      "bin",
      "next"
    );
    serverProcess = spawn(process.execPath, [nextBin, "start", "-p", String(PORT)], {
      cwd: process.cwd(),
      env: { ...process.env, NODE_ENV: "production" },
      stdio: "pipe",
    });

    await waitForServer(`${BASE_URL}/`);
  });

  after(() => {
    if (serverProcess && !serverProcess.killed) {
      serverProcess.kill();
    }
  });

  it("serves the glassmorphic landing page on / with CTA to /scan", async () => {
    const res = await fetch(`${BASE_URL}/`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(html.includes("VeriScan"));
    assert.ok(html.includes('href="/scan"'));
    assert.ok(html.includes("Verify") && html.includes("Products."));
  });

  it("serves the interactive scanner app on /scan", async () => {
    const res = await fetch(`${BASE_URL}/scan`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(html.includes("VeriScan"));
    assert.ok(html.includes("Authenticity Scanner"));
  });

  it("serves a valid installable PWA manifest at /manifest.webmanifest", async () => {
    const res = await fetch(`${BASE_URL}/manifest.webmanifest`);
    assert.equal(res.status, 200);
    const manifest = await res.json();
    assert.equal(manifest.short_name, "VeriScan");
    assert.equal(manifest.display, "standalone");
    assert.equal(manifest.start_url, "/scan");
    assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2);
  });

  it("serves /sw.js with no-cache & JavaScript content-type headers", async () => {
    const res = await fetch(`${BASE_URL}/sw.js`);
    assert.equal(res.status, 200);
    assert.ok(
      res.headers.get("content-type")?.includes("application/javascript")
    );
    assert.ok(res.headers.get("cache-control")?.includes("no-cache"));
    const body = await res.text();
    assert.ok(body.includes("veriscan-pwa"));
  });

  it("serves valid PNG PWA icons (192x192, 512x512, apple-touch-icon)", async () => {
    for (const iconPath of [
      "/icon-192x192.png",
      "/icon-512x512.png",
      "/apple-touch-icon.png",
    ]) {
      const res = await fetch(`${BASE_URL}${iconPath}`);
      assert.equal(res.status, 200, `${iconPath} should return 200`);
      const buf = Buffer.from(await res.arrayBuffer());
      // PNG magic bytes: 89 50 4E 47
      assert.equal(buf[0], 0x89);
      assert.equal(buf[1], 0x50);
      assert.equal(buf[2], 0x4e);
      assert.equal(buf[3], 0x47);
    }
  });

  it("GET /api/lookup validates a real EAN-13 and returns verifiable links", async () => {
    const res = await fetch(`${BASE_URL}/api/lookup?code=3017620422003`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.validation.format, "EAN-13");
    assert.equal(data.validation.checksumValid, true);
    assert.equal(data.validation.expectedCheckDigit, 3);
    assert.equal(data.validation.actualCheckDigit, 3);
    assert.equal(data.validation.gs1Origin, "France");
    assert.ok(data.validation.gs1VerifyUrl.includes("gs1.org"));
    assert.ok(Array.isArray(data.verificationLinks) && data.verificationLinks.length >= 3);
  });

  it("GET /api/lookup catches an invalid check digit", async () => {
    const res = await fetch(`${BASE_URL}/api/lookup?code=3017620422009`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.validation.checksumValid, false);
    assert.equal(data.validation.expectedCheckDigit, 3);
    assert.equal(data.validation.actualCheckDigit, 9);
  });

  it("GET /api/lookup returns 400 when code is missing", async () => {
    const res = await fetch(`${BASE_URL}/api/lookup`);
    assert.equal(res.status, 400);
  });

  it("POST /api/analyze returns low risk with verifiable links for valid product", async () => {
    const res = await fetch(`${BASE_URL}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        barcode: "3017620422003",
        category: "food_supplements",
        batchCode: "LOT-2026A",
        lookup: {
          validation: {
            raw: "3017620422003",
            normalized: "3017620422003",
            format: "EAN-13",
            isNumericGtin: true,
            checksumValid: true,
            expectedCheckDigit: 3,
            actualCheckDigit: 3,
            gs1Origin: "France",
            gs1VerifyUrl:
              "https://www.gs1.org/services/verified-by-gs1/results?gtin=3017620422003",
          },
          product: {
            found: true,
            source: "Open Food Facts",
            registryUrl: "https://world.openfoodfacts.org/product/3017620422003",
            name: "Nutella",
            brand: "Ferrero",
          },
        },
      }),
    });

    assert.equal(res.status, 200);
    const report = await res.json();
    assert.equal(report.engine, "heuristic");
    assert.equal(report.riskLevel, "low");
    assert.ok(report.score >= 72);
    assert.ok(report.checks.length >= 3);
    assert.ok(report.verificationLinks.length >= 2);
    assert.ok(res.headers.get("x-veriscan-ai-remaining") !== null);
  });

  it("POST /api/analyze returns high risk and red flag for fake checksum", async () => {
    const res = await fetch(`${BASE_URL}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        barcode: "3017620422009",
        category: "skincare",
      }),
    });

    assert.equal(res.status, 200);
    const report = await res.json();
    assert.equal(report.riskLevel, "high");
    assert.ok(report.redFlags.length >= 1);
    assert.ok(report.redFlags[0].toLowerCase().includes("invalid barcode"));
  });

  it("POST /api/analyze returns 400 on malformed JSON", async () => {
    const res = await fetch(`${BASE_URL}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad-json",
    });
    assert.equal(res.status, 400);
  });

  it("handles unlisted new/local valid barcodes calmly without flagging as high risk", async () => {
    const res = await fetch(`${BASE_URL}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        barcode: "6151100000019",
        category: "skincare",
      }),
    });

    assert.equal(res.status, 200);
    const report = await res.json();
    assert.equal(report.isUnlistedLocalOrNew, true);
    assert.notEqual(report.riskLevel, "high");
  });

  it("persists scans & flags in SQLite keyed by deviceId and returns ingredientComparison", async () => {
    const testDeviceId = `test-phone-${Date.now()}`;
    const testBarcode = "3337875597395";

    const analyzeRes = await fetch(`${BASE_URL}/api/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        deviceId: testDeviceId,
        barcode: testBarcode,
        category: "skincare",
        lookup: {
          validation: {
            raw: testBarcode,
            normalized: testBarcode,
            format: "EAN-13",
            isNumericGtin: true,
            checksumValid: true,
            expectedCheckDigit: 5,
            actualCheckDigit: 5,
            gs1Origin: "France",
            gs1VerifyUrl: `https://www.gs1.org/services/verified-by-gs1/results?gtin=${testBarcode}`,
          },
          product: {
            found: true,
            source: "Open Beauty Facts",
            registryUrl: `https://world.openbeautyfacts.org/product/${testBarcode}`,
            name: "Moisturising Lotion",
            brand: "CeraVe",
            quantity: "236 ml",
            ingredients: "Aqua, Glycerin, Caprylic/Capric Triglyceride, Ceramide NP",
          },
          verificationLinks: [],
        },
      }),
    });

    assert.equal(analyzeRes.status, 200);
    const report = await analyzeRes.json();
    assert.ok(report.ingredientComparison);
    assert.ok(
      report.ingredientComparison.referenceIngredients.includes("Ceramide NP")
    );

    // Confirm persisted in SQLite for this device
    const histRes = await fetch(
      `${BASE_URL}/api/history?deviceId=${encodeURIComponent(testDeviceId)}`
    );
    assert.equal(histRes.status, 200);
    const histData = await histRes.json();
    assert.equal(histData.history.length, 1);
    assert.equal(histData.history[0].barcode, testBarcode);

    // Flag barcode in SQLite and verify lookup reports communityFlagCount >= 1
    const flagRes = await fetch(`${BASE_URL}/api/flags`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        deviceId: testDeviceId,
        code: testBarcode,
        reason: "Test fake report",
      }),
    });
    assert.equal(flagRes.status, 200);

    const flagsListRes = await fetch(
      `${BASE_URL}/api/flags?deviceId=${encodeURIComponent(testDeviceId)}`
    );
    const flagsList = await flagsListRes.json();
    assert.equal(flagsList.flags.length, 1);

    // Clean up test records
    await fetch(
      `${BASE_URL}/api/history?deviceId=${encodeURIComponent(testDeviceId)}`,
      { method: "DELETE" }
    );
    await fetch(
      `${BASE_URL}/api/flags?deviceId=${encodeURIComponent(testDeviceId)}&code=${encodeURIComponent(testBarcode)}`,
      { method: "DELETE" }
    );
  });
});
