import { createAuthClient } from "better-auth/react";
import { usernameClient } from "better-auth/client/plugins";
import { expoClient } from "@better-auth/expo/client";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import type { AccountUser } from "../domain/account";

const baseURL = process.env.EXPO_PUBLIC_QSTRIDE_API_URL ||
  (Platform.OS === "web" && typeof window !== "undefined"
    ? (["8081", "8082", "19006"].includes(window.location.port)
      ? "http://localhost:8787"
      : window.location.origin)
    : __DEV__ ? "http://10.0.2.2:8787" : undefined);
const native = Platform.OS !== "web";
const nativePlugin = expoClient({
  scheme: "qstride",
  storagePrefix: "qstride",
  storage: SecureStore,
});
export const authClient = createAuthClient({
  baseURL: baseURL || "http://localhost:8787",
  fetchOptions: { credentials: "include", timeout: 12_000 },
  plugins: [usernameClient(), nativePlugin],
});

const savedAccountKey = "qstride.active-account";
export async function savedAccount(): Promise<AccountUser | null> {
  const value = native ? await SecureStore.getItemAsync(savedAccountKey)
    : globalThis.localStorage?.getItem(savedAccountKey);
  return value ? JSON.parse(value) : null;
}

export async function storeAccount(user: AccountUser | null) {
  if (native) {
    if (user) await SecureStore.setItemAsync(savedAccountKey, JSON.stringify(user));
    else await SecureStore.deleteItemAsync(savedAccountKey);
  } else if (user) {
    localStorage.setItem(savedAccountKey, JSON.stringify(user));
  } else {
    localStorage.removeItem(savedAccountKey);
  }
}

export async function api<T>(path: string, userId?: string, options?: RequestInit): Promise<T> {
  if (!baseURL) throw Error("Account server is unavailable in this build.");
  const headers = new Headers(options?.headers);
  if (userId) headers.set("x-qstride-user", userId);
  if (options?.body) headers.set("content-type", "application/json");
  if (native) {
    const cookie = await authClient.getCookie();
    if (cookie) headers.set("cookie", cookie);
  }
  const response = await fetch(baseURL + "/api/" + path, {
    ...options, headers, credentials: native ? "omit" : "include",
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw Error(data?.error || "Could not connect to QSTRide. Try again.");
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}
