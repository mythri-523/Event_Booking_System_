import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { lockAndExpire } from "@/lib/inventory";
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  try {
    const events = await db.hold.findMany({ where: { status: "ACTIVE", expiresAt: { lte: new Date() } }, select: { eventId: true }, distinct: ["eventId"] });
    await Promise.all(events.map(({ eventId }) => db.$transaction(tx => lockAndExpire(tx, eventId), { isolationLevel: "ReadCommitted" })));
    return NextResponse.json({ processedEvents: events.length });
  } catch (e) { console.error("Reservation expiry job failed", e); return NextResponse.json({ error: "Expiry job failed." }, { status: 500 }); }
}
