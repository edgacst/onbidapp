// Run: npm test. Checks the auth rules that protect member data.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "onbid-auth-"));
process.env.DATABASE_PATH = path.join(dir, "members.sqlite");
process.env.ADMIN_EMAIL = "admin@example.com";
process.env.ADMIN_PASSWORD = "admin-pass-123";

const { default: express } = await import("express");
const { initDatabase } = await import("./db.js");
const auth = await import("./auth-routes.js");
const { buildWelcomeEmail } = await import("./send-mail.js");

await initDatabase();
await auth.seedPrimaryAdmin();
const app = express();
app.use(express.json());
app.use("/api/auth", auth.default);
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}/api/auth`;
after(() => {
  server.closeAllConnections();
  server.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

function call(method, route, { token, body } = {}) {
  return fetch(base + route, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
}

test("blocked member's existing token stops working", async () => {
  const user = await (await call("POST", "/signup", { body: { email: "u@example.com", name: "U", password: "secret1" } })).json();
  const admin = await (await call("POST", "/login", { body: { email: "admin@example.com", password: "admin-pass-123" } })).json();
  assert.equal((await call("GET", "/me", { token: user.token })).status, 200);
  await call("PATCH", `/members/${user.member.id}`, { token: admin.token, body: { status: "blocked" } });
  assert.equal((await call("GET", "/me", { token: user.token })).status, 401);
});

test("regular member cannot list members", async () => {
  const user = await (await call("POST", "/signup", { body: { email: "m@example.com", name: "M", password: "secret1" } })).json();
  assert.equal((await call("GET", "/members", { token: user.token })).status, 403);
});

test("welcome mail escapes the member name", () => {
  const { html } = buildWelcomeEmail({ email: "x@example.com", name: "<a href=evil>" });
  assert.ok(!html.includes("<a href=evil>"));
});
