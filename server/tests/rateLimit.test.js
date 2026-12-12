import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";

test("API rate limit returns JSON 429 while health checks remain available", async t => {
  process.env.NODE_ENV = "test";
  process.env.JWT_SECRET = randomUUID();
  process.env.MONGODB_URI = "mongodb://127.0.0.1/habitforge_test";
  const { app } = await import("../src/app.js");
  const server = app.listen(0, "127.0.0.1");
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port + "/api/";
  for (let i = 0; i < 180; i++) {
    const response = await fetch(base + "habits");
    assert.equal(response.status, 401);
    await response.text();
  }
  const limited = await fetch(base + "habits");
  assert.equal(limited.status, 429);
  assert.equal((await limited.json()).error.code, "RATE_LIMIT");
  assert.equal((await fetch(base + "health")).status, 200);
});
