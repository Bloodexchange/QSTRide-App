import { deleteWorkout, saveWorkout, workoutSummary } from "../src/data/workoutSync";
import React, { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Page, Card, T, B, usePrefs } from "../src/components/ui";
import { Field, confirmRemove } from "../src/components/form";
import { Chart } from "../src/components/Chart";
import RouteMap from "../src/components/RouteMap";
import { repo } from "../src/data/db";
import { share } from "../src/data/share";
import { useRefresh, distance, velocity, elevation } from "../src/data/hooks";
import { gpx, sections, seconds, clock } from "../src/domain/model";
import { ShareWorkout } from "../src/components/ShareWorkout";
export default function Details() {
  const { id } = useLocalSearchParams<{ id: string }>(),
    { bump } = useRefresh(),
    p = usePrefs(),
    s = repo.sessions().find((x) => x.id === id),
    [edit, rename] = useState<string | null>(null),
    [error, fail] = useState("");
  if (!s)
    return (
      <Page>
        <T>Activity unavailable</T>
        <B title="Activities" onPress={() => router.navigate("/activities")} />
      </Page>
    );
  const points = repo.fixes(s.id),
    groups = sections(points, p.privateEnds),
    m = workoutSummary(s.id, points),
    alts = points.filter((x) => x.alt !== null),
    when = (t: number) => new Date(t).toLocaleTimeString(),
    unit = p.imperial ? "mi" : "km";
  return (
    <Page>
      <T muted>
        {s.sport} · {new Date(s.start).toLocaleDateString()}
      </T>
      <T bold size={34}>
        {s.name}
      </T>
      <RouteMap groups={groups} />
      {p.privateEnds && (
        <T muted size={13}>
          Route ends hidden within 200 m on maps and exports.
        </T>
      )}
      <Card>
        <T size={44} bold>
          {distance(m.distance, p.imperial)} {unit}
        </T>
        <T>
          Total {clock(seconds(s))} · Moving {clock(m.moving)}
        </T>
        <T>
          Average {velocity(m.avg, p.imperial)} · Max{" "}
          {velocity(m.max, p.imperial)}
        </T>
        <T>Elevation gain {m.gain || alts.length ? elevation(m.gain,p.imperial) : "—"}</T>
        {s.sport === "Running" && (
          <T>
            Pace{" "}
            {m.avg
              ? clock((p.imperial ? 1609.344 : 1000) / m.avg) + " / " + unit
              : "—"}
          </T>
        )}
      </Card>
      <Card>
        <T bold>Speed</T>
        <Chart
          values={m.speeds.map((x) => x.v * (p.imperial ? 2.23694 : 3.6))}
          labels={m.speeds.map((x) => when(x.t))}
          unit={p.imperial ? "mph" : "km/h"}
        />
        <T bold>Elevation</T>
        <Chart
          values={alts.map((x) => x.alt! * (p.imperial ? 3.28084 : 1))}
          labels={alts.map((x) => when(x.t))}
          unit={p.imperial ? "ft" : "m"}
        />
      </Card>
      <Card>
        <T bold>Timeline</T>
        <T>Start {when(s.start)}</T>
        {points
          .filter((x, i) => i > 0 && x.seg !== points[i - 1].seg)
          .map((x) => (
            <T key={x.t}>First GPS fix after resume {when(x.t)}</T>
          ))}
        <T>Finish {s.end ? when(s.end) : "—"}</T>
      </Card>
      {edit !== null ? (
        <>
          <Field label="Activity name" value={edit} change={rename} />
          <B
            title="Save name"
            disabled={!edit.trim()}
            onPress={() => {
              saveWorkout({ ...s, name: edit.trim() });
              rename(null);
              bump();
            }}
          />
        </>
      ) : (
        <B title="Rename activity" onPress={() => rename(s.name)} />
      )}
      <B
        title={s.star ? "Remove from saved routes" : "Save route"}
        onPress={() => {
          saveWorkout({ ...s, star: s.star ? 0 : 1 });
          bump();
        }}
      />
      <B
        title="Export GPX"
        disabled={!groups.length}
        onPress={() =>
          share(s.id + ".gpx", gpx(s, groups), "application/gpx+xml").catch(
            (e) => fail(String(e)),
          )
        }
      />
      {!groups.length && <T muted>{points.length
        ? "This route is inside the hidden endpoint zones. To export it, change Location privacy in Profile."
        : "This device has no GPS route for this workout. GPX export is unavailable."}</T>}
      <ShareWorkout id={s.id} />
      {!!error && <T>{error}</T>}
      <B
        title="Delete activity"
        onPress={() =>
          confirmRemove("Delete this activity and its GPS history?", () => {
            deleteWorkout(s.id);
            router.navigate("/activities");
          })
        }
      />
    </Page>
  );
}
