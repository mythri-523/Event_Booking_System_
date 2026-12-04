import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { errorResponse } from "@/lib/http";
import { lockAndExpire } from "@/lib/inventory";
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await currentUser();
    if (!user || !["ORGANIZER", "ADMIN"].includes(user.role)) throw Object.assign(new Error("Organizer access required."), { status: user ? 403 : 401 });
    const { id } = await params, { action } = z.object({ action: z.enum(["approve", "reject"]) }).parse(await req.json());
    const result = await db.$transaction(async tx => {
      const initial = await tx.payment.findUnique({ where: { id }, select: { hold: { select: { eventId: true } } } });
      if (!initial) throw Object.assign(new Error("Payment not found."), { status: 404 });
      await lockAndExpire(tx, initial.hold.eventId);
      const payment = await tx.payment.findUnique({ where: { id }, include: { hold: { include: { event: true } } } });
      if (!payment) throw Object.assign(new Error("Payment not found."), { status: 404 });
      if (user.role !== "ADMIN" && payment.hold.event.organizerId !== user.id) throw Object.assign(new Error("You cannot review payments for this event."), { status: 403 });
      if (payment.status !== "PENDING") throw Object.assign(new Error("This payment is no longer awaiting review."), { status: 409 });
      const hold = payment.hold;
      if (action === "approve") {
        if (hold.status !== "ACTIVE" || hold.expiresAt <= new Date()) { await tx.payment.update({ where: { id }, data: { status: "REVIEW" } }); return { review: true }; }
        const booking = await tx.booking.create({ data: { holdId: hold.id, userId: hold.userId, eventId: hold.eventId, quantity: hold.quantity, unitPricePaise: hold.event.pricePaise, totalPaise: payment.amountPaise } });
        await tx.payment.update({ where: { id }, data: { status: "CAPTURED", bookingId: booking.id } });
        await tx.hold.update({ where: { id: hold.id }, data: { status: "CONFIRMED" } });
        await tx.eventInventory.update({ where: { eventId: hold.eventId }, data: { reserved: { decrement: hold.quantity }, sold: { increment: hold.quantity } } });
        return { bookingId: booking.id };
      }
      await tx.payment.update({ where: { id }, data: { status: "FAILED" } });
      if (hold.status === "ACTIVE" && hold.expiresAt > new Date()) {
        await tx.hold.update({ where: { id: hold.id }, data: { status: "CANCELLED" } });
        await tx.eventInventory.update({ where: { eventId: hold.eventId }, data: { reserved: { decrement: hold.quantity } } });
      }
      return { rejected: true };
    }, { isolationLevel: "ReadCommitted", timeout: 10000 });
    if ("review" in result) return NextResponse.json({ error: "The hold expired; payment needs manual refund/review and no seat was booked." }, { status: 409 });
    return NextResponse.json(result);
  } catch (e) { return errorResponse(e); }
}
