import { useEffect, useRef, useState } from "react";
import { addStickers } from "../lib/collection";
import { toast } from "sonner";
import { FileText, Plus } from "lucide-react";
import type { Message } from "../lib/api";
import type { Channel } from "../lib/secure";

export function Attachment({
  user,
  received,
  message,
  secure,
  onLoad,
}: {
  user: string;
  received: boolean;
  message: Message;
  secure: Channel | null;
  onLoad: () => void;
}) {
  const path = "/api/files/" + message.id;
  const [url, set] = useState(message.sealed ? "" : path);
  const [failed, fail] = useState(false);
  const sticker = useRef<File>();
  const [saved, markSaved] = useState(false);
  const [attempt, retry] = useState(0);
  const container = useRef<HTMLDivElement>(null);
  const type = (message.mime || "").split(";")[0].toLowerCase();
  const image = ["image/png", "image/jpeg", "image/webp", "image/gif"].includes(
    type,
  );
  const audio = ["audio/webm", "audio/ogg", "audio/mp4"].includes(type);
  const safeType = image || audio ? type : "application/octet-stream";
  const { id, sender, reply, sealed } = message;
  useEffect(() => {
    if (!sealed) return;
    const controller = new AbortController();
    let src = "";
    async function load() {
      try {
        const res = await fetch(path, { signal: controller.signal });
        if (!res.ok) throw Error();
        const data = await secure.file(
          { id, sender, reply },
          await res.arrayBuffer(),
        );
        if (controller.signal.aborted) return;
        const blob = new Blob([data], { type: safeType });
        if (message.custom && image && received)
          sticker.current = new File([blob], "Sticker." + type.split("/")[1], {
            type,
          });
        src = URL.createObjectURL(blob);
        set(src);
      } catch {
        if (!controller.signal.aborted) fail(true);
      }
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          observer.disconnect();
          void load();
        }
      },
      { rootMargin: "250px" },
    );
    observer.observe(container.current);
    return () => {
      observer.disconnect();
      controller.abort();
      if (src) URL.revokeObjectURL(src);
    };
  }, [
    id,
    sender,
    reply,
    sealed,
    secure,
    path,
    safeType,
    attempt,
    message.custom,
    image,
    received,
    type,
  ]);
  return (
    <div ref={container} className={message.custom ? "custom-image" : ""}>
      {!url ? (
        failed ? (
          <button
            onClick={() => {
              fail(false);
              retry((x) => x + 1);
            }}
          >
            Retry attachment
          </button>
        ) : (
          <small>Opening attachment…</small>
        )
      ) : audio ? (
        <audio controls preload="none" src={url} aria-label="Voice note" />
      ) : (
        <a className="attachment" href={url} download={message.filename}>
          {image ? (
            <img onLoad={onLoad} src={url} alt={message.filename} />
          ) : (
            <>
              <FileText />
              {message.filename}
            </>
          )}
        </a>
      )}
      {url && sticker.current && !saved && (
        <button
          className="save-sticker"
          onClick={async () => {
            try {
              await addStickers(user, [sticker.current]);
              markSaved(true);
              toast.success("Saved to Stickers → Mine");
            } catch (error) {
              toast.error((error as Error).message);
            }
          }}
        >
          <Plus size={14} />
          Save sticker
        </button>
      )}
    </div>
  );
}
