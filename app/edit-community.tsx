import React from "react";
import { Switch, View } from "react-native";
import { router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { B, Card, Page, T, row, usePalette } from "../src/components/ui";
import { Avatar } from "../src/components/Social";
import { Field } from "../src/components/form";
import { Medal } from "../src/components/icons";
import { useResource, json } from "../src/data/socialClient";
import { useAccount } from "../src/data/AccountProvider";
import { api } from "../src/data/accountClient";
import { aliasPattern } from "../src/domain/account";
import { medals, type Person, type SocialProfile } from "../src/domain/social";

export default function EditCommunityProfile() {
  const owner = useAccount().user?.id ?? "";
  const profile = useResource<SocialProfile>("social/me",owner);
  return <Page>
    <B title="Back" onPress={() => router.canGoBack() ? router.back() : router.replace("/community")} />
    <T bold size={34}>Community profile</T>
    {profile.data ? <Editor key={owner} owner={owner} profile={profile.data} />
      : <Card>
        <T muted>{profile.error ?? (owner ? "Loading profile…" : "Sign in to edit your community profile.")}</T>
        {profile.error ? <B title="Retry profile" onPress={profile.refresh} /> :
          !owner && <B title="Sign in" onPress={() => router.push("/account")} />}
      </Card>}
  </Page>;
}

function Editor({ owner, profile }: { owner: string; profile: SocialProfile }) {
  const c = usePalette();
  const [alias, setAlias] = React.useState(profile.alias);
  const [avatar, setAvatar] = React.useState(profile.avatar);
  const [discoverable, setDiscoverable] = React.useState(profile.discoverable);
  const [featured, setFeatured] = React.useState(profile.featured);
  const [busy, setBusy] = React.useState(false);
  const [status, setStatus] = React.useState("");
  const blocked = useResource<Person[]>("social/blocked",owner);
  const unlocked = medals.filter((medal) => profile.distance >= medal.km * 1000);
  const next = medals.find((medal) => !unlocked.includes(medal));
  async function changePhoto() {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1,1] });
      if (result.canceled) return;
      const manipulator = ImageManipulator.manipulate(result.assets[0].uri);
      if (result.assets[0].width >= result.assets[0].height) manipulator.resize({ width: 256 });
      else manipulator.resize({ height: 256 });
      const image = await manipulator.renderAsync();
      const jpeg = await image.saveAsync({ base64: true, format: SaveFormat.JPEG, compress: 0.8 });
      if (!jpeg.base64) throw Error("Could not read this image.");
      setAvatar("data:image/jpeg;base64," + jpeg.base64);
    } catch (error) { setStatus(String(error)); }
  }
  async function save() {
    if (!aliasPattern.test(alias.trim())) {
      setStatus("Choose a nickname with 3 to 24 letters, numbers, dots, dashes or underscores.");
      return;
    }
    setBusy(true);
    setStatus("");
    try {
      await api("social/me",owner,json("PUT",{ alias: alias.trim(), avatar, discoverable, featured }));
      router.replace({ pathname: "/person", params: { id: owner } });
    } catch (error) { setStatus(String(error)); }
    finally { setBusy(false); }
  }
  return <>
    <Card>
      <View style={row}><Avatar person={{ avatar, alias }} size={68} /><B title="Change avatar" onPress={() => void changePhoto()} />
        {!!avatar && <B title="Remove avatar" onPress={() => setAvatar(null)} />}
      </View>
      <T bold>Nickname</T>
      <Field label="Nickname" value={alias} change={setAlias} />
      <View style={{ ...row, flexWrap: "nowrap", justifyContent: "space-between" }}>
        <T bold>Show me in rider search</T>
        <Switch accessibilityLabel="Show me in rider search" value={discoverable} onValueChange={setDiscoverable}
          trackColor={{ true: "#94BF27", false: c.line }} />
      </View>
      <T muted size={13}>Riders can find your nickname, follow you and send a message request. Workouts appear after you share them individually.</T>
    </Card>
    <Card>
      <View style={row}><Medal size={24} color={c.accent} /><T bold size={21}>Distance medals</T></View>
      <T muted>{(profile.distance / 1000).toFixed(1)} km across synced workouts</T>
      {next && <T muted size={13}>Next medal at {next.km} km.</T>}
      {!!unlocked.length && <View style={row}>
        <B title="Hide medal" selected={featured === null} onPress={() => setFeatured(null)} />
        {unlocked.map((medal) => <B key={medal.km} title={medal.name} active={featured === medal.km}
          selected={featured === medal.km} onPress={() => setFeatured(medal.km)} />)}
      </View>}
    </Card>
    <B title="Save community profile" active disabled={busy} onPress={() => void save()} />
    {!!status && <T>{status}</T>}
    {!!blocked.data?.length && <Card>
      <T bold>Blocked riders</T>
      {blocked.data.map((person) => <View key={person.id} style={{ ...row, justifyContent: "space-between" }}>
        <T>{person.alias}</T><B title={"Unblock " + person.alias} onPress={async () => {
          try {
            await api("social/people/" + encodeURIComponent(person.id) + "/block",owner,{ method: "DELETE" });
            blocked.refresh();
          } catch (error) { setStatus(String(error)); }
        }} />
      </View>)}
    </Card>}
  </>;
}
