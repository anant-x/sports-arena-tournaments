import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../lib/adminSession.js", import.meta.url), "utf8");
globalThis.crypto ??= webcrypto;
const { createAdminSession, isValidAdminPassword, isValidAdminSession } = await import(
  `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`
);

test("admin sessions sign successfully, expire, and respect signing-key rotation", async () => {
  const now = 1_800_000_000_000;
  process.env.ADMIN_PASSWORD = "test-only-password";
  process.env.ADMIN_SESSION_SECRET = "test-only-configuration";
  try {
    assert.ok(await isValidAdminPassword("test-only-password"));
    const session = await createAdminSession(now);
    assert.ok(await isValidAdminSession(session, now));
    assert.notEqual(await createAdminSession(now), session);
    assert.equal(await isValidAdminSession(session, now + 12 * 60 * 60 * 1000), false);
    process.env.ADMIN_SESSION_SECRET = "test-only-rotated-configuration";
    assert.equal(await isValidAdminSession(session, now), false);
  } finally {
    delete process.env.ADMIN_PASSWORD;
    delete process.env.ADMIN_SESSION_SECRET;
  }
});
