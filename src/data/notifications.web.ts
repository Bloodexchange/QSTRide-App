import type { InboxEvent } from "../domain/social";

export function listenForAlerts(_owner: string) { return () => {}; }
export async function registerNotifications(_owner: string) {}
export async function enableNotifications(_owner: string) { return "Updates appear here in the browser."; }
export async function notifyNewEvents(_owner: string, _events: InboxEvent[]) {}
export async function disconnectNotifications(_owner: string) {}
