import React from "react";
import { router, useFocusEffect } from "expo-router";
import { ActivityIndicator, Pressable, Switch, View } from "react-native";
import { Page, B, Card, T, usePalette, usePrefs } from "../src/components/ui";
import { Trophy } from "../src/components/icons";
import { AccountField } from "../src/components/AccountField";
import { aliasPattern, type RankingProfile } from "../src/domain/account";
import { periods, type Leaderboard, type Period } from "../src/domain/leaderboard";
import { useAccount } from "../src/data/AccountProvider";
import { api } from "../src/data/accountClient";
import { distance } from "../src/data/hooks";
import { useWorkoutSync } from "../src/data/workoutSync";

const labels = { day: "Day", week: "Week", month: "Month", year: "Year" };
const calendar = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Tashkent",
});

export default function LeaderboardScreen() {
  const c = usePalette();
  const { user } = useAccount();
  const owner = user?.id;
  const lastSync = useWorkoutSync((sync) => sync.lastSync);
  const imperial = usePrefs((prefs) => prefs.imperial);
  const unit = imperial ? "mi" : "km";
  const [period, selectPeriod] = React.useState<Period>("week");
  const [result, setResult] = React.useState<Leaderboard | null>(null);
  const [error, setError] = React.useState("");
  const [revision, refresh] = React.useReducer((value) => value + 1, 0);
  const [settings, setSettings] = React.useState(false);

  useFocusEffect(React.useCallback(() => {
    const controller = new AbortController();
    setResult(null);
    setError("");
    api<Leaderboard>("leaderboard?period=" + period, undefined, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setResult(data); })
      .catch(() => { if (!controller.signal.aborted) setError("Could not load the rankings. Check your connection and try again."); });
    return () => controller.abort();
  }, [period, owner, revision, lastSync]));

  return (
    <Page>
      <View style={{ padding: 22, borderRadius: 22, backgroundColor: "#19230E", gap: 9 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ backgroundColor: "#C5FF38", width: 46, height: 46, borderRadius: 14, alignItems: "center", justifyContent: "center" }}>
            <Trophy color="#17220D" size={24} />
          </View>
          <T bold size={32} style={{ color: "#F5F9F0", flex: 1 }}>Leaderboard</T>
        </View>
        <T size={15} style={{ color: "#CDDAB9" }}>Total distance from completed workouts.</T>
      </View>
      <View style={{ flexDirection: "row", gap: 5 }}>
        {periods.map((item) => {
          const selected = period === item;
          return (
            <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected }}
              aria-pressed={selected} onPress={() => selectPeriod(item)}
              style={({ pressed }) => ({
                flex: 1, minHeight: 48, borderRadius: 13, alignItems: "center", justifyContent: "center",
                backgroundColor: selected ? "#C5FF38" : c.card, borderWidth: 1,
                borderColor: selected ? "#C5FF38" : c.line, opacity: pressed ? 0.78 : 1,
              })}>
              <T size={14} bold style={{ color: selected ? "#17220D" : c.ink }}>{labels[item]}</T>
            </Pressable>
          );
        })}
      </View>
      {error ? (
        <Card><View accessibilityRole="alert"><T>{error}</T></View><B title="Retry" onPress={refresh} /></Card>
      ) : !result ? (
        <Card><ActivityIndicator accessibilityLabel="Loading rankings" color={c.accent} /></Card>
      ) : (
        <>
          <T size={13} muted>
            {period === "day" ? calendar.format(result.start) : calendar.format(result.start) + " – " + calendar.format(result.end - 1)} · Tashkent
          </T>
          {!result.entries.length ? (
            <Card>
              <T bold size={20}>No ranked workouts yet</T>
              <T muted>Once a participant saves a workout with distance, it appears here.</T>
            </Card>
          ) : (
            <Card>
              {result.entries.map((entry, i) => (
                <View key={i} style={{
                  minHeight: 57, flexDirection: "row", gap: 12, alignItems: "center",
                  borderTopWidth: i ? 1 : 0, borderTopColor: c.line, paddingTop: i ? 9 : 0,
                }}>
                  <View style={{
                    width: 36, minHeight: 36, borderRadius: 12, alignItems: "center", justifyContent: "center",
                    backgroundColor: entry.rank === 1 ? "#C5FF38" : c.bg,
                  }}>
                    <T size={14} bold style={{ color: entry.rank === 1 ? "#17220D" : c.ink }}>{entry.rank}</T>
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                    <T bold>{entry.alias}</T>
                    <T muted size={13}>{entry.workouts} {entry.workouts === 1 ? "workout" : "workouts"}{entry.you ? " · You" : ""}</T>
                  </View>
                  <T bold size={17}>{distance(entry.distance, imperial)} {unit}</T>
                </View>
              ))}
            </Card>
          )}
        </>
      )}
      {owner ? (
        <>
          <B title={settings ? "Close ranking settings" : "Ranking settings"} onPress={() => setSettings(!settings)} />
          {settings && <Participation key={owner} owner={owner} onSave={refresh} />}
        </>
      ) : (
        <B title="Sign in to join the ranking" onPress={() => router.navigate("/account")} />
      )}
    </Page>
  );
}

function Participation({ owner, onSave }: { owner: string; onSave: () => void }) {
  const c = usePalette();
  const [profile, setProfile] = React.useState<RankingProfile | null>(null);
  const [err, setErr] = React.useState("");
  const [saved, setSaved] = React.useState(false);
  const [working, setWorking] = React.useState(false);
  const [attempt, retry] = React.useReducer((value) => value + 1, 0);
  React.useEffect(() => {
    const controller = new AbortController();
    setErr("");
    api<RankingProfile>("ranking-profile", owner, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setProfile(data); })
      .catch(() => { if (!controller.signal.aborted) setErr("Could not load your ranking settings."); });
    return () => controller.abort();
  }, [owner, attempt]);
  async function save() {
    if (!profile) return;
    const alias = profile.alias.trim();
    if (!aliasPattern.test(alias)) {
      setErr("Use 3–24 letters, numbers, dots, dashes or underscores.");
      return;
    }
    setWorking(true);
    setErr("");
    try {
      const data = await api<RankingProfile>("ranking-profile", owner, {
        method: "PUT", body: JSON.stringify({ alias, visible: profile.visible }),
      });
      setProfile(data);
      setSaved(true);
      onSave();
    } catch {
      setErr("Could not save your ranking settings. Try again.");
    } finally {
      setWorking(false);
    }
  }
  return (
    <Card>
      <T bold size={20}>Ranking visibility</T>
      <T muted>Use a nickname. Other riders can see it with your distance and workout count.</T>
      {!profile ? err ? <B title="Retry settings" onPress={retry} /> : <ActivityIndicator accessibilityLabel="Loading settings" color={c.accent} /> : (
        <>
          <AccountField autoComplete="off" label="Public nickname" value={profile.alias} disabled={working}
            onChange={(alias) => { setProfile({ ...profile, alias }); setSaved(false); }} />
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <T bold style={{ flex: 1 }}>Show my distance in the ranking</T>
            <Switch accessibilityLabel="Show my distance in the ranking" value={profile.visible} trackColor={{ true: "#C5FF38" }} thumbColor={profile.visible ? "#F3FFDD" : c.muted}
              disabled={working} onValueChange={(visible) => { setProfile({ ...profile, visible }); setSaved(false); }} />
          </View>
          <B title={working ? "Saving…" : "Save ranking settings"} disabled={working} active onPress={() => void save()} />
        </>
      )}
      {!!err && <View accessibilityRole="alert"><T>{err}</T></View>}
      {saved && <View accessibilityLiveRegion="polite"><T muted>Ranking settings saved.</T></View>}
    </Card>
  );
}
