import express from "express";
import { betterAuth } from "better-auth";
import { toNodeHandler } from "better-auth/node";
import { getMigrations } from "better-auth/db/migration";
import { createAuthMiddleware, APIError } from "better-auth/api";
import { username } from "better-auth/plugins";
import { expo } from "@better-auth/expo";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { accountEmail, loginPattern } from "../src/domain/account.ts";
import { mountWorkouts } from "./workouts.mjs";
import { mountSocial } from "./social.mjs";

const port = Number(process.env.PORT || 8787);
const baseURL = process.env.BETTER_AUTH_URL || `http://localhost:${port}`;
const production = process.env.NODE_ENV === "production";
if (production && (!baseURL.startsWith("https://") || !process.env.BETTER_AUTH_SECRET || !process.env.QSTRIDE_DATA_DIR)) {
  throw new Error("Production requires an HTTPS BETTER_AUTH_URL, BETTER_AUTH_SECRET and persistent QSTRIDE_DATA_DIR.");
}
const dataDir = resolve(process.env.QSTRIDE_DATA_DIR || ".qstride-data");
mkdirSync(dataDir, { recursive: true });
const secretPath = resolve(dataDir, "auth.secret");
if (!process.env.BETTER_AUTH_SECRET && !existsSync(secretPath)) {
  writeFileSync(secretPath, randomBytes(48).toString("base64url"), { flag: "wx", mode: 0o600 });
}
const secret = process.env.BETTER_AUTH_SECRET || readFileSync(secretPath, "utf8").trim();
const db = new DatabaseSync(resolve(dataDir, "qstride.sqlite"));
db.exec("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000");
const origins = new Set([
  new URL(baseURL).origin,
  ...(!production ? ["http://localhost:8081", "http://localhost:8082", "http://localhost:19006"] : []),
  ...(process.env.QSTRIDE_WEB_ORIGINS || "").split(",").map((origin) => origin.trim()).filter(Boolean),
]);
const google = process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
  ? { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET, prompt: "select_account" }
  : undefined;

const auth = betterAuth({
  baseURL,
  secret,
  database: db,
  trustedOrigins: [...origins, "qstride://"],
  emailAndPassword: { enabled: true, minPasswordLength: 8, maxPasswordLength: 128 },
  socialProviders: google ? { google } : {},
  account: { accountLinking: { enabled: false } },
  disabledPaths: ["/sign-in/email", "/change-email", "/is-username-available"],
  plugins: [username({ minUsernameLength: 3, maxUsernameLength: 24, immutableUsername: true }), expo()],
  rateLimit: {
    enabled: true,
    storage: "database",
    customRules: {
      "/sign-up/email": { window: 60, max: 6 },
      "/sign-in/username": { window: 60, max: 10 },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-up/email") return;
      const login = ctx.body?.username;
      if (typeof login !== "string" || !loginPattern.test(login)) {
        throw new APIError("BAD_REQUEST", { message: "Choose a valid username." });
      }
      return { context: { body: { ...ctx.body, name: login, email: accountEmail(login) } } };
    }),
  },
});

const { runMigrations } = await getMigrations(auth.options);
await runMigrations();

const app = express();
app.disable("x-powered-by");
if (process.env.QSTRIDE_TRUST_PROXY === "1") app.set("trust proxy", 1);
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  const origin = req.get("origin");
  if (origin && !origins.has(origin)) return res.sendStatus(403);
  if (origin) {
    res.vary("Origin");
    res.set("Access-Control-Allow-Origin", origin);
    res.set("Access-Control-Allow-Credentials", "true");
    res.set("Access-Control-Allow-Headers", "cache-control, content-type, if-none-match, x-qstride-user, x-qstride-voice, x-requested-with, x-better-auth-redirect");
    res.set("Access-Control-Expose-Headers", "etag");
    res.set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  }
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});
app.get("/api/config", (_req, res) => res.json({ google: Boolean(google), push: process.env.QSTRIDE_EXPO_PUSH === "1" }));
app.all("/api/auth/{*path}", toNodeHandler(auth));
app.use("/api", express.json({ limit: "32mb" }));
mountWorkouts(app, db, auth, (owner) => social.recordMedals(owner));
const social = mountSocial(app, db, auth);
app.use("/api", (_req, res) => res.sendStatus(404));
const webDir = process.env.QSTRIDE_WEB_DIR && resolve(process.env.QSTRIDE_WEB_DIR);
if (webDir) {
  app.use(express.static(webDir));
  app.get("/{*path}", (_req, res) => res.sendFile("index.html", { root: webDir }));
}
app.use((error, req, res, _next) => {
  const status = [400,413,415].includes(error.status) ? error.status : 500;
  if (status === 500) console.error(error);
  const limit = req.path.includes("/media/") ? "Recordings must be under 12 MB." : "Workout is too large to back up.";
  res.status(status).json({ error: status === 413 ? limit : "Could not complete the request." });
});
app.listen(port, process.env.QSTRIDE_HOST || "127.0.0.1", () => {
  console.log(`QSTRide API listening on ${baseURL}. Google ${google ? "configured" : "unconfigured"}.`);
});
