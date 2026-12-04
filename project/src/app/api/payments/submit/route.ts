import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { lockAndExpire } from "@/lib/inventory";
const schema = z.object({ holdId: z.string().min(1), manualReference: z.string().trim().min(6).max(100).regex(/^[A-Za-z0-9-]+$/) });
export async function POST(req: Request) {
  try {
    const user = await requireUser(), input = schema.parse(await req.json());
    const initial = await db.hold.findFirst({ where: { id: input.holdId, userId: user.id }, select: { eventId: true } });
    if (!initial) throw Object.assign(new Error("Reservation not found."), { status: 404 });
    const payment = await db.$transaction(async tx => {
      await lockAndExpire(tx, initial.eventId);
      const hold = await tx.hold.findFirst({ where: { id: input.holdId, userId: user.id }, include: { event: { select: { pricePaise: true } }, payments: { where: { status: { in: ["PENDING", "CAPTURED"] } }, take: 1 } } });
      if (!hold || hold.status !== "ACTIVE" || hold.expiresAt <= new Date()) throw Object.assign(new Error("Reservation expired. Please reserve tickets again."), { status: 410 });
      if (hold.event.pricePaise <= 0) throw Object.assign(new Error("This event does not require payment."), { status: 400 });
      if (hold.payments.length) throw Object.assign(new Error("Payment has already been submitted for this reservation."), { status: 409 });
      const amountPaise = hold.event.pricePaise * hold.quantity;
      if (!Number.isSafeInteger(amountPaise)) throw Object.assign(new Error("Invalid checkout amount."), { status: 400 });
      const created = await tx.payment.create({ data: { holdId: hold.id, amountPaise, manualReference: input.manualReference, status: "PENDING" } });
      await tx.hold.update({ where: { id: hold.id }, data: { expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) } });
      return created;
    }, { isolationLevel: "ReadCommitted", timeout: 10000 });
    return NextResponse.json({ payment: { id: payment.id, status: payment.status, manualReference: payment.manualReference } }, { status: 201 });
  } catch (e) {
    if ((e as {code?:string}).code === "P2002") return NextResponse.json({ error: "This UPI transaction reference has already been submitted." }, { status: 409 });
    return errorResponse(e);
  }
}
