import React from "react";
import { router } from "expo-router";
import { View, Image, Pressable } from "react-native";
import {
  Bike,
  Footprints,
  Mountain,
  PersonStanding,
} from "../src/components/icons";
import {
  Page,
  Card,
  T,
  B,
  row,
  sports,
  usePrefs,
  usePalette,
} from "../src/components/ui";
import { WeeklyChart } from "../src/components/Chart";
import { history, useRefresh, distance, elevation } from "../src/data/hooks";
import { seconds, clock } from "../src/domain/model";
import { active } from "../src/data/tracker";
import { RiderSearch } from "../src/components/RiderSearch";
export default function Home() {
  useRefresh();
  const p = usePrefs(),
    c = usePalette(),
    all = history(),
    today = new Date(),
    todayIndex = (today.getDay() + 6) % 7,
    days = Array.from(
      { length: 8 },
      (_, i) =>
        new Date(
          today.getFullYear(),
          today.getMonth(),
          today.getDate() - todayIndex + i,
        ),
    ),
    week = all.filter((s) => s.start >= days[0].getTime() && s.start < days[7].getTime()),
    total = week.reduce((n, s) => n + s.stats.distance, 0),
    unit = p.imperial ? "mi" : "km",
    go = (s: string) =>
      router.push({ pathname: "/record", params: { sport: s } });
  return (
    <Page>
      <RiderSearch />
      <View style={{ ...row, justifyContent: "space-between" }}>
        <View style={row}>
          <Image
            source={require("../assets/icon.png")}
            style={{ height: 36, width: 36, borderRadius: 9 }}
          />
          <T bold size={23}>
            QSTRide
          </T>
        </View>
        <T muted size={12}>
          Every Move Matters.
        </T>
      </View>
      <View>
        <T muted>
          {today.toLocaleDateString(undefined, {
            weekday: "long",
            month: "long",
            day: "numeric",
          })}
        </T>
        <T bold size={36}>
          Hello, {p.name}.
        </T>
      </View>
      {active() && (
        <B
          active
          title="Open unfinished workout"
          onPress={() => router.navigate("/record")}
        />
      )}
      <Card>
        <View style={{ ...row, justifyContent: "space-between" }}>
          <T bold>This week</T>
          <T muted size={13}>
            {week.length} {week.length === 1 ? "workout" : "workouts"}
          </T>
        </View>
        <T muted size={13}>
          Total distance
        </T>
        <T bold size={58}>
          {distance(total, p.imperial)}{" "}
          <T size={22} muted>
            {unit}
          </T>
        </T>
        <WeeklyChart
          days={days.slice(0, 7).map((day, index) => ({
            label: day.toLocaleDateString(undefined, { weekday: "long" }),
            shortLabel: day.toLocaleDateString(undefined, { weekday: "short" }),
            distance:
              week
                .filter((s) => s.start >= day.getTime() && s.start < days[index + 1].getTime())
                .reduce((totalDistance, s) => totalDistance + s.stats.distance, 0) /
              (p.imperial ? 1609.344 : 1000),
          }))}
          todayIndex={todayIndex}
          unit={unit}
        />
        <View style={{ ...row, justifyContent: "space-between" }}>
          <T muted>
            {clock(week.reduce((n, s) => n + seconds(s), 0))} total time
          </T>
          <T muted>
            {elevation(week.reduce((n, s) => n + s.stats.gain, 0), p.imperial)} ascent
          </T>
        </View>
      </Card>
      <T size={24} bold>
        Quick start
      </T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {sports.map((s, i) => {
          const Icon = [Bike, Footprints, PersonStanding, Mountain][i];
          return (
              <Pressable
              key={s}
                accessibilityRole="button"
                accessibilityLabel={s}
                onPress={()=>go(s)}
                style={({pressed})=>({
                flexBasis: "46%",
                flexGrow: 1,
                borderRadius: 16,
                backgroundColor: c.card,
                  padding: 16,
                  opacity: pressed ? 0.75 : 1,
                gap: 8,
                })}
            >
              <Icon size={26} color={c.accent} />
                <T bold>{s}</T>
              </Pressable>
          );
        })}
      </View>
      <Card>
        <T bold>Weekly goal</T>
        <T>
          {distance(total, p.imperial)} / {distance(p.goal, p.imperial)} {unit}
        </T>
        <View style={{ height: 6, borderRadius: 6, backgroundColor: c.line }}>
          <View
            style={{
              height: 6,
              width: (Math.min(100, (100 * total) / p.goal) +
                "%") as `${number}%`,
              borderRadius: 6,
              backgroundColor: c.accent,
            }}
          />
        </View>
      </Card>
      <T bold size={24}>
        Recent workouts
      </T>
      {all.length ? (
        all
          .slice(0, 3)
          .map((s) => (
            <B
              key={s.id}
              title={
                s.name +
                " · " +
                distance(s.stats.distance, p.imperial) +
                " " +
                unit
              }
              onPress={() =>
                router.push({ pathname: "/details", params: { id: s.id } })
              }
            />
          ))
      ) : (
        <Card>
          <T bold>Your first workout</T>
          <T muted>
            Choose a sport to record your route. Your saved workouts will appear
            here.
          </T>
          <B
            active
            title="Record an activity"
            onPress={() => router.navigate("/record")}
          />
        </Card>
      )}
    </Page>
  );
}
