import React from "react";
import { AccessibilityInfo, Platform, View, type ViewStyle } from "react-native";
import { useFocusEffect } from "expo-router";
import Animated, {
  cancelAnimation, Easing, ReduceMotion, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { motionEaseOut } from "./motion";

const timing = { duration: 220, easing: motionEaseOut };
const screenDuration = 460;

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
    const firstFrame = requestAnimationFrame(() => {
      timeline.value = withTiming(1,reduced
        ? { duration: 140, easing: Easing.linear, reduceMotion: ReduceMotion.Never }
        : { duration: screenDuration, easing: Easing.linear });
    });
    return () => {
      cancelAnimationFrame(firstFrame);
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
      opacity: 1 - (reduced ? 0.24 : 0.65) * (1 - frame),
      transform: [{ translateY: reduced ? 0 : 30 * (1 - frame) }],
    };
  },[reduced,order]);
  return <Animated.View testID="scene-arrival" style={[style,animated]}>{children}</Animated.View>;
}

export function PageSection({ children,timeline,reduced,order = 0,scroll,viewport }: EnterProps & {
  scroll: SharedValue<number>;
  viewport: SharedValue<number>;
}) {
  const top = useSharedValue(-1);
  const seen = useSharedValue(false);
  const reveal = useSharedValue(0);
  useAnimatedReaction(
    () => reduced || (viewport.value > 0 && top.value >= 0 &&
      scroll.value + viewport.value > top.value + 42),
    (isVisible) => {
      if (isVisible && !seen.value) {
        seen.value = true;
        if (timeline.value < 1 || reduced) reveal.value = 1;
        else reveal.value = withTiming(1,{ duration: 270, easing: motionEaseOut });
      }
    },[reduced],
  );
  const frame = useAnimatedStyle(() => {
    const opening = order < 4 ? entrance(timeline.value,order,reduced) : 1;
    const edge = reduced || top.value < 0 || viewport.value === 0 ? 1 : reveal.value;
    return {
      opacity: (1 - (reduced ? 0.24 : 0.65) * (1 - opening)) * (0.62 + 0.38 * edge),
      transform: [{ translateY: reduced ? 0 : 30 * (1 - opening) + 24 * (1 - edge) }],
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
