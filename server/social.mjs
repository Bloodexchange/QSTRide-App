import { z } from "zod";
import { aliasPattern } from "../src/domain/account.ts";
import { sections } from "../src/domain/model.ts";
import { medals } from "../src/domain/social.ts";
import { requireAccount } from "./session.mjs";
import { mountInbox } from "./inbox.mjs";
import { readWorkoutRoute } from "./workouts.mjs";

const profileInput = z.object({
  alias: z.string().regex(aliasPattern),
  discoverable: z.boolean(),
  featured: z.number().int().nullable(),
  avatar: z.string().max(120000).regex(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/).nullable().optional(),
});
const activityId = /^[a-zA-Z0-9_-]{1,80}$/;

export function mountSocial(app, db, auth) {
  const account = requireAccount(auth);
  db.exec(`
    CREATE TABLE IF NOT EXISTS social_profiles (
      owner TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,
      alias TEXT NOT NULL, avatar TEXT, discoverable INTEGER NOT NULL DEFAULT 0, featured INTEGER
    );
    CREATE TABLE IF NOT EXISTS social_follows (
      follower TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
      person TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
      PRIMARY KEY(follower, person), CHECK(follower <> person)
    );
    CREATE INDEX IF NOT EXISTS social_followers ON social_follows(person);
    CREATE TABLE IF NOT EXISTS social_blocks (
      owner TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
      person TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
      PRIMARY KEY(owner, person), CHECK(owner <> person)
    );
    CREATE TABLE IF NOT EXISTS shared_workouts (
      owner TEXT NOT NULL, id TEXT NOT NULL, route TEXT,
      PRIMARY KEY(owner, id),
      FOREIGN KEY(owner, id) REFERENCES workouts(owner,id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS notified_medals (
      owner TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
      km INTEGER NOT NULL, PRIMARY KEY(owner,km)
    );
  `);

  const identity = `u.id, COALESCE(u.username, '') AS handle,
    COALESCE(p.alias, u.username, 'Rider') AS alias, p.avatar`;
  const joins = "FROM user u LEFT JOIN social_profiles p ON p.owner=u.id";
  db.function("qstride_lower", { deterministic: true }, (value) => value?.toLowerCase() ?? "");
  const personById = db.prepare(`SELECT ${identity}, p.discoverable, p.featured ${joins} WHERE u.id=?`);
  const search = db.prepare(`
    SELECT ${identity} ${joins}
    WHERE u.id<>? AND p.discoverable=1 AND (u.username LIKE ? ESCAPE '\\' OR qstride_lower(p.alias) LIKE ? ESCAPE '\\')
      AND NOT EXISTS (SELECT 1 FROM social_blocks WHERE (owner=? AND person=u.id) OR (owner=u.id AND person=?))
    ORDER BY p.alias COLLATE NOCASE, u.id LIMIT 30
  `);
  const listQuery = (followerList) => `
    ${joins}
    JOIN social_follows f ON f.${followerList ? "follower" : "person"}=u.id
    WHERE f.${followerList ? "person" : "follower"}=? AND p.discoverable=1
      AND NOT EXISTS (SELECT 1 FROM social_blocks WHERE (owner=? AND person=u.id) OR (owner=u.id AND person=?))
  `;
  const list = (query) => db.prepare(`SELECT ${identity} ${query} ORDER BY p.alias COLLATE NOCASE, u.id LIMIT 100`);
  const followers = list(listQuery(true));
  const following = list(listQuery(false));
  const followerCount = db.prepare("SELECT COUNT(*) AS count FROM social_follows WHERE person=?");
  const followingCount = db.prepare("SELECT COUNT(*) AS count FROM social_follows WHERE follower=?");
  const listBlocks = db.prepare("SELECT person FROM social_blocks WHERE owner=? ORDER BY person");
  const deleteBlock = db.prepare("DELETE FROM social_blocks WHERE owner=? AND person=?");
  const blockQuery = db.prepare("SELECT 1 FROM social_blocks WHERE (owner=? AND person=?) OR (owner=? AND person=?)");
  const blocked = (a, b) => Boolean(blockQuery.get(a, b, b, a));
  const putBlock = db.prepare("INSERT OR IGNORE INTO social_blocks(owner, person) VALUES(?,?)");
  const follow = db.prepare("INSERT OR IGNORE INTO social_follows(follower, person) VALUES(?,?)");
  const unfollow = db.prepare("DELETE FROM social_follows WHERE follower=? AND person=?");
  const follows = db.prepare("SELECT 1 FROM social_follows WHERE follower=? AND person=?");
  const totals = db.prepare("SELECT COALESCE(SUM(distance),0) AS distance FROM workouts WHERE owner=?");
  const notifyMedal = db.prepare("INSERT OR IGNORE INTO notified_medals(owner,km) VALUES(?,?)");
  const activityList = db.prepare(`
    SELECT w.id, w.workout, w.finished, w.distance, share.route IS NOT NULL AS hasRoute
    FROM shared_workouts share JOIN workouts w USING(owner,id)
    WHERE share.owner=? ORDER BY w.finished DESC LIMIT 50
  `);
  const workoutById = db.prepare("SELECT workout, route FROM workouts WHERE owner=? AND id=?");
  const publish = db.prepare(`
    INSERT INTO shared_workouts(owner,id,route) VALUES(?,?,?)
    ON CONFLICT(owner,id) DO UPDATE SET route=excluded.route
  `);
  const unpublish = db.prepare("DELETE FROM shared_workouts WHERE owner=? AND id=?");
  const published = db.prepare("SELECT route FROM shared_workouts WHERE owner=? AND id=?");
  const updateProfile = db.prepare(`
    INSERT INTO social_profiles(owner,alias,discoverable,featured,avatar) VALUES(?,?,?,?,?)
    ON CONFLICT(owner) DO UPDATE SET alias=excluded.alias, discoverable=excluded.discoverable,
      featured=excluded.featured, avatar=excluded.avatar
  `);

  function person(id) {
    const row = personById.get(id);
    if (!row) return null;
    const { featured, discoverable, ...identity } = row;
    return identity;
  }
  function canSee(owner, id) {
    const target = personById.get(id);
    return target && (id === owner || (target.discoverable && !blocked(owner,id)));
  }
  function card(owner, id) {
    const { featured, discoverable, ...identity } = personById.get(id);
    const { distance } = totals.get(id);
    return {
      ...identity, discoverable: Boolean(discoverable),
      featured: featured && distance >= featured * 1000 ? featured : null,
      distance: id === owner ? distance : 0,
      followers: followerCount.get(id).count, following: followingCount.get(id).count,
      follows: Boolean(follows.get(owner,id)),
      workouts: activityList.all(id).map(({ id, workout, finished, distance, hasRoute }) => {
        const { sport, name } = JSON.parse(workout).session;
        const day = new Date(finished + 5 * 3600000).toISOString().slice(0,10);
        return { id, sport, name, day, distance, hasRoute: Boolean(hasRoute) };
      }),
    };
  }
  function transaction(change) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = change();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
  const inbox = mountInbox(app, db, account, { person, canSee, blocked, transaction });
  function recordMedals(owner) {
    const { distance } = totals.get(owner);
    for (const medal of medals) {
      if (distance < medal.km * 1000) break;
      const event = transaction(() => notifyMedal.run(owner,medal.km).changes
        ? inbox.record(owner,null,"medal","Distance medal earned · " + medal.km + " km")
        : null);
      inbox.deliver(event);
    }
  }
  const ownerOf = (res) => res.locals.account.id;

  app.get("/api/social/search", account, (req,res) => {
    const owner = ownerOf(res);
    const term = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (term.length < 2 || term.length > 24) return res.json([]);
    const pattern = "%" + term.toLowerCase().replace(/[\\%_]/g, "\\$&") + "%";
    res.json(search.all(owner, pattern, pattern, owner, owner));
  });
  app.get("/api/social/me", account, (_req,res) => res.json(card(ownerOf(res),ownerOf(res))));
  app.put("/api/social/me", account, (req,res) => {
    const owner = ownerOf(res);
    const parsed = profileInput.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Use a valid nickname and a small JPEG avatar." });
    const { alias, discoverable, featured, avatar } = parsed.data;
    if (featured !== null && (!medals.some((medal) => medal.km === featured) || totals.get(owner).distance < featured * 1000))
      return res.status(400).json({ error: "This medal has not been earned yet." });
    updateProfile.run(owner, alias, Number(discoverable), featured, avatar === undefined ? person(owner).avatar : avatar);
    res.json(card(owner,owner));
  });
  app.get("/api/social/people/:id", account, (req,res) => {
    const owner = ownerOf(res);
    const { id } = req.params;
    if (!canSee(owner,id)) return res.status(404).json({ error: "This profile is unavailable." });
    res.json(card(owner,id));
  });
  app.get("/api/social/people/:id/:list", account, (req,res) => {
    const owner = ownerOf(res);
    const { id, list } = req.params;
    if (!canSee(owner,id) || !["followers","following"].includes(list)) return res.sendStatus(404);
    res.json((list === "followers" ? followers : following).all(id,owner,owner));
  });
  app.put("/api/social/people/:id/follow", account, (req,res) => {
    const owner = ownerOf(res);
    const { id } = req.params;
    if (owner === id || !canSee(owner,id)) return res.sendStatus(404);
    if (typeof req.body?.follow !== "boolean") return res.sendStatus(400);
    let event;
    if (req.body.follow) {
      event = transaction(() => follow.run(owner,id).changes
        ? inbox.record(id,owner,"follow","New follower") : null);
    } else {
      unfollow.run(owner,id);
    }
    inbox.deliver(event);
    res.json(card(owner,id));
  });
  app.put("/api/social/people/:id/block", account, (req,res) => {
    const owner = ownerOf(res);
    const { id } = req.params;
    if (owner === id || !person(id)) return res.sendStatus(404);
    transaction(() => {
      putBlock.run(owner,id);
      unfollow.run(owner,id);
      unfollow.run(id,owner);
      inbox.close(owner,id);
    });
    res.sendStatus(204);
  });
  app.get("/api/social/blocked", account, (_req,res) => {
    const ids = listBlocks.all(ownerOf(res));
    res.json(ids.map((row) => person(row.person)));
  });
  app.delete("/api/social/people/:id/block", account, (req,res) => {
    deleteBlock.run(ownerOf(res),req.params.id);
    res.sendStatus(204);
  });
  app.get("/api/social/shared/:id", account, (req,res) => {
    const row = published.get(ownerOf(res),req.params.id);
    res.json({ shared: Boolean(row), hasRoute: Boolean(row?.route) });
  });
  app.put("/api/social/shared/:id", account, (req,res) => {
    const owner = ownerOf(res);
    const { id } = req.params;
    if (!activityId.test(id)) return res.sendStatus(400);
    const row = workoutById.get(owner,id);
    if (!row) return res.status(409).json({ error: "Sync this activity before sharing it." });
    if (!personById.get(owner).discoverable) return res.status(409).json({ error: "Enable your community profile before sharing." });
    let safeRoute = null;
    if (req.body?.withRoute === true) {
      const { session } = JSON.parse(row.workout);
      const route = req.body.route ?? (row.route && JSON.parse(row.route));
      const validated = readWorkoutRoute(route, session);
      if (!validated?.length) return res.status(400).json({ error: "A GPS track is needed to share the map." });
      const groups = sections(validated,true).filter((group) => group.length > 1);
      if (!groups.length) return res.status(400).json({ error: "The route is too short to show after hiding both ends." });
      // Publish geometry only. Exact sample times, elevations and GPS accuracy stay private.
      safeRoute = JSON.stringify(groups.map((group) => group.map(({ lat, lon }, i) =>
        ({ lat, lon, t: i, alt: null, acc: 0, seg: 0 }))));
    }
    publish.run(owner,id,safeRoute);
    res.json({ shared: true, hasRoute: Boolean(safeRoute) });
  });
  app.delete("/api/social/shared/:id", account, (req,res) => {
    unpublish.run(ownerOf(res),req.params.id);
    res.sendStatus(204);
  });
  app.get("/api/social/routes/:owner/:id", account, (req,res) => {
    const { owner, id } = req.params;
    const row = canSee(ownerOf(res),owner) && published.get(owner,id);
    if (!row?.route) return res.sendStatus(404);
    res.type("json").send(row.route);
  });
  return { recordMedals };
}
