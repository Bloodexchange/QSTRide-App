// Exercise the native adapter's real SQL against a temporary SQLite database.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import vm from "node:vm";
import ts from "typescript";
import * as model from "../src/domain/model.ts";
function load(file, deps) {
  const code = ts.transpileModule(
    readFileSync(new URL(file, import.meta.url), "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText;
  const exports = {};
  vm.runInNewContext(code, {
    exports,
    Date,
    Math,
    require: (key) => {
      if (!(key in deps)) throw Error(key);
      return deps[key];
    },
  });
  return exports;
}
test("native SQL and recorder lifecycle with controlled location deliveries", async () => {
  const db = new DatabaseSync(":memory:");
  const adapter = {
    execSync: (sql) => db.exec(sql),
    getAllSync: (q, ...p) => db.prepare(q).all(...p),
    getFirstSync: (q, ...p) => db.prepare(q).get(...p),
    runSync: (q, ...p) => db.prepare(q).run(...p),
    withTransactionSync: (fn) => {
      db.exec("BEGIN");
      try {
        fn();
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
  };
  const { repo } = load("../src/data/db.ts", {
    "expo-sqlite": { openDatabaseSync: () => adapter },
  });
  let callback,
    registered = false,
    allowed = false, background = true, watching = false;
  const task = load("../src/data/task.ts", {
    "./db": { repo },
    "../domain/model": model,
    "expo-task-manager": {
      isTaskDefined: () => false,
      defineTask: (_, fn) => {
        callback = fn;
      },
    },
  });
  const location = {
    Accuracy: { High: 4 },
    ActivityType: { Fitness: 3 },
    requestForegroundPermissionsAsync: async () => ({ granted: allowed }),
    requestBackgroundPermissionsAsync: async () => ({ granted: background }),
    watchPositionAsync: async () => {watching=true; return {remove(){watching=false}};},
    hasStartedLocationUpdatesAsync: async () => registered,
    startLocationUpdatesAsync: async () => {
      registered = true;
    },
    stopLocationUpdatesAsync: async () => {
      registered = false;
    },
  };
  const loadTracker = () => load("../src/data/tracker.ts", {
    "./db": { repo },
    "./task": task,
    "./locationWatcher": {watchForeground: location.watchPositionAsync},
    "react-native": { Platform: { OS: "android" } },
    "expo-location": location,
  });
  let track = loadTracker();
  await assert.rejects(track.start("Walking"));
  assert.equal(repo.sessions().length, 0);
  allowed = true;
  await track.start("Walking");
  assert.ok(registered);
  const s = track.active();
  await assert.rejects(track.start("Running"));
  const coords = {
    latitude: 0,
    longitude: 0,
    accuracy: 3,
    altitude: 100,
    altitudeAccuracy: 1,
  };
  callback({ data: { locations: [{ timestamp: s.since, coords }] } });
  assert.equal(repo.fixes(s.id).length, 1);
  await callback({data:{locations:[{timestamp:s.since+500,coords:{...coords,speed:0}}]}});
  assert.equal(repo.fixes(s.id).length,1);
  assert.equal(repo.reading(s.id).t,s.since+500);
  assert.equal(repo.reading(s.id).speed,0);
  await callback({data:{locations:[{timestamp:s.since+1000,coords:{...coords,longitude:1,speed:90}}]}});
  assert.equal(repo.reading(s.id).t,s.since+500, "a jump must not move the live GPS marker");
  assert.equal(repo.fixes(s.id).length,1);
  await track.pause();
  assert.equal(registered, false);
  callback({ data: { locations: [{ timestamp: s.since + 1000, coords }] } });
  assert.equal(repo.fixes(s.id).length, 1);
  await track.resume();
  assert.equal(track.active().seg, 1);
  await track.recover();
  assert.equal(track.active().state, "recording");
  const resumed = track.active();
  const lastFixTime = resumed.since + 1000;
  await callback({ data: { locations: [{ timestamp: lastFixTime, coords }] } });
  assert.ok(registered, "native registration survives the simulated runtime restart");
  track = loadTracker();
  await track.recover();
  assert.equal(track.active().state, "paused");
  assert.equal(track.active().elapsed, resumed.elapsed + 1000);
  assert.equal(repo.fixes(s.id).length, 2);
  assert.equal(registered, false);
  await track.resume();
  assert.equal(track.active().seg, 2);
  assert.ok(registered);
  await track.finish();
  track.save();
  assert.equal(track.active(), undefined);
  assert.equal(repo.sessions()[0].state, "saved");
  const saved = repo.savedHistory()[0];
  assert.equal(saved.id,repo.sessions()[0].id);
  assert.equal(saved.routeEnd,repo.latest(saved.id)?.t);
  repo.cloudSet("summary." + saved.id,"test-summary");
  assert.equal(repo.savedHistory()[0].cloud,"test-summary");
  repo.remove(s.id);
  assert.equal(repo.fixes(s.id).length, 0);
  background = false;
  await track.start("Hiking");
  assert.equal(track.foregroundOnly(), true);
  assert.equal(registered, false);
  await track.recover();
  assert.equal(track.active().state, "recording");
  await track.discard();
  assert.equal(watching, false);
  assert.equal(track.active(), undefined);
  db.close();
});
