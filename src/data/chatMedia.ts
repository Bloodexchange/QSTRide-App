import { Platform } from "react-native";
import { File, Paths } from "expo-file-system";
import { mediaFormats, mediaLimits, type MediaKind, type MediaType } from "../domain/social";
import { apiMedia, uploadMedia } from "./accountClient";
import type { ChatMedia, Message, VoiceInfo } from "../domain/social";

export type DraftMedia = { id: string; uri: string; mime: MediaType; voice?: VoiceInfo };

export const newMessageId = () =>
  Date.now().toString(36) + "-" + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);

export function resolveMediaType(mime: string | null | undefined, uri: string, kind: MediaKind) {
  let type = mime?.split(";")[0].toLowerCase();
  const extension = uri.split("?")[0].split(".").pop()?.toLowerCase();
  if (type === "audio/m4a" || type === "audio/x-m4a") type = "audio/mp4";
  if (!type || type === "application/octet-stream") {
    type = Object.keys(mediaFormats).find((key) => {
      const format = mediaFormats[key as MediaType];
      return format.kind === kind && format.extension === extension;
    });
  }
  if (!type || !Object.prototype.hasOwnProperty.call(mediaFormats,type)
    || mediaFormats[type as MediaType].kind !== kind) {
    throw Error(kind === "video" ? "Choose an MP4, MOV or WebM video." : "This voice recording format is unavailable.");
  }
  return type as MediaType;
}

export async function resolveDraft(uri: string, mime: string | null | undefined, kind: MediaKind): Promise<DraftMedia> {
  const blob = Platform.OS === "web" ? await fetch(uri).then((response) => response.blob()) : new File(uri);
  const type = resolveMediaType(mime || blob.type,uri,kind);
  if (!blob.size) throw Error("The recording is empty. Try again.");
  if (blob.size > mediaLimits[kind]) throw Error(kind === "video"
    ? "This video is over 12 MB. Choose a shorter or smaller clip." : "This voice recording is over 2 MB.");
  return { id: newMessageId(), uri, mime: type };
}

export function releaseDraft(uri: string) {
  if (uri.startsWith("blob:")) URL.revokeObjectURL(uri);
  if (Platform.OS !== "web" && uri.startsWith(Paths.cache.uri)) {
    try { new File(uri).delete(); } catch {}
  }
}

async function readDraft(uri: string) {
  return Platform.OS === "web" ? await fetch(uri).then((response) => response.arrayBuffer())
    : await new File(uri).arrayBuffer();
}

export async function sendChatMedia(path: string, owner: string, draft: DraftMedia) {
  const data = await readDraft(draft.uri);
  return uploadMedia<Message>(path + "/media/" + draft.id,owner,data,draft.mime,
    draft.voice ? JSON.stringify(draft.voice) : undefined);
}

export function voiceWaveform(samples: ArrayLike<number>, scale: number) {
  const bars = Math.min(32,samples.length);
  const waveform = [];
  for (let bar = 0; bar < bars; bar++) {
    const start = Math.floor(bar * samples.length / bars);
    const end = Math.floor((bar + 1) * samples.length / bars);
    let peak = 0;
    for (let i = start; i < end; i++) peak = Math.max(peak,Math.abs(samples[i]));
    waveform.push(Math.min(100,Math.round(Math.sqrt(peak) * scale)));
  }
  return waveform;
}

export async function describeVoice(uri: string, elapsed: number, levels: number[]): Promise<VoiceInfo> {
  const duration = Math.max(1,Math.min(61_000,Math.round(elapsed)));
  if (Platform.OS !== "web") return { duration, waveform: levels.length ? voiceWaveform(levels,130) : undefined };
  if (typeof AudioContext === "undefined") return { duration };
  let context: AudioContext | undefined;
  try {
    context = new AudioContext();
    const audio = await context.decodeAudioData(await readDraft(uri));
    return { duration: Math.min(61_000,Math.max(1,Math.round(audio.duration * 1000))),
      waveform: voiceWaveform(audio.getChannelData(0),120) };
  } catch { return { duration }; }
  finally { void context?.close().catch(() => {}); }
}

export async function loadChatMedia(path: string, owner: string, message: string, media: ChatMedia) {
  const bytes = await apiMedia(path + "/media/" + encodeURIComponent(message),owner);
  if (Platform.OS === "web") {
    const uri = URL.createObjectURL(new Blob([bytes], { type: media.mime }));
    return { uri, release: () => URL.revokeObjectURL(uri) };
  }
  const file = new File(Paths.cache,"qstride-chat-" + newMessageId() + "." + mediaFormats[media.mime].extension);
  file.create();
  file.write(new Uint8Array(bytes));
  return { uri: file.uri, release: () => { try { file.delete(); } catch {} } };
}
