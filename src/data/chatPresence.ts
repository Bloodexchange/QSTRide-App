import React from "react";
import { AppState, Platform } from "react-native";
import { useFocusEffect } from "expo-router";
import { api } from "./accountClient";
import { json } from "./socialClient";

export function useChatPresence(path: string | null, owner: string, accepted: boolean, visibleMessage?: string) {
  const [foreground, setForeground] = React.useState(false);
  const channel = accepted && path && owner ? path + "/presence" : null;
  const reported = React.useRef<string | undefined>(undefined);
  const heartbeat = React.useRef(0);
  const idle = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const updates = React.useRef(Promise.resolve());
  const publish = React.useCallback((typing: boolean) => {
    if (!channel) return;
    updates.current = updates.current.then(async () => {
      if (typing && Date.now() - heartbeat.current > 3000) return;
      await api(channel,owner,json("PUT",{ typing }));
    }).catch(() => {});
  },[channel,owner]);

  const stopTyping = React.useCallback(() => {
    clearTimeout(idle.current);
    if (heartbeat.current) {
      heartbeat.current = 0;
      publish(false);
    }
  },[publish]);

  useFocusEffect(React.useCallback(() => {
    const update = () => {
      const active = Platform.OS === "web" ? !document.hidden : AppState.currentState === "active";
      setForeground(active);
      if (!active) stopTyping();
    };
    const subscription = AppState.addEventListener("change",update);
    if (Platform.OS === "web") document.addEventListener("visibilitychange",update);
    update();
    return () => {
      stopTyping();
      setForeground(false);
      subscription.remove();
      if (Platform.OS === "web") document.removeEventListener("visibilitychange",update);
    };
  },[stopTyping]));

  React.useEffect(() => {
    if (!foreground || !channel || !visibleMessage || reported.current === visibleMessage) return;
    let active = true;
    const sendRead = () => {
      if (!active) return;
      void api(channel,owner,json("PUT",{ read: visibleMessage }))
        .then(() => { if (active) reported.current = visibleMessage; })
        .catch(() => {});
    };
    sendRead();
    const retry = setInterval(() => {
      if (reported.current !== visibleMessage) sendRead();
    },5000);
    return () => { active = false; clearInterval(retry); };
  },[channel,foreground,owner,visibleMessage]);

  function type(value: string) {
    if (!channel || !foreground || !value.trim()) {
      stopTyping();
      return;
    }
    const now = Date.now();
    if (now - heartbeat.current >= 2300) {
      heartbeat.current = now;
      publish(true);
    }
    clearTimeout(idle.current);
    idle.current = setTimeout(stopTyping,3000);
  }

  return { foreground, type, stopTyping };
}
