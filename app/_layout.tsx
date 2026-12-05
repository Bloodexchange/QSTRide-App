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
} from "../src/components/icons";
import { View, Image, useWindowDimensions } from "react-native";
import Animated, {
  FadeIn,
  useReducedMotion,
} from "react-native-reanimated";
import { repo } from "../src/data/db";
import { recover } from "../src/data/tracker";
import { T, B, usePalette, usePrefs } from "../src/components/ui";
import { AccountProvider, useAccount } from "../src/data/AccountProvider";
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
          animation: reduced ? "none" : "fade",
          tabBarActiveTintColor: c.ink,
          tabBarInactiveTintColor: c.muted,
          tabBarStyle: { minHeight: 60, paddingVertical: 4, backgroundColor: c.bg, borderTopColor: c.line },
          tabBarLabelStyle: { fontWeight: "700" },
        }}
      >
        {(["index", "explore", "record", "activities", "leaderboard", "profile"] as const).map(
          (name, i) => {
            const Icon = [House, Compass, CircleDot, List, Trophy, UserRound][i];
            return (
              <Tabs.Screen
                key={name}
                name={name}
                options={{
                  title: ["Home", "Explore", "Record", compact ? "Log" : "Activities", "Ranks", "Profile"][
                    i
                  ],
                  tabBarIcon: ({ color }) =>
                    i === 2 ? (
                      <View
                        style={{
                          backgroundColor: "#C5FF38",
                          paddingHorizontal: 12,
                          borderRadius: 14,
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
      </Tabs>
    </GestureHandlerRootView>
  );
}
