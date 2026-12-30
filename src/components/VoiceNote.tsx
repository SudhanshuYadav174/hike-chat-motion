import { useEffect, useRef, useState } from "react";
import { Mic, Square, Trash2 } from "lucide-react";
import { toast } from "sonner";

export function VoiceNote({ attach }: { attach: (file: File) => void }) {
  const recorder = useRef<MediaRecorder>();
  const pending = useRef(false);
  const [recording, set] = useState(false);
  const [seconds, tick] = useState(0);
  function finish(keep: boolean) {
    pending.current = false;
    const rec = recorder.current;
    if (!rec) return;
    if (!keep) rec.onstop = null;
    if (rec.state !== "inactive") rec.stop();
    rec.stream.getTracks().forEach((t) => t.stop());
    recorder.current = undefined;
  }
  useEffect(() => {
    const cancel = () => {
      finish(false);
      set(false);
    };
    window.addEventListener("hike-call-start", cancel);
    return () => {
      window.removeEventListener("hike-call-start", cancel);
      finish(false);
    };
  }, []);
  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => tick((s) => s + 1), 1000);
    const limit = setTimeout(() => {
      finish(true);
      set(false);
    }, 60000);
    return () => {
      clearInterval(timer);
      clearTimeout(limit);
    };
  }, [recording]);
  async function start() {
    if (pending.current || recording) return;
    pending.current = true;
    let media: MediaStream;
    try {
      media = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!pending.current) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      const mimeType = [
        "audio/webm;codecs=opus",
        "audio/ogg;codecs=opus",
        "audio/mp4",
      ].find((type) => MediaRecorder.isTypeSupported(type));
      if (!mimeType) throw Error("Audio format unavailable");
      const rec = new MediaRecorder(media, {
        mimeType,
        audioBitsPerSecond: 64000,
      });
      const parts: Blob[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data);
      };
      rec.onstop = () => {
        if (!parts.length) return toast.error("The recording was empty.");
        const ext = mimeType.includes("webm")
          ? "webm"
          : mimeType.includes("ogg")
            ? "ogg"
            : "m4a";
        attach(new File(parts, "Voice note." + ext, { type: mimeType }));
      };
      rec.onerror = () => {
        finish(false);
        set(false);
        toast.error("Recording interrupted.");
      };
      recorder.current = rec;
      rec.start();
      tick(0);
      set(true);
    } catch {
      media?.getTracks().forEach((t) => t.stop());
      toast.error("Check microphone access and audio recording support.");
    } finally {
      pending.current = false;
    }
  }
  return recording ? (
    <div className="recording">
      <button
        type="button"
        aria-label="Discard recording"
        onClick={() => {
          finish(false);
          set(false);
        }}
      >
        <Trash2 />
      </button>
      <b>
        ● {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
      </b>
      <button
        type="button"
        className="small"
        onClick={() => {
          finish(true);
          set(false);
        }}
      >
        <Square size={14} />
        Stop
      </button>
    </div>
  ) : (
    <button
      className="send"
      type="button"
      aria-label="Record voice note"
      title="Record voice note"
      onClick={start}
    >
      <Mic size={20} />
    </button>
  );
}
