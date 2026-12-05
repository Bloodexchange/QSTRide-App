import React from "react";
import { router } from "expo-router";
import { B, Card, T } from "./ui";
import { repo } from "../data/db";
import { api } from "../data/accountClient";
import { useAccount } from "../data/AccountProvider";
import { json, useResource } from "../data/socialClient";
import { syncWorkouts } from "../data/workoutSync";

type ShareState = { shared: boolean; hasRoute: boolean };

export function ShareWorkout({ id }: { id: string }) {
  const owner = useAccount().user?.id ?? "";
  const path = "social/shared/" + encodeURIComponent(id);
  const publication = useResource<ShareState>(path,owner);
  const [status, setStatus] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [choose, setChoose] = React.useState(false);

  async function update(withRoute: boolean | null) {
    setBusy(true);
    setStatus("");
    try {
      if (withRoute === null) {
        await api(path,owner,{ method: "DELETE" });
        setStatus("Removed from your community profile.");
      } else {
        await syncWorkouts(owner);
        const fixes = withRoute ? repo.fixes(id) : [];
        await api(path,owner,json("PUT",{ withRoute, route: fixes.length ? fixes : undefined }));
        setStatus("Shared on your community profile.");
      }
      setChoose(false);
      publication.refresh();
    } catch (error) { setStatus(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); }
  }

  if (!owner) return null;
  return <Card>
    <T bold>Share with the community</T>
    <T muted>{publication.data?.shared
      ? publication.data.hasRoute ? "This workout and its trimmed map are visible on your profile." : "This workout is visible on your profile."
      : "Choose which workouts appear on your community profile."}</T>
    {publication.error && <T muted>{publication.error}</T>}
    {choose ? <>
      <T muted size={13}>The shared map hides points within 200 m of both ends. Riders can see the remaining path.</T>
      <B title="Share workout and trimmed route" active disabled={busy} onPress={() => void update(true)} />
      <B title="Share workout statistics" disabled={busy} onPress={() => void update(false)} />
      <B title="Cancel" disabled={busy} onPress={() => setChoose(false)} />
    </> : <B title={publication.data?.shared ? "Change sharing" : "Share workout"} disabled={busy}
      onPress={() => setChoose(true)} />}
    {publication.data?.shared && <B title="Remove from community profile" disabled={busy} onPress={() => void update(null)} />}
    {!!status && <T>{status}</T>}
    <B title="Community profile settings" onPress={() => router.push("/edit-community")} />
  </Card>;
}
