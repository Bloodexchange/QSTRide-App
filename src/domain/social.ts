import type { Fix, Sport } from "./model";

export const medals = [
  { km: 10, name: "First 10 km", color: "#D89563" },
  { km: 50, name: "50 km", color: "#BFCBDD" },
  { km: 100, name: "Century", color: "#EDC663" },
  { km: 250, name: "250 km", color: "#91D5B4" },
  { km: 500, name: "500 km", color: "#9FB3FF" },
  { km: 1000, name: "1,000 km", color: "#C5FF38" },
];

export type Person = { id: string; handle: string; alias: string; avatar: string | null };
export type SharedWorkout = { id: string; sport: Sport; name: string; day: string; distance: number; hasRoute: boolean };
export type SocialProfile = Person & {
  discoverable: boolean;
  featured: number | null;
  distance: number;
  followers: number;
  following: number;
  follows: boolean;
  workouts: SharedWorkout[];
};
export type SharedRoute = Fix[][];
export const mediaFormats = {
  "audio/mp4": { kind: "voice", extension: "m4a" },
  "audio/webm": { kind: "voice", extension: "webm" },
  "audio/ogg": { kind: "voice", extension: "ogg" },
  "video/mp4": { kind: "video", extension: "mp4" },
  "video/quicktime": { kind: "video", extension: "mov" },
  "video/webm": { kind: "video", extension: "webm" },
} as const;
export type MediaType = keyof typeof mediaFormats;
export type MediaKind = (typeof mediaFormats)[MediaType]["kind"];
export type VoiceInfo = { duration: number; waveform?: number[] };
export type ChatMedia = { kind: MediaKind; mime: MediaType } & Partial<VoiceInfo>;
export const mediaLimits = { voice: 2 * 1024 * 1024, video: 12 * 1024 * 1024 };
export type Message = { id: string; sender: string; text: string; created: number; media?: ChatMedia; read?: boolean };
export type Conversation = {
  person: Person;
  state: "new" | "pending" | "accepted" | "declined";
  requester: string | null;
};
export type Thread = Conversation & { last: Message };
export type InboxEvent = { id: number; person: string | null; label: string; created: number; read: boolean };
export type Inbox = { events: InboxEvent[]; unread: number };
