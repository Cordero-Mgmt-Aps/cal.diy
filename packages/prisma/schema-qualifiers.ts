import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

// Plain `node` runs this file through type stripping, so keep to erasable TypeScript syntax.

export const TARGET_SCHEMA = "calcom";

export type Finding = { line: number; rule: string; message: string };
export type PathFinding = Finding & { path: string };
export type AllowlistEntry = { path: string; rule: string; reason: string };

const SCHEMA_NAME_PATTERN = /^[a-z_][a-z0-9_]*$/;
const QUOTED_PUBLIC_QUALIFIER = /"public"\./g;
// The lookbehind keeps `foo.public.bar` (a column or alias path) from being rewritten.
const UNQUOTED_PUBLIC_QUALIFIER = /(?<![.\w$])public\.(?=["A-Za-z_])/gi;

function assertValidSchemaName(target: string): void {
  if (!SCHEMA_NAME_PATTERN.test(target)) {
    throw new Error(`Invalid target schema "${target}": it must match ${SCHEMA_NAME_PATTERN}`);
  }
}

export function qualifyMigrationSql(sql: string, target: string = TARGET_SCHEMA): string {
  assertValidSchemaName(target);
  return sql
    .replace(QUOTED_PUBLIC_QUALIFIER, `"${target}".`)
    .replace(UNQUOTED_PUBLIC_QUALIFIER, `${target}.`);
}

function lineOf(source: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index; i++) {
    if (source.charCodeAt(i) === 10) line++;
  }
  return line;
}

function collect(
  source: string,
  pattern: RegExp,
  rule: string,
  message: string,
  skip?: (matchText: string, index: number) => boolean
): Finding[] {
  const findings: Finding[] = [];
  const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
  const regex = new RegExp(pattern.source, flags);
  for (const match of source.matchAll(regex)) {
    const index = match.index ?? 0;
    if (skip?.(match[0], index)) continue;
    findings.push({ line: lineOf(source, index), rule, message });
  }
  return findings;
}

export function findJudgmentCases(sql: string): Finding[] {
  const findings: Finding[] = [
    ...collect(
      sql,
      /search_path[^;\n]*\bpublic\b/i,
      "search-path-public",
      "search_path mentions public; decide manually which schema it should name"
    ),
    ...collect(
      sql,
      /\bEXECUTE\b[^\n]*\bpublic\b/i,
      "dynamic-sql-public",
      "EXECUTE with dynamic SQL mentions public; the rewrite cannot reach inside string literals"
    ),
    ...collect(
      sql,
      /\bformat\s*\([^\n]*\bpublic\b/i,
      "dynamic-sql-public",
      "format() building SQL mentions public; the rewrite cannot reach inside string literals"
    ),
    ...collect(
      sql,
      /\bCREATE\s+EXTENSION\b[^;]*/i,
      "extension-without-schema",
      "CREATE EXTENSION must use SCHEMA extensions so it is not installed into the app schema",
      (text) => /\bSCHEMA\s+"?extensions"?/i.test(text)
    ),
    ...collect(
      sql,
      /\bCREATE\s+SCHEMA\b/i,
      "create-schema",
      "CREATE SCHEMA in a migration needs a manual review against the private schema setup"
    ),
  ];
  return findings.sort((a, b) => a.line - b.line || a.rule.localeCompare(b.rule));
}

export function findRuntimeQualifiers(source: string): Finding[] {
  const message = "Hardcoded public schema qualifier in raw SQL; leave the table name unqualified";
  const findings = [
    // `\\?` also catches quotes escaped inside regular string literals.
    ...collect(source, /\\?"public\\?"\s*\./, "runtime-public-qualifier", message),
    ...collect(source, /\bpublic\s*\.\s*\\?"/, "runtime-public-qualifier", message),
  ];
  const seen = new Set<string>();
  return findings
    .filter((finding) => {
      const key = `${finding.line}:${finding.rule}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.line - b.line);
}

function toPosix(path: string): string {
  return path.split(sep).join("/");
}

export function listMigrationFiles(repoRoot: string): string[] {
  const migrationsDir = join(repoRoot, "packages", "prisma", "migrations");
  return readdirSync(migrationsDir)
    .filter((name) => statSync(join(migrationsDir, name)).isDirectory())
    .map((name) => join(migrationsDir, name, "migration.sql"))
    .filter((file) => {
      try {
        return statSync(file).isFile();
      } catch {
        return false;
      }
    })
    .map((file) => toPosix(relative(repoRoot, file)))
    .sort();
}

const RUNTIME_ROOTS = ["apps/web", "packages"];
const RUNTIME_EXTENSIONS = [".ts", ".tsx", ".js", ".mjs", ".cjs", ".sql"];
const SKIPPED_DIR_NAMES = new Set(["node_modules", ".next", "dist", "__mocks__"]);
const SKIPPED_DIR_PATHS = new Set([
  "packages/prisma/migrations",
  "packages/prisma/generated",
  "packages/prisma/zod",
]);
const TEST_FILE_PATTERN = /\.(test|spec|integration-test|e2e)\.[^.]+$/;

export function listRuntimeFiles(repoRoot: string): string[] {
  const files: string[] = [];

  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const fullPath = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (SKIPPED_DIR_NAMES.has(entry.name)) continue;
        if (SKIPPED_DIR_PATHS.has(toPosix(relative(repoRoot, fullPath)))) continue;
        walk(fullPath);
        continue;
      }
      if (!entry.isFile()) continue;
      if (!RUNTIME_EXTENSIONS.some((extension) => entry.name.endsWith(extension))) continue;
      if (TEST_FILE_PATTERN.test(entry.name)) continue;
      files.push(toPosix(relative(repoRoot, fullPath)));
    }
  };

  for (const root of RUNTIME_ROOTS) {
    const rootDir = join(repoRoot, root);
    try {
      if (!statSync(rootDir).isDirectory()) continue;
    } catch {
      continue;
    }
    walk(rootDir);
  }
  return files.sort();
}

export function readAllowlist(file: string): AllowlistEntry[] {
  return JSON.parse(readFileSync(file, "utf8")) as AllowlistEntry[];
}

export function applyAllowlist(findings: PathFinding[], allowlist: AllowlistEntry[]): PathFinding[] {
  for (const entry of allowlist) {
    if (typeof entry.reason !== "string" || entry.reason.trim() === "") {
      throw new Error(`Allowlist entry for ${entry.path} (${entry.rule}) needs a reason`);
    }
  }
  return findings.filter(
    (finding) => !allowlist.some((entry) => entry.path === finding.path && entry.rule === finding.rule)
  );
}
