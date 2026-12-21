import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { createClient, type Client } from "@libsql/client";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Ticket } from "../../lib/tickets";
import { mutateBoard } from "../../lib/store";
import * as collection from "../../app/api/tickets/route";
import * as item from "../../app/api/tickets/[id]/route";

const origin = "http://localhost:3000";
let database: Client;
let directory: string;
let originalDatabaseUrl: string | undefined;
let originalAuthToken: string | undefined;

function request(method: string, body?: unknown, requestOrigin: string | null = origin) {
  const headers = new Headers();
  if (requestOrigin) headers.set("origin", requestOrigin);
  if (body !== undefined) headers.set("content-type", "application/json");
  return new Request(`${origin}/api/tickets`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

function params(id: string) {
  return { params: Promise.resolve({ id }) };
}

async function createTicket(title: string) {
  const response = await collection.POST(request("POST", {
    title,
    description: `${title} details`,
  }));
  assert.equal(response.status, 201);
  return (await response.json() as { ticket: Ticket }).ticket;
}

describe("ticket API with local SQLite", () => {
  before(async () => {
    originalDatabaseUrl = process.env.TURSO_DATABASE_URL;
    originalAuthToken = process.env.TURSO_AUTH_TOKEN;
    directory = await mkdtemp(join(tmpdir(), "scrum-board-integration-"));
    const databaseUrl = `file:${join(directory, "board.db")}`;
    process.env.TURSO_DATABASE_URL = databaseUrl;
    delete process.env.TURSO_AUTH_TOKEN;

    const initialized = await collection.GET();
    assert.equal(initialized.status, 200);
    database = createClient({ url: databaseUrl });
  });

  beforeEach(async () => {
    await database.batch([
      "DELETE FROM tickets",
      "UPDATE meta SET value = 1 WHERE key = 'nextId'",
    ], "write");
  });

  after(async () => {
    database?.close();
    if (originalDatabaseUrl === undefined) delete process.env.TURSO_DATABASE_URL;
    else process.env.TURSO_DATABASE_URL = originalDatabaseUrl;
    if (originalAuthToken === undefined) delete process.env.TURSO_AUTH_TOKEN;
    else process.env.TURSO_AUTH_TOKEN = originalAuthToken;
    if (directory) await rm(directory, { recursive: true, force: true });
  });

  it("creates tickets and returns them from the persistent list endpoint", async () => {
    const response = await collection.POST(request("POST", {
      title: "  Pack the go-bag  ",
      description: "Flashlight and snacks.",
    }));
    assert.equal(response.status, 201);
    assert.equal(response.headers.get("cache-control"), "no-store");

    const { ticket } = await response.json() as { ticket: Ticket };
    assert.equal(ticket.id, 1);
    assert.equal(ticket.title, "Pack the go-bag");
    assert.equal(ticket.status, "todo");
    assert.equal(Date.parse(ticket.createdAt), Date.parse(ticket.updatedAt));

    const listResponse = await collection.GET();
    assert.deepEqual(await listResponse.json(), { tickets: [ticket] });
  });

  it("saves edits and rejects stale revisions without overwriting newer data", async () => {
    const original = await createTicket("Pantry plan");
    const update = await item.PATCH(request("PATCH", {
      title: "Updated pantry plan",
      status: "in-progress",
      updatedAt: original.updatedAt,
    }), params(String(original.id)));
    assert.equal(update.status, 200);

    const { ticket: updated } = await update.json() as { ticket: Ticket };
    assert.equal(updated.title, "Updated pantry plan");
    assert.equal(updated.status, "in-progress");
    assert.notEqual(updated.updatedAt, original.updatedAt);

    const stale = await item.PATCH(request("PATCH", {
      title: "Stale overwrite",
      updatedAt: original.updatedAt,
    }), params(String(original.id)));
    assert.equal(stale.status, 409);

    const current = await item.GET(new Request(`${origin}/api/tickets/${original.id}`), params(String(original.id)));
    assert.equal((await current.json() as { ticket: Ticket }).ticket.title, "Updated pantry plan");
  });

  it("deletes tickets, returns 404 for missing IDs, and never reuses IDs", async () => {
    const first = await createTicket("First plan");
    const deleted = await item.DELETE(
      request("DELETE"),
      params(String(first.id)),
    );
    assert.equal(deleted.status, 204);
    assert.equal(deleted.headers.get("cache-control"), "no-store");

    const missing = await item.GET(new Request(`${origin}/api/tickets/${first.id}`), params(String(first.id)));
    assert.equal(missing.status, 404);

    const second = await createTicket("Second plan");
    assert.equal(second.id, 2);
  });

  it("rejects cross-origin writes without changing the board", async () => {
    const response = await collection.POST(request("POST", {
      title: "Blocked plan",
      description: "Must not be saved.",
    }, "https://attacker.example"));
    assert.equal(response.status, 403);
    assert.deepEqual(await (await collection.GET()).json(), { tickets: [] });
  });

  it("assigns distinct sequential IDs to concurrent creates", async () => {
    const responses = await Promise.all(
      Array.from({ length: 4 }, (_, index) => createTicket(`Concurrent plan ${index + 1}`)),
    );
    assert.deepEqual(responses.map((ticket) => ticket.id).sort((a, b) => a - b), [1, 2, 3, 4]);
  });

  it("rolls back a failed storage mutation", async () => {
    await assert.rejects(mutateBoard((board) => {
      board.tickets.push({
        id: board.nextId,
        title: "Uncommitted",
        description: "This must roll back.",
        status: "todo",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      });
      board.nextId++;
      throw new Error("abort transaction");
    }), /abort transaction/);

    assert.deepEqual(await (await collection.GET()).json(), { tickets: [] });
  });
});
