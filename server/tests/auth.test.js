import jwt from "jsonwebtoken";
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { startTestDatabase } from "./helpers/testDatabase.js";
import { User } from "../src/models/User.js";

test("HTTP authentication, profile, password rotation and revocation", async t => {
  process.env.NODE_ENV = "test";
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  process.env.MONGODB_URI = "mongodb://127.0.0.1/habitforge_test";
  await startTestDatabase(t);
  await User.init();
  const { app } = await import("../src/app.js");
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise(resolve => server.close(resolve)));

  async function request(method, path, body, status, token) {
    const res = await fetch("http://127.0.0.1:" + server.address().port + "/api/auth/" + path, {
      method, body: JSON.stringify(body),
      headers: { "Content-Type": "application/json", ...(token && { Authorization: "Bearer " + token }) },
    });
    if (status === null) return res.status;
    assert.equal(res.status, status, path);
    const { data } = await res.json();
    if (data?.user) {
      assert.equal(data.user._id, undefined);
      assert.equal(data.user.password, undefined);
      assert.equal(data.user.tokenVersion, undefined);
      assert.match(data.user.id, /^[a-f0-9]{24}$/);
    }
    return data;
  }
  const credentials = { email: "Person@example.org", password: "test-only-123" };
  const account = { ...credentials, name: "Tester" };
  await request("POST", "register", {...account, password:"é".repeat(37)}, 400);
  const race = await Promise.all([account, {...account,email:account.email.toLowerCase()}]
    .map(body => request("POST", "register", body, null)));
  assert.deepEqual(race.sort(), [201,409]);
  assert.equal(await User.countDocuments(), 1);
  const stored = await User.findOne().select("+password");
  assert.notEqual(stored.password, credentials.password);
  await request("GET", "me", undefined, 401);
  await request("POST", "login", {...credentials,password:"wrong"}, 401);
  const {token} = await request("POST", "login", credentials, 200);
  const claims = {id: stored.id, version:0};
  for (const options of [{algorithm:"HS384"}, {expiresIn:-1}]) {
    await request("GET", "me", undefined, 401, jwt.sign(claims, process.env.JWT_SECRET, options));
  }
  const profile = await request("PUT", "profile", {name:"Updated"}, 200, token);
  assert.equal(profile.user.name, "Updated");
  const newPassword = "changed-test-123";
  const change = { currentPassword:credentials.password, newPassword, confirmPassword:newPassword };
  const long = "é".repeat(37);
  await request("PUT", "change-password", {...change,newPassword:long,confirmPassword:long}, 400, token);
  await request("PUT", "change-password", {...change,currentPassword:"incorrect"}, 401, token);
  await request("GET", "me", undefined, 200, token);
  await request("PUT", "change-password", change, 200, token);
  await request("GET", "me", undefined, 401, token);
  await request("POST", "login", credentials, 401);
  await request("POST", "login", {...credentials,password:newPassword}, 200);
  await request("POST", "register", account, 429);
});
