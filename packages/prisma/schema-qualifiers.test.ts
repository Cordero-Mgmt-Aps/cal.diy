import { describe, expect, it } from "vitest";
import {
  applyAllowlist,
  findJudgmentCases,
  findRuntimeQualifiers,
  qualifyMigrationSql,
  TARGET_SCHEMA,
} from "./schema-qualifiers";

describe("qualifyMigrationSql", () => {
  it("uses calcom as the default target", () => {
    expect(TARGET_SCHEMA).toBe("calcom");
  });

  it("qualifies quoted public references", () => {
    expect(qualifyMigrationSql('ALTER TABLE "public"."AccessCode" ADD COLUMN "a" TEXT;')).toBe(
      'ALTER TABLE "calcom"."AccessCode" ADD COLUMN "a" TEXT;'
    );
  });

  it("qualifies unquoted public references", () => {
    expect(qualifyMigrationSql("SELECT * FROM public.users;")).toBe("SELECT * FROM calcom.users;");
  });

  it("qualifies uppercase PUBLIC references", () => {
    expect(qualifyMigrationSql('SELECT 1 FROM PUBLIC."User";')).toBe('SELECT 1 FROM calcom."User";');
  });

  it("qualifies the schema inside SQL comments", () => {
    expect(qualifyMigrationSql("-- View: public.BookingsTimeStatus")).toBe(
      "-- View: calcom.BookingsTimeStatus"
    );
  });

  it("qualifies foreign key references", () => {
    expect(qualifyMigrationSql('REFERENCES "public"."users"("id") ON DELETE CASCADE')).toBe(
      'REFERENCES "calcom"."users"("id") ON DELETE CASCADE'
    );
  });

  it("does not touch public string literals", () => {
    const sql = `CREATE TYPE "public"."OAuthClientType" AS ENUM ('confidential', 'public');`;
    expect(qualifyMigrationSql(sql)).toBe(
      `CREATE TYPE "calcom"."OAuthClientType" AS ENUM ('confidential', 'public');`
    );
  });

  it("does not touch dotted paths that merely end in public", () => {
    const sql = "SELECT foo.public.bar FROM x;";
    expect(qualifyMigrationSql(sql)).toBe(sql);
  });

  it("uses the given target schema", () => {
    expect(qualifyMigrationSql('FROM "public"."A" JOIN public.b ON true', "calcom_test")).toBe(
      'FROM "calcom_test"."A" JOIN calcom_test.b ON true'
    );
  });

  it.each(["Calcom", "1abc", "cal-com", "", 'a"b', "a b"])("rejects invalid target %j", (target) => {
    expect(() => qualifyMigrationSql("SELECT 1", target)).toThrow(Error);
  });

  it("is idempotent", () => {
    const sql = 'CREATE TABLE "public"."A" (id int REFERENCES public.b(id));\n';
    const once = qualifyMigrationSql(sql);
    expect(qualifyMigrationSql(once)).toBe(once);
  });

  it("returns the identical string when nothing matches", () => {
    const sql = 'CREATE TABLE "A" (id int);\r\n-- nothing here\r\n';
    expect(qualifyMigrationSql(sql)).toBe(sql);
  });

  it("preserves line endings", () => {
    expect(qualifyMigrationSql('A "public"."x"\r\nB public.y\n')).toBe('A "calcom"."x"\r\nB calcom.y\n');
  });
});

describe("findJudgmentCases", () => {
  it("reports search_path mentioning public", () => {
    const findings = findJudgmentCases("SELECT 1;\nSET search_path = public, extensions;");
    expect(findings).toEqual([expect.objectContaining({ line: 2, rule: "search-path-public" })]);
  });

  it("reports EXECUTE dynamic SQL mentioning public", () => {
    const findings = findJudgmentCases("BEGIN\n  EXECUTE 'DROP TABLE public.\"A\"';\nEND");
    expect(findings).toEqual([expect.objectContaining({ line: 2, rule: "dynamic-sql-public" })]);
  });

  it("reports format() dynamic SQL mentioning public", () => {
    const findings = findJudgmentCases("v := format('SELECT * FROM public.%I', t);");
    expect(findings).toEqual([expect.objectContaining({ line: 1, rule: "dynamic-sql-public" })]);
  });

  it("reports CREATE EXTENSION without SCHEMA extensions", () => {
    const findings = findJudgmentCases('CREATE EXTENSION IF NOT EXISTS "pg_trgm";');
    expect(findings).toEqual([expect.objectContaining({ line: 1, rule: "extension-without-schema" })]);
  });

  it("accepts CREATE EXTENSION with SCHEMA extensions", () => {
    expect(findJudgmentCases('CREATE EXTENSION IF NOT EXISTS "pg_trgm" WITH SCHEMA extensions;')).toEqual([]);
  });

  it("does not let a later statement satisfy an earlier CREATE EXTENSION", () => {
    const sql = 'CREATE EXTENSION "a";\nCREATE EXTENSION "b" SCHEMA extensions;';
    expect(findJudgmentCases(sql)).toEqual([
      expect.objectContaining({ line: 1, rule: "extension-without-schema" }),
    ]);
  });

  it("reports CREATE SCHEMA", () => {
    const findings = findJudgmentCases("CREATE SCHEMA IF NOT EXISTS foo;");
    expect(findings).toEqual([expect.objectContaining({ line: 1, rule: "create-schema" })]);
  });

  it("reports nothing for plain migrations", () => {
    expect(findJudgmentCases('ALTER TABLE "A" ADD COLUMN "b" TEXT;')).toEqual([]);
  });
});

describe("findRuntimeQualifiers", () => {
  it("finds quoted public qualifiers", () => {
    const source = 'const q = Prisma.sql`SELECT "public"."EventType"."id" FROM "public"."EventType"`;';
    expect(findRuntimeQualifiers(source)).toEqual([expect.objectContaining({ line: 1 })]);
  });

  it("finds public followed by a quoted identifier and reports the line", () => {
    const source = 'const a = 1;\nconst q = `SELECT * FROM public."User"`;';
    expect(findRuntimeQualifiers(source)).toEqual([expect.objectContaining({ line: 2 })]);
  });

  it("finds escaped quotes inside regular strings", () => {
    expect(findRuntimeQualifiers('const q = "SELECT * FROM \\"public\\".\\"User\\"";')).toHaveLength(1);
  });

  it("ignores domain strings that contain public.", () => {
    expect(findRuntimeQualifiers('export const domains = ["public.usa.com", "public.example.org"];')).toEqual(
      []
    );
  });

  it("ignores plain mentions of the word public", () => {
    expect(findRuntimeQualifiers("export const isPublic = true; // public. visibility")).toEqual([]);
  });
});

describe("applyAllowlist", () => {
  const finding = { path: "a.ts", line: 3, rule: "runtime-public-qualifier", message: "m" };

  it("removes findings matching an entry", () => {
    const entry = { path: "a.ts", rule: "runtime-public-qualifier", reason: "legacy view" };
    expect(applyAllowlist([finding, { ...finding, path: "b.ts" }], [entry])).toEqual([
      { ...finding, path: "b.ts" },
    ]);
  });

  it("keeps findings when the rule differs", () => {
    const entry = { path: "a.ts", rule: "other", reason: "x" };
    expect(applyAllowlist([finding], [entry])).toEqual([finding]);
  });

  it("throws when an entry has no reason", () => {
    const entry = { path: "a.ts", rule: "runtime-public-qualifier" } as unknown as {
      path: string;
      rule: string;
      reason: string;
    };
    expect(() => applyAllowlist([finding], [entry])).toThrow(/reason/);
  });

  it("throws when the reason is blank", () => {
    expect(() => applyAllowlist([finding], [{ path: "a.ts", rule: "r", reason: "  " }])).toThrow(/reason/);
  });
});
