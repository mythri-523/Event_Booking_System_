import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { lockAndExpire } from "@/lib/inventory";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try { const user = await requireUser(), { id } = await params; const initial = await db.hold.findFirst({ where: { id, userId: user.id }, select: { eventId: true } }); if (!initial) throw Object.assign(new Error("Reservation not found."), { status: 404 }); await db.$transaction(tx => lockAndExpire(tx, initial.eventId), { isolationLevel: "ReadCommitted" }); const hold = await db.hold.findFirst({ where: { id, userId: user.id }, include: { event: { select: { title: true, pricePaise: true } }, payments: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, status: true, manualReference: true } } } }); if (!hold || (hold.status !== "ACTIVE" && hold.status !== "CONFIRMED") || (hold.status === "ACTIVE" && hold.expiresAt <= new Date())) throw Object.assign(new Error("Reservation expired."), { status: 410 }); return NextResponse.json({ hold, payment: hold.payments[0] ?? null }); } catch (e) { return errorResponse(e); }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser(), { id } = await params;
    const idemKey = z.string().uuid().parse(req.headers.get("idempotency-key"));
    const result = await db.$transaction(async tx => {
      const prior = await tx.idempotencyRecord.findUnique({ where: { key: idemKey } });
      if (prior) { if (prior.userId !== user.id || prior.operation !== "confirm-hold") throw Object.assign(new Error("Idempotency key already used."), { status: 409 }); return prior.response; }
      const initial = await tx.hold.findFirst({ where: { id, userId: user.id }, select: { eventId: true } });
      if (!initial) throw Object.assign(new Error("Reservation not found."), { status: 404 });
      await tx.$queryRaw`SELECT "eventId" FROM "EventInventory" WHERE "eventId" = ${initial.eventId} FOR UPDATE`;
      const retried = await tx.idempotencyRecord.findUnique({ where: { key: idemKey } });
      if (retried) { if (retried.userId !== user.id || retried.operation !== "confirm-hold") throw Object.assign(new Error("Idempotency key already used."), { status: 409 }); return retried.response; }
      const hold = await tx.hold.findFirst({ where: { id, userId: user.id }, include: { event: { select: { pricePaise: true, title: true } } } });
      if (!hold) throw Object.assign(new Error("This reservation has expired."), { status: 410 });
      if (hold.status !== "ACTIVE") return { _error: "This reservation has expired." };
      if (hold.expiresAt <= new Date()) { await tx.hold.update({ where: { id }, data: { status: "EXPIRED" } }); await tx.eventInventory.update({ where: { eventId: hold.eventId }, data: { reserved: { decrement: hold.quantity } } }); return { _error: "This reservation has expired." }; }
      if (hold.event.pricePaise > 0) throw Object.assign(new Error("Payment is required. Create a checkout order to complete this reservation."), { status: 402 });
      const booking = await tx.booking.create({ data: { holdId: hold.id, userId: user.id, eventId: hold.eventId, quantity: hold.quantity, unitPricePaise: 0, totalPaise: 0 } });
      await tx.hold.update({ where: { id }, data: { status: "CONFIRMED" } });
      await tx.eventInventory.update({ where: { eventId: hold.eventId }, data: { reserved: { decrement: hold.quantity }, sold: { increment: hold.quantity } } });
      const payload = { booking };
      await tx.idempotencyRecord.create({ data: { key: idemKey, userId: user.id, operation: "confirm-hold", response: payload } });
      return payload;
    }, { isolationLevel: "ReadCommitted", timeout: 10000 });
    if (result && typeof result === "object" && !Array.isArray(result) && "_error" in result && typeof result._error === "string") throw Object.assign(new Error(result._error), { status: 410 });
    return NextResponse.json(result);
  } catch (e) { return errorResponse(e); }
}
