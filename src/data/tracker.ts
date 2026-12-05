import * as L from "expo-location";
import { Platform } from "react-native";
import { repo } from "./db";
import { TASK, ingest } from "./task";
import {watchForeground} from './locationWatcher';
import { Sport, Session } from "../domain/model";
let watch: L.LocationSubscription | undefined;
let backgroundListening = false;
export const active = repo.active;
export const foregroundOnly = () => !!watch;
async function listen(background: boolean) {
  if (!background) {
    if (!watch)
      watch = await watchForeground(l=>ingest([l]));
    return;
  }
  if (!(await L.hasStartedLocationUpdatesAsync(TASK)))
    await L.startLocationUpdatesAsync(TASK, {
      accuracy: L.Accuracy.High,
      distanceInterval: 5,
      timeInterval: 4000,
      activityType: L.ActivityType.Fitness,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: "QSTRide is recording",
        notificationBody: "Your workout route is being saved on this device.",
      },
    });
  backgroundListening = true;
}
async function permission() {
  if (!(await L.requestForegroundPermissionsAsync()).granted)
    throw Error("Enable location in system settings and try again.");
  return Platform.OS !== "web" && (await L.requestBackgroundPermissionsAsync()).granted;
}
export async function start(sport: Sport) {
  const background = await permission();
  if (repo.activeAny()) throw Error("Open your unfinished activity first.");
  const now = Date.now(),
    s: Session = {
      id:
        "qs-" + now.toString(36) + "-" + Math.random().toString(36).slice(2, 8),
      name: sport + " · " + new Date(now).toLocaleDateString(),
      start: now,
      end: null,
      elapsed: 0,
      since: now,
      state: "recording",
      seg: 0,
      sport,
      star: 0,
    };
  repo.put(s);
  try {
    await listen(background);
  } catch (e) {
    repo.put({ ...s, state: "paused" });
    throw e;
  }
}
async function stop() {
  watch?.remove();
  watch = undefined;
  backgroundListening = false;
  if (Platform.OS !== "web" && (await L.hasStartedLocationUpdatesAsync(TASK)))
    await L.stopLocationUpdatesAsync(TASK);
}
export async function pause() {
  const s = active();
  if (s?.state !== "recording") return;
  repo.put({
    ...s,
    state: "paused",
    elapsed: s.elapsed + Date.now() - s.since,
  });
  await stop();
}
export async function resume() {
  const background = await permission();
  const s = active();
  if (s?.state !== "paused") return;
  repo.put({ ...s, state: "recording", since: Date.now(), seg: s.seg + 1 });
  try {
    await listen(background);
  } catch (e) {
    repo.put(s);
    throw e;
  }
}
export async function finish() {
  await pause();
  const s = active();
  if (s?.state === "paused")
    repo.put({ ...s, state: "finished", end: Date.now() });
}
export async function discard() {
  await pause();
  await stop();
  const s = active();
  if (s) repo.remove(s.id);
}
export function save(commit: (session: Session) => void = repo.put) {
  const s = active();
  if (s?.state === "finished") commit({ ...s, state: "saved" });
}
export async function recover() {
  if (watch || backgroundListening) return;
  // A native task registration can outlive its JavaScript runtime.
  repo.atomic(() => {
    const s = active();
    if (s?.state !== "recording") return;
    const t = repo.reading(s.id)?.t ?? repo.latest(s.id)?.t ?? s.since;
    repo.put({
      ...s,
      state: "paused",
      elapsed: s.elapsed + Math.max(0, t - s.since),
    });
  });
  await stop();
}
