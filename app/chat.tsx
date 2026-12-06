import React from "react";
import { View, TextInput, Keyboard, KeyboardAvoidingView, FlatList, Platform, Pressable,
  type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView, type ViewToken } from "react-native";
import Animated, { FadeIn, FadeOut, useReducedMotion } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { B, T, row, usePalette } from "../src/components/ui";
import { Avatar } from "../src/components/Social";
import { MediaPlayback } from "../src/components/MediaPlayback";
import { ChatAttachments } from "../src/components/ChatAttachments";
import { ChatBubble, TypingBubble } from "../src/components/ChatBubble";
import { ArrowDown } from "../src/components/icons";
import { SceneArrival, useScreenMotion } from "../src/components/ScreenMotion";
import { motionEaseOut } from "../src/components/motion";
import { loadChatMedia, newMessageId } from "../src/data/chatMedia";
import { useChatPresence } from "../src/data/chatPresence";
import { json, useResource } from "../src/data/socialClient";
import { api } from "../src/data/accountClient";
import { useAccount } from "../src/data/AccountProvider";
import type { Conversation, MediaKind, Message } from "../src/domain/social";

type ChatPage = Conversation & { messages: Message[]; before: number | null; typing?: boolean };
const isWeb = Platform.OS === "web";
const nudgeIn = FadeIn.duration(160).easing(motionEaseOut);
const nudgeOut = FadeOut.duration(150).easing(motionEaseOut);
export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ChatBody key={id} id={id} />;
}

function ChatBody({ id }: { id: string }) {
  const owner = useAccount().user?.id ?? "";
  const path = id ? "social/threads/" + encodeURIComponent(id) : null;
  const { data, error, refresh } = useResource<ChatPage>(path,owner,1500);
  const c = usePalette();
  const arrival = useScreenMotion();
  const reduced = useReducedMotion();
  const keyboardInset = useWebKeyboardInset();
  const [text, setText] = React.useState("");
  const [status, setStatus] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const lock = React.useRef(false);
  const attempt = React.useRef<{ text: string; id: string } | null>(null);
  const [older, setOlder] = React.useState<{ messages: Message[]; before: number | null }>();
  const [recent, setRecent] = React.useState<Message>();
  const [voice, setVoice] = React.useState<{ id: string; attempt: number }>();
  const [away, setAway] = React.useState(false);
  const [visibleIds, setVisibleIds] = React.useState<Set<string>>(() => new Set());
  const list = React.useRef<FlatList<Message>>(null);
  const atEnd = React.useRef(true);
  const lastBottom = React.useRef<string | undefined>(undefined);
  const viewability = React.useRef({ itemVisiblePercentThreshold: 30 });
  const updateVisible = React.useRef(({ viewableItems }: { viewableItems: ViewToken<Message>[] }) => {
    setVisibleIds((previous) => {
      const next = new Set(viewableItems.map(({ item }) => item.id));
      return next.size === previous.size && [...next].every((key) => previous.has(key)) ? previous : next;
    });
  }).current;
  const [requested, setRequested] = React.useState(false);
  const [playing, setPlaying] = React.useState<{ uri: string; kind: MediaKind; release: () => void }>();
  const openedMedia = React.useRef<ReturnType<typeof loadChatMedia> | undefined>(undefined);
  const closeMedia = React.useCallback(() => {
    const pending = openedMedia.current;
    openedMedia.current = undefined;
    void pending?.then((file) => file.release()).catch(() => {});
    setPlaying(undefined);
  },[]);
  useFocusEffect(React.useCallback(() => () => { closeMedia(); setVoice(undefined); },[closeMedia]));
  const state = requested && data?.state === "new" ? "pending" : data?.state;
  const requester = requested && data?.state === "new" ? owner : data?.requester;
  const pending = state === "pending";
  const incoming = pending && requester !== owner;
  const canSend = state === "new" || state === "accepted";
  const all = [...(older?.messages ?? []), ...(data?.messages ?? [])];
  if (recent && !all.some((message) => message.id === recent.id)) all.push(recent);
  const messages = Array.from(new Map(all.map((message) => [message.id,message])).values())
    .sort((a,b) => a.created - b.created);
  const before = older ? older.before : data?.before;
  const latest = messages.at(-1)?.id;
  const latestOwn = messages.findLast((message) => message.sender === owner)?.id;
  const visibleIncoming = messages.findLast((message) => message.sender !== owner && visibleIds.has(message.id))?.id;
  const presence = useChatPresence(path,owner,state === "accepted",visibleIncoming);
  const typing = state === "accepted" && data?.typing && presence.foreground;
  const animatedMessage = React.useRef<string | undefined>(undefined);
  if (latest !== lastBottom.current && lastBottom.current) animatedMessage.current = latest;

  function scrollToLatest(animated: boolean) {
    if (isWeb) {
      const scroller = list.current?.getNativeScrollRef() as ScrollView | undefined;
      scroller?.scrollToEnd({ animated: animated && !reduced });
    } else list.current?.scrollToOffset({ offset: 0, animated: animated && !reduced });
  }
  function updateScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const distance = isWeb ? contentSize.height - layoutMeasurement.height - contentOffset.y : contentOffset.y;
    const nearEnd = distance < 80;
    if (nearEnd === atEnd.current) return;
    atEnd.current = nearEnd;
    setAway(!nearEnd);
  }
  function contentResized() {
    if (!isWeb || !atEnd.current) return;
    const changed = lastBottom.current !== latest;
    const shouldAnimate = changed && !!lastBottom.current;
    lastBottom.current = latest;
    scrollToLatest(shouldAnimate);
  }
  React.useEffect(() => {
    if (!isWeb) lastBottom.current = latest;
  },[latest]);
  React.useEffect(() => {
    if (!presence.foreground) setVoice(undefined);
  },[presence.foreground]);

  function showSent(message: Message) {
    setRecent(message);
    atEnd.current = true;
    setAway(false);
    if (!isWeb || visibleIds.has(message.id)) scrollToLatest(true);
    refresh();
  }

  async function perform(task: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setStatus("");
    try { await task(); }
    catch (error) { setStatus(error instanceof Error ? error.message : String(error)); }
    finally { lock.current = false; setBusy(false); }
  }
  function send() {
    if (!path || !canSend || !text.trim()) return;
    presence.stopTyping();
    void perform(async () => {
      const value = text.trim();
      if (attempt.current?.text !== value) attempt.current = {
        text: value, id: newMessageId(),
      };
      const message = await api<Message>(path,owner,json("POST",attempt.current));
      if (state === "new") setRequested(true);
      showSent(message);
      setText("");
      attempt.current = null;
    });
  }
  function openMedia(message: Message) {
    if (!path || !message.media || openedMedia.current) return;
    setVoice(undefined);
    Keyboard.dismiss();
    setStatus("Loading recording…");
    const media = message.media;
    const pending = loadChatMedia(path,owner,message.id,media);
    openedMedia.current = pending;
    void pending.then((file) => {
      if (openedMedia.current === pending) {
        setStatus("");
        setPlaying({ ...file, kind: media.kind });
      }
    }).catch((issue) => {
      if (openedMedia.current === pending) {
        openedMedia.current = undefined;
        setStatus(issue instanceof Error ? issue.message : "Could not open the recording.");
      }
    });
  }
  function decide(accept: boolean) {
    if (!path) return;
    void perform(async () => {
      await api(path,owner,json("PUT",{ accept }));
      if (!accept) router.replace("/community");
      else refresh();
    });
  }
  const earlier = before ? <B title="Load earlier messages" disabled={busy} onPress={() => {
    if (path) void perform(async () => {
      const page = await api<ChatPage>(path + "?before=" + before,owner);
      setOlder({ messages: [...page.messages, ...(older?.messages ?? [])], before: page.before });
    });
  }} /> : null;
  const indicator = typing && data ? <TypingBubble name={data.person.alias} /> : null;
  return <KeyboardAvoidingView behavior={Platform.OS === "web" ? undefined : "padding"}
      style={{ flex: 1, backgroundColor: c.bg, paddingBottom: keyboardInset }}>
    <SafeAreaView edges={["top","left","right","bottom"]}
      style={{ flex: 1, width: "100%", maxWidth: 760, alignSelf: "center" }}>
      <SceneArrival {...arrival} style={{ ...row, flexWrap: "nowrap", borderBottomWidth: 1, borderColor: c.line, padding: 12 }}>
        <B title="Back" onPress={() => router.canGoBack() ? router.back() : router.replace("/community")} />
        {data && <Avatar person={data.person} size={36} />}
        <T bold size={21} style={{ flexShrink: 1 }}>{data?.person.alias ?? "Messages"}</T>
      </SceneArrival>
      {!!error && <View style={{ padding: 14 }}><T>{error}</T></View>}
      <SceneArrival {...arrival} order={1} style={{ flex: 1, minHeight: 0 }}>
      {data ? <View style={{ flex: 1, minHeight: 0 }}>
        <FlatList ref={list} role="log" aria-label="Conversation messages" aria-live="polite"
        testID="conversation-messages"
        inverted={!isWeb && messages.length > 0}
        keyboardShouldPersistTaps="handled"
        onScroll={updateScroll} scrollEventThrottle={32}
        onContentSizeChange={contentResized} onLayout={contentResized}
        onViewableItemsChanged={updateVisible} viewabilityConfig={viewability.current}
        maintainVisibleContentPosition={isWeb ? undefined : { minIndexForVisible: 0, autoscrollToTopThreshold: 80 }}
        contentContainerStyle={{ padding: 14, gap: 12, flexGrow: isWeb ? 1 : 0,
          justifyContent: isWeb ? "flex-end" : undefined }}
        data={isWeb ? messages : messages.slice().reverse()}
        keyExtractor={(message) => message.id}
        ListEmptyComponent={<T muted>Send a short message to request a conversation.</T>}
        ListHeaderComponent={isWeb ? earlier : indicator}
        ListFooterComponent={isWeb ? indicator : earlier}
        renderItem={({ item }) => <ChatBubble key={voice?.id === item.id ? voice.attempt : 0}
          message={item} owner={owner} path={path ?? ""} latest={item.id === latestOwn}
          visible={presence.foreground && visibleIds.has(item.id)} animate={item.id === animatedMessage.current}
          voiceActive={voice?.id === item.id}
          onVoice={(id) => setVoice((previous) => ({ id, attempt: previous?.id === id ? previous.attempt + 1 : 1 }))}
          onVideo={openMedia} />} />
        {away && <Animated.View entering={reduced ? undefined : nudgeIn} exiting={reduced ? undefined : nudgeOut}
          style={{ position: "absolute", bottom: 12, right: 12 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Jump to latest message"
            onPress={() => scrollToLatest(true)}
            style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: c.line,
              backgroundColor: c.card, alignItems: "center", justifyContent: "center" }}>
            <ArrowDown size={20} color={c.ink} />
          </Pressable>
        </Animated.View>}
      </View> : <View style={{ flex: 1, padding: 14 }}><T muted>{error ? "" : "Opening conversation…"}</T></View>}
      </SceneArrival>
      <SceneArrival {...arrival} order={2} style={{ padding: 12, gap: 8, borderTopWidth: 1, borderColor: c.line }}>
        {state === "accepted" && !!path && <ChatAttachments path={path} owner={owner} disabled={busy}
          onSent={showSent} />}
        {incoming ? <>
          <T muted>{data?.person.alias} wants to start a conversation.</T>
          <View style={row}>
            <B title="Accept request" active disabled={busy} onPress={() => decide(true)} />
            <B title="Decline" disabled={busy} onPress={() => decide(false)} />
          </View>
        </> : pending ? <T muted>Request sent. Chat opens after the rider accepts.</T> :
          state === "declined" ? <T muted>Message request declined.</T> : canSend && <View style={{ ...row, flexWrap: "nowrap" }}>
            <TextInput accessibilityLabel="Message" placeholder={state === "new" ? "Write a message request…" : "Write a message…"}
              placeholderTextColor={c.muted} multiline value={text}
              onChangeText={(value) => { setText(value); presence.type(value); }} onBlur={presence.stopTyping}
              editable={!busy} maxLength={1000}
              style={{ flex: 1, minHeight: 48, maxHeight: 120, padding: 10, borderColor: c.inputLine,
                borderWidth: 1, borderRadius: 12, color: c.ink, fontSize: 16 }} />
            <B title={state === "new" ? "Send request" : "Send"} active disabled={busy || !text.trim()} onPress={send} />
          </View>}
        {!!status && <View accessibilityLiveRegion="polite"><T size={14}>{status}</T></View>}
      </SceneArrival>
      {playing && <MediaPlayback kind={playing.kind} uri={playing.uri} close={closeMedia} />}
    </SafeAreaView>
  </KeyboardAvoidingView>;
}

function useWebKeyboardInset() {
  const [inset, setInset] = React.useState(0);
  React.useEffect(() => {
    if (Platform.OS !== "web") return;
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => setInset(viewport.scale > 1 ? 0 :
      Math.max(0,window.innerHeight-viewport.height-viewport.offsetTop));
    viewport.addEventListener("resize",update);
    viewport.addEventListener("scroll",update);
    update();
    return () => {
      viewport.removeEventListener("resize",update);
      viewport.removeEventListener("scroll",update);
    };
  },[]);
  return inset;
}
