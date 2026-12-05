import { router } from "expo-router";
import React from "react";
import { Image, Pressable, View } from "react-native";
import { Medal, UsersRound, ChevronRight, MessageCircle } from "./icons";
import { Card, T, row, usePalette } from "./ui";
import { medals, type Person, type SocialProfile } from "../domain/social";

export function Avatar({ person, size = 48 }: { person: Pick<Person, "avatar" | "alias">; size?: number }) {
  return <View accessible accessibilityLabel={person.alias + " avatar"} style={{
    width: size, height: size, borderRadius: size / 2, overflow: "hidden", alignItems: "center",
    justifyContent: "center", backgroundColor: "#C5FF38", borderWidth: 1, borderColor: "#00000019",
  }}>
    {person.avatar ? <Image source={{ uri: person.avatar }} style={{ width: size, height: size }} /> :
      <T size={size * 0.35} bold style={{ color: "#142004" }}>{Array.from(person.alias).slice(0, 2).join("").toUpperCase()}</T>}
  </View>;
}

export function PersonRow({ person, subtitle, onPress }: { person: Person; subtitle?: string; onPress?: () => void }) {
  const c = usePalette();
  return <Pressable accessibilityRole="button" accessibilityLabel={person.alias + (subtitle ? ", " + subtitle : "")}
    onPress={onPress ?? (() => router.push({ pathname: "/person", params: { id: person.id } }))}
    style={({ pressed }) => ({
      ...row, flexWrap: "nowrap", gap: 12, minHeight: 64, padding: 8, borderRadius: 14,
      backgroundColor: pressed ? c.line : c.card,
    })}>
    <Avatar person={person} size={42} />
    <View style={{ flex: 1, gap: 3 }}>
      <T bold>{person.alias}</T>
      {!!(subtitle || person.handle) && <T muted size={13}>{subtitle || "@" + person.handle}</T>}
    </View>
    <ChevronRight color={c.muted} size={19} />
  </Pressable>;
}

export function ProfileHeader({ person }: { person: SocialProfile }) {
  const c = usePalette();
  const medal = medals.find((item) => item.km === person.featured);
  return <Card>
    <View style={{ ...row, flexWrap: "nowrap", gap: 14 }}>
      <Avatar person={person} size={68} />
      <View style={{ flex: 1, gap: 4 }}>
        <T bold size={27}>{person.alias}</T>
        {!!person.handle && <T muted size={14}>@{person.handle}</T>}
      </View>
    </View>
    <View style={{ flexDirection: "row", gap: 12, marginVertical: 4 }}>
      <Stat title="Followers" value={person.followers} icon={<UsersRound color={c.accent} size={16} />}
        action={() => router.push({ pathname: "/people", params: { id: person.id, list: "followers" } })} />
      <Stat title="Following" value={person.following} icon={<UsersRound color={c.accent} size={16} />}
        action={() => router.push({ pathname: "/people", params: { id: person.id, list: "following" } })} />
    </View>
    {medal && <View style={row}>
      <Medal color={medal.color} size={26} />
      <T bold>{medal.name}</T>
    </View>}
  </Card>;
}

function Stat({ title, value, icon, action }: { title: string; value: number; icon: React.ReactNode; action: () => void }) {
  const c = usePalette();
  return <Pressable accessibilityRole="button" accessibilityLabel={value + " " + title}
    onPress={action} style={({ pressed }) => ({
      flex: 1, gap: 4, padding: 10, minHeight: 58, borderRadius: 12,
      backgroundColor: pressed ? c.line : c.bg,
    })}>
    <View style={row}>{icon}<T bold size={19}>{value}</T></View>
    <T muted size={13}>{title}</T>
  </Pressable>;
}

export function InboxHeading() {
  return <View style={{ gap: 8 }}>
    <View style={row}>
      <View style={{ width: 36, height: 36, justifyContent: "center", alignItems: "center", borderRadius: 10, backgroundColor: "#C5FF38" }}>
        <MessageCircle color="#142004" size={21} />
      </View>
      <T bold size={36}>Inbox</T>
    </View>
  </View>;
}
