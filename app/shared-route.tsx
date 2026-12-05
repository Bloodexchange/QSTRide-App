import { router, useLocalSearchParams } from "expo-router";
import { B, Page, T } from "../src/components/ui";
import RouteMap from "../src/components/RouteMap";
import { useAccount } from "../src/data/AccountProvider";
import { useResource } from "../src/data/socialClient";
import type { SharedRoute } from "../src/domain/social";

export default function SharedRouteScreen() {
  const { person, id, name } = useLocalSearchParams<{ person: string; id: string; name: string }>();
  const owner = useAccount().user?.id ?? "";
  const { data, error } = useResource<SharedRoute>(person && id ?
    "social/routes/" + encodeURIComponent(person) + "/" + encodeURIComponent(id) : null,owner);
  return <Page>
    <B title="Back to profile" onPress={() => router.canGoBack() ? router.back() : router.replace("/community")} />
    <T bold size={32}>{name ?? "Shared route"}</T>
    {data ? <><RouteMap groups={data} /><T muted size={13}>Route ends are hidden within 200 m.</T></>
      : <T muted>{error ?? "Loading shared route…"}</T>}
  </Page>;
}
