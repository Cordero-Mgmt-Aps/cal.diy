#!/usr/bin/env node
// Rewrites or checks the schema qualifiers in migrations and runtime SQL.
// Run with --write to qualify migrations, or --check to fail on anything left over.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

// Node prints MODULE_TYPELESS_PACKAGE_JSON when it loads the .ts file because this
// package has no "type" field; changing the field would affect every other script here.
const originalEmitWarning = process.emitWarning.bind(process);
process.emitWarning = (warning, ...args) => {
  const options = args[0];
  let code = args[1];
  if (typeof options === "object" && options !== null) code = options.code;
  if (code === "MODULE_TYPELESS_PACKAGE_JSON") return;
  originalEmitWarning(warning, ...args);
};

const {
  TARGET_SCHEMA,
  applyAllowlist,
  findJudgmentCases,
  findRuntimeQualifiers,
  listMigrationFiles,
  listRuntimeFiles,
  qualifyMigrationSql,
  readAllowlist,
} = await import("./schema-qualifiers.ts");

process.emitWarning = originalEmitWarning;

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const allowlistFile = join(repoRoot, "packages", "prisma", "schema-qualifiers.allowlist.json");
const isGithubActions = process.env.GITHUB_ACTIONS === "true";

const mode = process.argv[2];
if (process.argv.length !== 3 || (mode !== "--write" && mode !== "--check")) {
  console.error("Usage: schema-qualifiers-cli.mjs --write | --check");
  process.exit(2);
}

function report(path, line, rule, message) {
  console.log(`${path}:${line}: ${rule}: ${message}`);
  if (isGithubActions) {
    console.log(`::error file=${path},line=${line}::${message}`);
  }
}

function firstDifferingLine(before, after) {
  const beforeLines = before.split("\n");
  const afterLines = after.split("\n");
  const index = beforeLines.findIndex((line, i) => line !== afterLines[i]);
  if (index === -1) return 1;
  return index + 1;
}

function write() {
  const changed = [];
  for (const path of listMigrationFiles(repoRoot)) {
    const file = join(repoRoot, path);
    const before = readFileSync(file, "utf8");
    const after = qualifyMigrationSql(before, TARGET_SCHEMA);
    if (after === before) continue;
    writeFileSync(file, after);
    changed.push(path);
  }
  for (const path of changed) console.log(path);
  console.log(`Rewrote ${changed.length} migration file(s) to schema "${TARGET_SCHEMA}".`);
}

function check() {
  let failures = 0;

  const migrations = listMigrationFiles(repoRoot);
  for (const path of migrations) {
    const sql = readFileSync(join(repoRoot, path), "utf8");
    const qualified = qualifyMigrationSql(sql, TARGET_SCHEMA);
    if (qualified !== sql) {
      failures++;
      report(
        path,
        firstDifferingLine(sql, qualified),
        "unqualified-migration",
        `Migration is not qualified with "${TARGET_SCHEMA}"; run schema-qualifiers:rewrite`
      );
    }
    for (const finding of findJudgmentCases(sql)) {
      failures++;
      report(path, finding.line, finding.rule, finding.message);
    }
  }

  const runtimeFiles = listRuntimeFiles(repoRoot);
  const runtimeFindings = [];
  for (const path of runtimeFiles) {
    const source = readFileSync(join(repoRoot, path), "utf8");
    for (const finding of findRuntimeQualifiers(source)) {
      runtimeFindings.push({ ...finding, path });
    }
  }
  for (const finding of applyAllowlist(runtimeFindings, readAllowlist(allowlistFile))) {
    failures++;
    report(finding.path, finding.line, finding.rule, finding.message);
  }

  if (failures > 0) {
    console.error(`Schema qualifier check failed with ${failures} finding(s).`);
    process.exit(1);
  }
  console.log(
    `Schema qualifier check passed (${migrations.length} migrations, ${runtimeFiles.length} runtime files scanned).`
  );
}

if (mode === "--write") write();
else check();
