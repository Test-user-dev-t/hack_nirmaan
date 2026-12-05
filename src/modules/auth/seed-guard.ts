/** Refuse to run the demo seed script against a production database. */
export function assertSeedAllowed(
  nodeEnv: string | undefined = process.env.NODE_ENV
): void {
  if (nodeEnv === "production") {
    throw new Error(
      "Refusing to run prisma/seed.ts when NODE_ENV is production."
    );
  }
}
