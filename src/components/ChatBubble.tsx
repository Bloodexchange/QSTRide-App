import React from "react";
import { Pressable, View } from "react-native";
import Animated, {
  cancelAnimation, FadeInUp, FadeOutDown, useAnimatedStyle, useReducedMotion,
  useSharedValue, withDelay, withRepeat, withSequence, withTiming,
} from "react-native-reanimated";
import { Image } from "expo-image";
import { Check, CheckCheck, Pause, Play, Video } from "./icons";
import { T, usePalette } from "./ui";
import { loadChatMedia } from "../data/chatMedia";
import { clock } from "../domain/model";
import type { ChatMedia, Message } from "../domain/social";
import { videoCover } from "./videoCover";
import { useVoicePlayback } from "./voicePlayback";
import { motionEaseOut } from "./motion";

const arrive = FadeInUp.duration(180).easing(motionEaseOut);
const depart = FadeOutDown.duration(150).easing(motionEaseOut);
const time = new Intl.DateTimeFormat(undefined,{ hour: "2-digit", minute: "2-digit" });

function bubble(own: boolean, fill: string) {
  return {
    backgroundColor: fill, borderRadius: 22, borderEndEndRadius: own ? 5 : 22,
    borderEndStartRadius: own ? 22 : 5, padding: 11,
  };
}

type BubbleProps = {
  message: Message; path: string; owner: string; latest: boolean; visible: boolean;
  animate: boolean; voiceActive: boolean; onVoice: (id: string) => void; onVideo: (message: Message) => void;
};

export function ChatBubble({ message, path, owner, latest, visible, animate, voiceActive, onVoice, onVideo }: BubbleProps) {
  const c = usePalette();
  const reduced = useReducedMotion();
  const own = message.sender === owner;
  const ink = own ? "#192303" : c.ink;
  const [voiceFile, voiceError] = useAttachment(path,owner,message.id,message.media,voiceActive);
  const status = message.read ? "Read" : "Delivered";
  const StatusIcon = message.read ? CheckCheck : Check;
  return <Animated.View
    entering={animate && !reduced ? arrive : undefined}
    style={{ alignSelf: own ? "flex-end" : "flex-start", maxWidth: "75%",
      width: message.media ? 272 : undefined, gap: 4 }}>
    <View style={bubble(own,own ? "#C5FF38" : c.card)}>
      {message.media?.kind === "voice" ? voiceFile && voiceActive ?
        <InlineVoice uri={voiceFile} media={message.media} ink={ink} /> :
        <VoiceControls media={message.media} ink={ink} label={voiceActive && !voiceError ? "Loading voice message" : "Play voice message"}
          onToggle={() => onVoice(message.id)} /> :
        message.media?.kind === "video" ? <VideoBubble key={message.id} path={path} owner={owner}
          message={message} media={message.media} visible={visible} onPress={() => onVideo(message)} /> :
        <T style={{ color: ink, lineHeight: 22, flexShrink: 1 }}>{message.text}</T>}
      {voiceActive && voiceError && <T size={12} style={{ color: ink }}>Could not load audio. Play to retry.</T>}
    </View>
    <View style={{ flexDirection: "row", alignSelf: own ? "flex-end" : "flex-start",
      alignItems: "center", gap: 4, paddingHorizontal: 4 }}>
      <T muted size={11}>{time.format(message.created)}</T>
      {latest && own && <>
        <StatusIcon size={14} color={message.read ? c.accent : c.muted} />
        <T size={11} style={{ color: message.read ? c.accent : c.muted }}>{status}</T>
      </>}
    </View>
  </Animated.View>;
}

function useAttachment(path: string, owner: string, id: string, media: ChatMedia | undefined, enabled: boolean) {
  const [uri,setUri] = React.useState<string>();
  const [failed,setFailed] = React.useState(false);
  const mime = media?.mime;
  const kind = media?.kind;
  React.useEffect(() => {
    setUri(undefined);
    setFailed(false);
    if (!path || !enabled || !kind || !mime) return;
    let active = true;
    const job = loadChatMedia(path,owner,id,{ mime,kind });
    void job.then((file) => { if (active) setUri(file.uri); })
      .catch(() => { if (active) setFailed(true); });
    return () => {
      active = false;
      void job.then((file) => file.release()).catch(() => {});
    };
  },[path,owner,id,enabled,mime,kind]);
  return [uri,failed] as const;
}

function VoiceControls({ media, ink, label, onToggle, duration, current = 0, onSeek, playing = false }: {
  media: ChatMedia; ink: string; label: string; onToggle: () => void;
  duration?: number; current?: number; onSeek?: (position: number) => void; playing?: boolean;
}) {
  const [width,setWidth] = React.useState(0);
  const total = duration && Number.isFinite(duration) ? duration : (media.duration ?? 0) / 1000;
  const progress = total > 0 ? Math.min(current / total,1) : 0;
  const bars = media.waveform?.length ? media.waveform : null;
  const Icon = playing ? Pause : Play;
  return <View style={{ flexDirection: "row", alignItems: "center", gap: 9 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={label.startsWith("Loading")}
      onPress={onToggle} style={({ pressed }) => ({
        width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center",
        backgroundColor: ink + "20", opacity: pressed ? 0.65 : 1,
      })}>
      <Icon size={20} color={ink} fill={ink} />
    </Pressable>
    <View style={{ flex: 1, gap: 2 }}>
      <Pressable onLayout={(e) => setWidth(e.nativeEvent.layout.width)} disabled={!onSeek || !total}
        onPress={(e) => { if (onSeek && width > 0) onSeek(total * Math.min(1,Math.max(0,e.nativeEvent.locationX / width))); }}
        accessibilityRole="adjustable" accessibilityLabel="Voice message position"
        accessibilityValue={{ min: 0, max: Math.max(0,Math.round(total)), now: Math.round(current) }}
        accessibilityActions={[{ name: "increment" },{ name: "decrement" }]}
        onAccessibilityAction={(e) => onSeek?.(Math.max(0,Math.min(total,current + (e.nativeEvent.actionName === "increment" ? 5 : -5))))}
        style={{ height: 27, justifyContent: "center" }}>
        {bars ? <View pointerEvents="none" style={{ flexDirection: "row", alignItems: "center", gap: 2, height: 26 }}>
          {bars.map((level,index) => <View key={index} style={{ flex: 1, borderRadius: 2,
            height: 4 + level * 0.21, backgroundColor: ink,
            opacity: index / bars.length < progress ? 1 : 0.38 }} />)}
        </View> : <View pointerEvents="none" style={{ height: 4, borderRadius: 2, backgroundColor: ink + "58" }}>
          <View style={{ width: `${progress * 100}%`, height: 4, borderRadius: 2, backgroundColor: ink }} />
        </View>}
      </Pressable>
      <T size={12} style={{ color: ink }}>{current > 0 ? clock(current) + " / " : ""}{total ? clock(Math.ceil(total)) : "Voice message"}</T>
    </View>
  </View>;
}

function InlineVoice({ uri, media, ink }: { uri: string; media: ChatMedia; ink: string }) {
  const player = useVoicePlayback(uri,true);
  return <VoiceControls media={media} ink={ink} duration={player.duration}
    current={player.current} playing={player.playing}
    label={player.playing ? "Pause voice message" : "Play voice message"}
    onSeek={player.seek} onToggle={player.toggle} />;
}

function VideoBubble({ path, owner, message, media, visible, onPress }: {
  path: string; owner: string; message: Message; media: ChatMedia; visible: boolean; onPress: () => void;
}) {
  const [cover,setCover] = React.useState<Awaited<ReturnType<typeof videoCover>>>();
  const mime = media.mime;
  React.useEffect(() => {
    if (!visible || cover) return;
    let alive = true;
    void loadChatMedia(path,owner,message.id,{ kind: "video", mime }).then(async (file) => {
      try {
        if (!alive) return;
        const frame = await videoCover(file.uri);
        if (alive) setCover(frame);
      } finally { file.release(); }
    }).catch(() => {});
    return () => { alive = false; };
  },[path,owner,message.id,mime,visible,cover]);
  return <Pressable accessibilityRole="button" accessibilityLabel="Open video message" onPress={onPress}
    style={({ pressed }) => ({ width: "100%", aspectRatio: 16 / 10, alignItems: "center",
      justifyContent: "center", borderRadius: 13, backgroundColor: "#1F2520", overflow: "hidden", opacity: pressed ? 0.85 : 1 })}>
    {cover && <Image source={cover} contentFit="cover" cachePolicy="none" testID="chat-video-cover"
      style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />}
    <View style={{ alignItems: "center", justifyContent: "center", width: 45, height: 45,
      borderRadius: 23, backgroundColor: "#111511BB" }}>
      <Play size={20} color="#FFFFFF" fill="#FFFFFF" />
    </View>
    <View style={{ position: "absolute", bottom: 7, left: 7, padding: 5, borderRadius: 6, backgroundColor: "#111511BB" }}>
      <Video size={14} color="#FFFFFF" />
    </View>
  </Pressable>;
}

export function TypingBubble({ name }: { name: string }) {
  const c = usePalette();
  const reduced = useReducedMotion();
  return <Animated.View entering={reduced ? undefined : arrive} exiting={reduced ? undefined : depart}
    role="status" aria-label={name + " is typing"} accessibilityLabel={name + " is typing"}
    style={{ ...bubble(false,c.card), paddingHorizontal: 15, flexDirection: "row",
      alignSelf: "flex-start", alignItems: "center", gap: 5, minHeight: 38 }}>
    {[0,1,2].map((index) => <TypingDot key={index} delay={index * 115} color={c.muted} reduced={reduced} />)}
  </Animated.View>;
}

function TypingDot({ delay, color, reduced }: { delay: number; color: string; reduced: boolean }) {
  const rise = useSharedValue(0);
  React.useEffect(() => {
    if (reduced) return;
    rise.value = withDelay(delay,withRepeat(withSequence(
      withTiming(-4,{ duration: 160, easing: motionEaseOut }),
      withTiming(0,{ duration: 190, easing: motionEaseOut }),
      withDelay(430,withTiming(0,{ duration: 1 })),
    ),-1));
    return () => cancelAnimation(rise);
  },[rise,delay,reduced]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: rise.value }] }));
  return <Animated.View style={[{ width: 6, height: 6, borderRadius: 3, backgroundColor: color },style]} />;
}
