import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await currentUser(); if (!admin || admin.role !== "ADMIN") throw Object.assign(new Error("Admin access required."), { status: admin ? 403 : 401 });
    const { id } = await params, { role } = z.object({ role: z.enum(["USER", "ORGANIZER", "ADMIN"]) }).parse(await req.json());
    if (id === admin.id) throw Object.assign(new Error("You cannot change your own role."), { status: 409 });
    const user = await db.user.update({ where: { id }, data: { role }, select: { id: true, name: true, email: true, role: true } });
    return NextResponse.json({ user });
  } catch (e) { if ((e as {code?:string}).code === "P2025") return NextResponse.json({ error: "User not found." }, { status: 404 }); return errorResponse(e); }
}
