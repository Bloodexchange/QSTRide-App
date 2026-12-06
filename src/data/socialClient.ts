import { useFocusEffect } from "expo-router";
import React from "react";
import { AppState, Platform } from "react-native";
import { apiResource } from "./accountClient";

export function useResource<T>(path: string | null, owner: string, interval = 0) {
  const [state, setState] = React.useState<{ path: string; owner: string; data?: T; error?: string }>();
  const cached = React.useRef<{ path: string; owner: string; etag?: string }>(undefined);
  const [revision, refresh] = React.useReducer((value) => value + 1, 0);
  useFocusEffect(React.useCallback(() => {
    if (!path || !owner) return;
    const controller = new AbortController();
    let busy = false;
    let failures = 0;
    let timer: ReturnType<typeof setTimeout>;
    const visible = () => Platform.OS === "web" ? !document.hidden : AppState.currentState !== "background";
    async function load() {
      if (busy || !visible() || controller.signal.aborted) return;
      clearTimeout(timer);
      busy = true;
      try {
        const found = cached.current;
        const tag = found?.path === path && found?.owner === owner ? found.etag : undefined;
        const result = await apiResource<T>(path!,owner,controller.signal,tag);
        if (controller.signal.aborted) return;
        failures = 0;
        if (result) {
          cached.current = { path: path!, owner, etag: result.etag };
          setState({ path: path!, owner, data: result.data });
        } else {
          setState((previous) => previous?.error ? { ...previous, error: undefined } : previous);
        }
      } catch (error) {
        ++failures;
        if (!controller.signal.aborted) setState((previous) => ({
          path: path!, owner,
          data: previous?.path === path && previous?.owner === owner ? previous.data : undefined,
          error: String(error instanceof Error ? error.message : error),
        }));
      } finally {
        busy = false;
        if (interval && !controller.signal.aborted)
          timer = setTimeout(() => void load(), interval * Math.min(5,1 + failures));
      }
    }
    void load();
    const resume = () => { if (visible()) void load(); };
    const subscription = AppState.addEventListener("change",resume);
    if (Platform.OS === "web") {
      document.addEventListener("visibilitychange",resume);
      window.addEventListener("online",resume);
    }
    return () => {
      controller.abort();
      clearTimeout(timer);
      subscription.remove();
      if (Platform.OS === "web") {
        document.removeEventListener("visibilitychange",resume);
        window.removeEventListener("online",resume);
      }
    };
  }, [path, owner, interval, revision]));
  const current = state?.path === path && state?.owner === owner ? state : undefined;
  return { data: current?.data, error: current?.error, refresh };
}

export function json(method: "PUT" | "POST", body: object): RequestInit {
  return { method, body: JSON.stringify(body) };
}
