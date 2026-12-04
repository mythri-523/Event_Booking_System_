import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { setSession } from "@/lib/auth";
import { errorResponse } from "@/lib/http";

const schema = z.object({ name: z.string().trim().min(2).max(80), email: z.string().email().max(254), password: z.string().min(10).max(128) });
export async function POST(req: Request) {
  try {
    const data = schema.parse(await req.json());
    const email = data.email.trim().toLowerCase();
    const user = await db.user.create({ data: { name: data.name, email, passwordHash: await bcrypt.hash(data.password, 12) }, select: { id: true, name: true, email: true, role: true } });
    await setSession(user.id);
    return NextResponse.json({ user }, { status: 201 });
  } catch (e) { if ((e as {code?:string}).code === "P2002") return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 }); return errorResponse(e); }
}
