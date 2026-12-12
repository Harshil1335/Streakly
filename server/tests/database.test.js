import test from "node:test";
import assert from "node:assert/strict";
import { connectDatabase, disconnectDatabase } from "../src/config/database.js";
import { startTestDatabase } from "./helpers/testDatabase.js";

test("rejects missing or non-MongoDB configuration", async () => {
  for (const uri of [undefined, "", "invalid"]) {
    await assert.rejects(connectDatabase(uri), /MongoDB connection URI/);
  }
});

test("connects to an isolated replica set and disconnects", async (t) => {
  const connection = await startTestDatabase(t);
  assert.equal(connection.name, "habitforge_test");
  const hello = await connection.db.command({ hello: 1 });
  assert.ok(hello.setName);
  assert.equal(hello.isWritablePrimary, true);
  await disconnectDatabase();
  assert.equal(connection.readyState, 0);
});
