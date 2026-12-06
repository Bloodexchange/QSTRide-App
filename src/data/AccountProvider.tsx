import React from "react";
import { ActivityIndicator, AppState, Platform, View } from "react-native";
import type { AccountUser } from "../domain/account";
import { accountServerConfigured, authClient, missingAccountServer, savedAccount, storeAccount } from "./accountClient";
import { repo } from "./db";
import { useWorkoutSync, syncWorkouts } from "./workoutSync";
import { resetPrefs } from "../components/ui";
import { disconnectNotifications } from "./notifications";

type Account = {
  user: AccountUser | null;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
};
const Context = React.createContext<Account>({
  user: null, refresh: async () => {}, signOut: async () => {},
});
export const useAccount = () => React.useContext(Context);

export function AccountProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<AccountUser | null>(null);
  const [ready, setReady] = React.useState(false);
  const request = React.useRef(0);
  const revision = useWorkoutSync((state) => state.revision);

  const select = React.useCallback((account: AccountUser | null) => {
    const owner = account?.id || "";
    if (repo.owner() !== owner) {
      repo.setOwner(owner);
      resetPrefs(repo.setting());
      useWorkoutSync.setState({ state: "idle", error: "" });
    }
    setUser((previous) => previous?.id === account?.id && previous?.name === account?.name &&
      previous?.username === account?.username ? previous : account);
    setReady(true);
  }, []);

  const refresh = React.useCallback(async () => {
    if (!accountServerConfigured) throw Error(missingAccountServer);
    const version = ++request.current;
    const result = await authClient.getSession({
      fetchOptions: { cache: "no-store", timeout: 4500 },
    });
    if (request.current !== version) return;
    if (result.error) throw Error("Account server unavailable. Try again.");
    const identity = result.data?.user;
    const account = identity ? { id: identity.id, name: identity.name, username: identity.username } : null;
    select(account);
    await storeAccount(account);
  }, [select]);

  React.useEffect(() => {
    let mounted = true;
    void refresh().catch(async () => {
      const cached = await savedAccount().catch(() => null);
      if (mounted) select(cached);
    });
    const resume = () => {
      void refresh().catch(() => {});
      const owner = repo.owner();
      if (owner) void syncWorkouts(owner);
    };
    const accountChanged = (event: StorageEvent) => {
      if (event.key === "qstride.active-account") void refresh().catch(() => {});
    };
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") resume();
    });
    if (Platform.OS === "web") {
      window.addEventListener("online", resume);
      window.addEventListener("focus", resume);
      window.addEventListener("storage", accountChanged);
    }
    return () => {
      mounted = false;
      ++request.current;
      appState.remove();
      if (Platform.OS === "web") {
        window.removeEventListener("online", resume);
        window.removeEventListener("focus", resume);
        window.removeEventListener("storage", accountChanged);
      }
    };
  }, [refresh, select]);

  const owner = user?.id;
  React.useEffect(() => {
    if (!owner) return;
    const timer = setTimeout(() => void syncWorkouts(owner), 200);
    return () => clearTimeout(timer);
  }, [owner, revision]);
  React.useEffect(() => {
    if (!owner) return;
    const timer = setInterval(() => {
      void refresh().catch(() => {});
      void syncWorkouts(owner);
    }, 60_000);
    return () => clearInterval(timer);
  }, [owner, refresh]);

  const signOut = React.useCallback(async () => {
    if (repo.active()) throw Error("Save or discard your current workout before signing out.");
    const owner = repo.owner();
    if (owner) await disconnectNotifications(owner);
    const result = await authClient.signOut();
    if (result.error) throw Error("Sign-out failed. Check your connection and try again.");
    ++request.current;
    select(null);
    await storeAccount(null);
  },[select]);
  const context = React.useMemo(() => ({ user,refresh,signOut }),[user,refresh,signOut]);

  return <Context.Provider value={context}>{ready ? children : (
    <View style={{ flex: 1, backgroundColor: "#0A0A0B", justifyContent: "center" }}>
      <ActivityIndicator color="#C5FF38" accessibilityLabel="Opening QSTRide" />
    </View>
  )}</Context.Provider>;
}
