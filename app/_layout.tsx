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
} from "../src/components/icons";
import { Easing, View, Image, useWindowDimensions } from "react-native";
import Animated, {
  FadeIn,
  useReducedMotion,
} from "react-native-reanimated";
import { repo } from "../src/data/db";
import { recover } from "../src/data/tracker";
import { T, B, usePalette, usePrefs } from "../src/components/ui";
import { AccountProvider, useAccount } from "../src/data/AccountProvider";
import { useCommunityEvents, useInbox } from "../src/data/communityEvents";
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
        screenOptions={{
          headerShown: false,
          animation: "fade",
          transitionSpec: { animation: "timing", config: {
            duration: reduced ? 100 : 200, easing: Easing.bezier(0.23,1,0.32,1),
          } },
          sceneStyleInterpolator: ({ current }) => ({
            sceneStyle: {
              opacity: current.progress.interpolate({ inputRange: [-1,0,1], outputRange: [0,1,0] }),
              transform: [{ translateX: current.progress.interpolate({
                inputRange: [-1,0,1], outputRange: reduced ? [0,0,0] : [-12,0,12],
              }) }],
            },
          }),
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
                  tabBarIcon: ({ color }) =>
                    name === "record" ? (
                      <View
                        style={{
                          backgroundColor: "#C5FF38",
                          width: compact ? 35 : 40, height: 28, alignItems: "center", justifyContent: "center",
                          borderRadius: 12,
                        }}
                      >
                        <Icon size={24} color="#101308" />
                      </View>
                    ) : (
                      <Icon size={22} color={color} />
                    ),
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
