import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { errorResponse } from "@/lib/http";
import { lockAndExpire } from "@/lib/inventory";
import { availableSeats } from "@/lib/inventory-math";
import { currentUser } from "@/lib/auth";
import { z } from "zod";
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try { const { id } = await params; let event = await db.event.findFirst({ where: { OR: [{ id }, { slug: id }], status: "PUBLISHED" }, include: { inventory: true, organizer: { select: { name: true } } } }); if (!event) return NextResponse.json({ error: "Event not found." }, { status: 404 }); if (event.inventory) { await db.$transaction(tx => lockAndExpire(tx, event!.id), { isolationLevel: "ReadCommitted" }); event = await db.event.findUnique({ where: { id: event.id }, include: { inventory: true, organizer: { select: { name: true } } } }); } return NextResponse.json({ event: { ...event, available: event?.inventory ? availableSeats(event.inventory.capacity, event.inventory.reserved, event.inventory.sold) : 0 } }); } catch (e) { return errorResponse(e); }
}

const updateSchema = z.object({ title: z.string().min(4).max(120).optional(), description: z.string().min(20).max(10000).optional(), category: z.string().min(2).max(60).optional(), venue: z.string().min(3).max(200).optional(), city: z.string().min(2).max(100).optional(), startsAt: z.string().datetime().optional(), posterUrl: z.string().url().optional().or(z.literal("")), pricePaise: z.number().int().min(0).max(100000000).optional(), capacity: z.number().int().min(1).max(100000).optional() }).strict();
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await currentUser(); if (!user || !["ORGANIZER", "ADMIN"].includes(user.role)) throw Object.assign(new Error("Organizer access required."), { status: user ? 403 : 401 });
    const { id } = await params, input = updateSchema.parse(await req.json());
    const updated = await db.$transaction(async tx => {
      const event = await tx.event.findUnique({ where: { id } });
      if (!event || (user.role !== "ADMIN" && event.organizerId !== user.id)) throw Object.assign(new Error("Event not found."), { status: 404 });
      await lockAndExpire(tx, event.id);
      const inventory = await tx.eventInventory.findUniqueOrThrow({ where: { eventId: id } });
      if (input.capacity !== undefined && input.capacity < inventory.reserved + inventory.sold) throw Object.assign(new Error("Capacity cannot be lower than seats already reserved or sold."), { status: 409 });
      const { capacity, startsAt, posterUrl, ...fields } = input;
      if (capacity !== undefined) await tx.eventInventory.update({ where: { eventId: id }, data: { capacity } });
      return tx.event.update({ where: { id }, data: { ...fields, ...(startsAt ? { startsAt: new Date(startsAt) } : {}), ...(posterUrl !== undefined ? { posterUrl: posterUrl || null } : {}) }, include: { inventory: true } });
    }, { isolationLevel: "ReadCommitted" });
    return NextResponse.json({ event: updated });
  } catch (e) { return errorResponse(e); }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await currentUser(); if (!user || !["ORGANIZER", "ADMIN"].includes(user.role)) throw Object.assign(new Error("Organizer access required."), { status: user ? 403 : 401 });
    const { id } = await params;
    const result = await db.$transaction(async tx => {
      const event = await tx.event.findUnique({ where: { id } });
      if (!event || (user.role !== "ADMIN" && event.organizerId !== user.id)) throw Object.assign(new Error("Event not found."), { status: 404 });
      await lockAndExpire(tx, id);
      const inventory = await tx.eventInventory.findUniqueOrThrow({ where: { eventId: id } });
      const bookings = await tx.booking.count({ where: { eventId: id } });
      if (inventory.reserved || inventory.sold || bookings) throw Object.assign(new Error("Events with reservations or booking history cannot be deleted. Cancel the event instead."), { status: 409 });
      await tx.event.delete({ where: { id } });
      return { deleted: true };
    }, { isolationLevel: "ReadCommitted" });
    return NextResponse.json(result);
  } catch (e) { return errorResponse(e); }
}
