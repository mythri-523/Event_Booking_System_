import { PrismaClient } from "@prisma/client";
import { SignJWT } from "jose";
import bcrypt from "bcryptjs";
import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

const db = new PrismaClient();
const base = process.env.TEST_BASE_URL ?? "http://localhost:3000";
const secret = process.env.AUTH_SECRET;
if (!secret || secret.length < 32) throw new Error("Set AUTH_SECRET in the environment.");
async function main() {
  const stamp = crypto.randomUUID(), email = `concurrency-${stamp}@test.local`;
  const user = await db.user.create({ data: { name: "Concurrency Test", email, passwordHash: await bcrypt.hash(crypto.randomUUID(), 10) } });
  const event = await db.event.create({ data: { organizerId: user.id, title: "Concurrency test", slug: `concurrency-${stamp}`, description: "Temporary event for PostgreSQL inventory concurrency testing.", category: "Test", venue: "Test venue", city: "Test city", startsAt: new Date(Date.now() + 86_400_000), pricePaise: 0, status: "PUBLISHED", inventory: { create: { capacity: 10 } } } });
  const token = await new SignJWT({ sub: user.id }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("5m").sign(new TextEncoder().encode(secret));
  try {
    const responses = await Promise.all(Array.from({ length: 100 }, () => fetch(`${base}/api/holds`, { method: "POST", headers: { "Content-Type": "application/json", Cookie: `afterglow_session=${token}` }, body: JSON.stringify({ eventId: event.id, quantity: 1 }) })));
    const results = await Promise.all(responses.map(async r => ({ status: r.status, body: await r.json() })));
    const accepted = results.filter(r => r.status === 201);
    const inventory = await db.eventInventory.findUniqueOrThrow({ where: { eventId: event.id } });
    const active = await db.hold.aggregate({ where: { eventId: event.id, status: "ACTIVE" }, _sum: { quantity: true } });
    const available = inventory.capacity - inventory.reserved - inventory.sold;
    if (accepted.length !== 10 || inventory.reserved !== 10 || inventory.sold !== 0 || available !== 0 || active._sum.quantity !== 10) throw new Error(JSON.stringify({ accepted: accepted.length, inventory, active, available, statuses: results.reduce((a, r) => ({ ...a, [r.status]: (a[r.status] ?? 0) + 1 }), {} as Record<number, number>) }));
    console.log("PASS: 100 simultaneous reservations against PostgreSQL yielded exactly 10 active seats, no oversell, and zero remaining inventory.");
  } finally {
    await db.event.delete({ where: { id: event.id } }); await db.user.delete({ where: { id: user.id } });
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => db.$disconnect());
