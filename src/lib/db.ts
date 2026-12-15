import { PrismaClient } from "@/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });

export const prisma = globalForPrisma.prisma ?? new PrismaClient({ adapter });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

/** The client inside an interactive transaction. Has every model, but no $transaction. */
export type Db = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/**
 * Runs `work` in a transaction holding a per-employee lock, so two requests that change
 * the same person's balances (a double-clicked Approve, two tabs submitting at once,
 * a cron run overlapping an approval) take turns instead of both passing a check.
 * Do every read and write through the `tx` given, never the global client, or the
 * check runs outside the lock and a second pooled connection can deadlock it.
 */
export async function withEmployeeLock<T>(employeeId: string, work: (tx: Db) => Promise<T>): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`employee:${employeeId}`}))`;
      return work(tx);
    },
    { maxWait: 10_000, timeout: 20_000 }
  );
}
