import { createHmac } from "node:crypto";
import { z } from "zod";
import { check } from "./db.js";

const uuid = z.string().uuid();
const signal = z.object({
  id: uuid,
  tab: uuid,
  peer: uuid,
  type: z.enum(["invite", "accept", "offer", "answer", "ice", "end"]),
  video: z.boolean().optional(),
  sdp: z.string().max(65000).optional(),
  candidate: z
    .object({
      candidate: z.string().max(2048),
      sdpMid: z.string().max(64).nullable(),
      sdpMLineIndex: z.number().int().nullable(),
      usernameFragment: z.string().max(256).nullable().optional(),
    })
    .optional(),
});
function emit(stream, payload) {
  if (stream && !stream.writableEnded)
    stream.write("event: call\ndata: " + JSON.stringify(payload) + "\n\n");
}

export function calls(app, pool, streams, requireFriend) {
  // One live call per user. Ring every device, route SDP and ICE only to
  // the two authenticated browser tabs participating in the accepted call.
  const active = new Map();
  function finish(call, reason) {
    if (active.get(call.from) !== call) return;
    clearTimeout(call.timeout);
    active.delete(call.from);
    active.delete(call.to);
    for (const target of [call.caller, ...call.targets])
      emit(target, { type: "end", id: call.id, reason });
  }
  function disconnect(user, stream) {
    const call = active.get(user);
    if (!call) return;
    call.targets.delete(stream);
    if (call.caller === stream || !call.targets.size)
      finish(call, "Call ended");
  }
  function revoke(a, b) {
    const call = active.get(a);
    if (call && active.get(b) === call) finish(call, "Call ended");
  }
  app.get("/api/ice", (req, res) => {
    const servers = [{ urls: "stun:stun.l.google.com:19302" }];
    const { TURN_URLS, TURN_SECRET } = process.env;
    if (TURN_URLS && TURN_SECRET) {
      const username = Math.floor(Date.now() / 1000 + 3600) + ":" + req.user.id;
      servers.push({
        urls: TURN_URLS.split(",").map((u) => u.trim()),
        username,
        credential: createHmac("sha1", TURN_SECRET)
          .update(username)
          .digest("base64"),
      });
    }
    res.json(servers);
  });
  app.post("/api/calls", async (req, res) => {
    const { id, peer, tab, type, video, candidate, sdp } = signal.parse(
      req.body,
    );
    const user = req.user.id;
    check(user !== peer);
    if (type === "invite") await requireFriend(pool, [user, peer]);
    const source = [...(streams.get(user) || [])].find(
      (s) => s.tab === tab && s.sessionKey === req.digest && !s.writableEnded,
    );
    check(source, "Reconnect to chat before calling.", 409);
    if (type === "invite") {
      check(!active.has(user) && !active.has(peer), "Already in a call.", 409);
      const targets = new Set(
        [...(streams.get(peer) || [])].filter((s) => s.tab && !s.writableEnded),
      );
      check(
        targets.size,
        "Your friend needs to have Hike open to receive calls.",
        409,
      );
      const call = {
        id,
        from: user,
        to: peer,
        caller: source,
        targets,
        state: "ringing",
      };
      call.timeout = setTimeout(() => finish(call, "No answer"), 35000);
      active.set(user, call);
      active.set(peer, call);
      for (const target of targets)
        emit(target, {
          id,
          type,
          peer: user,
          video: !!video,
          name: req.user.username,
          avatar_version: req.user.avatar_version,
        });
    } else {
      const call = active.get(user);
      check(
        call && call.id === id && active.get(peer) === call,
        "Call ended.",
        409,
      );
      const caller = call.caller === source;
      check(caller || call.targets.has(source), "Not a participant.", 403);
      if (type === "end")
        finish(
          call,
          call.state === "ringing" && !caller ? "Call declined" : "Call ended",
        );
      else if (type === "accept") {
        check(!caller && call.state === "ringing");
        for (const s of call.targets)
          if (s !== source)
            emit(s, { type: "end", id, reason: "Answered on another device" });
        call.targets = new Set([source]);
        call.state = "accepted";
        clearTimeout(call.timeout);
        emit(call.caller, { id, type });
      } else {
        check(call.state !== "ringing");
        if (type === "offer") {
          check(caller && sdp && call.state === "accepted");
          call.state = "offered";
        }
        if (type === "answer") {
          check(!caller && sdp && call.state === "offered");
          call.state = "answered";
        }
        if (type === "ice") check(candidate);
        emit(caller ? [...call.targets][0] : call.caller, {
          id,
          type,
          sdp,
          candidate,
        });
      }
    }
    res.json({ ok: true });
  });
  return { disconnect, revoke };
}
