import React from "react";
import { AccessibilityInfo, Platform, View, type ViewStyle } from "react-native";
import { useFocusEffect } from "expo-router";
import Animated, {
  cancelAnimation, Easing, interpolate, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { motionEaseOut } from "./motion";

const timing = { duration: 260, easing: motionEaseOut };

export function useScreenMotion() {
  const [reduced, setReduced] = React.useState(() =>
    Platform.OS === "web" && typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  React.useEffect(() => {
    if (Platform.OS === "web") {
      const setting = window.matchMedia("(prefers-reduced-motion: reduce)");
      const change = () => setReduced(setting.matches);
      setting.addEventListener("change",change);
      return () => setting.removeEventListener("change",change);
    }
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (mounted) setReduced(value);
    }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged",setReduced);
    return () => { mounted = false; subscription.remove(); };
  },[]);
  const timeline = useSharedValue(1);
  useFocusEffect(React.useCallback(() => {
    timeline.value = 0;
    timeline.value = withTiming(1,reduced
      ? { duration: 120, easing: motionEaseOut, reduceMotion: ReduceMotion.Never }
      : { duration: 360, easing: Easing.linear });
    return () => {
      cancelAnimation(timeline);
      timeline.value = 1;
    };
  },[reduced,timeline]));
  return { reduced,timeline };
}

type EnterProps = {
  children: React.ReactNode;
  timeline: SharedValue<number>;
  reduced: boolean;
  order?: number;
  style?: ViewStyle;
};

function entrance(progress: number, order: number, reduced: boolean) {
  "worklet";
  const delay = reduced ? 0 : Math.min(order,3) * 0.085;
  const linear = Math.min(1,Math.max(0,(progress - delay) / (reduced ? 1 : 0.74)));
  return motionEaseOut(linear);
}

export function SceneArrival({ children,timeline,reduced,order = 0,style }: EnterProps) {
  const animated = useAnimatedStyle(() => {
    const frame = entrance(timeline.value,order,reduced);
    return {
      opacity: interpolate(frame,[0,1],[reduced ? 0.76 : 0.5,1]),
      transform: [{ translateY: reduced ? 0 : 19 * (1 - frame) }],
    };
  },[reduced,order]);
  return <Animated.View testID="scene-arrival" style={[style,animated]}>{children}</Animated.View>;
}

export function PageSection({ children,timeline,reduced,order = 0,scroll,viewport }: EnterProps & {
  scroll: SharedValue<number>;
  viewport: SharedValue<number>;
}) {
  const top = useSharedValue(-1);
  const appearance = useSharedValue(0);
  React.useEffect(() => {
    appearance.value = withTiming(1,{ duration: reduced ? 120 : 200, easing: motionEaseOut });
  },[appearance,reduced]);
  const frame = useAnimatedStyle(() => {
    const opening = Math.min(appearance.value,entrance(timeline.value,order,reduced));
    const visibleBottom = scroll.value + viewport.value;
    const edge = reduced || viewport.value === 0 || top.value < 0
      ? 1 : Math.min(1,Math.max(0,(visibleBottom - top.value + 4) / 105));
    return {
      opacity: interpolate(opening,[0,1],[reduced ? 0.76 : 0.5,1]) * interpolate(edge,[0,1],[0.55,1]),
      transform: [{ translateY: reduced ? 0 : 19 * (1 - opening) + 22 * (1 - edge) }],
    };
  },[order,reduced]);
  return <View collapsable={false} onLayout={(event) => { top.value = event.nativeEvent.layout.y; }}>
    <Animated.View testID="page-section-motion" style={frame}>{children}</Animated.View>
  </View>;
}

export function useSelectionMotion(selected: boolean) {
  const active = useSharedValue(selected ? 1 : 0);
  React.useEffect(() => { active.value = withTiming(selected ? 1 : 0,timing); },[active,selected]);
  return active;
}
