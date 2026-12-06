import React, { useState } from "react";
import { View } from "react-native";
import { Page, T, B, sports, usePrefs } from "../src/components/ui";
import { Choices } from "../src/components/form";
import RouteMap from "../src/components/RouteMap";
import { sections } from "../src/domain/model";
import { repo } from "../src/data/db";
import { useHistory, distance } from "../src/data/hooks";
export default function Explore() {
  const all = useHistory();
  const [filter, set] = useState("All"),
    [saved, mark] = useState(false),
    [id, select] = useState(""),
    p = usePrefs();
  const rows = all.filter(
      (s) => (filter === "All" || s.sport === filter) && (!saved || s.star),
    ),
    s = rows.find((x) => x.id === id) ?? rows[0];
  const groups = React.useMemo(() => s ? sections(repo.fixes(s.id),p.privateEnds) : [],[s,p.privateEnds]);
  return (
    <Page>
      <T bold size={36}>
        Explore
      </T>
      <RouteMap
        key={s?.id ?? "world"}
        groups={groups}
      />
      <T bold size={23}>
        Your routes
      </T>
      <Choices items={["All", ...sports]} value={filter} set={set} />
      <B
        title={saved ? "Saved routes only" : "Show saved routes only"}
        active={saved}
        onPress={() => mark(!saved)}
      />
      {rows.length ? (
        rows.map((x) => (
          <B
            key={x.id}
            active={x === s}
            title={
              x.name +
              " · " +
              distance(x.stats.distance, p.imperial) +
              (p.imperial ? " mi" : " km")
            }
            onPress={() => select(x.id)}
          />
        ))
      ) : (
        <T muted>Record a workout to explore its route here.</T>
      )}
    </Page>
  );
}
