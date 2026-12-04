import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
export async function GET() {
  try {
    const user = await currentUser(); if (!user || user.role !== "ADMIN") throw Object.assign(new Error("Admin access required."), { status: user ? 403 : 401 });
    const [users, events, bookings, payments, revenue] = await Promise.all([db.user.count(), db.event.count(), db.booking.count(), db.payment.count(), db.booking.aggregate({ where: { status: "CONFIRMED" }, _sum: { totalPaise: true } })]);
    const recentUsers = await db.user.findMany({ take: 10, orderBy: { createdAt: "desc" }, select: { id: true, name: true, email: true, role: true, createdAt: true } });
    const recentEvents = await db.event.findMany({ take: 10, orderBy: { createdAt: "desc" }, select: { id: true, title: true, status: true, city: true, startsAt: true } });
    const recentPayments = await db.payment.findMany({ take: 10, orderBy: { createdAt: "desc" }, select: { id: true, amountPaise: true, status: true, createdAt: true } });
    return NextResponse.json({ stats: { users, events, bookings, payments, revenuePaise: revenue._sum.totalPaise ?? 0 }, recentUsers, recentEvents, recentPayments });
  } catch (e) { return errorResponse(e); }
}
