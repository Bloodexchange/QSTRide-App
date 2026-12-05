import { z } from "zod";

import express from "express";
import { mediaFormats, mediaLimits } from "../src/domain/social.ts";

const messageId = z.string().regex(/^[a-zA-Z0-9_-]{16,64}$/);
const messageInput = z.object({
  id: messageId,
  text: z.string().trim().min(1).max(1000),
});
const presenceInput = z.object({ typing: z.boolean().optional(), read: messageId.optional() });
const voiceInput = z.object({
  duration: z.number().int().positive().max(61_000),
  waveform: z.array(z.number().int().min(0).max(100)).max(32).optional(),
});
const pushToken = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{8,180}\]$/;
const receiveMedia = express.raw({ type: Object.keys(mediaFormats), limit: mediaLimits.video, inflate: false });

function matchesContainer(mime, bytes) {
  if (bytes.length < 16) return false;
  if (mime.endsWith("/webm")) return bytes.readUInt32BE(0) === 0x1a45dfa3;
  if (mime === "audio/ogg") return bytes.toString("ascii", 0, 4) === "OggS";
  return bytes.toString("ascii", 4, 8) === "ftyp" && bytes.readUInt32BE(0) >= 16;
}

export function mountInbox(app, db, account, { person, canSee, blocked, transaction }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS conversations (
      a TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
      b TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
      requester TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'pending',
      updated INTEGER NOT NULL, PRIMARY KEY(a,b), CHECK(a<b)
    );
    CREATE INDEX IF NOT EXISTS conversations_b ON conversations(b,updated);
    CREATE TABLE IF NOT EXISTS chat_messages (
      a TEXT NOT NULL, b TEXT NOT NULL, id TEXT NOT NULL,
      sender TEXT NOT NULL, text TEXT NOT NULL, created INTEGER NOT NULL,
      UNIQUE(a,b,id), FOREIGN KEY(a,b) REFERENCES conversations(a,b) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS chat_sender ON chat_messages(sender,created);
    CREATE TABLE IF NOT EXISTS chat_media (
      a TEXT NOT NULL, b TEXT NOT NULL, id TEXT NOT NULL,
      mime TEXT NOT NULL, bytes BLOB NOT NULL,
      PRIMARY KEY(a,b,id),
      FOREIGN KEY(a,b,id) REFERENCES chat_messages(a,b,id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS chat_voice (
      a TEXT NOT NULL, b TEXT NOT NULL, id TEXT NOT NULL, info TEXT NOT NULL,
      PRIMARY KEY(a,b,id),
      FOREIGN KEY(a,b,id) REFERENCES chat_media(a,b,id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS chat_presence (
      a TEXT NOT NULL, b TEXT NOT NULL, owner TEXT NOT NULL,
      read_through INTEGER NOT NULL DEFAULT 0, typing_until INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY(a,b,owner),
      FOREIGN KEY(a,b) REFERENCES conversations(a,b) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS inbox_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipient TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
      actor TEXT REFERENCES user(id) ON DELETE SET NULL,
      kind TEXT NOT NULL, label TEXT NOT NULL, created INTEGER NOT NULL, read INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS inbox_recipient ON inbox_events(recipient,id);
    CREATE TABLE IF NOT EXISTS push_devices (
      token TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
      updated INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS push_owner ON push_devices(owner,updated);
  `);
  const fetchThread = db.prepare("SELECT state, requester FROM conversations WHERE a=? AND b=?");
  const threads = db.prepare("SELECT a,b,state,requester FROM conversations WHERE a=? OR b=? ORDER BY updated DESC LIMIT 100");
  const start = db.prepare("INSERT INTO conversations(a,b,requester,updated) VALUES(?,?,?,?)");
  const touch = db.prepare("UPDATE conversations SET updated=? WHERE a=? AND b=?");
  const decision = db.prepare("UPDATE conversations SET state=?,updated=? WHERE a=? AND b=?");
  const removeThread = db.prepare("DELETE FROM conversations WHERE a=? AND b=?");
  const messageColumns = "m.id,m.sender,m.text,m.created,media.mime,voice.info";
  const messageSource = "FROM chat_messages m LEFT JOIN chat_media media USING(a,b,id) LEFT JOIN chat_voice voice USING(a,b,id)";
  const findMessage = db.prepare("SELECT " + messageColumns + " " + messageSource + " WHERE m.a=? AND m.b=? AND m.id=?");
  const messagePage = db.prepare("SELECT m.rowid AS cursor," + messageColumns + " " + messageSource +
    " WHERE m.a=? AND m.b=? AND m.rowid < ? ORDER BY m.rowid DESC LIMIT ?");
  const addMessage = db.prepare("INSERT INTO chat_messages(a,b,id,sender,text,created) VALUES(?,?,?,?,?,?)");
  const addMedia = db.prepare("INSERT INTO chat_media(a,b,id,mime,bytes) VALUES(?,?,?,?,?)");
  const addVoice = db.prepare("INSERT INTO chat_voice(a,b,id,info) VALUES(?,?,?,?)");
  const incomingCursor = db.prepare("SELECT rowid AS cursor FROM chat_messages WHERE a=? AND b=? AND id=? AND sender=?");
  const getPresence = db.prepare("SELECT read_through,typing_until FROM chat_presence WHERE a=? AND b=? AND owner=?");
  const setPresence = db.prepare(`
    INSERT INTO chat_presence(a,b,owner,read_through,typing_until) VALUES(?,?,?,?,COALESCE(?,0))
    ON CONFLICT(a,b,owner) DO UPDATE SET
      read_through=MAX(read_through,excluded.read_through),
      typing_until=COALESCE(?,typing_until)
  `);
  const readMedia = db.prepare("SELECT mime,bytes FROM chat_media WHERE a=? AND b=? AND id=?");
  const sentMedia = db.prepare("SELECT COUNT(*) AS count FROM chat_media JOIN chat_messages USING(a,b,id) WHERE sender=? AND created>=?");
  const recentMessages = db.prepare("SELECT COUNT(*) AS count FROM chat_messages WHERE sender=? AND created>=?");
  const findRecent = db.prepare("SELECT id FROM inbox_events WHERE recipient=? AND actor=? AND kind=? AND created>=? LIMIT 1");
  const addEvent = db.prepare("INSERT INTO inbox_events(recipient,actor,kind,label,created) VALUES(?,?,?,?,?)");
  const events = db.prepare("SELECT id,actor AS person,label,created,read FROM inbox_events WHERE recipient=? ORDER BY id DESC LIMIT 60");
  const unread = db.prepare("SELECT COUNT(*) AS count FROM inbox_events WHERE recipient=? AND read=0");
  const readThrough = db.prepare("UPDATE inbox_events SET read=1 WHERE recipient=? AND id<=?");
  const tokens = db.prepare("SELECT token FROM push_devices WHERE owner=? ORDER BY updated DESC LIMIT 12");
  const forgetToken = db.prepare("DELETE FROM push_devices WHERE owner=? AND token=?");
  const registerToken = db.prepare(`
    INSERT INTO push_devices(token,owner,updated) VALUES(?,?,?)
    ON CONFLICT(token) DO UPDATE SET owner=excluded.owner, updated=excluded.updated
  `);
  const removePairEvents = db.prepare("DELETE FROM inbox_events WHERE (recipient=? AND actor=?) OR (recipient=? AND actor=?)");

  function record(recipient, actor, kind, label) {
    const created = Date.now();
    if (kind === "follow" && findRecent.get(recipient,actor,kind,created-86400000)) return null;
    const { lastInsertRowid } = addEvent.run(recipient,actor,kind,label,created);
    return { recipient, actor, kind, label, id: Number(lastInsertRowid) };
  }
  function deliver(event) {
    if (!event || process.env.QSTRIDE_EXPO_PUSH !== "1") return;
    const devices = tokens.all(event.recipient);
    if (!devices.length) return;
    const accessToken = process.env.EXPO_ACCESS_TOKEN;
    // Messages stay in the inbox. The device notification contains no text or sender name.
    const payload = devices.map(({ token }) => ({
      to: token, title: "QSTRide", body: event.label, channelId: "community", sound: "default",
      data: { owner: event.recipient, event: event.id },
    }));
    void fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST", signal: AbortSignal.timeout(8000),
      headers: {
        "Content-Type": "application/json",
        ...(accessToken ? { Authorization: "Bearer " + accessToken } : {}),
      },
      body: JSON.stringify(payload),
    }).then(async (response) => {
      if (!response.ok) throw Error("Expo returned " + response.status);
      const result = await response.json();
      result.data?.forEach((ticket, i) => {
        if (ticket.details?.error === "DeviceNotRegistered") forgetToken.run(event.recipient,devices[i].token);
      });
    }).catch((error) => console.warn("QSTRide notification delivery:", error.message));
  }

  const pair = (owner,id) => [owner,id].sort();
  const validTarget = (owner,id) => owner !== id && Boolean(person(id)) && !blocked(owner,id);
  function conversation(owner,id) {
    return { person: person(id), ...(fetchThread.get(...pair(owner,id)) ?? { state: "new", requester: null }) };
  }
  const ownerOf = (res) => res.locals.account.id;
  const notAvailable = (res) => res.status(404).json({ error: "This conversation is unavailable." });
  const publicMessage = ({ mime, cursor, info, ...message }) => mime
    ? { ...message, media: { kind: mediaFormats[mime].kind, mime, ...(info ? JSON.parse(info) : {}) } }
    : message;

  function mediaPair(req, res, next) {
    const owner = ownerOf(res);
    const { id, message } = req.params;
    const keys = pair(owner,id);
    if (!messageId.safeParse(message).success || !validTarget(owner,id)) return notAvailable(res);
    if (fetchThread.get(...keys)?.state !== "accepted") {
      return req.method === "POST"
        ? res.status(409).json({ error: "Audio and video are available after the request is accepted." })
        : notAvailable(res);
    }
    res.locals.chatPair = keys;
    next();
  }

  app.post("/api/social/threads/:id/media/:message", account, mediaPair, receiveMedia, (req,res) => {
    const owner = ownerOf(res);
    const { id, message } = req.params;
    const keys = res.locals.chatPair;
    // The upload yields to other requests. Recheck consent after the body has arrived.
    if (!validTarget(owner,id) || fetchThread.get(...keys)?.state !== "accepted") return notAvailable(res);
    const existing = findMessage.get(...keys,message);
    if (existing) return existing.sender === owner && existing.mime ? res.json(publicMessage(existing)) : res.sendStatus(409);
    const mime = req.get("content-type")?.split(";")[0].trim().toLowerCase();
    const format = mime && Object.hasOwn(mediaFormats,mime) && mediaFormats[mime];
    const bytes = req.body;
    if (!format || !Buffer.isBuffer(bytes) || !matchesContainer(mime,bytes))
      return res.status(415).json({ error: "Choose a supported audio or video recording." });
    if (bytes.length > mediaLimits[format.kind])
      return res.status(413).json({ error: format.kind === "voice" ? "Voice messages must be under 2 MB." : "Videos must be under 12 MB." });
    const created = Date.now();
    if (sentMedia.get(owner,created-60_000).count >= 6 || sentMedia.get(owner,created-86400000).count >= 50)
      return res.status(429).json({ error: "Media upload limit reached. Try again later." });
    const text = format.kind === "voice" ? "Voice message" : "Video message";
    const voiceHeader = req.get("x-qstride-voice");
    let info;
    if (voiceHeader) {
      try {
        if (format.kind !== "voice" || voiceHeader.length > 500) throw Error();
        info = JSON.stringify(voiceInput.parse(JSON.parse(voiceHeader)));
      } catch { return res.status(400).json({ error: "Invalid voice recording details." }); }
    }
    const event = transaction(() => {
      touch.run(created,...keys);
      addMessage.run(...keys,message,owner,text,created);
      addMedia.run(...keys,message,mime,bytes);
      if (info) addVoice.run(...keys,message,info);
      return record(id,owner,"message",format.kind === "voice" ? "New voice message" : "New video message");
    });
    deliver(event);
    res.status(201).json(publicMessage({ id: message, sender: owner, text, created, mime, info }));
  });
  app.get("/api/social/threads/:id/media/:message", account, mediaPair, (req,res) => {
    const attachment = readMedia.get(...res.locals.chatPair,req.params.message);
    if (!attachment) return notAvailable(res);
    res.set("X-Content-Type-Options","nosniff");
    res.type(attachment.mime).send(Buffer.from(attachment.bytes));
  });

  app.get("/api/social/threads", account, (_req,res) => {
    const owner = ownerOf(res);
    res.json(threads.all(owner,owner).flatMap(({ a,b,state,requester }) => {
      const other = a === owner ? b : a;
      if (blocked(owner,other) || (state === "declined" && requester !== owner)) return [];
      const [last] = messagePage.all(a,b,Number.MAX_SAFE_INTEGER,1);
      return last ? [{ person: person(other), state, requester, last: publicMessage(last) }] : [];
    }));
  });
  app.get("/api/social/threads/:id", account, (req,res) => {
    const owner = ownerOf(res);
    const { id } = req.params;
    if (!validTarget(owner,id)) return notAvailable(res);
    const thread = conversation(owner,id);
    if (thread.state === "new" && !canSee(owner,id)) return notAvailable(res);
    if (thread.state === "declined" && thread.requester !== owner) return notAvailable(res);
    const before = req.query.before === undefined ? Number.MAX_SAFE_INTEGER : Number(req.query.before);
    if (!Number.isSafeInteger(before) || before < 1) return res.sendStatus(400);
    const keys = pair(owner,id);
    const page = messagePage.all(...keys,before,51);
    const newest = page.slice(0,50);
    newest.reverse();
    const presence = thread.state === "accepted" ? getPresence.get(...keys,id) : undefined;
    res.json({
      ...thread,
      messages: newest.map((entry) => ({
        ...publicMessage(entry),
        ...(entry.sender === owner ? { read: entry.cursor <= (presence?.read_through ?? 0) } : {}),
      })),
      typing: (presence?.typing_until ?? 0) > Date.now(),
      before: page.length === 51 ? newest[0].cursor : null,
    });
  });
  app.put("/api/social/threads/:id/presence", account, (req,res) => {
    const owner = ownerOf(res);
    const { id } = req.params;
    const keys = pair(owner,id);
    if (!validTarget(owner,id) || fetchThread.get(...keys)?.state !== "accepted") return notAvailable(res);
    const result = presenceInput.safeParse(req.body);
    if (!result.success) return res.sendStatus(400);
    const { typing, read } = result.data;
    const cursor = read ? incomingCursor.get(...keys,read,id)?.cursor : 0;
    if (cursor === undefined || (typing === undefined && !cursor)) return res.sendStatus(400);
    const until = typing === undefined ? null : typing ? Date.now() + 4500 : 0;
    setPresence.run(...keys,owner,cursor,until,until);
    res.sendStatus(204);
  });
  app.post("/api/social/threads/:id", account, (req,res) => {
    const owner = ownerOf(res);
    const { id } = req.params;
    if (!validTarget(owner,id)) return notAvailable(res);
    const parsed = messageInput.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Enter a message of 1 to 1,000 characters." });
    const keys = pair(owner,id);
    const thread = fetchThread.get(...keys);
    const existing = findMessage.get(...keys,parsed.data.id);
    if (existing?.sender === owner && !existing.mime) return res.json(publicMessage(existing));
    if (existing) return res.sendStatus(409);
    const first = !thread;
    if (first && !canSee(owner,id)) return notAvailable(res);
    if (!first && thread.state !== "accepted")
      return res.status(409).json({ error: "Chat opens once the recipient accepts the request." });
    const created = Date.now();
    if (recentMessages.get(owner,created-60_000).count >= 30)
      return res.status(429).json({ error: "You are sending messages too quickly. Try again in a minute." });
    const { id: messageId, text } = parsed.data;
    const event = transaction(() => {
      if (first) start.run(...keys,owner,created);
      else touch.run(created,...keys);
      addMessage.run(...keys,messageId,owner,text,created);
      return record(id,owner,first ? "request" : "message",first ? "New message request" : "New message");
    });
    deliver(event);
    res.status(201).json({ id: messageId, sender: owner, text, created });
  });
  app.put("/api/social/threads/:id", account, (req,res) => {
    const owner = ownerOf(res);
    const { id } = req.params;
    const keys = pair(owner,id);
    const thread = fetchThread.get(...keys);
    if (!thread || !validTarget(owner,id)) return notAvailable(res);
    const state = req.body?.accept === true ? "accepted" : req.body?.accept === false ? "declined" : null;
    if (!state) return res.sendStatus(400);
    if (thread.requester === owner) return res.sendStatus(403);
    if (thread.state === state) return res.sendStatus(204);
    if (thread.state !== "pending") return res.sendStatus(409);
    const event = transaction(() => {
      decision.run(state,Date.now(),...keys);
      return state === "accepted" ? record(id,owner,"accepted","Message request accepted") : null;
    });
    deliver(event);
    res.sendStatus(204);
  });
  app.get("/api/social/events", account, (_req,res) => {
    const owner = ownerOf(res);
    res.json({ events: events.all(owner).map((row) => ({ ...row,read: Boolean(row.read) })), unread: unread.get(owner).count });
  });
  app.put("/api/social/events/read", account, (req,res) => {
    const { through } = req.body ?? {};
    if (!Number.isSafeInteger(through) || through < 1) return res.sendStatus(400);
    readThrough.run(ownerOf(res),through);
    res.sendStatus(204);
  });
  app.put("/api/social/push", account, (req,res) => {
    if (typeof req.body?.token !== "string" || !pushToken.test(req.body.token)) return res.sendStatus(400);
    if (process.env.QSTRIDE_EXPO_PUSH !== "1") return res.sendStatus(503);
    registerToken.run(req.body.token,ownerOf(res),Date.now());
    res.sendStatus(204);
  });
  app.delete("/api/social/push", account, (req,res) => {
    if (typeof req.body?.token !== "string" || !pushToken.test(req.body.token)) return res.sendStatus(400);
    forgetToken.run(ownerOf(res),req.body.token);
    res.sendStatus(204);
  });
  return {
    record,deliver,
    close(owner,id) {
      removeThread.run(...pair(owner,id));
      removePairEvents.run(owner,id,id,owner);
    },
  };
}
