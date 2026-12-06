import React from "react";
import { Tabs } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import {
  House,
  Compass,
  CircleDot,
  List,
  UserRound,
  Trophy,
  MessageCircle,
  type LucideIcon,
} from "../src/components/icons";
import { Platform, View, Image, useWindowDimensions } from "react-native";
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
} from "react-native-reanimated";
import { repo } from "../src/data/db";
import { recover } from "../src/data/tracker";
import { T, B, usePalette, usePrefs } from "../src/components/ui";
import { AccountProvider, useAccount } from "../src/data/AccountProvider";
import { useCommunityEvents, useInbox } from "../src/data/communityEvents";
import { useSelectionMotion } from "../src/components/ScreenMotion";
export default function Layout() {
  return <AccountProvider><AppTabs /></AccountProvider>;
}
function AppTabs() {
  const { user } = useAccount();
  const compact = useWindowDimensions().width < 360;
  const c = usePalette();
  const [ready, setReady] = React.useState(false),
    [error, setError] = React.useState(""),
    reduced = useReducedMotion();
  useCommunityEvents(ready ? user?.id ?? "" : "");
  const unread = useInbox((state) => state.owner === user?.id ? state.inbox?.unread : 0);
  async function load() {
    try {
      setError("");
      const saved = repo.setting();
      if (saved) usePrefs.setState(JSON.parse(saved));
      await recover();
      setReady(true);
    } catch (e) {
      setError(String(e));
    }
  }
  React.useEffect(() => {
    void load();
  }, []);
  if (!ready)
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: c.bg,
          alignItems: "center",
          justifyContent: "center",
          gap: 12,
        }}
      >
        <Animated.View entering={reduced ? undefined : FadeIn.duration(180)}>
          <Image
            source={require("../assets/icon.png")}
            style={{ width: 84, height: 84 }}
          />
        </Animated.View>
        <T>{error || "Opening your activity log…"}</T>
        {!!error && <B title="Retry" onPress={load} />}
      </View>
    );
  return (
    <GestureHandlerRootView key={user?.id || "guest"} style={{ flex: 1 }}>
      <Tabs
        backBehavior="history"
        screenOptions={{
          headerShown: false,
          animation: "none",
          freezeOnBlur: Platform.OS !== "web",
          sceneStyle: { backgroundColor: c.bg },
          tabBarActiveTintColor: c.ink,
          tabBarInactiveTintColor: c.muted,
          tabBarHideOnKeyboard: true,
          tabBarStyle: { minHeight: 60, paddingVertical: 4, backgroundColor: c.bg, borderTopColor: c.line },
          tabBarLabelStyle: { fontWeight: "700", fontSize: compact ? 9 : 10 },
        }}
      >
        {(["index", "explore", "activities", "record", "leaderboard", "community", "profile"] as const).map(
          (name, i) => {
            const Icon = [House, Compass, List, CircleDot, Trophy, MessageCircle, UserRound][i];
            return (
              <Tabs.Screen
                key={name}
                name={name}
                options={{
                  title: ["Home", "Explore", compact ? "Log" : "Activities", "Record", "Ranks", "Inbox", "Profile"][
                    i
                  ],
                  tabBarBadge: name === "community" && unread ? Math.min(unread,99) : undefined,
                  tabBarIcon: ({ color,focused }) =>
                    <TabIcon Icon={Icon} color={color} selected={focused} compact={compact} record={name === "record"} />,
                }}
              />
            );
          },
        )}
        <Tabs.Screen name="account" options={{ href: null }} />
        <Tabs.Screen name="details" options={{ href: null }} />
        <Tabs.Screen name="chat" options={{ href: null, tabBarStyle: { display: "none" } }} />
        {(["person", "people", "edit-community", "shared-route"] as const).map((name) =>
          <Tabs.Screen key={name} name={name} options={{ href: null }} />)}
      </Tabs>
    </GestureHandlerRootView>
  );
}

function TabIcon({ Icon,color,selected,record,compact }: {
  Icon: LucideIcon; color: string; selected: boolean; record: boolean; compact: boolean;
}) {
  const c = usePalette();
  const progress = useSelectionMotion(selected);
  const ink = record ? "#101308" : selected ? c.accent : color;
  const highlight = useAnimatedStyle(() => ({
    opacity: progress.value * (record ? 0.9 : 0.22),
    transform: [{ scaleX: 0.72 + progress.value * 0.28 }],
  }),[record]);
  const lift = useAnimatedStyle(() => ({
    transform: [{ translateY: -2 * progress.value },{ scale: 1 + progress.value * 0.12 }],
  }));
  return <View style={{
    width: compact ? 34 : 40, height: 29, alignItems: "center", justifyContent: "center",
    borderRadius: 13, backgroundColor: record ? "#C5FF38" : "transparent",
  }}>
    <Animated.View pointerEvents="none" style={[{
      position: "absolute", top: 0, bottom: 0, left: 0, right: 0, borderRadius: 13,
      backgroundColor: record ? "#E1FF8A" : c.accent,
    },highlight]} />
    <Animated.View style={lift}><Icon size={record ? 23 : 21} color={ink} /></Animated.View>
  </View>;
}
