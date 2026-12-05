import React from "react";
import {
  Text,
  View,
  Pressable,
  ScrollView,
  StyleSheet,
  Platform,
  TextStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { create } from "zustand";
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
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: c.bg }}
    >
      <StatusBar style={usePrefs((x) => x.light) ? "dark" : "light"} />
      <ScrollView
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
        {children}
      </ScrollView>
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
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled, ...(selected === undefined ? {} : { selected }) }}
      {...(Platform.OS === "web" && selected !== undefined ? { "aria-pressed": selected } : {})}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 48,
        borderWidth: 1,
        borderColor: active ? "#C5FF38" : c.line,
        backgroundColor: active ? "#C5FF38" : c.card,
        borderRadius: 14,
        paddingHorizontal: 15,
        alignItems: "center",
        justifyContent: "center",
        opacity: disabled ? 0.45 : pressed ? 0.72 : 1,
      })}
    >
      <T bold size={14} style={{ color: active ? "#101308" : c.ink }}>
        {selected ? "✓ " : ""}{title}
      </T>
    </Pressable>
  );
}
export const row = {
  flexDirection: "row",
  alignItems: "center",
  flexWrap: "wrap",
  gap: 8,
} as const;
export const sports = ["Cycling", "Running", "Walking", "Hiking"];
