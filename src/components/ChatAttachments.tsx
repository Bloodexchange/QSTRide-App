import React from "react";
import { AppState, Keyboard, Platform, Pressable, View } from "react-native";
import { useFocusEffect } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import {
  RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync,
  useAudioRecorder, useAudioRecorderState,
} from "expo-audio";
import { Mic, Video } from "./icons";
import { MediaPlayback } from "./MediaPlayback";
import { B, T, row, usePalette } from "./ui";
import { clock } from "../domain/model";
import { mediaFormats, type Message } from "../domain/social";
import { describeVoice, releaseDraft, resolveDraft, sendChatMedia, type DraftMedia } from "../data/chatMedia";

const voicePreset = { ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: Platform.OS !== "web" };

export function ChatAttachments({ path, owner, disabled, onSent }: {
  path: string; owner: string; disabled: boolean; onSent: (message: Message) => void;
}) {
  const c = usePalette();
  const recorder = useAudioRecorder(voicePreset);
  const recorderState = useAudioRecorderState(recorder,100);
  const [draft, setDraft] = React.useState<DraftMedia | null>(null);
  const [preview, setPreview] = React.useState(false);
  const [videoMenu, setVideoMenu] = React.useState(false);
  const [recording, setRecording] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const running = React.useRef(false);
  const session = React.useRef(0);
  const recordingSince = React.useRef(0);
  const voiceLevels = React.useRef<number[]>([]);
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const draftRef = React.useRef<DraftMedia | null>(null);
  const stopOnBackground = React.useRef(() => {});

  function chooseDraft(next: DraftMedia | null) {
    if (draftRef.current) releaseDraft(draftRef.current.uri);
    draftRef.current = next;
    setDraft(next);
  }

  useFocusEffect(React.useCallback(() => () => {
    ++session.current;
    clearTimeout(timer.current);
    running.current = false;
    const wasRecording = recordingSince.current !== 0;
    recordingSince.current = 0;
    if (wasRecording) {
      void recorder.stop().then(() => {
        if (recorder.uri) releaseDraft(recorder.uri);
      }).catch(() => {}).finally(() => void setAudioModeAsync({ allowsRecording: false }).catch(() => {}));
    }
    if (draftRef.current) releaseDraft(draftRef.current.uri);
    draftRef.current = null;
    setDraft(null);
    setBusy(false);
    setRecording(false);
    setPreview(false);
    setVideoMenu(false);
    setError("");
  },[recorder]));

  async function run(task: (isCurrent: () => boolean) => Promise<void>) {
    if (running.current) return;
    running.current = true;
    const generation = session.current;
    const isCurrent = () => session.current === generation;
    setBusy(true);
    setError("");
    try { await task(isCurrent); }
    catch (issue) { if (isCurrent()) setError(issue instanceof Error ? issue.message : String(issue)); }
    finally { if (isCurrent()) { running.current = false; setBusy(false); } }
  }

  async function finishVoice() {
    if (!recordingSince.current) return;
    clearTimeout(timer.current);
    const elapsed = Date.now() - recordingSince.current;
    const levels = voiceLevels.current;
    recordingSince.current = 0;
    setRecording(false);
    await run(async (isCurrent) => {
      try {
        await recorder.stop();
        const uri = recorder.uri;
        if (!uri) throw Error("No voice recording was saved.");
        try {
          if (!isCurrent()) { releaseDraft(uri); return; }
          if (elapsed < 400) throw Error("Hold the recording for a moment before stopping.");
          const next = await resolveDraft(uri,Platform.OS === "web" ? null : "audio/mp4","voice");
          next.voice = await describeVoice(uri,elapsed,levels);
          if (isCurrent()) chooseDraft(next);
          else releaseDraft(uri);
        } catch (error) { releaseDraft(uri); throw error; }
      } finally {
        await setAudioModeAsync({ allowsRecording: false });
      }
    });
  }

  React.useEffect(() => {
    if (recording && recordingSince.current && Number.isFinite(recorderState.metering)) {
      voiceLevels.current.push(10 ** (Math.min(0,recorderState.metering!) / 20));
    }
  },[recording,recorderState]);

  React.useEffect(() => {
    if (!recording) return;
    const subscription = AppState.addEventListener("change",(state) => {
      if (state === "background") stopOnBackground.current();
    });
    return () => subscription.remove();
  },[recording]);

  function startVoice() {
    Keyboard.dismiss();
    setVideoMenu(false);
    void run(async (isCurrent) => {
      if (!(await requestRecordingPermissionsAsync()).granted) throw Error("Allow microphone access to record a voice message.");
      if (!isCurrent()) return;
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      try {
        await recorder.prepareToRecordAsync();
        if (!isCurrent()) {
          await recorder.stop().catch(() => {});
          if (recorder.uri) releaseDraft(recorder.uri);
          await setAudioModeAsync({ allowsRecording: false });
          return;
        }
        recorder.record();
        voiceLevels.current = [];
        stopOnBackground.current = () => void finishVoice();
        recordingSince.current = Date.now();
        setRecording(true);
        timer.current = setTimeout(() => void finishVoice(),60_000);
      } catch (error) {
        await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
        throw error;
      }
    });
  }

  function pickVideo(useCamera: boolean) {
    void run(async (isCurrent) => {
      if (useCamera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
        throw Error("Allow camera access to record a video message.");
      }
      if (!isCurrent()) return;
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ["videos"], videoMaxDuration: 30,
        videoQuality: ImagePicker.UIImagePickerControllerQualityType.Medium,
        videoExportPreset: ImagePicker.VideoExportPreset.H264_640x480,
      };
      const result = useCamera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled) return;
      const { uri, mimeType, duration } = result.assets[0];
      try {
        if ((duration ?? 0) > 30_500) throw Error("Choose a video up to 30 seconds long.");
        const next = await resolveDraft(uri,mimeType,"video");
        if (isCurrent()) { chooseDraft(next); setVideoMenu(false); }
        else releaseDraft(uri);
      } catch (error) { releaseDraft(uri); throw error; }
    });
  }

  function send() {
    if (!draft) return;
    void run(async (isCurrent) => {
      const message = await sendChatMedia(path,owner,draft);
      if (isCurrent()) { chooseDraft(null); onSent(message); }
    });
  }

  const kind = draft && mediaFormats[draft.mime].kind;
  return <View style={{ gap: 8 }}>
    {recording ? <View style={row}>
      <T bold style={{ color: c.accent }}>● Recording {clock(recorderState.durationMillis / 1000)}</T>
      <B title="Stop recording" onPress={() => void finishVoice()} />
    </View> : draft && kind ? <>
      <T bold>{kind === "voice" ? "Voice message ready" : "Video message ready"}</T>
      <View style={row}>
        <B title="Preview" disabled={busy} onPress={() => { Keyboard.dismiss(); setPreview(true); }} />
        <B title={busy ? "Sending…" : "Send recording"} disabled={busy || disabled} active onPress={send} />
        <B title="Discard" disabled={busy} onPress={() => chooseDraft(null)} />
      </View>
      {preview && <MediaPlayback kind={kind} uri={draft.uri} close={() => setPreview(false)} />}
    </> : <>
      <View style={{ flexDirection: "row", gap: 8, alignItems: "stretch" }}>
        {([{ label: "Record voice", Icon: Mic, action: startVoice },
          { label: "Video message", Icon: Video, action: () => { Keyboard.dismiss(); setVideoMenu(!videoMenu); } }]).map(({ label, Icon, action }) =>
          <Pressable key={label} accessibilityRole="button" accessibilityLabel={label}
            accessibilityState={{ disabled: busy || disabled }} disabled={busy || disabled}
            style={({ pressed }) => ({ flex: 1, minWidth: 0, minHeight: 44, flexDirection: "row",
              justifyContent: "center", alignItems: "center", borderWidth: 1, borderColor: c.line, borderRadius: 12,
              padding: 7, gap: 6, opacity: busy || disabled ? 0.5 : pressed ? 0.7 : 1 })}
            onPress={action}>
            <Icon size={18} color={c.accent} /><T bold size={13} style={{ flexShrink: 1, textAlign: "center" }}>{label}</T>
          </Pressable>)}
      </View>
      {busy && <T muted size={13}>Preparing…</T>}
      {videoMenu && <View style={row}>
        <B title="Choose video" disabled={busy} onPress={() => pickVideo(false)} />
        {Platform.OS !== "web" && <B title="Record video" disabled={busy} onPress={() => pickVideo(true)} />}
      </View>}
    </>}
    {!!error && <View accessibilityRole="alert"><T size={14}>{error}</T></View>}
  </View>;
}
