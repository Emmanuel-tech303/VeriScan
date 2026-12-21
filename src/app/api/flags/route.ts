import { NextRequest, NextResponse } from "next/server";
import {
  flagBarcode,
  getFlagsByDevice,
  unflagBarcode,
} from "@/lib/db";

export async function GET(request: NextRequest) {
  const deviceId = request.nextUrl.searchParams.get("deviceId")?.trim();
  if (!deviceId) {
    return NextResponse.json({ error: "Missing deviceId" }, { status: 400 });
  }

  try {
    const flags = await getFlagsByDevice(deviceId);
    return NextResponse.json({ flags });
  } catch {
    return NextResponse.json(
      { error: "Failed to load flags" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      deviceId?: string;
      code?: string;
      reason?: string;
    };
    const deviceId = body.deviceId?.trim();
    const code = body.code?.trim();
    const reason = body.reason?.trim() || "Marked as suspicious";

    if (!deviceId || !code) {
      return NextResponse.json(
        { error: "Missing deviceId or code" },
        { status: 400 }
      );
    }

    const saved = await flagBarcode(deviceId, code, reason);
    return NextResponse.json({ flag: saved });
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const deviceId = request.nextUrl.searchParams.get("deviceId")?.trim();
  const code = request.nextUrl.searchParams.get("code")?.trim();
  if (!deviceId || !code) {
    return NextResponse.json(
      { error: "Missing deviceId or code" },
      { status: 400 }
    );
  }

  try {
    await unflagBarcode(deviceId, code);
    return NextResponse.json({ deleted: true });
  } catch {
    return NextResponse.json(
      { error: "Failed to remove flag" },
      { status: 500 }
    );
  }
}
