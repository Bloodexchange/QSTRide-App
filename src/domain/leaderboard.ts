export const periods = ["day", "week", "month", "year"] as const;
export type Period = (typeof periods)[number];

export type Leader = {
  rank: number;
  alias: string;
  distance: number;
  workouts: number;
  you: boolean;
};

export type Leaderboard = {
  start: number;
  end: number;
  entries: Leader[];
};

const tashkentOffset = 5 * 60 * 60 * 1000;

export function periodBounds(period: Period, now = Date.now()) {
  const date = new Date(now + tashkentOffset);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  const monday = day - ((date.getUTCDay() + 6) % 7);
  const local = (offsetMonth: number, localDay: number) =>
    Date.UTC(year, offsetMonth, localDay) - tashkentOffset;
  switch (period) {
    case "day":
      return { start: local(month, day), end: local(month, day + 1) };
    case "week":
      return { start: local(month, monday), end: local(month, monday + 7) };
    case "month":
      return { start: local(month, 1), end: local(month + 1, 1) };
    case "year":
      return { start: local(0, 1), end: local(12, 1) };
  }
}
