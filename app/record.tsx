import { saveWorkout } from "../src/data/workoutSync";
import React, { useState } from "react";
import { View, Platform } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import Animated, { FadeIn, useReducedMotion } from "react-native-reanimated";
import { Page, Card, T, B, row, sports, usePrefs } from "../src/components/ui";
import { Choices, confirmRemove } from "../src/components/form";
import { clock, metrics, seconds, sections, Sport } from "../src/domain/model";
import { repo } from "../src/data/db";
import * as track from "../src/data/tracker";
import { useRefresh, distance, velocity, elevation } from "../src/data/hooks";
import RouteMap from "../src/components/RouteMap";
import StatsSheet from "../src/components/StatsSheet";
import { Reading } from "../src/components/Reading";
const fade = FadeIn.duration(160);

export default function Record() {
  const pref = usePrefs(),
    params = useLocalSearchParams<{ sport?: string }>(),
    [sport, setSport] = useState(pref.sport),
    [busy, lock] = useState(false),
    [error, fail] = useState(""),
    s = track.active(),
    { bump } = useRefresh(s?.state === "recording"),
    reduced = useReducedMotion();
  React.useEffect(() => {
    if (params.sport && sports.includes(params.sport)) setSport(params.sport);
  }, [params.sport]);
  const points = React.useMemo(
      () => (s ? repo.fixes(s.id) : []),
      [s?.id, s && repo.latest(s.id)?.t],
    ),
    m = React.useMemo(() => metrics(points), [points]),
    groups = React.useMemo(() => sections(points,false),[points]),
    live = s ? repo.reading(s.id) : undefined,
    last = live ?? points.at(-1),
    fresh = last && Date.now() - last.t < 30000;
  async function run(fn: () => unknown) {
    if (busy) return;
    lock(true);
    fail("");
    try {
      await fn();
      if (Platform.OS !== "web") void Haptics.selectionAsync().catch(() => {});
    } catch (e) {
      fail(String(e instanceof Error ? e.message : e));
    } finally {
      lock(false);
      bump();
    }
  }
  const action = (label: string, fn: () => unknown, active = false) => (
    <B
      title={label}
      active={active}
      disabled={busy}
      onPress={() => void run(fn)}
    />
  );
  return (
    <Page>
      <Animated.View key={s?.state ?? "idle"} entering={reduced ? undefined : fade}>
        <T bold size={36}>
          {s?.state === "finished" ? "Workout complete" : "Record"}
        </T>
      </Animated.View>
      {!s ? (
        <>
          <Choices items={sports} value={sport} set={setSport} />
          <T muted>
            Allow location to measure your route. On mobile, background access
            keeps recording with the screen locked.
          </T>
        </>
      ) : (
        <T muted>
          {s.sport} · {s.state} ·{" "}
          {s.state === "recording"
            ? fresh
              ? "GPS ±" + elevation(last.acc,pref.imperial)
              : "Waiting for GPS"
            : points.length + " GPS points"}
        </T>
      )}
      {s?.state === "recording" && track.foregroundOnly() && <T muted>Keep QSTRide open. Location is available in the foreground.</T>}
      <RouteMap groups={groups} live={last} />
      <Card>
        <T muted>Distance</T>
        <Reading
          value={distance(m.distance, pref.imperial)}
          unit={pref.imperial ? "mi" : "km"}
        />
        <T>
          Elapsed {clock(s ? seconds(s) : 0)} Moving {clock(m.moving)}
        </T>
        <T>
          Speed{" "}
          {fresh && s?.state === "recording"
            ? (live?.speed != null ? velocity(live.speed, pref.imperial) : "—")
            : "—"}
        </T>
      </Card>
      <StatsSheet>
        <T>Average speed {velocity(m.avg, pref.imperial)}</T>
        <T>Maximum speed {velocity(m.max, pref.imperial)}</T>
        <T>
          Ascent{" "}
          {points.some((p) => p.alt !== null) ? elevation(m.gain,pref.imperial) : "—"}
        </T>
        <T>Accepted GPS points {points.length}</T>
      </StatsSheet>
      {!!error && <T>{error}</T>}
      {!s ? (
        action(
          "Start " + sport.toLowerCase(),
          () => track.start(sport as Sport),
          true,
        )
      ) : (
        <View style={row}>
          {s.state === "recording" && action("Pause", track.pause, true)}
          {s.state === "paused" && action("Resume", track.resume, true)}
          {s.state !== "finished" && action("Finish", track.finish)}
          {s.state === "finished" &&
            action(
              "Save activity",
              () => {
                track.save(saveWorkout);
                router.navigate("/activities");
              },
              true,
            )}
          <B
            title="Discard"
            disabled={busy}
            onPress={() =>
              confirmRemove(
                "Discard this workout?",
                () => void run(track.discard),
              )
            }
          />
        </View>
      )}
    </Page>
  );
}
