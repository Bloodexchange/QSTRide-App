import * as SQLite from "expo-sqlite";
import type { Session, Fix, Reading } from "../domain/model";
let conn: SQLite.SQLiteDatabase | undefined;
let owner = "";
function db() {
  if (conn) return conn;
  const d = SQLite.openDatabaseSync("qstride.db");
  d.execSync(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,sport TEXT,name TEXT,start INTEGER,end INTEGER,state TEXT,seg INTEGER,since INTEGER,elapsed INTEGER,star INTEGER,owner TEXT NOT NULL DEFAULT '');
    CREATE UNIQUE INDEX IF NOT EXISTS active_session ON sessions((1)) WHERE state!='saved';
    CREATE TABLE IF NOT EXISTS fixes(id TEXT REFERENCES sessions(id) ON DELETE CASCADE,t INTEGER,lat REAL,lon REAL,alt REAL,acc REAL,seg INTEGER,PRIMARY KEY(id,t));
    CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY,v TEXT);
    CREATE TABLE IF NOT EXISTS readings(id TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,v TEXT);`);
  if (!d.getAllSync<{ name: string }>("PRAGMA table_info(sessions)").some((column) => column.name === "owner"))
    d.execSync("ALTER TABLE sessions ADD COLUMN owner TEXT NOT NULL DEFAULT ''");
  d.execSync("CREATE INDEX IF NOT EXISTS sessions_owner ON sessions(owner,start DESC)");
  conn = d;
  return d;
}
const readSetting = (key: string) =>
  db().getFirstSync<{ v: string }>("SELECT v FROM settings WHERE k=?", key)?.v;
const writeSetting = (key: string, value: string) =>
  db().runSync("INSERT OR REPLACE INTO settings VALUES(?,?)", key, value);
const scoped = (key: string) => owner ? owner + "/" + key : key;
export const repo = {
  setOwner: (id: string) => { owner = id; },
  owner: () => owner,
  reading: (id: string): Reading | undefined => {
    const row = db().getFirstSync<{v:string}>("SELECT v FROM readings WHERE id=?",id);
    return row ? JSON.parse(row.v) : undefined;
  },
  updateReading: (id:string, value:Reading) => db().runSync("INSERT OR REPLACE INTO readings VALUES(?,?)",id,JSON.stringify(value)),
  active: () => db().getFirstSync<Session>("SELECT id,sport,name,start,end,state,seg,since,elapsed,star FROM sessions WHERE owner=? AND state!='saved' LIMIT 1", owner) ?? undefined,
  activeAny: () => db().getFirstSync<Session>("SELECT * FROM sessions WHERE state!='saved' LIMIT 1") ?? undefined,
  sessions: () => db().getAllSync<Session>("SELECT id,sport,name,start,end,state,seg,since,elapsed,star FROM sessions WHERE owner=? ORDER BY start DESC", owner),
  savedHistory: () => db().getAllSync<Session & { routeEnd: number | null; cloud: string | null }>(`
    SELECT s.id,s.sport,s.name,s.start,s.end,s.state,s.seg,s.since,s.elapsed,s.star,
      (SELECT t FROM fixes WHERE id=s.id ORDER BY t DESC LIMIT 1) AS routeEnd,
      settings.v AS cloud
    FROM sessions s
    LEFT JOIN settings ON settings.k=(? || s.id)
    WHERE s.owner=? AND s.state='saved'
    ORDER BY s.start DESC
  `, scoped("cloud/summary."), owner).map(({ routeEnd, cloud, ...s }) => ({
    ...s, routeEnd: routeEnd ?? undefined, cloud: cloud ?? undefined,
  })),
  guestSaved: () => db().getAllSync<Session>("SELECT id,sport,name,start,end,state,seg,since,elapsed,star FROM sessions WHERE owner='' AND state='saved' ORDER BY start DESC"),
  adoptGuest: (id: string) => db().runSync("UPDATE sessions SET owner=? WHERE owner='' AND state='saved' AND id=?", owner, id),
  fixes: (id: string) =>
    db().getAllSync<Fix>("SELECT t,lat,lon,alt,acc,seg FROM fixes WHERE id=? ORDER BY t", id),
  latest: (id: string) =>
    db().getFirstSync<Fix>(
      "SELECT * FROM fixes WHERE id=? ORDER BY t DESC LIMIT 1",
      id,
    ) ?? undefined,
  put: (s: Session) =>
    db().runSync(
      "INSERT INTO sessions(id,sport,name,start,end,state,seg,since,elapsed,star,owner) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,end=excluded.end,state=excluded.state,seg=excluded.seg,since=excluded.since,elapsed=excluded.elapsed,star=excluded.star WHERE sessions.owner=excluded.owner",
      s.id, s.sport, s.name, s.start, s.end, s.state, s.seg, s.since, s.elapsed, s.star, owner,
    ),
  add: (id: string, p: Fix) =>
    db().runSync(
      "INSERT OR IGNORE INTO fixes VALUES(?,?,?,?,?,?,?)",
      id, p.t, p.lat, p.lon, p.alt, p.acc, p.seg,
    ),
  addRoute: (id: string, points: Fix[]) => { for (const point of points) repo.add(id, point); },
  remove: (id: string) => db().runSync("DELETE FROM sessions WHERE id=? AND owner=?", id, owner),
  setting: () => readSetting(scoped("prefs")),
  configure: (value: string) => writeSetting(scoped("prefs"), value),
  cloudGet: (key: string) => readSetting(scoped("cloud/" + key)),
  cloudSet: (key: string, value: string) => writeSetting(scoped("cloud/" + key), value),
  atomic: (fn: () => void) => db().withTransactionSync(fn),
};
