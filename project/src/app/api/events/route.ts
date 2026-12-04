import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { lockAndExpire } from "@/lib/inventory";
import { availableSeats } from "@/lib/inventory-math";

export async function GET(req: Request) {
  try {
    const u = new URL(req.url), q = u.searchParams.get("q")?.trim(), category = u.searchParams.get("category"), city = u.searchParams.get("city");
    const events = await db.event.findMany({ where: { status: "PUBLISHED", startsAt: { gte: new Date() }, ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }, { venue: { contains: q, mode: "insensitive" } }] } : {}), ...(category ? { category: { equals: category, mode: "insensitive" } } : {}), ...(city ? { city: { contains: city, mode: "insensitive" } } : {}) }, include: { inventory: true }, orderBy: { startsAt: "asc" } });
    await Promise.all(events.filter(e => e.inventory).map(e => db.$transaction(async tx => { await lockAndExpire(tx, e.id); }, { isolationLevel: "ReadCommitted" })));
    const fresh = await db.event.findMany({ where: { id: { in: events.map(e => e.id) } }, include: { inventory: true } });
    return NextResponse.json({ events: fresh.map(e => ({ ...e, available: e.inventory ? availableSeats(e.inventory.capacity, e.inventory.reserved, e.inventory.sold) : 0 })) });
  } catch (e) { return errorResponse(e); }
}

const createSchema = z.object({ title: z.string().min(4).max(120), description: z.string().min(20).max(10000), category: z.string().min(2).max(60), venue: z.string().min(3).max(200), city: z.string().min(2).max(100), startsAt: z.string().datetime(), posterUrl: z.string().url().optional().or(z.literal("")), pricePaise: z.number().int().min(0).max(100000000), capacity: z.number().int().min(1).max(100000) });
export async function POST(req: Request) {
  try {
    const user = await currentUser(); if (!user || !["ORGANIZER", "ADMIN"].includes(user.role)) throw Object.assign(new Error("Organizer access required."), { status: user ? 403 : 401 });
    const data = createSchema.parse(await req.json());
    const slug = `${data.title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g,"-").replace(/(^-|-$)/g,"").slice(0,80)}-${crypto.randomUUID().slice(0,8)}`;
    const { capacity, ...eventData } = data;
    const event = await db.event.create({ data: { ...eventData, posterUrl: data.posterUrl || null, startsAt: new Date(data.startsAt), organizerId: user.id, slug, status: "PUBLISHED", inventory: { create: { capacity } } }, include: { inventory: true } });
    return NextResponse.json({ event }, { status: 201 });
  } catch (e) { return errorResponse(e); }
}
