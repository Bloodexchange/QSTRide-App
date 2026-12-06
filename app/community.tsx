import { B, Card, Page, T, row } from "../src/components/ui";
import { usePalette } from "../src/components/ui";
import { InboxHeading, PersonRow } from "../src/components/Social";
import { useAccount } from "../src/data/AccountProvider";
import { useResource, json } from "../src/data/socialClient";
import { api } from "../src/data/accountClient";
import { useInbox } from "../src/data/communityEvents";
import { enableNotifications } from "../src/data/notifications";
import type { Thread } from "../src/domain/social";
import { router, useLocalSearchParams } from "expo-router";
import React from "react";
import { Platform, Pressable, View } from "react-native";
import Animated, { FadeInUp, useReducedMotion } from "react-native-reanimated";
import { motionEaseOut } from "../src/components/motion";

const sections = ["Chats","Notifications","News"];
const sectionIn = FadeInUp.duration(180).easing(motionEaseOut);
const releaseNotes = [
  {
    version: "0.5.2", title: "Smoother screens and quicker profile access",
    details: "Navigation animations are more visible. Profile and rider search can retry a failed connection, and the chat media controls stay centred.",
  },
  {
    version: "0.5.1", title: "Smoother navigation",
    details: "Pages and chat panels animate on arrival. Cards ease into view as you scroll, with animation feedback on tabs and buttons.",
  },
  {
    version: "0.5.0", title: "A clearer view of your chats",
    details: "Record is now in the centre of the navigation bar. Chats show who is typing, when your message was read, voice playback in the thread and a preview image on videos.",
  },
  {
    version: "0.4.0", title: "Search and chat from the main tabs",
    details: "Search for riders from Home. Inbox brings chats, notifications and release news together. Accepted conversations support voice messages and short videos.",
  },
  {
    version: "0.3.0", title: "Rider profiles and distance medals",
    details: "Follow riders, publish selected routes and pin a medal earned from your synced distance.",
  },
];

export default function InboxScreen() {
  const { user } = useAccount();
  const c = usePalette();
  const reduced = useReducedMotion();
  const owner = user?.id ?? "";
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const [section, setSection] = React.useState(tab === "Updates" ? "Notifications" : "Chats");
  const [status, setStatus] = React.useState("");
  const inbox = useInbox((state) => state.owner === owner ? state.inbox : null);
  const reloadInbox = useInbox((state) => state.refresh);
  const chats = useResource<Thread[]>(section === "Chats" ? "social/threads" : null, owner, 5000);
  React.useEffect(() => {
    if (tab === "Updates" || tab === "Notifications") setSection("Notifications");
  }, [tab]);

  async function markRead() {
    const recent = inbox?.events[0]?.id;
    if (!recent) return;
    try {
      await api("social/events/read", owner, json("PUT",{ through: recent }));
      reloadInbox();
    } catch (error) { setStatus(String(error)); }
  }

  return <Page>
    <InboxHeading />
    <View style={{ flexDirection: "row", alignItems: "center", borderRadius: 14, padding: 4, gap: 4, backgroundColor: c.card }}>
      {sections.map((item) => {
        const selected = section === item;
        return <Pressable key={item} accessibilityRole="button" accessibilityLabel={item} accessibilityState={{ selected }}
          onPress={() => { setStatus(""); setSection(item); }}
          style={({ pressed }) => ({ flex: item === "Notifications" ? 1.5 : 1, minHeight: 44,
            paddingHorizontal: 4, justifyContent: "center", alignItems: "center", borderRadius: 10,
            backgroundColor: selected ? "#C5FF38" : pressed ? c.line : c.card })}>
          <T bold size={13} style={{ color: selected ? "#101308" : c.ink, textAlign: "center" }}>{item}</T>
        </Pressable>;
      })}
    </View>
    <Animated.View key={section} entering={reduced ? undefined : sectionIn} style={{ gap: 18 }}>
    {section === "News" ? releaseNotes.map((release) => <Card key={release.version}>
      <T muted size={13}>Version {release.version}</T>
      <T bold size={21}>{release.title}</T>
      <T>{release.details}</T>
    </Card>) : !user ? <Card>
      <T bold>{section === "Chats" ? "Sign in to view your chats" : "Sign in to view your notifications"}</T>
      <B title="Sign in" active onPress={() => router.push("/account")} />
    </Card> : section === "Chats" ? <Card>
      {!!chats.error && <T>{chats.error}</T>}
      {!chats.data && !chats.error && <T muted>Loading chats…</T>}
      {chats.data?.length === 0 && <>
        <T muted>Find a rider on Home to send your first message request.</T>
        <B title="Go to Home" onPress={() => router.navigate("/")} />
      </>}
      {chats.data?.map((thread) => <PersonRow key={thread.person.id} person={thread.person} subtitle={
        thread.state === "pending" ? thread.requester === owner ? "Request sent" : "Incoming request"
          : thread.state === "declined" ? "Request declined" : thread.last.text.slice(0,90)
      } onPress={() => router.push({ pathname: "/chat", params: { id: thread.person.id } })} />)}
    </Card> : <Card>
      <View style={{ ...row, justifyContent: "space-between" }}>
        <T bold size={21}>{inbox?.unread ? inbox.unread + " unread" : "Notifications"}</T>
        {inbox?.unread ? <B title="Mark all as read" onPress={() => void markRead()} /> : null}
      </View>
      {inbox?.events.map((event) => <View key={event.id} style={{ gap: 4 }}>
        <T bold={!event.read}>{event.label}</T>
        <T muted size={13}>{new Date(event.created).toLocaleString()}</T>
      </View>)}
      {inbox?.events.length === 0 && <T muted>New followers, message requests and replies will appear here.</T>}
      {!inbox && <B title="Refresh notifications" onPress={reloadInbox} />}
      {Platform.OS !== "web" && <B title="Enable phone notifications" onPress={async () => {
        try { setStatus(await enableNotifications(owner)); } catch (error) { setStatus(String(error)); }
      }} />}
    </Card>}
    {!!status && <View accessibilityRole="alert"><T>{status}</T></View>}
    </Animated.View>
  </Page>;
}
