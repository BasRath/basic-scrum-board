import { createClient, type Client } from "@libsql/client";
import type { Ticket } from "./tickets";

interface Board {
  nextId: number;
  tickets: Ticket[];
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

let client: Client | undefined;
let ready: Promise<void> | undefined;
let writeTail: Promise<void> = Promise.resolve();

function db() {
  if (!process.env.TURSO_DATABASE_URL) {
    throw new ApiError(503, "Storage is not configured. Set TURSO_DATABASE_URL (and TURSO_AUTH_TOKEN).");
  }
  client ??= createClient({
    url: process.env.TURSO_DATABASE_URL,
    authToken: process.env.TURSO_AUTH_TOKEN,
  });
  return client;
}

function init(c: Client) {
  ready ??= c.batch([
    `CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value INTEGER NOT NULL)`,
    `INSERT OR IGNORE INTO meta (key, value) VALUES ('nextId', 1)`,
  ], "write").then(() => undefined, (error) => {
    ready = undefined;
    throw error;
  });
  return ready;
}

type Executor = Pick<Client, "execute">;

async function serializeWrites<T>(write: () => Promise<T>): Promise<T> {
  const previous = writeTail;
  let release!: () => void;
  writeTail = new Promise((resolve) => {
    release = resolve;
  });
  await previous;
  try {
    return await write();
  } finally {
    release();
  }
}

async function readBoard(c: Executor): Promise<Board> {
  const [tickets, meta] = await Promise.all([
    c.execute("SELECT id, title, description, status, created_at, updated_at FROM tickets ORDER BY id"),
    c.execute("SELECT value FROM meta WHERE key = 'nextId'"),
  ]);
  return {
    nextId: Number(meta.rows[0]?.value ?? 1),
    tickets: tickets.rows.map((row) => ({
      id: Number(row.id),
      title: String(row.title),
      description: String(row.description),
      status: String(row.status) as Ticket["status"],
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    })),
  };
}

export async function listTickets() {
  const c = db();
  await init(c);
  return (await readBoard(c)).tickets;
}

export async function mutateBoard<T>(mutate: (board: Board) => T): Promise<T> {
  const c = db();
  await init(c);
  // A single client cannot hold overlapping local SQLite write transactions.
  return serializeWrites(async () => {
    const tx = await c.transaction("write");
    try {
      const board = await readBoard(tx);
      const before = new Map(board.tickets.map((t) => [t.id, JSON.stringify(t)]));
      const nextIdBefore = board.nextId;
      const result = mutate(board);

      const kept = new Set<number>();
      for (const t of board.tickets) {
        kept.add(t.id);
        if (before.get(t.id) === JSON.stringify(t)) continue;
        await tx.execute({
          sql: `INSERT INTO tickets (id, title, description, status, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET title = excluded.title, description = excluded.description,
                  status = excluded.status, updated_at = excluded.updated_at`,
          args: [t.id, t.title, t.description, t.status, t.createdAt, t.updatedAt],
        });
      }
      for (const id of before.keys()) {
        if (!kept.has(id)) await tx.execute({ sql: "DELETE FROM tickets WHERE id = ?", args: [id] });
      }
      if (board.nextId !== nextIdBefore) {
        await tx.execute({ sql: "UPDATE meta SET value = ? WHERE key = 'nextId'", args: [board.nextId] });
      }
      await tx.commit();
      return result;
    } catch (error) {
      await tx.rollback().catch(() => undefined);
      throw error;
    } finally {
      tx.close();
    }
  });
}
