import type { Fix, Session, Reading } from "../domain/model";
let owner = "";
const scoped = (key: string) => owner ? owner + "." + key : key;
function read<T>(key: string, fallback: T): T {
  const v = globalThis.localStorage?.getItem("qstride." + key);
  return v ? JSON.parse(v) : fallback;
}
function write(key: string, v: unknown) {
  localStorage.setItem("qstride." + key, JSON.stringify(v));
}
const sessions = () => read<Session[]>(scoped("sessions"), []);
const fixes = (id: string) => read<Fix[]>(id, []);
const active = () => sessions().find((s) => s.state !== "saved");
const guestSaved = () => read<Session[]>("sessions", []).filter((s) => s.state === "saved");
export const repo = {
  setOwner: (id: string) => { owner = id; },
  owner: () => owner,
  reading: (id:string) => read<Reading | undefined>("reading."+id,undefined),
  updateReading: (id:string,value:Reading) => write("reading."+id,value),
  active,
  activeAny: active,
  sessions,
  savedHistory: () => sessions().filter((session) => session.state === "saved").map((session) => {
    const cloud = repo.cloudGet("summary." + session.id);
    return { ...session, cloud, routeEnd: fixes(session.id).at(-1)?.t };
  }),
  guestSaved,
  adoptGuest: (id: string) => {
    const session = guestSaved().find((item) => item.id === id);
    if (!session) return;
    repo.put(session);
    write("sessions", read<Session[]>("sessions", []).filter((item) => item.id !== id));
  },
  fixes,
  latest: (id: string) => fixes(id).at(-1),
  put: (s: Session) =>
    write(
      scoped("sessions"),
      [s, ...sessions().filter((x) => x.id !== s.id)].sort(
        (a, b) => b.start - a.start,
      ),
    ),
  add: (id: string, p: Fix) => {
    const points = fixes(id);
    if (!points.length || p.t > points[points.length - 1].t) write(id, [...points, p]);
  },
  addRoute: (id: string, points: Fix[]) => write(id, points),
  remove: (id: string) => {
    if (!sessions().some((x) => x.id === id)) return;
    write(
      scoped("sessions"),
      sessions().filter((x) => x.id !== id),
    );
    localStorage.removeItem("qstride." + id);
    localStorage.removeItem("qstride.reading." + id);
  },
  setting: () => read<string | undefined>(scoped("settings"), undefined),
  configure: (v: string) => write(scoped("settings"), v),
  cloudGet: (key: string) => read<string | undefined>(scoped("cloud." + key), undefined),
  cloudSet: (key: string, value: string) => write(scoped("cloud." + key), value),
  atomic: (fn: () => void) => fn(),
};
