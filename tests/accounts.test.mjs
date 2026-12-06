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

test("real API keeps account data private and enforces community permissions", { timeout: 180_000 }, async (t) => {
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
  const closed = once(server, "close");
  t.after(async () => {
    if (server.exitCode === null && server.signalCode === null) server.kill();
    await closed;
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

  async function request(path, { method = "GET", body, account, cookie, status = 200, native = false, mime, voice } = {}) {
    const headers = native ? { "expo-origin": "qstride:///", "x-skip-oauth-proxy": "true" } : { origin: base };
    if (account) {
      headers.cookie = account.cookie;
      headers["x-qstride-user"] = account.id;
    }
    if (cookie) headers.cookie = cookie;
    if (body) headers["content-type"] = mime ?? "application/json";
    if (voice) headers["x-qstride-voice"] = JSON.stringify(voice);
    const response = await fetch(base + "/api/" + path, {
      method, headers, body: mime ? body : body && JSON.stringify(body), signal: AbortSignal.timeout(30_000),
    });
    const contentType = response.headers.get("content-type");
    const data = contentType?.includes("application/json") ? await response.json() :
      /^(audio|video)\//.test(contentType ?? "") ? Buffer.from(await response.arrayBuffer()) : null;
    assert.equal(response.status, status, path + " " + JSON.stringify(data));
    return { data, cookie: response.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ") };
  }
  assert.deepEqual((await request("config")).data, { google: true, push: false });
  const oauth = await request("auth/sign-in/social", {
    method: "POST", body: { provider: "google", callbackURL: base + "/profile" },
  });
  const google = new URL(oauth.data.url);
  assert.equal(google.origin, "https://accounts.google.com");
  assert.equal(google.searchParams.get("redirect_uri"), base + "/api/auth/callback/google");
  assert.ok(google.searchParams.get("state"));

  const password = "Sample-test-2842";
  async function register(username, native = false) {
    const result = await request("auth/sign-up/email", {
      method: "POST", body: { username, name: username, email: accountEmail(username), password }, native,
    });
    return { id: result.data.user.id, cookie: result.cookie };
  }
  const alice = await register("qstride_alice");
  const bob = await register("qstride_bob", true);
  const third = await register("qstride_third");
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

  // Profile publication, subscription and chat permission cross separate sessions.
  const put = (path, account, body, status = 200) => request("social/" + path, { method: "PUT", account, body, status });
  const get = (path, account, status = 200) => request("social/" + path, { account, status });
  const post = (path, account, body, status = 201) => request("social/" + path, { method: "POST", account, body, status });
  const bobPath = "people/" + bob.id;
  const alicePath = "people/" + alice.id;
  const bobChat = "threads/" + bob.id;
  const aliceChat = "threads/" + alice.id;
  const profile = { alias: "Велосипедист", discoverable: true, featured: null };
  await get(bobPath,alice,404);
  await put("me",bob,profile);
  const visible = await get("search?q=" + encodeURIComponent("вЕЛО"),alice);
  assert.equal(visible.data[0].id,bob.id);
  assert.equal(visible.data[0].alias,profile.alias);
  assert.equal((await get("search?q=%25%25",alice)).data.length,0);
  await get("threads/" + alice.id,third,404);
  await put("me",alice,{ ...profile, alias: "AliceRides" });
  await put(bobPath + "/follow",alice,{ follow: true });
  await put(bobPath + "/follow",alice,{ follow: true });
  assert.equal((await get(bobPath,alice)).data.followers,1);
  assert.equal((await get(bobPath + "/followers",bob)).data[0].id,alice.id);
  const followerURL = base + "/api/social/" + bobPath + "/followers";
  const authHeaders = { origin: base, cookie: bob.cookie, "x-qstride-user": bob.id };
  const firstList = await fetch(followerURL,{ headers: authHeaders });
  assert.equal(firstList.status,200);
  const revision = firstList.headers.get("etag");
  assert.ok(revision);
  await firstList.json();
  const unchanged = await fetch(followerURL,{ headers: { ...authHeaders, "if-none-match": revision, "cache-control": "max-age=0" } });
  assert.equal(unchanged.status,304);
  assert.equal((await fetch(followerURL,{ headers: { "if-none-match": revision } })).status,401);

  const first = { id: "social-test-message-1", text: "Want to ride this weekend?" };
  await post(bobChat,alice,first);
  await post(bobChat,alice,first,200);
  const second = { id: "social-test-message-2", text: "A follow-up message" };
  await post(bobChat,alice,second,409);
  const voiceId = "social-test-voice-1";
  const videoId = "social-test-video-1";
  const voiceBytes = Buffer.from("00000014667479704d344120000000004d344120","hex");
  const videoBytes = Buffer.from("000000146674797069736f6d0000000069736f6d","hex");
  const upload = (path, account, id, mime, body, status = 201, voice) => request("social/" + path + "/media/" + id, {
    method: "POST", account, mime, body, status, voice,
  });
  await upload(bobChat,alice,voiceId,"audio/mp4",voiceBytes,409);
  await get(aliceChat + "/media/" + voiceId,bob,404);
  assert.equal((await get(aliceChat,bob)).data.messages[0].text,first.text);
  assert.equal((await get("threads",third)).data.length,0);
  assert.equal((await get("threads/" + bob.id,third)).data.messages.length,0);
  await put(bobChat,alice,{ accept: true },403);
  await put(aliceChat + "/presence",bob,{ typing: true },404);
  await put(aliceChat,bob,{ accept: true },204);
  await post(bobChat,alice,second);
  await post(aliceChat,bob,{ id: "social-test-message-3", text: "Sure!" });
  assert.equal((await get(bobChat,alice)).data.messages.length,3);
  assert.equal((await get(bobChat,alice)).data.messages[1].read,false);
  await put(aliceChat + "/presence",bob,{ read: "social-test-message-3" },400);
  await put(aliceChat + "/presence",third,{ read: second.id, typing: true },404);
  await put(aliceChat + "/presence",bob,{ read: second.id, typing: true },204);
  assert.equal((await get(aliceChat,bob)).data.typing,false);
  const receipt = (await get(bobChat,alice)).data;
  assert.equal(receipt.typing,true);
  assert.ok(receipt.messages.slice(0,2).every(({ read }) => read === true));
  await put(aliceChat + "/presence",bob,{ read: first.id, typing: false },204);
  const stopped = (await get(bobChat,alice)).data;
  assert.equal(stopped.typing,false);
  assert.equal(stopped.messages[1].read,true);
  const bobUpdates = (await get("events",bob)).data;
  assert.deepEqual(bobUpdates.events.map(({ label }) => label),["New message","New message request","New follower"]);
  await put("events/read",bob,{ through: bobUpdates.events[0].id },204);
  assert.equal((await get("events",bob)).data.unread,0);

  await upload(bobChat,alice,voiceId,"audio/mp4",Buffer.from("Not a recording"),415);
  await upload(bobChat,alice,voiceId,"audio/mp4",voiceBytes,400,{ duration: 300, waveform: [130] });
  const voice = { duration: 1700, waveform: [2,71,31] };
  assert.deepEqual((await upload(bobChat,alice,voiceId,"audio/mp4",voiceBytes,201,voice)).data.media,
    { kind: "voice", mime: "audio/mp4", ...voice });
  await upload(bobChat,alice,voiceId,"audio/mp4",voiceBytes,200);
  await upload(aliceChat,bob,videoId,"video/mp4",videoBytes);
  const chatWithMedia = (await get(bobChat,alice)).data;
  assert.equal(chatWithMedia.messages.length,5);
  assert.deepEqual(chatWithMedia.messages.find((item) => item.id === voiceId).media.waveform,voice.waveform);
  assert.deepEqual(chatWithMedia.messages.at(-1).media,{ kind: "video", mime: "video/mp4" });
  assert.deepEqual((await get(aliceChat + "/media/" + voiceId,bob)).data,voiceBytes);
  assert.deepEqual((await get(bobChat + "/media/" + videoId,alice)).data,videoBytes);
  await get(aliceChat + "/media/" + voiceId,third,404);
  await get(aliceChat + "/media/" + voiceId,undefined,401);
  assert.equal((await get("events",bob)).data.events.filter(({ label }) => label === "New voice message").length,1);

  const longRoute = Array.from({ length: 101 },(_,i) => ({
    t: end - 1_000_000 + i * 10_000, lat: 0, lon: i * 0.001, alt: 20, acc: 3, seg: 0,
  }));
  const { speeds: longSpeeds, ...longSummary } = metrics(longRoute);
  const longSession = { ...session, id: "shared-ride", start: longRoute[0].t, elapsed: 1_000_000, since: longRoute[0].t };
  await put("me",alice,{ ...profile, alias: "AliceRides", featured: 10 },400);
  await request("workouts/shared-ride",{ method: "PUT", account: alice, body: { session: longSession, summary: longSummary }, status: 204 });
  await request("workouts/shared-ride",{ method: "PUT", account: alice, body: { session: longSession, summary: longSummary }, status: 204 });
  assert.equal((await get("events",alice)).data.events.filter(({ label }) => label.includes("medal earned")).length,1);
  await put("me",alice,{ ...profile, alias: "AliceRides", featured: 10 });
  const sharedPath = "routes/" + alice.id + "/shared-ride";
  await get(sharedPath,bob,404);
  await put("shared/shared-ride",alice,{ withRoute: true, route: longRoute });
  const shared = (await get(sharedPath,bob)).data.flat();
  assert.equal(shared[0].lon,0.002);
  assert.equal(shared.at(-1).lon,0.098);
  assert.ok(shared.every((fix) => fix.alt === null && fix.t < shared.length));
  await request("workouts/shared-ride/route",{ account: alice, status: 404 });
  assert.equal((await get(alicePath,bob)).data.featured,10);
  assert.equal((await get(alicePath,bob)).data.workouts[0].hasRoute,true);
  await request("workouts/shared-ride",{ method: "DELETE", account: alice, status: 204 });
  await get(sharedPath,bob,404);
  assert.equal((await get(alicePath,bob)).data.featured,null);

  await post("threads/" + third.id,bob,{ id: "social-test-message-4", text: "Private account" },404);
  await put("me",third,{ ...profile, alias: "ThirdRider" });
  await post("threads/" + third.id,bob,{ id: "social-test-message-4", text: "Start chat?" });
  await put("threads/" + bob.id,third,{ accept: false },204);
  await post("threads/" + third.id,bob,{ id: "social-test-message-5", text: "Retry" },409);
  await put(alicePath + "/block",bob,{},204);
  await get(bobPath,alice,404);
  await post(bobChat,alice,{ id: "social-test-message-6", text: "Blocked" },404);
  await get(bobChat + "/media/" + videoId,alice,404);
  await put(bobChat + "/presence",alice,{ typing: true },404);
  assert.deepEqual((await get("threads",alice)).data,[]);
});
