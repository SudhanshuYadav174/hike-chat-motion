import { useEffect, useRef, useState } from "react";

import { toast } from "sonner";
import { api, type Person } from "../lib/api";
import { CallSheet } from "../components/CallSheet";

type Phase = "Calling…" | "Incoming call" | "Connecting…" | "Connected";
type Call = { id: string; peer: Person; video: boolean; phase: Phase };
type Signal = {
  type: "invite" | "accept" | "offer" | "answer" | "end" | "ice";
  id: string;
  peer: string;
  name: string;
  avatar_version: string;
  video: boolean;
  reason?: string;
  sdp?: string;
  candidate?: RTCIceCandidateInit;
};
export type State = Call & {
  local?: MediaStream;
  remote: MediaStream;
  pc?: RTCPeerConnection;
  queued: RTCIceCandidateInit[];
  timeout?: number;
};

export function useCalls() {
  const [tab] = useState(() => crypto.randomUUID());
  const [view, set] = useState<State>();
  const active = useRef<State>();
  function send(c: State, type: Signal["type"], extra: object = {}) {
    return api("/calls", { tab, peer: c.peer.id, id: c.id, type, ...extra });
  }
  function stop(c: State, reason?: string, notify = true) {
    if (active.current !== c) return;
    active.current = undefined;
    clearTimeout(c.timeout);
    c.pc?.close();
    c.local?.getTracks().forEach((t) => t.stop());
    c.remote.getTracks().forEach((t) => t.stop());
    if (notify) send(c, "end").catch(() => {});
    set(undefined);
    if (reason) toast(reason, { duration: 2000, id: "call-status" });
  }
  function phase(c: State, phase: Phase) {
    if (active.current !== c) return;
    c.phase = phase;
    set({ ...c });
    clearTimeout(c.timeout);
    if (phase !== "Connected")
      c.timeout = window.setTimeout(() => stop(c, "Call timed out"), 45000);
  }
  function begin(peer: Person, video: boolean, id: string, current: Phase) {
    const c: State = {
      id,
      peer,
      video,
      phase: current,
      remote: new MediaStream(),
      queued: [],
    };
    window.dispatchEvent(new Event("hike-call-start"));
    active.current = c;
    phase(c, current);
    return c;
  }
  async function prepare(c: State, answer: boolean) {
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection)
        throw Error(
          "Use a browser with camera and microphone access over HTTPS.",
        );
      if (answer) phase(c, "Connecting…");
      const media = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true },
        video: c.video ? { facingMode: "user", width: { ideal: 720 } } : false,
      });
      if (active.current !== c) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      c.local = media;
      set({ ...c });
      const iceServers = await api<RTCIceServer[]>("/ice");
      if (active.current !== c) return;
      const pc = (c.pc = new RTCPeerConnection({ iceServers }));
      media.getTracks().forEach((t) => pc.addTrack(t, media));
      pc.ontrack = ({ track }) => c.remote.addTrack(track);
      pc.onicecandidate = ({ candidate }) => {
        if (candidate && active.current === c)
          send(c, "ice", { candidate: candidate.toJSON() }).catch(() =>
            stop(c, "Connection lost"),
          );
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "connected") phase(c, "Connected");
        if (pc.connectionState === "disconnected") phase(c, "Connecting…");
        if (pc.connectionState === "failed")
          stop(c, "Call failed. Try a different network.");
      };
      await send(c, answer ? "accept" : "invite", { video: c.video });
      if (active.current !== c) send(c, "end").catch(() => {});
    } catch (err) {
      stop(
        c,
        err instanceof DOMException
          ? "Check your microphone and camera permissions."
          : (err as Error).message,
      );
    }
  }
  async function receive(event: MessageEvent) {
    const s: Signal = JSON.parse(event.data);
    const c = active.current;
    if (s.type === "invite") {
      const peer = {
        id: s.peer,
        username: s.name,
        avatar_version: s.avatar_version,
      };
      if (!c) begin(peer, s.video, s.id, "Incoming call");
      else if (c.id !== s.id)
        api("/calls", { id: s.id, tab, peer: s.peer, type: "end" }).catch(
          () => {},
        );
      return;
    }
    if (!c || s.id !== c.id) return;
    if (s.type === "end") return stop(c, s.reason, false);
    const pc = c.pc;
    if (!pc) return;
    try {
      if (s.type === "ice") {
        if (!pc.remoteDescription) c.queued.push(s.candidate);
        else await pc.addIceCandidate(s.candidate);
        return;
      }
      if (s.type === "accept") {
        phase(c, "Connecting…");
        await pc.setLocalDescription(await pc.createOffer());
        await send(c, "offer", { sdp: pc.localDescription.sdp });
        return;
      }
      await pc.setRemoteDescription({ type: s.type, sdp: s.sdp });
      for (const candidate of c.queued.splice(0))
        await pc.addIceCandidate(candidate);
      if (s.type === "offer") {
        await pc.setLocalDescription(await pc.createAnswer());
        await send(c, "answer", { sdp: pc.localDescription.sdp });
      }
    } catch {
      stop(c, "Unable to connect this call.");
    }
  }
  const hangup = useRef(stop);
  hangup.current = stop;
  const handler = useRef(receive);
  handler.current = receive;
  useEffect(() => {
    const dispatch = (event: MessageEvent) => handler.current(event);
    const lost = () => {
      if (active.current)
        hangup.current(active.current, "Call disconnected", false);
    };
    window.addEventListener("hike-call", dispatch);
    window.addEventListener("hike-disconnected", lost);
    window.addEventListener("pagehide", lost);
    return () => {
      window.removeEventListener("hike-call", dispatch);
      window.removeEventListener("hike-disconnected", lost);
      window.removeEventListener("pagehide", lost);
      lost();
    };
  }, []);
  return {
    tab,
    start: (friend: Person, video: boolean) => {
      if (active.current) return;
      prepare(begin(friend, video, crypto.randomUUID(), "Calling…"), false);
    },
    sheet: view ? (
      <CallSheet
        call={view}
        answer={() => {
          if (active.current?.phase === "Incoming call")
            prepare(active.current, true);
        }}
        end={() => {
          if (active.current) stop(active.current);
        }}
      />
    ) : null,
  };
}
