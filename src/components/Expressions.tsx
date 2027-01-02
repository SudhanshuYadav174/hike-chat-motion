import { FunSticker, StickerPacks } from "./StickerPacks";
import { lazy, Suspense, useState } from "react";
import { Smile, Sticker as StickerIcon } from "lucide-react";
import * as Popover from "@radix-ui/react-popover";
import labels from "../lib/stickers.json";

const EmojiPicker = lazy(async () => {
  const {
    default: Picker,
    Theme,
    EmojiStyle,
  } = await import("emoji-picker-react");
  return {
    default: ({ choose }: { choose: (s: string) => void }) => (
      <Picker
        onEmojiClick={(e) => choose(e.emoji)}
        width="100%"
        height="min(370px, 48dvh)"
        theme={
          document.documentElement.classList.contains("dark")
            ? Theme.DARK
            : Theme.LIGHT
        }
        emojiStyle={EmojiStyle.NATIVE}
        previewConfig={{ showPreview: false }}
        autoFocusSearch={false}
      />
    ),
  };
});

const colors = [
  "#ffce63",
  "#ffa8bf",
  "#9be8d8",
  "#87cfff",
  "#c9b5ff",
  "#ffb082",
  "#a7baff",
  "#78d5fc",
  "#ffe275",
  "#ff9479",
  "#ffbed9",
  "#93e6b3",
];
export function Sticker({ id }: { id: string }) {
  const n = Object.keys(labels).indexOf(id);
  if (n < 0) return null;
  if (n >= 12) return <FunSticker id={id} />;
  const ink = "#24233c",
    color = colors[n];
  const heart = (
    <path fill="#fa4077" d="M0 10C-26-6-6-16 0-6C6-16 26-6 0 10Z" />
  );
  const smile = ["hi", "yes", "thanks", "party", "laugh"].includes(id);
  return (
    <svg
      viewBox="0 0 160 152"
      role="img"
      aria-label={labels[id]}
      className="sticker"
    >
      <g
        transform={"rotate(" + [-5, 4, -3, 5][n % 4] + " 80 80)"}
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <g fill={color} stroke="white" strokeWidth="10">
          {n % 3 === 0 ? (
            <path d="M26 60 28 18 59 34Q82 28 102 34L132 16 134 65" />
          ) : n % 3 === 1 ? (
            <>
              <circle cx="44" cy="39" r="21" />
              <circle cx="115" cy="39" r="21" />
            </>
          ) : (
            <path d="M47 45C5-4 57-13 67 37M96 40C88-6 139-5 116 48" />
          )}
          <path d="M21 80C21 49 45 29 80 29S139 49 139 80C139 112 118 125 80 125S21 112 21 80Z" />
        </g>
        <ellipse cx="80" cy="73" rx="58" ry="45" fill={color} />
        <g fill="#f15d76" opacity=".53">
          <ellipse cx="42" cy="86" rx="11" ry="6" />
          <ellipse cx="118" cy="86" rx="11" ry="6" />
        </g>
        {[55, 105].map((x, i) => (
          <g
            key={x}
            transform={"translate(" + x + " 68) scale(" + (i ? -1 : 1) + " 1)"}
          >
            {id === "love" ? (
              heart
            ) : id === "cool" ? (
              <path fill={ink} d="M-21-10H23L16 8Q11 18-10 13Q-19 10-21-10Z" />
            ) : smile || id === "sleep" ? (
              <path
                d={id === "sleep" ? "M-10 0Q0 10 10 0" : "M-10 2Q0-14 10 2"}
                stroke={ink}
                strokeWidth="5"
                fill="none"
              />
            ) : (
              <>
                <ellipse
                  rx={id === "shock" ? 10 : 7}
                  ry={id === "angry" ? 5 : 10}
                  fill={ink}
                />
                <circle cx="-2" cy="-3" r="2.5" fill="white" />
              </>
            )}
            {id === "angry" && (
              <path d="M-10-14L11-6" stroke={ink} strokeWidth="5" />
            )}
            {id === "sad" && <path fill="#2e95f7" d="M-6 9Q-19 27-6 27T-6 9" />}
          </g>
        ))}
        {id === "shock" || id === "sleep" ? (
          <ellipse cx="80" cy="88" rx="7" ry="9" fill={ink} />
        ) : id === "angry" || id === "sad" ? (
          <path
            d="M70 93Q80 81 90 93"
            fill="none"
            stroke={ink}
            strokeWidth="4"
          />
        ) : (
          <>
            <path d="M64 81Q80 85 96 81Q94 103 80 103T64 81" fill={ink} />
            <path d="M70 98Q80 89 90 98Q80 108 70 98" fill="#ff7d92" />
          </>
        )}
        {id === "cool" && <path d="M74 62H86" stroke={ink} strokeWidth="5" />}
        {id === "sleep" ? (
          <text x="110" y="38" fill={ink} fontWeight="900" fontSize="23">
            Zz
          </text>
        ) : id === "love" || id === "thanks" ? (
          <g transform="translate(135 24) rotate(15)">{heart}</g>
        ) : (
          <path
            d="m137 12 4 12 11 4-11 4-4 12-4-12-11-4 11-4Z"
            fill="#ffda2b"
            stroke="#fff"
            strokeWidth="3"
          />
        )}
        <text
          x="80"
          y="134"
          textAnchor="middle"
          fontSize={labels[id].length > 8 ? 21 : 24}
          fontWeight="800"
          fill={ink}
          stroke="white"
          strokeWidth="9"
          paintOrder="stroke"
        >
          {labels[id]}
        </text>
      </g>
    </svg>
  );
}

type Props = {
  insert: (s: string) => void;
  user?: string;
  send: (id: string, file?: File) => void;
};
export function Expressions({ insert, send, user }: Props) {
  const [mode, show] = useState<"Emojis" | "Stickers" | null>(null);
  const [page, select] = useState<"Emojis" | "Stickers">("Emojis");
  return (
    <Popover.Root
      open={!!mode}
      onOpenChange={(open) => show(open ? page : null)}
    >
      <Popover.Trigger
        className="icon"
        type="button"
        aria-label="Emojis"
        title="Emojis and stickers"
      >
        <Smile />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          className="expressions"
          side="top"
          align="start"
          collisionPadding={7}
          sideOffset={12}
        >
          <div className="choice">
            <button
              aria-pressed={page === "Emojis"}
              onClick={() => select("Emojis")}
            >
              <Smile size={17} />
              Emojis
            </button>
            <button
              aria-pressed={page === "Stickers"}
              onClick={() => select("Stickers")}
            >
              <StickerIcon size={17} />
              Stickers
            </button>
          </div>
          {page === "Emojis" ? (
            <Suspense fallback={<p>Loading emojis…</p>}>
              <EmojiPicker
                choose={(e) => {
                  show(null);
                  insert(e);
                }}
              />
            </Suspense>
          ) : (
            <StickerPacks
              user={user}
              send={(file) => {
                show(null);
                send("", file);
              }}
              render={(id) => (
                <button
                  key={id}
                  aria-label={"Send " + labels[id]}
                  onClick={() => {
                    show(null);
                    send(id);
                  }}
                >
                  <Sticker id={id} />
                </button>
              )}
            />
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
