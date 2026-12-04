import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { lockAndExpire } from "@/lib/inventory";

const schema = z.object({ eventId: z.string().min(1), quantity: z.number().int().min(1).max(8) });
export async function POST(req: Request) {
  try {
    const user = await requireUser(), { eventId, quantity } = schema.parse(await req.json());
    const hold = await db.$transaction(async tx => {
      await lockAndExpire(tx, eventId);
      const inv = await tx.eventInventory.findUnique({ where: { eventId } });
      const event = await tx.event.findUnique({ where: { id: eventId }, select: { status: true, startsAt: true } });
      if (!inv || !event || event.status !== "PUBLISHED" || event.startsAt <= new Date()) throw Object.assign(new Error("This event is unavailable."), { status: 404 });
      const now = new Date();
      const fresh = await tx.eventInventory.findUniqueOrThrow({ where: { eventId } });
      if (fresh.capacity - fresh.reserved - fresh.sold < quantity) throw Object.assign(new Error("Not enough tickets are available."), { status: 409 });
      await tx.eventInventory.update({ where: { eventId }, data: { reserved: { increment: quantity } } });
      return tx.hold.create({ data: { eventId, userId: user.id, quantity, expiresAt: new Date(now.getTime() + 120_000) }, include: { event: { select: { title: true, pricePaise: true } } } });
    }, { isolationLevel: "ReadCommitted", timeout: 10000 });
    return NextResponse.json({ hold, expiresInSeconds: 120 }, { status: 201 });
  } catch (e) { return errorResponse(e); }
}
