export type MigrationDecision = {
  action: "run" | "skip" | "fail";
  reason: string;
};

export function getMigrationDecision(env: NodeJS.ProcessEnv): MigrationDecision {
  if (env.SKIP_DB_MIGRATIONS === "1") {
    return { action: "skip", reason: "SKIP_DB_MIGRATIONS set" };
  }
  if (!env.DATABASE_URL) {
    return { action: "skip", reason: "No DATABASE_URL found" };
  }
  if (!env.DATABASE_DIRECT_URL) {
    return { action: "skip", reason: "No DATABASE_DIRECT_URL found" };
  }

  const vercelEnv = env.VERCEL_ENV;
  // Local and Docker builds have no VERCEL_ENV and migrate as upstream does
  if (!vercelEnv) {
    return { action: "run", reason: "VERCEL_ENV not set, running local migrations" };
  }
  if (vercelEnv !== "production" && vercelEnv !== "preview") {
    return { action: "skip", reason: `VERCEL_ENV is "${vercelEnv}"` };
  }
  if (vercelEnv === "production") {
    return { action: "run", reason: "Production build" };
  }

  // Fail closed: a preview build must never migrate the production database
  const productionRef = env.PRODUCTION_DB_REF?.trim().toLowerCase();
  if (!productionRef) {
    return {
      action: "fail",
      reason:
        "PRODUCTION_DB_REF is not set; refusing to migrate from a preview build because the target database cannot be verified as non-production",
    };
  }
  if (
    env.DATABASE_DIRECT_URL.toLowerCase().includes(productionRef) ||
    env.DATABASE_URL.toLowerCase().includes(productionRef)
  ) {
    return {
      action: "fail",
      reason:
        "Preview build points at the production database (connection string contains PRODUCTION_DB_REF); refusing to run migrations",
    };
  }
  return { action: "run", reason: "Preview build with a non-production database" };
}
