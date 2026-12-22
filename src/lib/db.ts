import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { Prisma } from "@prisma/client";
import type {
  AuthenticityReport,
  FlaggedBatch,
  ProductLookupData,
} from "@/lib/barcode";
import { getPrisma } from "@/lib/prisma";

let sqliteInstance: DatabaseSync | null = null;

function getSqlite(): DatabaseSync {
  if (sqliteInstance) return sqliteInstance;

  const dbDir = path.join(process.cwd(), "data");
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  const dbPath =
    process.env.VERISCAN_DB_PATH?.trim() || path.join(dbDir, "veriscan.db");
  const db = new DatabaseSync(dbPath);

  db.exec(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS scans (
      id TEXT PRIMARY KEY,
      device_id TEXT NOT NULL,
      barcode TEXT,
      product_name TEXT,
      brand TEXT,
      category TEXT NOT NULL,
      risk_level TEXT NOT NULL,
      score INTEGER NOT NULL,
      report_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_scans_device_created
      ON scans (device_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS flagged_barcodes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id TEXT NOT NULL,
      code TEXT NOT NULL,
      reason TEXT NOT NULL,
      reported_at TEXT NOT NULL,
      UNIQUE(device_id, code)
    );

    CREATE INDEX IF NOT EXISTS idx_flagged_code
      ON flagged_barcodes (code);
  `);

  sqliteInstance = db;
  return db;
}

export async function saveScan(
  deviceId: string,
  report: AuthenticityReport
): Promise<void> {
  const prisma = getPrisma();
  if (prisma) {
    const jsonPayload = report as unknown as Prisma.InputJsonValue;
    await prisma.scan.upsert({
      where: { id: report.id },
      create: {
        id: report.id,
        deviceId,
        barcode: report.barcode ?? null,
        productName: report.productName ?? null,
        brand: report.brand ?? null,
        category: report.category,
        riskLevel: report.riskLevel,
        score: report.score,
        reportJson: jsonPayload,
        createdAt: new Date(report.createdAt),
      },
      update: {
        productName: report.productName ?? null,
        brand: report.brand ?? null,
        riskLevel: report.riskLevel,
        score: report.score,
        reportJson: jsonPayload,
      },
    });
    return;
  }

  const db = getSqlite();
  db.prepare(`
    INSERT OR REPLACE INTO scans (
      id, device_id, barcode, product_name, brand, category,
      risk_level, score, report_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    report.id,
    deviceId,
    report.barcode ?? null,
    report.productName ?? null,
    report.brand ?? null,
    report.category,
    report.riskLevel,
    report.score,
    JSON.stringify(report),
    report.createdAt
  );
}

export async function getScansByDevice(
  deviceId: string,
  limit = 30
): Promise<AuthenticityReport[]> {
  const prisma = getPrisma();
  if (prisma) {
    const rows = await prisma.scan.findMany({
      where: { deviceId },
      orderBy: { createdAt: "desc" },
      take: limit,
      select: { reportJson: true },
    });
    return rows.map((r) => r.reportJson as unknown as AuthenticityReport);
  }

  const db = getSqlite();
  const rows = db
    .prepare(`
      SELECT report_json FROM scans
      WHERE device_id = ?
      ORDER BY created_at DESC
      LIMIT ?
    `)
    .all(deviceId, limit) as Array<{ report_json: string }>;

  return rows
    .map((r) => {
      try {
        return JSON.parse(r.report_json) as AuthenticityReport;
      } catch {
        return null;
      }
    })
    .filter((item): item is AuthenticityReport => item !== null);
}

export async function clearScansByDevice(deviceId: string): Promise<void> {
  const prisma = getPrisma();
  if (prisma) {
    await prisma.scan.deleteMany({ where: { deviceId } });
    return;
  }

  const db = getSqlite();
  db.prepare(`DELETE FROM scans WHERE device_id = ?`).run(deviceId);
}

export async function flagBarcode(
  deviceId: string,
  code: string,
  reason: string
): Promise<FlaggedBatch> {
  const prisma = getPrisma();
  if (prisma) {
    const row = await prisma.flaggedBarcode.upsert({
      where: { deviceId_code: { deviceId, code } },
      create: { deviceId, code, reason },
      update: { reason, reportedAt: new Date() },
    });
    return {
      code: row.code,
      reason: row.reason,
      reportedAt: row.reportedAt.toISOString(),
    };
  }

  const db = getSqlite();
  const reportedAt = new Date().toISOString();
  db.prepare(`
    INSERT INTO flagged_barcodes (device_id, code, reason, reported_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(device_id, code)
    DO UPDATE SET reason = excluded.reason, reported_at = excluded.reported_at
  `).run(deviceId, code, reason, reportedAt);

  return { code, reason, reportedAt };
}

export async function unflagBarcode(
  deviceId: string,
  code: string
): Promise<void> {
  const prisma = getPrisma();
  if (prisma) {
    await prisma.flaggedBarcode.deleteMany({ where: { deviceId, code } });
    return;
  }

  const db = getSqlite();
  db.prepare(
    `DELETE FROM flagged_barcodes WHERE device_id = ? AND code = ?`
  ).run(deviceId, code);
}

export async function getFlagsByDevice(
  deviceId: string
): Promise<FlaggedBatch[]> {
  const prisma = getPrisma();
  if (prisma) {
    const rows = await prisma.flaggedBarcode.findMany({
      where: { deviceId },
      orderBy: { reportedAt: "desc" },
    });
    return rows.map((r) => ({
      code: r.code,
      reason: r.reason,
      reportedAt: r.reportedAt.toISOString(),
    }));
  }

  const db = getSqlite();
  const rows = db
    .prepare(`
      SELECT code, reason, reported_at FROM flagged_barcodes
      WHERE device_id = ?
      ORDER BY reported_at DESC
    `)
    .all(deviceId) as Array<{
    code: string;
    reason: string;
    reported_at: string;
  }>;

  return rows.map((r) => ({
    code: r.code,
    reason: r.reason,
    reportedAt: r.reported_at,
  }));
}

export async function getCommunityFlagCount(code: string): Promise<number> {
  const prisma = getPrisma();
  if (prisma) {
    return prisma.flaggedBarcode.count({ where: { code } });
  }

  const db = getSqlite();
  const row = db
    .prepare(
      `SELECT COUNT(DISTINCT device_id) as cnt FROM flagged_barcodes WHERE code = ?`
    )
    .get(code) as { cnt?: number } | undefined;
  return Number(row?.cnt ?? 0);
}

export async function getDailyAiScanCount(deviceId: string): Promise<number> {
  const startOfUtcDay = new Date();
  startOfUtcDay.setUTCHours(0, 0, 0, 0);

  const prisma = getPrisma();
  if (prisma) {
    const rows = await prisma.scan.findMany({
      where: {
        deviceId,
        createdAt: { gte: startOfUtcDay },
      },
      select: { reportJson: true },
    });
    return rows.filter((r) => {
      const json = r.reportJson as { engine?: string } | null;
      return json?.engine === "gemini-vision";
    }).length;
  }

  const db = getSqlite();
  const rows = db
    .prepare(`
      SELECT report_json FROM scans
      WHERE device_id = ? AND created_at >= ?
    `)
    .all(deviceId, startOfUtcDay.toISOString()) as Array<{
    report_json: string;
  }>;

  let count = 0;
  for (const row of rows) {
    try {
      const parsed = JSON.parse(row.report_json) as { engine?: string };
      if (parsed?.engine === "gemini-vision") {
        count += 1;
      }
    } catch {
      // ignore malformed rows
    }
  }
  return count;
}

export async function getVerifiedProductFromDb(
  barcode: string
): Promise<ProductLookupData | null> {
  const prisma = getPrisma();
  if (!prisma) return null;

  try {
    const row = await prisma.verifiedProduct.findUnique({
      where: { barcode },
    });
    if (!row) return null;
    return {
      found: true,
      source: "Open Beauty Facts",
      registryUrl: row.registryUrl ?? undefined,
      name: row.name,
      brand: row.brand ?? undefined,
      quantity: row.quantity ?? undefined,
      categories: row.categories ?? undefined,
      imageUrl: row.imageUrl ?? undefined,
      ingredients: row.ingredients ?? undefined,
    };
  } catch {
    return null;
  }
}
