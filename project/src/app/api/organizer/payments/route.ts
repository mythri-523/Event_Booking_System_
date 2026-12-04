import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { errorResponse } from "@/lib/http";
export async function GET() {
  try {
    const user = await currentUser();
    if (!user || !["ORGANIZER", "ADMIN"].includes(user.role)) throw Object.assign(new Error("Organizer access required."), { status: user ? 403 : 401 });
    const payments = await db.payment.findMany({ where: { status: "PENDING", hold: { event: user.role === "ADMIN" ? {} : { organizerId: user.id } } }, include: { hold: { include: { event: { select: { id: true, title: true, organizerId: true } }, user: { select: { name: true, email: true } } } } }, orderBy: { createdAt: "asc" } });
    return NextResponse.json({ payments: payments.map(p => ({ id: p.id, reference: p.manualReference, amountPaise: p.amountPaise, createdAt: p.createdAt, quantity: p.hold.quantity, attendee: p.hold.user, event: p.hold.event })) });
  } catch (e) { return errorResponse(e); }
}
