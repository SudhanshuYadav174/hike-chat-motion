import { collection, addStickers } from "../lib/collection";
import { useEffect, useState, useRef } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import labels from "../lib/stickers.json";

const ids = Object.keys(labels);
const packs = ["Classic", "Desi", "Buddies", "Mine"];
const ink = "#292443";
const palette = [
  "#ffbb47",
  "#ff9a8a",
  "#94d5ff",
  "#bba9ff",
  "#7ee0be",
  "#ffe070",
];
const heart = (
  <path
    d="M-2 9C-24-5-7-17 0-5C7-17 24-5 2 9L0 11Z"
    fill="#fc4168"
    stroke="none"
  />
);

function Face({ n }: { n: number }) {
  const mood = n % 6;
  return (
    <g stroke={ink} strokeWidth="4.5" strokeLinecap="round" fill="none">
      {[-1, 1].map((i) => (
        <g key={i} transform={"translate(" + i * 24 + " 0) scale(" + i + " 1)"}>
          <ellipse
            cx="9"
            cy="12"
            rx="9"
            ry="5"
            stroke="none"
            fill="#ff8193"
            opacity=".82"
          />
          {mood === 0 ? (
            heart
          ) : mood === 1 ? (
            <path d="M-9 3 Q0-12 9 3" />
          ) : mood === 2 ? (
            <path d="M-8-7 6 0 -8 7" />
          ) : mood === 3 ? (
            <path d="M-8 0Q0 9 9 0" />
          ) : mood === 4 ? (
            <>
              <ellipse rx="7" ry="10" fill={ink} />
              <circle cx="-3" cy="-4" r="3" fill="white" stroke="none" />
            </>
          ) : (
            <path d="M-12-5H12Q12 12 0 12T-12-5" fill={ink} />
          )}
        </g>
      ))}
      {mood === 5 && <path d="M-13-4H13" />}
      {mood === 4 ? (
        <ellipse cy="17" rx="6" ry="8" fill={ink} />
      ) : mood === 3 ? (
        <path d="M-8 14H8" />
      ) : (
        <>
          <path d="M-11 11H11C10 30-10 30-11 11" fill={ink} />
          <path d="M-6 21Q0 14 6 21Q0 27-6 21" fill="#ff8292" stroke="none" />
        </>
      )}
    </g>
  );
}

function Character({ n }: { n: number }) {
  const color = palette[n % 6];
  const variant = Math.floor(n / 4);
  const edge = { stroke: ink, strokeWidth: 4 };
  switch (variant) {
    case 0:
      return (
        <>
          <path
            d="M55 28Q42 22 56 12M79 29Q94 21 81 12M106 29Q91 22 105 10"
            fill="none"
            stroke="white"
            strokeWidth="7"
          />
          <path
            d="M126 53C166 24 166 98 127 91"
            fill="none"
            stroke="white"
            strokeWidth="17"
          />
          <path
            d="M126 53C166 24 166 98 127 91"
            stroke={ink}
            strokeWidth="5"
            fill="none"
          />
          <path
            d="M25 39Q77 26 135 39L124 105Q84 124 36 105Z"
            fill={color}
            {...edge}
          />
          <ellipse cx="80" cy="40" rx="55" ry="10" fill="#984627" {...edge} />
          <path
            d="M43 41Q68 35 105 39"
            stroke="#ffe5a7"
            fill="none"
            strokeWidth="4"
          />
        </>
      );
    case 1:
      return (
        <>
          <path
            d="M18 93Q9 101 22 112Q78 121 143 111Q153 103 142 91L92 20Q80 3 67 21Z"
            fill="#ffbf4c"
            {...edge}
          />
          <path d="M25 94Q36 119 80 113T142 98" fill="#e98232" />
          <path d="M68 22 96 44 105 38" fill="none" {...edge} />
          <path
            d="M32 89 44 76M115 63 122 75M78 38l-9 8"
            stroke="#e78831"
            strokeWidth="6"
          />
        </>
      );
    case 2:
      return (
        <>
          <path
            d="M74 34C58 24 65 12 77 20C95 3 104 19 89 33C151 49 163 119 79 119C-9 119 11 46 74 34Z"
            fill="#fff4df"
            {...edge}
          />
          <path
            d="M73 34 47 52M80 35 77 47M89 34 110 50"
            fill="none"
            stroke="#f3bb84"
            strokeWidth="6"
          />
          <path
            d="M29 102Q80 118 129 101"
            stroke="#ffd39d"
            strokeWidth="7"
            fill="none"
          />
        </>
      );
    case 3:
      return (
        <>
          <circle cx="40" cy="37" r="23" fill={ink} />
          <circle cx="120" cy="37" r="23" fill={ink} />
          <ellipse cx="80" cy="72" rx="57" ry="47" fill="white" {...edge} />
          <path d="M81 25 72 14M79 25 92 12" {...edge} />
          <path
            d="M36 112Q30 97 49 102L60 114M102 114Q115 95 126 111"
            fill={ink}
            {...edge}
          />
        </>
      );
    case 4:
      return (
        <>
          <ellipse cx="80" cy="75" rx="58" ry="44" fill="#92e5ae" {...edge} />
          <path
            d="M28 62C17 10 79 4 77 46H83C81 4 143 10 132 62"
            fill="#92e5ae"
            {...edge}
          />
          <path d="M34 100Q80 74 126 100Q81 129 34 100" fill="#eeffd9" />
        </>
      );
    default:
      return (
        <>
          <path
            d="M39 49Q-2 14 19 102Q28 122 52 85M121 49Q162 14 141 102Q132 122 108 85"
            fill="#bf8054"
            {...edge}
          />
          <ellipse cx="80" cy="71" rx="51" ry="48" fill="#ffd6a0" {...edge} />
          <path d="M80 24 69 11M80 24 88 12" {...edge} />
          <ellipse cx="80" cy="89" rx="26" ry="21" fill="#fff7de" />
        </>
      );
  }
}
export function FunSticker({ id }: { id: string }) {
  const n = ids.indexOf(id) - 12;
  return (
    <svg
      role="img"
      aria-label={labels[id]}
      className="sticker"
      viewBox="0 0 160 156"
    >
      <g
        strokeLinejoin="round"
        strokeLinecap="round"
        transform={"rotate(" + (n % 2 ? 4 : -4) + " 80 78)"}
      >
        <path
          d="M8 78Q-1 32 34 15Q68 2 107 13Q158 15 153 75Q156 135 82 133Q2 132 8 78"
          fill="white"
        />
        <Character n={n} />
        <g transform={"translate(80 " + (n >= 16 && n < 20 ? 55 : 70) + ")"}>
          <Face n={n} />
        </g>
        {n % 3 === 0 ? (
          <g transform="translate(136 21) rotate(20)">{heart}</g>
        ) : (
          <path
            d="M128 6 133 20 147 25 133 30 128 44 123 30 109 25 123 20Z"
            fill={palette[(n + 2) % 6]}
            stroke="white"
            strokeWidth="4"
          />
        )}
        <text
          x="80"
          y="137"
          fill={ink}
          stroke="white"
          strokeWidth="10"
          paintOrder="stroke"
          textAnchor="middle"
          fontWeight="800"
          fontSize={labels[id].length > 10 ? 17 : 21}
        >
          {labels[id]}
        </text>
      </g>
    </svg>
  );
}

function Personal({
  file,
  remove,
  send,
}: {
  file: File;
  remove: () => void;
  send: () => void;
}) {
  const [src, set] = useState("");
  useEffect(() => {
    const url = URL.createObjectURL(file);
    set(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <div className="personal">
      <button onClick={send} aria-label="Send custom sticker">
        <img src={src || undefined} alt="" />
      </button>
      <button className="forget" onClick={remove} aria-label="Remove sticker">
        <Trash2 size={13} />
      </button>
    </div>
  );
}
type Props = {
  user?: string;
  render: (id: string) => React.ReactNode;
  send: (file: File) => void;
};
export function StickerPacks({ user, render, send }: Props) {
  const [pack, choose] = useState(
    user ? Number(localStorage.getItem("hike-pack-" + user) || 0) : 0,
  );
  const [files, set] = useState<File[]>([]);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!user) return;
    const refresh = () =>
      collection(user)
        .then(set)
        .catch(() => toast.error("Sticker storage unavailable"));
    void refresh();
    window.addEventListener("hike-pack-updated", refresh);
    return () => window.removeEventListener("hike-pack-updated", refresh);
  }, [user]);
  async function save(next: File[]) {
    try {
      set(await collection(user, next));
    } catch {
      toast.error("Could not save stickers in this browser.");
    }
  }
  return (
    <>
      <div className="pack-tabs">
        {(user ? packs : packs.slice(0, 3)).map((name, i) => (
          <button
            key={name}
            aria-pressed={pack === i}
            onClick={() => {
              choose(i);
              if (user) localStorage.setItem("hike-pack-" + user, String(i));
            }}
          >
            {name}
          </button>
        ))}
      </div>
      {pack === 3 && (
        <>
          <input
            hidden
            type="file"
            multiple
            ref={input}
            accept="image/webp,image/png,image/gif"
            onChange={async (e) => {
              const selected = Array.from(e.target.files || []);
              e.target.value = "";
              if (!selected.length) return;
              try {
                set(await addStickers(user, selected));
              } catch (error) {
                toast.error((error as Error).message);
              }
            }}
          />
          <button
            className="add-sticker"
            onClick={() => input.current?.click()}
          >
            <Plus size={17} />
            Add stickers
          </button>
          <p className="pack-help">
            WebP, PNG or GIF up to 1 MB each. Saved on this browser.
          </p>
        </>
      )}
      <div className="pack" key={pack}>
        {pack === 3
          ? files.map((file, i) => (
              <Personal
                file={file}
                key={i}
                send={() => send(file)}
                remove={() => save(files.filter((_, j) => j !== i))}
              />
            ))
          : ids.slice(pack * 12, (pack + 1) * 12).map(render)}
      </div>
    </>
  );
}
