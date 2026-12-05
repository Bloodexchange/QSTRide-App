import type { Fix, Session } from "./model";
import type { metrics } from "./model";

export const loginPattern = /^[a-zA-Z0-9_.]{3,24}$/;
export const aliasPattern = /^[\p{L}\p{N}_.-]{3,24}$/u;
export const accountEmail = (login: string) => login.toLowerCase() + "@accounts.qstride.invalid";

export type Summary = Omit<ReturnType<typeof metrics>, "speeds">;
export type Workout = {
  session: Session & { state: "saved"; end: number };
  summary: Summary;
};

export type CloudWorkout = Workout & { hasRoute: boolean };
export type WorkoutUpload = Workout & { route?: Fix[] };

export type RankingProfile = { alias: string; visible: boolean };

export type AccountUser = { id: string; name: string; username?: string | null };
