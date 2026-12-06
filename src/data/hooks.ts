import React from "react";
import { useFocusEffect } from "expo-router";
import { repo } from "./db";
import { useWorkoutSync, workoutSummary } from "./workoutSync";
export function useRefresh(timed = false) {
  const [revision, bump] = React.useReducer((n) => n + 1, 0);
  useFocusEffect(
    React.useCallback(() => {
      bump();
      if (timed) {
        const t = setInterval(bump, 1000);
        return () => clearInterval(t);
      }
    }, [timed]),
  );
  return { revision: revision + useWorkoutSync((state) => state.revision), bump };
}
const summaries = new Map<string, { cloud?: string; routeEnd?: number; stats: ReturnType<typeof workoutSummary> }>();
let cachedOwner = "";

function history() {
  const owner = repo.owner();
  if (cachedOwner !== owner) {
    cachedOwner = owner;
    summaries.clear();
  }
  const saved = repo.savedHistory();
  const live = new Set(saved.map(({ id }) => id));
  for (const id of summaries.keys()) {
    if (!live.has(id)) summaries.delete(id);
  }
  return saved.map(({ routeEnd, cloud, ...session }) => {
      let cached = summaries.get(session.id);
      if (!cached || cached.cloud !== cloud || cached.routeEnd !== routeEnd) {
        cached = { cloud, routeEnd, stats: workoutSummary(session.id) };
        summaries.set(session.id, cached);
      }
      return { ...session, stats: cached.stats };
    });
}

export function useHistory() {
  const { revision } = useRefresh();
  const owner = repo.owner();
  return React.useMemo(history,[owner,revision]);
}
export function distance(m: number, imperial: boolean) {
  return (m / (imperial ? 1609.344 : 1000)).toFixed(2);
}
export function elevation(m: number, imperial: boolean) {
  return Math.round(m * (imperial ? 3.28084 : 1)) + (imperial ? " ft" : " m");
}
export function velocity(v: number, imperial: boolean) {
  return (
    (v * (imperial ? 2.23694 : 3.6)).toFixed(1) +
    " " +
    (imperial ? "mph" : "km/h")
  );
}
