import { z } from "zod";
import { accept, metrics, maxSpeed } from "../src/domain/model.ts";
import { aliasPattern } from "../src/domain/account.ts";
import { periodBounds, periods } from "../src/domain/leaderboard.ts";
import { requireAccount } from "./session.mjs";

const timestamp = z.number().int().nonnegative().max(8.64e15);
const nonnegative = z.number().finite().nonnegative();
const routePoint = z.object({
  t: timestamp,
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  alt: z.number().min(-12000).max(12000).nullable(),
  acc: nonnegative,
  seg: z.number().int().nonnegative(),
});
const routePoints = z.array(routePoint).max(250000);
const validRoute = (route, session) => route.every((point, i) =>
  point.t >= session.start && point.t <= session.end && point.seg <= session.seg &&
  accept(point, route[i - 1], session.sport));

export function readWorkoutRoute(input, session) {
  const route = routePoints.safeParse(input);
  return route.success && validRoute(route.data, session) ? route.data : null;
}
const workout = z.object({
  session: z.object({
    id: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/),
    sport: z.enum(["Cycling", "Running", "Walking", "Hiking"]),
    name: z.string().trim().min(1).max(120),
    start: timestamp,
    end: timestamp,
    state: z.literal("saved"),
    seg: z.number().int().nonnegative(),
    since: timestamp,
    elapsed: timestamp,
    star: z.union([z.literal(0), z.literal(1)]),
  }),
  summary: z.object({
    distance: nonnegative,
    moving: nonnegative,
    max: nonnegative,
    gain: nonnegative,
    speed: nonnegative,
    avg: nonnegative,
  }),
  route: routePoints.optional(),
});

export function mountWorkouts(app, db, auth, workoutSaved) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS workouts (
      owner TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
      id TEXT NOT NULL,
      finished INTEGER NOT NULL,
      distance REAL NOT NULL,
      workout TEXT NOT NULL,
      route TEXT,
      PRIMARY KEY(owner, id)
    );
    CREATE INDEX IF NOT EXISTS workouts_finished ON workouts(finished, owner);
    CREATE TABLE IF NOT EXISTS deleted_workouts (
      owner TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
      id TEXT NOT NULL,
      PRIMARY KEY(owner, id)
    );
    CREATE TABLE IF NOT EXISTS ranking_profiles (
      owner TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,
      alias TEXT NOT NULL,
      visible INTEGER NOT NULL CHECK(visible IN (0,1))
    );
  `);
  const list = db.prepare("SELECT workout, route IS NOT NULL AS hasRoute FROM workouts WHERE owner=? ORDER BY finished DESC, id");
  const readRoute = db.prepare("SELECT route FROM workouts WHERE owner=? AND id=?");
  const put = db.prepare(`
    INSERT INTO workouts(owner,id,finished,distance,workout,route)
    SELECT ?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM deleted_workouts WHERE owner=? AND id=?)
    ON CONFLICT(owner,id) DO UPDATE SET
      finished=excluded.finished, distance=excluded.distance, workout=excluded.workout,
      route=COALESCE(excluded.route, workouts.route)
  `);
  const rememberDeletion = db.prepare("INSERT OR IGNORE INTO deleted_workouts(owner,id) VALUES(?,?)");
  const remove = db.prepare("DELETE FROM workouts WHERE owner=? AND id=?");
  const getProfile = db.prepare("SELECT alias, visible FROM ranking_profiles WHERE owner=?");
  const putProfile = db.prepare(`
    INSERT INTO ranking_profiles(owner, alias, visible) VALUES(?,?,?)
    ON CONFLICT(owner) DO UPDATE SET alias=excluded.alias, visible=excluded.visible
  `);
  const ranks = db.prepare(`
    WITH totals AS (
      SELECT w.owner, p.alias, ROUND(SUM(w.distance)) AS distance, COUNT(*) AS workouts
      FROM workouts w JOIN ranking_profiles p ON p.owner=w.owner AND p.visible=1
      WHERE w.finished>=? AND w.finished<? AND w.distance>0
      GROUP BY w.owner, p.alias
    )
    SELECT rank, alias, distance, workouts, owner=? AS you FROM (
      SELECT *, RANK() OVER (ORDER BY distance DESC) AS rank FROM totals WHERE distance>0
    )
    ORDER BY rank, alias COLLATE NOCASE, owner LIMIT 50
  `);
  const account = requireAccount(auth);

  app.get("/api/workouts", account, (_req, res) => {
    res.json(list.all(res.locals.account.id).map(({ workout, hasRoute }) => ({
      ...JSON.parse(workout), hasRoute: Boolean(hasRoute),
    })));
  });

  app.get("/api/workouts/:id/route", account, (req, res) => {
    const row = readRoute.get(res.locals.account.id, req.params.id);
    if (!row?.route) return res.sendStatus(404);
    res.type("application/json").send(row.route);
  });

  app.put("/api/workouts/:id", account, (req, res) => {
    const parsed = workout.safeParse(req.body);
    if (!parsed.success || parsed.data.session.id !== req.params.id)
      return res.status(400).json({ error: "Invalid workout data." });
    const { session, summary, route } = parsed.data;
    const duration = session.end - session.start;
    const limit = maxSpeed[session.sport];
    if (
      duration < 0 || session.elapsed > duration + 1000 ||
      session.end > Date.now() + 60_000 || summary.moving > duration / 1000 + 1 ||
      summary.distance > (duration / 1000 + 1) * limit ||
      (route && !validRoute(route, session))
    ) return res.status(400).json({ error: "Invalid workout time or distance." });

    let savedSummary = summary;
    if (route?.length) {
      const { speeds, ...measured } = metrics(route);
      savedSummary = measured;
    }
    const owner = res.locals.account.id;
    const result = put.run(owner, session.id, session.end, savedSummary.distance,
      JSON.stringify({ session, summary: savedSummary }), route?.length ? JSON.stringify(route) : null, owner, session.id);
    if (result.changes) workoutSaved(owner);
    res.sendStatus(204);
  });

  app.delete("/api/workouts/:id", account, (req, res) => {
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(req.params.id)) return res.sendStatus(400);
    db.exec("BEGIN IMMEDIATE");
    try {
      rememberDeletion.run(res.locals.account.id, req.params.id);
      remove.run(res.locals.account.id, req.params.id);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    res.sendStatus(204);
  });

  app.get("/api/ranking-profile", account, (_req, res) => {
    const row = getProfile.get(res.locals.account.id);
    res.json(row ? { alias: row.alias, visible: Boolean(row.visible) } : { alias: "", visible: false });
  });

  app.put("/api/ranking-profile", account, (req, res) => {
    const parsed = z.object({ alias: z.string().regex(aliasPattern), visible: z.boolean() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Choose a nickname with 3–24 letters, numbers, dots, dashes or underscores." });
    const { alias, visible } = parsed.data;
    putProfile.run(res.locals.account.id, alias, Number(visible));
    res.json(parsed.data);
  });

  app.get("/api/leaderboard", async (req, res) => {
    const { period } = req.query;
    if (!periods.includes(period)) return res.status(400).json({ error: "Unknown period." });
    const now = Date.now();
    const { start, end } = periodBounds(period, now);
    const session = await auth.api.getSession({ headers: new Headers(req.headers) });
    const entries = ranks.all(start, Math.min(end, now + 1), session?.user.id ?? "")
      .map((row) => ({ ...row, you: Boolean(row.you) }));
    res.json({ start, end, entries });
  });
}
