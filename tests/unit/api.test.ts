import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ApiError } from "../../lib/store";
import { readInput, ticketId } from "../../lib/api";

const origin = "http://localhost:3000";

function request(
  body: string | undefined,
  options: {
    contentType?: string | null;
    origin?: string | null;
    method?: string;
    secFetchSite?: string;
  } = {},
) {
  const headers = new Headers();
  if (options.contentType !== null) {
    headers.set("content-type", options.contentType ?? "application/json");
  }
  if (options.origin !== null) headers.set("origin", options.origin ?? origin);
  if (options.secFetchSite) headers.set("sec-fetch-site", options.secFetchSite);
  return new Request(`${origin}/api/tickets`, {
    method: options.method ?? "POST",
    headers,
    ...(body === undefined ? {} : { body }),
  });
}

async function rejectsWithStatus(operation: Promise<unknown>, status: number) {
  await assert.rejects(
    operation,
    (error: unknown) => error instanceof ApiError && error.status === status,
  );
}

describe("ticket API input", () => {
  it("trims titles and accepts a valid create payload", async () => {
    const result = await readInput(request(JSON.stringify({
      title: "  Pack the go-bag  ",
      description: "Flashlight and snacks.",
    })));

    assert.deepEqual(result, {
      title: "Pack the go-bag",
      description: "Flashlight and snacks.",
    });
  });

  it("rejects missing bodies, unsupported media types, and malformed JSON", async () => {
    await rejectsWithStatus(readInput(request(undefined)), 400);
    await rejectsWithStatus(readInput(request("{}", { contentType: "text/plain" })), 415);
    await rejectsWithStatus(readInput(request("{")), 400);
  });

  it("rejects unknown fields and invalid ticket data", async () => {
    await rejectsWithStatus(readInput(request(JSON.stringify({
      title: "Plan",
      description: "Details",
      extra: true,
    }))), 400);
    await rejectsWithStatus(readInput(request(JSON.stringify({
      title: "Plan",
      description: "Details",
      status: "blocked",
    }))), 400);
    await rejectsWithStatus(readInput(request(JSON.stringify({
      title: " ",
      description: "Details",
    }))), 400);
  });

  it("enforces the streaming body and description size limits", async () => {
    await rejectsWithStatus(readInput(request("x".repeat(65_537))), 413);
    await rejectsWithStatus(readInput(request(JSON.stringify({
      title: "Plan",
      description: "x".repeat(10_001),
    }))), 400);
  });

  it("rejects cross-origin writes and cross-site fetches", async () => {
    await rejectsWithStatus(readInput(request(JSON.stringify({
      title: "Plan",
      description: "Details",
    }), { origin: "https://attacker.example" })), 403);
    await rejectsWithStatus(readInput(request(JSON.stringify({
      title: "Plan",
      description: "Details",
    }), { secFetchSite: "cross-site" })), 403);
  });

  it("accepts sparse edits only when they include a valid revision", async () => {
    const updatedAt = "2026-01-01T00:00:00.000Z";
    const result = await readInput(request(JSON.stringify({
      status: "done",
      updatedAt,
    }), { method: "PATCH" }), true);
    assert.deepEqual(result, { status: "done", updatedAt });

    await rejectsWithStatus(readInput(request(JSON.stringify({ updatedAt }), { method: "PATCH" }), true), 400);
    await rejectsWithStatus(readInput(request(JSON.stringify({ status: "done" }), { method: "PATCH" }), true), 400);
  });
});

describe("ticket IDs", () => {
  it("accepts positive safe integer IDs", () => {
    assert.equal(ticketId("1"), 1);
    assert.equal(ticketId("42"), 42);
  });

  it("rejects malformed and unsafe IDs", () => {
    for (const value of ["0", "-1", "01", "1.5", "1e2", "9007199254740992"]) {
      assert.throws(() => ticketId(value), (error: unknown) =>
        error instanceof ApiError && error.status === 400);
    }
  });
});
