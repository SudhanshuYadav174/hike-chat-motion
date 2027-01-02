import { useEffect, useRef, useState } from "react";
import {
  Phone,
  PhoneOff,
  Video,
  VideoOff,
  Mic,
  MicOff,
  Volume2,
} from "lucide-react";
import { Avatar } from "./Shared";
import { toast } from "sonner";
import type { State } from "../hooks/useCalls";
function Media({
  stream,
  muted = false,
}: {
  stream: MediaStream;
  muted?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [blocked, set] = useState(false);
  useEffect(() => {
    const el = ref.current;
    el.srcObject = stream;
    const play = () =>
      el
        .play()
        .then(() => set(false))
        .catch(() => set(true));
    stream.addEventListener("addtrack", play);
    if (stream.active) play();
    return () => {
      stream.removeEventListener("addtrack", play);
      el.srcObject = null;
    };
  }, [stream]);
  return (
    <>
      <video
        className={muted ? "local-video" : "remote-video"}
        ref={ref}
        muted={muted}
        autoPlay
        playsInline
      />
      {blocked && !muted && (
        <button
          className="play-audio"
          onClick={() =>
            ref.current
              .play()
              .then(() => set(false))
              .catch(() => toast.error("Audio playback unavailable"))
          }
        >
          <Volume2 />
          Play call audio
        </button>
      )}
    </>
  );
}

export function CallSheet({
  call,
  end,
  answer,
}: {
  call: State;
  end: () => void;
  answer: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mute, setMute] = useState(false);
  const [cameraOff, camera] = useState(false);
  const [duration, tick] = useState(0);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  useEffect(() => {
    if (call.phase !== "Connected") return;
    const start = Date.now();
    const timer = setInterval(
      () => tick(Math.floor((Date.now() - start) / 1000)),
      1000,
    );
    return () => clearInterval(timer);
  }, [call.phase]);
  const incoming = call.phase === "Incoming call";
  useEffect(() => {
    if (!incoming) return;
    const old = document.title;
    document.title = "Incoming call · Hike";
    const audio = window.AudioContext ? new AudioContext() : null;
    const ring = () => {
      if (!audio || audio.state !== "running") return;
      for (const [index, hz] of [523, 659, 784].entries()) {
        const oscillator = audio.createOscillator(),
          gain = audio.createGain();
        const start = audio.currentTime + 0.16 * index;
        oscillator.frequency.value = hz;
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(0.085, start + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.48);
        oscillator.connect(gain).connect(audio.destination);
        oscillator.start(start);
        oscillator.stop(start + 0.5);
      }
    };
    if (audio)
      audio
        .resume()
        .then(ring)
        .catch(() => {});
    const interval = setInterval(ring, 2700);
    return () => {
      document.title = old;
      clearInterval(interval);
      audio?.close().catch(() => {});
    };
  }, [incoming]);
  const connected = call.phase === "Connected";
  return (
    <dialog
      ref={dialog}
      className={"call-sheet " + (connected && call.video ? "with-video" : "")}
      aria-label={call.video ? "Video call" : "Voice call"}
      onCancel={end}
    >
      <div className="stage">
        <Media stream={call.remote} />
        {call.video && call.local && !cameraOff && (
          <Media stream={call.local} muted />
        )}
        <div className="call-person">
          <Avatar person={call.peer} />
          <h2>{call.peer.username}</h2>
          <div role="status">
            {connected
              ? "Connected · " +
                Math.floor(duration / 60) +
                ":" +
                String(duration % 60).padStart(2, "0")
              : incoming
                ? "Incoming " + (call.video ? "video" : "voice") + " call"
                : call.phase}
          </div>
        </div>
        <div className="call-actions">
          {call.local && (
            <button
              aria-label={mute ? "Unmute" : "Mute"}
              aria-pressed={mute}
              onClick={() => {
                call.local.getAudioTracks().forEach((t) => (t.enabled = mute));
                setMute(!mute);
              }}
            >
              {mute ? <MicOff /> : <Mic />}
            </button>
          )}
          <button
            className="hangup"
            onClick={end}
            aria-label={incoming ? "Decline call" : "End call"}
          >
            <PhoneOff />
          </button>
          {incoming && (
            <button
              className="answer"
              onClick={answer}
              aria-label="Answer call"
            >
              {call.video ? <Video /> : <Phone />}
            </button>
          )}
          {call.local && call.video && (
            <button
              aria-label={cameraOff ? "Turn on camera" : "Turn off camera"}
              aria-pressed={cameraOff}
              onClick={() => {
                call.local
                  .getVideoTracks()
                  .forEach((t) => (t.enabled = cameraOff));
                camera(!cameraOff);
              }}
            >
              {cameraOff ? <VideoOff /> : <Video />}
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
