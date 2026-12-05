import React from "react";
import { AppState } from "react-native";
import { create } from "zustand";
import { api } from "./accountClient";
import { listenForAlerts, registerNotifications, notifyNewEvents } from "./notifications";
import type { Inbox } from "../domain/social";

export const useInbox = create<{ owner: string; inbox: Inbox | null; refresh: () => void }>(() => ({
  owner: "", inbox: null, refresh: () => {},
}));

export function useCommunityEvents(owner: string) {
  React.useEffect(() => {
    if (!owner) return;
    let active = true;
    let busy = false;
    async function refresh() {
      if (busy || AppState.currentState === "background") return;
      busy = true;
      try {
        const inbox = await api<Inbox>("social/events",owner);
        if (active) {
          useInbox.setState({ inbox });
          await notifyNewEvents(owner,inbox.events);
        }
      } catch {
        // Keep the most recent inbox visible across a transient connection loss.
      } finally {
        busy = false;
      }
    }
    useInbox.setState({ owner, inbox: null, refresh: () => void refresh() });
    const unsubscribe = listenForAlerts(owner);
    void registerNotifications(owner).catch(() => {});
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });
    void refresh();
    const timer = setInterval(() => void refresh(),6000);
    return () => {
      active = false;
      subscription.remove();
      unsubscribe();
      clearInterval(timer);
      useInbox.setState({ owner: "", inbox: null, refresh: () => {} });
    };
  },[owner]);
}
