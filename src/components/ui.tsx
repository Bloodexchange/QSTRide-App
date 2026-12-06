import React from "react";
import {
  Text,
  View,
  Pressable,
  StyleSheet,
  Platform,
  TextStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { create } from "zustand";
import Animated, { interpolateColor, useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion,
  useSharedValue, withTiming } from "react-native-reanimated";
import { motionEaseOut } from "./motion";
import { PageSection, useScreenMotion, useSelectionMotion } from "./ScreenMotion";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const defaults = {
  light: false,
  name: "Athlete",
  imperial: false,
  privateEnds: true,
  sport: "Cycling",
  goal: 25000,
};
export const usePrefs = create(() => ({ ...defaults }));
export function resetPrefs(saved?: string) {
  usePrefs.setState({ ...defaults, ...(saved ? JSON.parse(saved) : {}) }, true);
}
export function usePalette() {
  const light = usePrefs((x) => x.light);
  return light
    ? {
        bg: "#F4F5EF",
        card: "#FFFFFF",
        ink: "#181C15",
        muted: "#56604F",
        line: "#CDD2C6",
        inputLine: "#72796B",
        accent: "#416000",
      }
    : {
        bg: "#0A0A0B",
        card: "#1C1C1F",
        ink: "#FFFFFF",
        muted: "#ABAEA6",
        line: "#343632",
        inputLine: "#7D8574",
        accent: "#C5FF38",
      };
}
export function T({
  children,
  size = 16,
  muted = false,
  bold = false,
  style,
}: {
  children: React.ReactNode;
  size?: number;
  muted?: boolean;
  bold?: boolean;
  style?: TextStyle;
}) {
  const c = usePalette();
  return (
    <Text
      style={[
        {
          color: muted ? c.muted : c.ink,
          fontSize: size,
          fontWeight: bold ? "800" : "400",
          letterSpacing: size > 32 ? -1.6 : 0,
          fontVariant: ["tabular-nums"],
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
export function Page({ children }: { children: React.ReactNode }) {
  const c = usePalette();
  const light = usePrefs((x) => x.light);
  const { timeline,reduced } = useScreenMotion();
  const scroll = useSharedValue(0);
  const extent = useSharedValue(0);
  const viewport = useSharedValue(0);
  const trackScroll = useAnimatedScrollHandler((event) => { scroll.value = event.contentOffset.y; });
  const progress = useAnimatedStyle(() => {
    const distance = extent.value - viewport.value;
    return { opacity: distance > 0 ? 0.85 : 0,
      transform: [{ scaleX: distance > 0 ? Math.min(1,Math.max(0,scroll.value / distance)) : 0 }] };
  });
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: c.bg }}
    >
      <StatusBar style={light ? "dark" : "light"} />
      <View style={{ flex: 1 }}>
      <Animated.ScrollView testID="page-scroll"
        onScroll={reduced ? undefined : trackScroll}
        scrollEventThrottle={16}
        onLayout={(event) => { viewport.value = event.nativeEvent.layout.height; }}
        onContentSizeChange={(_,height) => { extent.value = height; }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          width: "100%",
          maxWidth: 760,
          alignSelf: "center",
          padding: 20,
          paddingBottom: 40,
          gap: 18,
        }}
      >
        {React.Children.map(children,(child,index) => child == null || typeof child === "boolean" ? null :
          <PageSection timeline={timeline} reduced={reduced} order={index} scroll={scroll} viewport={viewport}>
            {child}
          </PageSection>)}
      </Animated.ScrollView>
      {!reduced && <Animated.View pointerEvents="none" testID="page-scroll-progress" style={[{
        position: "absolute", top: 0, left: 0, width: "100%", height: 3,
        transformOrigin: "left center", backgroundColor: c.accent,
      },progress]} />}
      </View>
    </SafeAreaView>
  );
}
export function Card({ children }: { children: React.ReactNode }) {
  return (
    <View
      style={{
        padding: 20,
        borderRadius: 20,
        backgroundColor: usePalette().card,
        gap: 12,
      }}
    >
      {children}
    </View>
  );
}
export function B({
  title,
  onPress,
  active = false,
  disabled = false,
  selected,
}: {
  title: string;
  onPress: () => void;
  active?: boolean;
  disabled?: boolean;
  selected?: boolean;
}) {
  const c = usePalette();
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const selection = useSelectionMotion(active);
  const press = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    backgroundColor: interpolateColor(selection.value,[0,1],[c.card,"#C5FF38"]),
    borderColor: interpolateColor(selection.value,[0,1],[c.line,"#C5FF38"]),
  }),[c.card,c.line]);
  const foreground = useAnimatedStyle(() => ({
    color: interpolateColor(selection.value,[0,1],[c.ink,"#101308"]),
  }),[c.ink]);
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled, ...(selected === undefined ? {} : { selected }) }}
      {...(Platform.OS === "web" && selected !== undefined ? { "aria-pressed": selected } : {})}
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => { if (!reduced) scale.value = withTiming(0.95,{ duration: 100, easing: motionEaseOut }); }}
      onPressOut={() => { if (!reduced) scale.value = withTiming(1,{ duration: 150, easing: motionEaseOut }); }}
      style={[
        {
        minHeight: 48,
        borderWidth: 1,
        borderRadius: 14,
        paddingHorizontal: 15,
        alignItems: "center",
        justifyContent: "center",
        opacity: disabled ? 0.45 : 1,
        },press,
      ]}
    >
      <Animated.Text style={[{ fontSize: 14, fontWeight: "800" },foreground]}>
        {selected ? "✓ " : ""}{title}
      </Animated.Text>
    </AnimatedPressable>
  );
}
export const row = {
  flexDirection: "row",
  alignItems: "center",
  flexWrap: "wrap",
  gap: 8,
} as const;
export const sports = ["Cycling", "Running", "Walking", "Hiking"];
