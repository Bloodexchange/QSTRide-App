import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { periodBounds } from "../src/domain/leaderboard.ts";
import { accountEmail } from "../src/domain/account.ts";
import { metrics } from "../src/domain/model.ts";

test("calendar periods include the correct Tashkent midnight, Monday and year boundaries", () => {
  const midnight = Date.parse("2027-01-01T00:00:00+05:00");
  assert.deepEqual(periodBounds("day", midnight - 1), { start: midnight - 86400000, end: midnight });
  assert.equal(periodBounds("day", midnight).start, midnight);
  assert.equal(periodBounds("week", midnight).start, Date.parse("2026-12-28T00:00:00+05:00"));
  assert.equal(periodBounds("month", midnight - 1).end, midnight);
  assert.equal(periodBounds("year", midnight - 1).end, midnight);
  assert.equal(periodBounds("year", midnight).start, midnight);
});

test("password sessions, private workout restore, rankings and deletion survive a real API", { timeout: 60_000 }, async (t) => {
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  const base = `http://localhost:${port}`;
  const directory = await mkdtemp(join(tmpdir(), "qstride-test-"));
  const server = spawn(process.execPath, ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", "server/index.mjs"], {
    env: {
      ...process.env, NODE_ENV: "test", PORT: String(port), BETTER_AUTH_URL: base, QSTRIDE_DATA_DIR: directory,
      GOOGLE_CLIENT_ID: "qstride-test.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "qstride-test-only",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  t.after(async () => {
    if (server.exitCode === null) {
      const closed = once(server, "close");
      server.kill();
      await closed;
    }
    for (const name of ["qstride.sqlite", "qstride.sqlite-shm", "qstride.sqlite-wal", "auth.secret"]) {
      await rm(join(directory, name), { force: true });
    }
  });
  await new Promise((resolve, reject) => {
    let output = "";
    server.on("error", reject);
    server.stdout.on("data", (chunk) => {
      output += chunk;
      if (output.includes("QSTRide API listening")) resolve();
    });
    server.stderr.on("data", (chunk) => { output += chunk; });
    server.once("exit", (code) => reject(Error(`Server exited (${code}): ${output}`)));
  });

  async function request(path, { method = "GET", body, account, cookie, status = 200 } = {}) {
    const headers = { origin: base };
    if (account) {
      headers.cookie = account.cookie;
      headers["x-qstride-user"] = account.id;
    }
    if (cookie) headers.cookie = cookie;
    if (body) headers["content-type"] = "application/json";
    const response = await fetch(base + "/api/" + path, { method, headers, body: body && JSON.stringify(body) });
    const data = response.headers.get("content-type")?.includes("application/json") ? await response.json() : null;
    assert.equal(response.status, status, path + " " + JSON.stringify(data));
    return { data, cookie: response.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ") };
  }
  assert.deepEqual((await request("config")).data, { google: true });
  const oauth = await request("auth/sign-in/social", {
    method: "POST", body: { provider: "google", callbackURL: base + "/profile" },
  });
  const google = new URL(oauth.data.url);
  assert.equal(google.origin, "https://accounts.google.com");
  assert.equal(google.searchParams.get("redirect_uri"), base + "/api/auth/callback/google");
  assert.ok(google.searchParams.get("state"));

  const password = "Sample-test-2842";
  async function register(username) {
    const result = await request("auth/sign-up/email", {
      method: "POST", body: { username, name: username, email: accountEmail(username), password },
    });
    return { id: result.data.user.id, cookie: result.cookie };
  }
  const alice = await register("qstride_alice");
  const bob = await register("qstride_bob");
  const login = await request("auth/sign-in/username", {
    method: "POST", body: { username: "QSTRIDE_ALICE", password },
  });
  assert.equal((await request("auth/get-session", { cookie: login.cookie })).data.user.id, alice.id);

  const end = Date.now() - 20;
  const start = end - 10_000;
  const route = [
    { t: start, lat: 0, lon: 0, alt: null, acc: 3, seg: 0 },
    { t: end, lat: 0, lon: 0.0002, alt: null, acc: 3, seg: 0 },
  ];
  const { speeds, ...summary } = metrics(route);
  const session = { id: "test-ride", sport: "Cycling", name: "Test ride", state: "saved", start, end, seg: 0, since: start, elapsed: end - start, star: 0 };
  const activity = { session, summary, route };

  await request("workouts", { status: 401 });
  await request("workouts/test-ride", { method: "PUT", account: alice, body: activity, status: 204 });
  assert.deepEqual((await request("workouts", { account: bob })).data, []);
  await request("workouts/test-ride/route", { account: bob, status: 404 });
  assert.deepEqual((await request("workouts/test-ride/route", { account: alice })).data, route);
  assert.equal((await request("workouts", { account: alice })).data[0].hasRoute, true);
  assert.deepEqual((await request("leaderboard?period=day")).data.entries, []);
  await request("ranking-profile", { method: "PUT", account: alice, body: { alias: "FastRider", visible: true } });
  for (const period of ["day", "week", "month", "year"]) {
    const rows = (await request("leaderboard?period=" + period, { account: alice })).data.entries;
    assert.deepEqual(rows, [{ rank: 1, alias: "FastRider", distance: Math.round(summary.distance), workouts: 1, you: true }]);
  }
  await request("workouts/test-ride", { method: "DELETE", account: alice, status: 204 });
  await request("workouts/test-ride", { method: "PUT", account: alice, body: activity, status: 204 });
  assert.deepEqual((await request("workouts", { account: alice })).data, []);
  assert.deepEqual((await request("leaderboard?period=year")).data.entries, []);
});
