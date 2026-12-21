import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { validateBarcode, validateBatchCode } from "../src/lib/barcode.ts";

describe("validateBarcode (GS1 Mod-10 & Prefix Verification)", () => {
  it("validates a genuine EAN-13 barcode (Nutella)", () => {
    const res = validateBarcode("3017620422003");
    assert.equal(res.format, "EAN-13");
    assert.equal(res.isNumericGtin, true);
    assert.equal(res.checksumValid, true);
    assert.equal(res.expectedCheckDigit, 3);
    assert.equal(res.actualCheckDigit, 3);
    assert.equal(res.gs1Origin, "France");
    assert.ok(res.gs1VerifyUrl?.includes("3017620422003"));
  });

  it("validates a genuine EAN-13 cosmetics barcode (CeraVe)", () => {
    const res = validateBarcode("3337875597395");
    assert.equal(res.format, "EAN-13");
    assert.equal(res.checksumValid, true);
    assert.equal(res.expectedCheckDigit, 5);
    assert.equal(res.actualCheckDigit, 5);
    assert.equal(res.gs1Origin, "France");
  });

  it("flags an invalid EAN-13 check digit as fake/corrupted and hides country prefix", () => {
    const res = validateBarcode("3017620422009");
    assert.equal(res.format, "EAN-13");
    assert.equal(res.checksumValid, false);
    assert.equal(res.expectedCheckDigit, 3);
    assert.equal(res.actualCheckDigit, 9);
    assert.equal(res.gs1Origin, null);
    assert.equal(res.gs1VerifyUrl, null);
  });

  it("validates a 12-digit UPC-A barcode", () => {
    const res = validateBarcode("036000291452");
    assert.equal(res.format, "UPC-A");
    assert.equal(res.checksumValid, true);
    assert.equal(res.gs1Origin, "US & Canada (GS1 US)");
  });

  it("validates an 8-digit EAN-8 barcode", () => {
    const res = validateBarcode("96385074");
    assert.equal(res.format, "EAN-8");
    assert.equal(res.checksumValid, true);
  });

  it("identifies regional GS1 prefixes accurately", () => {
    // 615 prefix = Nigeria (valid Mod-10 EAN-13)
    const nigeria = validateBarcode("6151100000019");
    assert.equal(nigeria.gs1Origin, "Nigeria");

    // 880 prefix = South Korea
    const korea = validateBarcode("8801043015653");
    assert.equal(korea.gs1Origin, "South Korea");
  });

  it("handles non-GTIN QR codes gracefully", () => {
    const res = validateBarcode("https://brand.example.com/verify/ABC123");
    assert.equal(res.format, "QR / Other");
    assert.equal(res.isNumericGtin, false);
    assert.equal(res.checksumValid, null);
    assert.equal(res.gs1VerifyUrl, null);
  });
});

describe("validateBatchCode", () => {
  it("accepts standard manufacturer lot codes", () => {
    assert.equal(validateBatchCode("20W901").validFormat, true);
    assert.equal(validateBatchCode("LOT-4829A").validFormat, true);
  });

  it("rejects empty, too-short, or malformed batch codes", () => {
    assert.equal(validateBatchCode("").validFormat, false);
    assert.equal(validateBatchCode("A1").validFormat, false);
    assert.equal(validateBatchCode("LOT@@@###").validFormat, false);
  });
});
