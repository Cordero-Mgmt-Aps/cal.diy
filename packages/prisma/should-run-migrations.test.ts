import { describe, expect, it } from "vitest";
import { getMigrationDecision } from "./should-run-migrations";

const PROD_REF = "abcdprodref";
const base = {
  DATABASE_URL: "postgresql://u:p@pooler.example.com:6543/postgres?schema=calcom",
  DATABASE_DIRECT_URL: "postgresql://u:p@db.example.com:5432/postgres?schema=calcom",
};

describe("getMigrationDecision", () => {
  it("skips when SKIP_DB_MIGRATIONS is 1", () => {
    expect(getMigrationDecision({ ...base, SKIP_DB_MIGRATIONS: "1", VERCEL_ENV: "production" }).action).toBe(
      "skip"
    );
  });

  it("skips when DATABASE_URL is missing", () => {
    expect(getMigrationDecision({ DATABASE_DIRECT_URL: base.DATABASE_DIRECT_URL }).action).toBe("skip");
  });

  it("skips when DATABASE_DIRECT_URL is missing", () => {
    expect(getMigrationDecision({ DATABASE_URL: base.DATABASE_URL }).action).toBe("skip");
  });

  it("runs locally when VERCEL_ENV is unset", () => {
    expect(getMigrationDecision({ ...base }).action).toBe("run");
  });

  it("skips for development", () => {
    expect(getMigrationDecision({ ...base, VERCEL_ENV: "development" }).action).toBe("skip");
  });

  it("runs for production", () => {
    expect(getMigrationDecision({ ...base, VERCEL_ENV: "production" }).action).toBe("run");
  });

  it("fails for preview when PRODUCTION_DB_REF is unset", () => {
    expect(getMigrationDecision({ ...base, VERCEL_ENV: "preview" }).action).toBe("fail");
  });

  it("fails for preview when PRODUCTION_DB_REF is empty", () => {
    expect(getMigrationDecision({ ...base, VERCEL_ENV: "preview", PRODUCTION_DB_REF: "" }).action).toBe(
      "fail"
    );
  });

  it("fails for preview when DATABASE_DIRECT_URL contains the production ref", () => {
    const decision = getMigrationDecision({
      ...base,
      VERCEL_ENV: "preview",
      PRODUCTION_DB_REF: PROD_REF,
      DATABASE_DIRECT_URL: `postgresql://u:p@db.${PROD_REF}.supabase.co:5432/postgres`,
    });
    expect(decision.action).toBe("fail");
  });

  it("fails for preview when DATABASE_URL contains the production ref", () => {
    const decision = getMigrationDecision({
      ...base,
      VERCEL_ENV: "preview",
      PRODUCTION_DB_REF: PROD_REF,
      DATABASE_URL: `postgresql://postgres.${PROD_REF}:p@pooler.supabase.com:6543/postgres`,
    });
    expect(decision.action).toBe("fail");
  });

  it("fails for preview when the production ref appears in a different case", () => {
    const decision = getMigrationDecision({
      ...base,
      VERCEL_ENV: "preview",
      PRODUCTION_DB_REF: PROD_REF,
      DATABASE_DIRECT_URL: `postgresql://u:p@db.${PROD_REF.toUpperCase()}.supabase.co:5432/postgres`,
    });
    expect(decision.action).toBe("fail");
  });

  it("detects the production ref when PRODUCTION_DB_REF has surrounding whitespace", () => {
    const decision = getMigrationDecision({
      ...base,
      VERCEL_ENV: "preview",
      PRODUCTION_DB_REF: `  ${PROD_REF}\n`,
      DATABASE_URL: `postgresql://postgres.${PROD_REF}:p@pooler.supabase.com:6543/postgres`,
    });
    expect(decision.action).toBe("fail");
  });

  it("runs for preview with a different database", () => {
    expect(getMigrationDecision({ ...base, VERCEL_ENV: "preview", PRODUCTION_DB_REF: PROD_REF }).action).toBe(
      "run"
    );
  });
});
