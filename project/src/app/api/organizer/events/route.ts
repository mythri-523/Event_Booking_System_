import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { lockAndExpire } from "@/lib/inventory";
export async function GET() {
  try {
    const user = await currentUser(); if (!user || !["ORGANIZER", "ADMIN"].includes(user.role)) throw Object.assign(new Error("Organizer access required."), { status: user ? 403 : 401 });
    const where = user.role === "ADMIN" ? {} : { organizerId: user.id };
    const initial = await db.event.findMany({ where, select: { id: true, inventory: { select: { eventId: true } } } });
    await Promise.all(initial.filter(e => e.inventory).map(e => db.$transaction(tx => lockAndExpire(tx, e.id), { isolationLevel: "ReadCommitted" })));
    const events = await db.event.findMany({ where, include: { inventory: true, _count: { select: { bookings: true } }, bookings: { where: { status: "CONFIRMED" }, select: { totalPaise: true } } }, orderBy: { startsAt: "desc" } });
    return NextResponse.json({ events: events.map(e => ({ id: e.id, title: e.title, slug: e.slug, status: e.status, venue: e.venue, city: e.city, startsAt: e.startsAt, pricePaise: e.pricePaise, capacity: e.inventory?.capacity ?? 0, available: e.inventory ? e.inventory.capacity - e.inventory.reserved - e.inventory.sold : 0, confirmedBookings: e._count.bookings, revenuePaise: e.bookings.reduce((sum, b) => sum + b.totalPaise, 0) })) });
  } catch (e) { return errorResponse(e); }
}
