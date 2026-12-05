import { useFocusEffect } from "expo-router";
import React from "react";
import { api } from "./accountClient";

export function useResource<T>(path: string | null, owner: string, interval = 0) {
  const [state, setState] = React.useState<{ path: string; owner: string; data?: T; error?: string }>();
  const [revision, refresh] = React.useReducer((value) => value + 1, 0);
  useFocusEffect(React.useCallback(() => {
    if (!path || !owner) return;
    let active = true;
    let busy = false;
    async function load() {
      if (busy) return;
      busy = true;
      try {
        const data = await api<T>(path!, owner);
        if (active) setState({ path: path!, owner, data });
      } catch (error) {
        if (active) setState((previous) => ({
          path: path!, owner,
          data: previous?.path === path && previous?.owner === owner ? previous.data : undefined,
          error: String(error instanceof Error ? error.message : error),
        }));
      } finally {
        busy = false;
      }
    }
    void load();
    const timer = interval ? setInterval(() => void load(), interval) : undefined;
    return () => { active = false; clearInterval(timer); };
  }, [path, owner, interval, revision]));
  const current = state?.path === path && state?.owner === owner ? state : undefined;
  return { data: current?.data, error: current?.error, refresh };
}

export function json(method: "PUT" | "POST", body: object): RequestInit {
  return { method, body: JSON.stringify(body) };
}
