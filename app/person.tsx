import React from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { B, Card, Page, T, row } from "../src/components/ui";
import { ProfileHeader } from "../src/components/Social";
import { useResource, json } from "../src/data/socialClient";
import { api } from "../src/data/accountClient";
import { useAccount } from "../src/data/AccountProvider";
import type { SocialProfile } from "../src/domain/social";

export default function PersonProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const owner = useAccount().user?.id ?? "";
  const path = id ? id === owner ? "social/me" : "social/people/" + encodeURIComponent(id) : null;
  const { data, error, refresh } = useResource<SocialProfile>(path,owner);
  const [busy, setBusy] = React.useState(false);
  const [status, setStatus] = React.useState("");
  const [confirm, setConfirm] = React.useState(false);

  async function action(kind: "follow" | "block") {
    if (!path || !data || busy) return;
    setBusy(true);
    setStatus("");
    try {
      await api(path + "/" + kind,owner,json("PUT",kind === "follow" ? { follow: !data.follows } : {}));
      if (kind === "block") router.replace("/community");
      else refresh();
    } catch (error) { setStatus(String(error)); }
    finally { setBusy(false); }
  }

  return <Page>
    <B title="Back" onPress={() => router.canGoBack() ? router.back() : router.replace("/community")} />
    {!data && <Card>
      <T muted>{error ?? (!owner ? "Sign in to view this profile." : "Loading profile…")}</T>
      {error ? <B title="Retry profile" onPress={refresh} /> :
        !owner && <B title="Sign in" onPress={() => router.push("/account")} />}
    </Card>}
    {data && <>
      <ProfileHeader person={data} />
      {owner === id ? <B title="Edit profile" onPress={() => router.push("/edit-community")} /> : <>
        <View style={row}>
          <B title={data.follows ? "Unfollow" : "Follow"} active={!data.follows} disabled={busy}
            onPress={() => void action("follow")} />
          <B title="Message" onPress={() => router.push({ pathname: "/chat", params: { id } })} />
        </View>
      </>}
      <Card>
        <T bold size={21}>Shared rides and activities</T>
        {data.workouts.length === 0 && <T muted>No shared workouts yet.</T>}
        {data.workouts.map((workout) => <View key={workout.id} style={{ gap: 6 }}>
          <T bold>{workout.name}</T>
          <T muted>{workout.sport} · {(workout.distance / 1000).toFixed(1)} km · {workout.day}</T>
          {workout.hasRoute && <B title={"View route · " + workout.name}
            onPress={() => router.push({ pathname: "/shared-route", params: { person: data.id, id: workout.id, name: workout.name } })} />}
        </View>)}
      </Card>
      {owner !== id && <B title={confirm ? "Confirm block" : "Block rider"} disabled={busy}
        onPress={() => confirm ? void action("block") : setConfirm(true)} />}
      {confirm && <T muted>Blocking removes the connection and closes the conversation on both accounts.</T>}
    </>}
    {!!status && <T>{status}</T>}
  </Page>;
}
