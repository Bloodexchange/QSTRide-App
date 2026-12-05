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

export function history() {
  return repo.sessions()
    .filter((session) => session.state === "saved")
    .map((session) => {
      const key = repo.owner() + "/" + session.id;
      const cloud = repo.cloudGet("summary." + session.id);
      const routeEnd = repo.latest(session.id)?.t;
      let cached = summaries.get(key);
      if (!cached || cached.cloud !== cloud || cached.routeEnd !== routeEnd) {
        cached = { cloud, routeEnd, stats: workoutSummary(session.id) };
        summaries.set(key, cached);
      }
      return { ...session, stats: cached.stats };
    });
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
