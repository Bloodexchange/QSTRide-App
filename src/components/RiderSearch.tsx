import React from "react";
import { Pressable, TextInput, View } from "react-native";
import { router } from "expo-router";
import { X, Search } from "./icons";
import { PersonRow } from "./Social";
import { B, T, usePalette } from "./ui";
import { useAccount } from "../data/AccountProvider";
import { useResource } from "../data/socialClient";
import type { Person } from "../domain/social";

export function RiderSearch() {
  const owner = useAccount().user?.id ?? "";
  const c = usePalette();
  const [query, setQuery] = React.useState("");
  const [term, setTerm] = React.useState("");
  const current = query.trim().replace(/^@/,"");
  React.useEffect(() => {
    const timer = setTimeout(() => setTerm(current),250);
    return () => clearTimeout(timer);
  },[current]);
  const path = term === current && term.length >= 2 ? "social/search?q=" + encodeURIComponent(term) : null;
  const { data, error, refresh } = useResource<Person[]>(path,owner);

  return <View style={{ gap: 8 }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50,
      paddingLeft: 14, paddingRight: current ? 2 : 14, borderRadius: 16, borderWidth: 1,
      borderColor: c.inputLine, backgroundColor: c.card }}>
      <Search size={20} color={c.accent} />
      <TextInput accessibilityLabel="Search by nickname or username" placeholder="Search riders"
        placeholderTextColor={c.muted} value={query} onChangeText={setQuery} autoCapitalize="none"
        autoCorrect={false} maxLength={25} returnKeyType="search"
        style={{ flex: 1, paddingVertical: 11, minWidth: 0, color: c.ink, fontSize: 16 }} />
      {!!query && <Pressable accessibilityRole="button" accessibilityLabel="Clear search"
        hitSlop={4} onPress={() => setQuery("")} style={{ padding: 12 }}>
        <X size={18} color={c.muted} />
      </Pressable>}
    </View>
    {!!current && <View style={{ gap: 8, padding: 12, borderRadius: 16, backgroundColor: c.card }}>
      {!owner ? <B title="Sign in to search riders" onPress={() => router.push("/account")} /> :
        error ? <><T size={14}>{error}</T><B title="Retry search" onPress={refresh} /></> :
          current.length < 2 ? <T size={14} muted>Enter at least two characters.</T> :
            !data ? <T size={14} muted>Searching…</T> :
              data.length ? data.map((person) => <PersonRow key={person.id} person={person} />) :
                <T size={14} muted>No riders found.</T>}
    </View>}
  </View>;
}
