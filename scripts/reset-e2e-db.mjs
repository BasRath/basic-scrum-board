import { mkdir, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const database = resolve(".test-data/e2e.db");
await mkdir(dirname(database), { recursive: true });
await Promise.all([
  rm(database, { force: true }),
  rm(`${database}-wal`, { force: true }),
  rm(`${database}-shm`, { force: true }),
]);
