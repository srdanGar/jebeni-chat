import { test } from "node:test";
import assert from "node:assert/strict";

// Run against a dedicated local Wrangler instance; never touches a deployed chat.
const base = process.env.ADMIN_TEST_URL || "http://127.0.0.1:8790";
const url = new URL(base);
if (!["localhost", "127.0.0.1"].includes(url.hostname) || url.port !== "8790") {
  throw new Error("Admin tests require an isolated local server on port 8790.");
}
const password = "Local-test-password-123";
async function api(path, { token, body, method, headers } = {}) {
  const response = await fetch(base + path, {
    method: method || (body ? "POST" : "GET"),
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, data: await response.json() };
}
async function account(email, nickname) {
  const registration = await api("/api/auth/register", { body: { email, nickname, password } });
  if (registration.status === 200) return registration.data;
  const login = await api("/api/auth/login", { body: { email, password } });
  assert.equal(login.status, 200);
  return login.data;
}

test("admin authorization, moderation, history and live synchronization", { timeout: 60000 }, async () => {
  const admin = await account("admin-review@example.invalid", "ReviewAdmin");
  assert.equal(admin.user.role, "admin", "Start Wrangler with --var ADMIN_EMAILS:admin-review@example.invalid");
  const member = await account(`member-${Date.now()}@example.invalid`, `Member${Date.now()}`);
  const token = admin.token;
  for (const path of ["/api/admin/overview", "/api/admin/users", "/api/admin/messages", "/deleteOld?hours=24"]) {
    assert.equal((await api(path)).status, 403, path);
    assert.equal((await api(path, { token: member.token })).status, 403, path);
  }
  assert.equal((await api("/api/admin/messages/delete", { token: member.token, body: { clearAll: true } })).status, 403);
  assert.equal((await api("/api/admin/messages/delete", { token, body: { clearAll: true }, headers: { Origin: "https://other.example" } })).status, 403);
  assert.equal((await api("/deleteOld?hours=24", { token })).status, 405);
  assert.equal((await api("/api/admin/messages/delete", { token, body: { hours: -1 } })).status, 400);
  assert.equal((await api("/api/admin/users/moderate", { token, body: { userId: admin.user.id, action: "ban" } })).status, 403);
  await api("/api/admin/messages/delete", { token, body: { clearAll: true } });

  const socket = new WebSocket(base.replace("http", "ws") + "/parties/chat/9FexDdTqo9kdtdgg0WukK");
  const queue = [];
  socket.addEventListener("message", event => queue.push(JSON.parse(event.data)));
  const next = async () => {
    const deadline = Date.now() + 5000;
    while (!queue.length && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 5));
    assert.ok(queue.length, "Expected a WebSocket event");
    return queue.shift();
  };
  try {
    await new Promise((resolve, reject) => { socket.addEventListener("open", resolve, { once: true }); socket.addEventListener("error", reject, { once: true }); });
    assert.equal((await next()).type, "all");
    const send = async (id, extra = {}) => {
      socket.send(JSON.stringify({ type: "add", id, content: `Moderation test ${id}`, user: member.user.nickname, role: "user", timestamp: "2020-01-01T00:00:00.000Z", authToken: member.token, ...extra }));
      return next();
    };
    for (let index = 0; index < 155; index++) assert.equal((await send(`test-${index}`)).type, "add");
    assert.equal((await send("test-0", { content: "Overwrite attempt" })).code, "duplicate_message");
    const history = await api("/api/admin/messages?q=Moderation&offset=100", { token });
    assert.equal(history.data.total, 155);
    assert.equal(history.data.items.length, 50);
    const deleted = await api("/api/admin/messages/delete", { token, body: { id: "test-0" } });
    assert.equal(deleted.data.deleted, 1, "Can delete a message outside the in-memory window");
    assert.equal((await next()).type, "all");
    const users = await api(`/api/admin/users?q=${encodeURIComponent(member.user.email)}`, { token });
    assert.equal(users.data.items[0].id, member.user.id);
    assert.ok(!("passwordHash" in users.data.items[0]));
    assert.equal((await api("/api/admin/users/moderate", { token, body: { userId: member.user.id, action: "ban" } })).status, 200);
    assert.equal((await next()).type, "banned");
    assert.equal((await api("/api/auth/login", { body: { email: member.user.email, password } })).status, 403);
    assert.equal((await api("/api/auth/me", { token: member.token })).status, 401);
    assert.equal((await api("/api/admin/users/moderate", { token, body: { userId: member.user.id, action: "unban" } })).status, 200);
    assert.equal((await next()).type, "unbanned");
    assert.equal((await api("/api/auth/login", { body: { email: member.user.email, password } })).status, 200);
    assert.equal((await api("/api/admin/messages/delete", { token, body: { userId: member.user.id } })).data.deleted, 154);
    assert.equal((await next()).messages.length, 0);
    await send("prune-test", { authToken: (await api("/api/auth/login", { body: { email: member.user.email, password } })).data.token });
    assert.equal((await api("/api/admin/messages/delete", { token, body: { hours: 24 } })).data.deleted, 1);
    assert.equal((await next()).messages.length, 0);
    await send("clear-test", { authToken: admin.token, user: admin.user.nickname });
    assert.equal((await api("/api/admin/messages/delete", { token, body: { clearAll: true } })).data.deleted, 1);
    assert.equal((await next()).messages.length, 0);
    assert.equal((await api("/api/admin/overview", { token })).data.messages, 0);
  } finally { socket.close(); }
});
