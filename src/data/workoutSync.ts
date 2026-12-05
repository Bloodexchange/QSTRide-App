import { create } from "zustand";
import { metrics, type Fix, type Session } from "../domain/model";
import type { CloudWorkout, Summary, WorkoutUpload } from "../domain/account";
import { repo } from "./db";
import { api } from "./accountClient";

type Change = { deleted: boolean; token: string };
const getQueue = (): Record<string, Change> => JSON.parse(repo.cloudGet("pending") || "{}");
const setQueue = (queue: Record<string, Change>) => repo.cloudSet("pending", JSON.stringify(queue));
export const routesBackup = () => repo.cloudGet("routes") === "enabled";

export const useWorkoutSync = create(() => ({
  revision: 0,
  lastSync: 0,
  state: "idle" as "idle" | "syncing" | "synced" | "error",
  error: "",
}));

function notify() {
  useWorkoutSync.setState((state) => ({ revision: state.revision + 1 }));
}

function mark(id: string, deleted = false) {
  if (!repo.owner()) return;
  const queue = getQueue();
  queue[id] = { deleted, token: Date.now().toString(36) + Math.random().toString(36).slice(2) };
  setQueue(queue);
}

export function saveWorkout(session: Session) {
  repo.atomic(() => {
    repo.put(session);
    mark(session.id);
  });
  notify();
}

export function deleteWorkout(id: string) {
  repo.atomic(() => {
    mark(id, true);
    repo.remove(id);
  });
  notify();
}

export function importGuestWorkouts() {
  if (!repo.owner()) return;
  repo.atomic(() => {
    for (const { id } of repo.guestSaved()) {
      repo.adoptGuest(id);
      mark(id);
    }
  });
  notify();
}

export function setRoutesBackup(enabled: boolean) {
  repo.atomic(() => {
    repo.cloudSet("routes", enabled ? "enabled" : "disabled");
    if (enabled) {
      for (const session of repo.sessions()) {
        if (session.state === "saved" && repo.latest(session.id)) mark(session.id);
      }
    }
  });
  notify();
}

export function workoutSummary(id: string, points = repo.fixes(id)) {
  const cached = points.length === 0 && repo.cloudGet("summary." + id);
  if (cached) return { ...(JSON.parse(cached) as Summary), speeds: [] };
  return metrics(points);
}

function payload(session: Session): WorkoutUpload {
  const points = repo.fixes(session.id);
  const { speeds, ...summary } = workoutSummary(session.id, points);
  return {
    session: { ...session, name: session.name.slice(0, 120), state: "saved", end: session.end ?? session.start + session.elapsed },
    summary,
    ...(routesBackup() && points.length ? { route: points } : {}),
  };
}

const running = new Map<string, Promise<void>>();
export function syncWorkouts(owner: string) {
  if (running.has(owner)) return running.get(owner);
  if (repo.owner() !== owner) return;
  const sync = runSync(owner).finally(() => running.delete(owner));
  running.set(owner, sync);
  return sync;
}

async function runSync(owner: string) {
  const current = () => repo.owner() === owner;
  useWorkoutSync.setState({ state: "syncing", error: "" });
  try {
    for (const [id, change] of Object.entries(getQueue())) {
      if (!current()) return;
      const session = repo.sessions().find((item) => item.id === id && item.state === "saved");
      if (change.deleted || !session) {
        await api("workouts/" + id, owner, { method: "DELETE" });
      } else {
        await api("workouts/" + id, owner, { method: "PUT", body: JSON.stringify(payload(session)) });
      }
      if (!current()) return;
      const queue = getQueue();
      if (queue[id]?.token === change.token) {
        delete queue[id];
        setQueue(queue);
      }
    }
    const workouts = await api<CloudWorkout[]>("workouts", owner);
    if (!current()) return;
    const byId = new Map(workouts.map((workout) => [workout.session.id, workout]));
    const local = new Map(repo.sessions().map((item) => [item.id, item]));
    let changed = false;
    repo.atomic(() => {
      const pending = getQueue();
      for (const [id, session] of local) {
        if (session.state === "saved" && !pending[id] && !byId.has(id)) {
          repo.remove(id);
          changed = true;
        }
      }
      for (const [id, workout] of byId) {
        if (pending[id]) continue;
        const serialized = JSON.stringify(workout.summary);
        if (JSON.stringify(local.get(id)) !== JSON.stringify(workout.session)) {
          repo.put(workout.session);
          changed = true;
        }
        if (repo.cloudGet("summary." + id) !== serialized) {
          repo.cloudSet("summary." + id, serialized);
          changed = true;
        }
      }
    });
    if (changed) notify();
    changed = false;
    for (const [id, workout] of byId) {
      if (!current()) return;
      if (!workout.hasRoute || repo.latest(id) || getQueue()[id]) continue;
      const points = await api<Fix[]>("workouts/" + id + "/route", owner);
      if (!current()) return;
      if (!getQueue()[id] && !repo.latest(id)) {
        repo.atomic(() => repo.addRoute(id, points));
        changed = true;
      }
    }
    if (changed) notify();
    useWorkoutSync.setState({ state: "synced", lastSync: Date.now() });
  } catch (error) {
    if (current()) useWorkoutSync.setState({
      state: "error",
      error: error instanceof Error ? error.message : "Sync unavailable.",
    });
  }
}
