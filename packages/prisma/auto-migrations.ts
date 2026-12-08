import { exec as execCb } from "node:child_process";
import process from "node:process";
import { promisify } from "node:util";
import dotEnv from "dotenv";
import { isPrismaAvailableCheck } from "./is-prisma-available-check";
import { getMigrationDecision } from "./should-run-migrations";

dotEnv.config({ path: "../../.env" });

const exec = promisify(execCb);

/**
 * TODO: re-write this when Prisma.io gets a programmatic migration API
 * Thanks to @olalonde for the idea.
 * @see https://github.com/prisma/prisma/issues/4703#issuecomment-1447354363
 */
async function main(): Promise<void> {
  const decision = getMigrationDecision(process.env);
  if (decision.action === "skip") {
    console.info(`${decision.reason}, skipping migrations`);
    return;
  }
  if (decision.action === "fail") {
    console.error(decision.reason);
    process.exit(1);
  }
  if (!(await isPrismaAvailableCheck())) {
    console.info("Prisma can't be initialized, skipping migrations");
    return;
  }
  // throws an error if migration fails
  const { stdout, stderr } = await exec("yarn prisma migrate deploy", {
    env: {
      ...process.env,
    },
  });
  console.log(stdout);
  console.error(stderr);
}

main().catch((e) => {
  console.error(e.stdout || e.stderr || e.message);
  process.exit(1);
});
