import { AppState } from "react-native";
import { router } from "expo-router";
import { isDevice } from "expo-device";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import Constants from "expo-constants";
import { api } from "./accountClient";
import { json } from "./socialClient";
import type { InboxEvent } from "../domain/social";

const channel = "community";
const deviceKey = "qstride.push-device";
const lastEvent = (owner: string) => "qstride.alert." + owner;
let registeredOwner = "";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
  }),
});

let seenResponse = "";
export function listenForAlerts(owner: string) {
  function open(response: Notifications.NotificationResponse | null) {
    const notification = response?.notification;
    if (!notification || notification.request.identifier === seenResponse ||
      notification.request.content.data.owner !== owner) return;
    seenResponse = notification.request.identifier;
    router.push({ pathname: "/community", params: { tab: "Updates" } });
  }
  const subscription = Notifications.addNotificationResponseReceivedListener(open);
  void Notifications.getLastNotificationResponseAsync().then(open).catch(() => {});
  return () => subscription.remove();
}

export async function registerNotifications(owner: string) {
  registeredOwner = "";
  if (!(await Notifications.getPermissionsAsync()).granted) return;
  const config = await api<{ push: boolean }>("config");
  const projectId = process.env.EXPO_PUBLIC_QSTRIDE_EAS_PROJECT_ID || Constants.easConfig?.projectId;
  if (!config.push || !projectId || !isDevice) return;
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  await api("social/push", owner, json("PUT", { token }));
  await SecureStore.setItemAsync(deviceKey, token);
  registeredOwner = owner;
}

export async function enableNotifications(owner: string) {
  await Notifications.setNotificationChannelAsync(channel, {
    name: "Community", importance: Notifications.AndroidImportance.DEFAULT,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
  });
  const permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) return "Notifications are off. You can enable them in Android settings.";
  await registerNotifications(owner).catch(() => {});
  return registeredOwner === owner ? "Phone notifications are enabled." :
    "Phone notifications are enabled while QSTRide is open.";
}

export async function notifyNewEvents(owner: string, events: InboxEvent[]) {
  if (!events.length || AppState.currentState !== "active") return;
  const key = lastEvent(owner);
  const seen = await SecureStore.getItemAsync(key);
  const newest = events[0].id;
  if (seen !== null && newest <= Number(seen)) return;
  await SecureStore.setItemAsync(key, String(newest));
  if (seen === null || registeredOwner === owner || !(await Notifications.getPermissionsAsync()).granted) return;
  const incoming = events.filter((event) => event.id > Number(seen) && !event.read);
  if (incoming.length) await Notifications.scheduleNotificationAsync({
    content: {
      title: "QSTRide", body: incoming.length === 1 ? incoming[0].label : incoming.length + " new community updates",
      data: { owner },
    },
    trigger: { channelId: channel },
  });
}

export async function disconnectNotifications(owner: string) {
  const token = await SecureStore.getItemAsync(deviceKey);
  if (token) {
    await api("social/push", owner, { method: "DELETE", body: JSON.stringify({ token }) });
    await SecureStore.deleteItemAsync(deviceKey);
  }
  registeredOwner = "";
  await Notifications.dismissAllNotificationsAsync();
}
