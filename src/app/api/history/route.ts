import { NextRequest, NextResponse } from "next/server";
import { clearScansByDevice, getScansByDevice } from "@/lib/db";

export async function GET(request: NextRequest) {
  const deviceId = request.nextUrl.searchParams.get("deviceId")?.trim();
  if (!deviceId) {
    return NextResponse.json({ error: "Missing deviceId" }, { status: 400 });
  }

  try {
    const history = await getScansByDevice(deviceId, 30);
    return NextResponse.json({ history });
  } catch {
    return NextResponse.json(
      { error: "Failed to load history" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const deviceId = request.nextUrl.searchParams.get("deviceId")?.trim();
  if (!deviceId) {
    return NextResponse.json({ error: "Missing deviceId" }, { status: 400 });
  }

  try {
    await clearScansByDevice(deviceId);
    return NextResponse.json({ cleared: true });
  } catch {
    return NextResponse.json(
      { error: "Failed to clear history" },
      { status: 500 }
    );
  }
}
