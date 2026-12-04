import type { Prisma } from "@prisma/client";

/** Caller must use READ COMMITTED so reads after acquiring the row lock see the latest committed inventory. */
export async function lockAndExpire(tx: Prisma.TransactionClient, eventId: string, now = new Date()) {
  await tx.$queryRaw`SELECT "eventId" FROM "EventInventory" WHERE "eventId" = ${eventId} FOR UPDATE`;
  const expired = await tx.hold.findMany({ where: { eventId, status: "ACTIVE", expiresAt: { lte: now } }, select: { id: true, quantity: true } });
  if (!expired.length) return;
  await tx.payment.updateMany({ where: { holdId: { in: expired.map(h => h.id) }, status: "PENDING" }, data: { status: "REVIEW" } });
  const result = await tx.hold.updateMany({ where: { id: { in: expired.map(h => h.id) }, status: "ACTIVE" }, data: { status: "EXPIRED" } });
  if (result.count) await tx.eventInventory.update({ where: { eventId }, data: { reserved: { decrement: expired.reduce((n, h) => n + h.quantity, 0) } } });
}
