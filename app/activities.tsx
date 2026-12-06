import React, { useState } from "react";
import { router } from "expo-router";
import { Page, Card, T, B, sports, usePrefs } from "../src/components/ui";
import { Choices } from "../src/components/form";
import { useHistory, distance } from "../src/data/hooks";
import { clock, seconds } from "../src/domain/model";
export default function Activities() {
  const [filter, set] = useState("All"),
    pref = usePrefs();
  const history = useHistory();
  const all = React.useMemo(() => history.filter((s) => filter === "All" || s.sport === filter),[history,filter]);
  return (
    <Page>
      <T bold size={36}>
        Activities
      </T>
      <Choices items={["All", ...sports]} value={filter} set={set} />
      {all.length === 0 ? (
        <Card>
          <T bold>No workouts here yet</T>
          <T muted>Your saved activities appear here after recording.</T>
          <B
            title="Record an activity"
            onPress={() => router.navigate("/record")}
          />
        </Card>
      ) : (
        all.map((s) => (
          <Card key={s.id}>
            <T muted>
              {s.sport} · {new Date(s.start).toLocaleDateString()}
            </T>
            <T bold size={24}>
              {s.name}
            </T>
            <T>
              {distance(s.stats.distance, pref.imperial)}{" "}
              {pref.imperial ? "mi" : "km"} · {clock(seconds(s))}
            </T>
            <B
              title="View details"
              onPress={() =>
                router.push({ pathname: "/details", params: { id: s.id } })
              }
            />
          </Card>
        ))
      )}
    </Page>
  );
}
