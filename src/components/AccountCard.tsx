import React from "react";
import { router } from "expo-router";
import { Switch, View } from "react-native";
import { useAccount } from "../data/AccountProvider";
import { repo } from "../data/db";
import { importGuestWorkouts, routesBackup, setRoutesBackup, syncWorkouts, useWorkoutSync } from "../data/workoutSync";
import { B, Card, T, row, usePalette } from "./ui";

export function AccountCard() {
  const { user, signOut } = useAccount();
  const c = usePalette();
  const state = useWorkoutSync();
  const [error, setError] = React.useState("");
  const [leaving, setLeaving] = React.useState(false);
  if (!user) return (
    <Card>
      <T size={21} bold>Keep your workouts with you</T>
      <T muted>Sign in to sync your workout history across devices.</T>
      <B title="Sign in or create account" active onPress={() => router.navigate("/account")} />
    </Card>
  );
  const guests = repo.guestSaved().length;
  return (
    <Card>
      <View style={{ ...row, justifyContent: "space-between" }}>
        <T size={21} bold>{user.username || user.name}</T>
        <T muted size={13}>{state.state === "synced" ? "Synced" : state.state === "error" ? "Sync paused" : "Syncing…"}</T>
      </View>
      {state.state === "error" && <>
        <T muted>{state.error}</T>
        <B title="Retry sync" onPress={() => void syncWorkouts(user.id)} />
      </>}
      {guests > 0 && <>
        <T muted>{guests} {guests === 1 ? "workout is" : "workouts are"} saved as a guest on this device.</T>
        <B title="Move guest workouts to this account" onPress={importGuestWorkouts} />
      </>}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <T bold>Back up GPS routes from this device</T>
          <T size={13} muted>Upload route coordinates to your private account. Turning this off stops future uploads from this device.</T>
        </View>
        <Switch accessibilityLabel="Back up GPS routes from this device" value={routesBackup()}
          trackColor={{ true: "#C5FF38" }} thumbColor={routesBackup() ? "#F3FFDD" : c.muted} onValueChange={setRoutesBackup} />
      </View>
      {!!error && <View accessibilityRole="alert"><T>{error}</T></View>}
      <B title={leaving ? "Signing out…" : "Sign out"} disabled={leaving}
        onPress={async () => {
          setLeaving(true);
          setError("");
          try { await signOut(); }
          catch (issue) { setError(issue instanceof Error ? issue.message : "Could not sign out. Try again."); }
          finally { setLeaving(false); }
        }} />
    </Card>
  );
}
