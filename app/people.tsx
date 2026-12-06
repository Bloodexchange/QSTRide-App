import React from "react";
import { router, useLocalSearchParams } from "expo-router";
import { B, Card, Page, T } from "../src/components/ui";
import { PersonRow } from "../src/components/Social";
import { useResource } from "../src/data/socialClient";
import { useAccount } from "../src/data/AccountProvider";
import type { Person } from "../src/domain/social";

export default function PeopleList() {
  const { id, list } = useLocalSearchParams<{ id: string; list: "followers" | "following" }>();
  const { user } = useAccount();
  const path = id && list ? "social/people/" + encodeURIComponent(id) + "/" + list : null;
  const { data, error, refresh } = useResource<Person[]>(path,user?.id ?? "");
  return <Page>
    <B title="Back" onPress={() => router.canGoBack() ? router.back() : router.replace("/community")} />
    <T bold size={36}>{list === "following" ? "Following" : "Followers"}</T>
    <Card>
      {data?.map((person) => <PersonRow key={person.id} person={person} />)}
      {data?.length === 0 && <T muted>No discoverable riders here yet.</T>}
      {!data && <T muted>{error ?? (user ? "Loading…" : "Sign in to view this list.")}</T>}
      {!!error && <B title="Retry list" onPress={refresh} />}
    </Card>
  </Page>;
}
