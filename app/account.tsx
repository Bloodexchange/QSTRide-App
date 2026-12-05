import React from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Image, Platform, Pressable, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { AccountField } from "../src/components/AccountField";
import { Page, Card, T, B, usePalette } from "../src/components/ui";
import { accountEmail, loginPattern } from "../src/domain/account";
import { useAccount } from "../src/data/AccountProvider";
import { accountServerConfigured, api, authClient, missingAccountServer } from "../src/data/accountClient";
import { repo } from "../src/data/db";

function GoogleMark() {
  return (
    <Svg width={19} height={19} viewBox="0 0 48 48" aria-hidden>
      <Path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.6c3.9-3.6 6.1-8.9 6.1-15Z" />
      <Path fill="#34A853" d="M24 44c5.5 0 10.2-1.8 13.5-4.5l-6.6-5.1c-1.8 1.2-4.1 1.9-6.9 1.9-5.3 0-9.8-3.6-11.4-8.4H5.8v5.3A20 20 0 0 0 24 44Z" />
      <Path fill="#FBBC05" d="M12.6 27.9a12.2 12.2 0 0 1 0-7.8v-5.3H5.8a20 20 0 0 0 0 18.4l6.8-5.3Z" />
      <Path fill="#EA4335" d="M24 11.7c3 0 5.6 1 7.7 3.1l5.8-5.8A19.2 19.2 0 0 0 24 4 20 20 0 0 0 5.8 14.8l6.8 5.3C14.2 15.3 18.7 11.7 24 11.7Z" />
    </Svg>
  );
}

export default function AccountScreen() {
  const c = usePalette();
  const { user, refresh } = useAccount();
  const { google } = useLocalSearchParams<{ google?: string }>();
  const [creating, setCreating] = React.useState(false);
  const [login, setLogin] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [working, setWorking] = React.useState(false);
  const [googleReady, setGoogleReady] = React.useState<boolean | null>(null);
  const [error, setError] = React.useState(google ? "Google sign-in did not finish. Try again." : "");

  React.useEffect(() => {
    let active = true;
    api<{ google: boolean }>("config")
      .then((config) => { if (active) setGoogleReady(config.google); })
      .catch(() => { if (active) setGoogleReady(false); });
    return () => { active = false; };
  }, []);

  async function submit(kind: "password" | "google") {
    if (working || !accountServerConfigured) return;
    setError("");
    if (repo.active()) {
      setError("Save or discard your current workout before changing accounts.");
      return;
    }
    const username = login.trim();
    if (kind === "password" && (!loginPattern.test(username) || password.length < (creating ? 8 : 1) || password.length > 128)) {
      setError(creating ? "Use a valid username and a password with 8 to 128 characters." : "Enter your username and password.");
      return;
    }
    setWorking(true);
    try {
      await api("config").catch(() => { throw Error("The QSTRide server is unreachable. Check your internet connection and try again."); });
      if (kind === "google") {
        const callback = Platform.OS === "web" ? window.location.origin : "";
        const result = await authClient.signIn.social({ provider: "google", callbackURL: callback + "/profile",
          errorCallbackURL: callback + "/account?google=failed",
        });
        if (result.error) throw Error("Google sign-in failed. Try again.");
        if (Platform.OS === "web" && result.data?.redirect) return;
      } else if (creating) {
        const result = await authClient.signUp.email({ username, name: username, email: accountEmail(username), password });
        if (result.error) {
          if (result.error.status === 429) throw Error("Too many attempts. Try again in a minute.");
          if (result.error.status === 422 || /USER.*EXIST|USERNAME.*TAKEN/i.test(result.error.code ?? ""))
            throw Error("This username is taken. Choose another or sign in.");
          throw Error("Could not create your account. Check the username and connection and try again.");
        }
      } else {
        const result = await authClient.signIn.username({ username, password });
        if (result.error) {
          if (result.error.status === 429) throw Error("Too many attempts. Try again in a minute.");
          throw Error(result.error.status === 401
            ? "That username and password do not match. Try again."
            : "Could not sign in. Check your connection and try again.");
        }
      }
      await refresh();
      if (repo.owner()) router.replace("/profile");
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Could not sign in. Try again.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <Page>
      <View style={{ width: "100%", maxWidth: 460, alignSelf: "center", gap: 16 }}>
        <View style={{ overflow: "hidden", borderRadius: 23, backgroundColor: "#19230E", padding: 23, minHeight: 174, justifyContent: "space-between", gap: 15 }}>
          <View pointerEvents="none" style={{ position: "absolute", right: -20, bottom: 0, opacity: 0.72 }}>
            <Svg width={240} height={166} viewBox="0 0 240 166" aria-hidden>
              <Path d="M4 169C35 129 65 152 97 112s19-70 58-77 63 8 89-32 M25 174c32-44 59-18 89-51s24-63 53-69 57 6 77-22 M45 176c25-31 59-18 81-40s35-62 54-63 42 9 66-11 M63 177c21-20 56-12 78-35s34-46 47-46 30 7 58-10" fill="none" stroke="#3D5723" strokeWidth={1.5} />
              <Path d="M81 153c32 0 50-10 62-25s12-49 38-50 38-19 47-42" fill="none" stroke="#C5FF38" strokeWidth={2.4} strokeLinecap="round" />
              <Circle cx={228} cy={36} r={5} fill="#C5FF38" />
            </Svg>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 9 }}>
            <Image source={require("../assets/icon.png")} style={{ width: 33, height: 33, borderRadius: 8 }} />
            <T bold size={16} style={{ color: "#E4F2CC" }}>QSTRide</T>
          </View>
          <View style={{ gap: 5 }}>
            <T bold size={35} style={{ color: "#F5F9F0" }}>{creating ? "Create an account" : "Welcome back"}</T>
            <T size={15} style={{ color: "#CDDAB9", maxWidth: 265 }}>Your workout history, on every device.</T>
          </View>
        </View>
        {user ? (
          <Card>
            <T bold>Signed in as {user.username || user.name}</T>
            <B title="Go to profile" active onPress={() => router.replace("/profile")} />
          </Card>
        ) : (
          <Card>
            <Pressable
              accessibilityRole="button" accessibilityState={{ disabled: working || googleReady !== true }}
              disabled={working || googleReady !== true}
              onPress={() => void submit("google")}
              style={({ pressed }) => ({
                minHeight: 49, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10,
                borderRadius: 13, backgroundColor: "#FFF", opacity: working || googleReady !== true ? 0.72 : pressed ? 0.8 : 1,
              })}>
              <GoogleMark />
              <T size={15} bold style={{ color: "#1F1F1F" }}>Continue with Google</T>
            </Pressable>
            {googleReady === false && <T size={13} muted>Google sign-in is unavailable on this server.</T>}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginVertical: 3 }}>
              <View style={{ flex: 1, height: 1, backgroundColor: c.line }} />
              <T muted size={13}>or use a username</T>
              <View style={{ flex: 1, height: 1, backgroundColor: c.line }} />
            </View>
            <AccountField label="Username" value={login} onChange={setLogin} disabled={working} />
            <AccountField key={String(creating)} label="Password" value={password} onChange={setPassword}
              password creating={creating} disabled={working} onSubmit={() => void submit("password")} />
            {creating && <T muted size={13}>Username: 3–24 letters (A–Z), numbers, dots or underscores. Password: at least 8 characters.</T>}
            {(!accountServerConfigured || !!error) && <View accessibilityRole="alert"><T size={14}>{accountServerConfigured ? error : missingAccountServer}</T></View>}
            <B title={working ? "Please wait…" : creating ? "Create account" : "Sign in"} active disabled={working || !accountServerConfigured}
              onPress={() => void submit("password")} />
            <B title={creating ? "I already have an account" : "Create an account"} disabled={working}
              onPress={() => { setCreating(!creating); setPassword(""); setError(""); }} />
          </Card>
        )}
        <B title="Back to profile" onPress={() => router.replace("/profile")} />
      </View>
    </Page>
  );
}
