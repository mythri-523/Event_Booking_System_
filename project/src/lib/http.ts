import { NextResponse } from "next/server";
import { ZodError } from "zod";
export function errorResponse(error: unknown) {
  const e = error as Error & { status?: number };
  if (error instanceof ZodError) return NextResponse.json({ error: "Check the submitted information and try again.", details: error.issues.map(i => ({ field: i.path.join("."), message: i.message })) }, { status: 400 });
  if (e.status === 503) return NextResponse.json({ error: e.message }, { status: 503 });
  const status = e.status ?? 500;
  if (status >= 500) console.error("Request failed", error);
  return NextResponse.json({ error: status >= 500 ? "Something went wrong. Please try again." : e.message }, { status });
}
export function badRequest(message: string): never { throw Object.assign(new Error(message), { status: 400 }); }
