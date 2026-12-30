import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  Fragment,
  type FormEvent,
} from "react";
import {
  useInfiniteQuery,
  useQueryClient,
  useQuery,
} from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  CheckCheck,
  ChevronDown,
  Copy,
  EllipsisVertical,
  FileText,
  LockKeyhole,
  Paperclip,
  Phone,
  Video,
  Reply,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import * as Popover from "@radix-ui/react-popover";
import { toast } from "sonner";
import {
  api,
  day,
  preview,
  time,
  type Chat,
  type Me,
  type Message,
} from "../lib/api";
import { Sticker, Expressions } from "./Expressions";
import { VoiceNote } from "./VoiceNote";
import { Avatar, Icon, Modal, SearchBox } from "./Shared";

import { conversation, historyPage } from "../lib/keyring";
import type { Identity } from "../lib/secure";
import labels from "../lib/stickers.json";
import { Attachment } from "./Attachment";

type Props = {
  identity: Identity;
  me: Me;
  friend: Chat;
  back: () => void;
  action: (id: string, action: string) => Promise<void>;
  offline: boolean;
  call: (video: boolean) => void;
};
export function ChatWindow({
  identity,
  me,
  friend,
  back,
  action,
  offline,
  call,
}: Props) {
  const [info, details] = useState(false);
  const [searching, search] = useState(false);
  const [q, query] = useState("");
  const [term, setTerm] = useState("");
  const [typing, setTyping] = useState(false);
  const lastTyped = useRef(0);
  const [draft, write] = useState("");
  const [reply, quote] = useState<Message>();
  const [file, attach] = useState<File>();
  const [busy, sending] = useState(false);

  const text = useRef<HTMLTextAreaElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const bottom = useRef(true);
  const cache = useQueryClient();
  const path = "/chats/" + friend.id;
  useEffect(() => {
    const timer = setTimeout(() => setTerm(q.trim()), 250);
    return () => clearTimeout(timer);
  }, [q]);
  const keys = useQuery({
    queryKey: ["channel", me.id, friend.id, friend.public_key],
    queryFn: () => conversation(identity, friend),
    staleTime: Infinity,
    retry: false,
  });
  const secure = keys.data;
  const history = useInfiniteQuery({
    queryKey: ["history", friend.id, me.id, friend.public_key],
    enabled: keys.isSuccess,
    initialPageParam: "",
    queryFn: ({ pageParam }) => historyPage(path, pageParam, secure),
    getNextPageParam: (page) => (page.length === 50 ? page[0].seq : undefined),
  });
  const loaded = history.data?.pages.slice().reverse().flat() || [];
  const messages = term
    ? loaded.filter(
        (m) =>
          !m.removed &&
          (m.body + " " + (m.filename || ""))
            .toLowerCase()
            .includes(term.toLowerCase()),
      )
    : loaded;
  const last = messages[messages.length - 1];
  const refresh = () =>
    Promise.all([
      cache.invalidateQueries({ queryKey: ["history", friend.id] }),
      cache.invalidateQueries({ queryKey: ["inbox"] }),
    ]);
  useLayoutEffect(() => {
    const el = scroll.current;
    if (el && (bottom.current || last?.sender === me.id))
      el.scrollTop = el.scrollHeight;
  }, [last?.seq, last?.sender, me.id, term]);
  useEffect(() => {
    if (term || !last || last.locked || !friend.unread) return;
    const mark = () => {
      if (!document.hidden && bottom.current)
        api(path + "/read", { seq: last.seq }).catch(() =>
          toast.error("Read receipt failed"),
        );
    };
    const el = scroll.current;
    mark();
    el?.addEventListener("scroll", mark);
    document.addEventListener("visibilitychange", mark);
    return () => {
      el?.removeEventListener("scroll", mark);
      document.removeEventListener("visibilitychange", mark);
    };
  }, [path, term, friend.unread, last]);
  function endSearch() {
    query("");
    setTerm("");
    search(false);
    bottom.current = true;
  }
  async function send(event: FormEvent) {
    event.preventDefault();
    if (busy || (!draft.trim() && !file)) return;
    sending(true);
    try {
      if (!secure) throw Error("Waiting for chat keys.");
      if (file && (!file.size || file.size > 5242880))
        throw Error("Choose a non-empty file up to 5 MB.");
      await api(
        path,
        await secure.send(
          { body: draft.trim(), filename: file?.name, mime: file?.type },
          reply?.id,
          file ? await file.arrayBuffer() : undefined,
        ),
      );
      write("");
      attach(undefined);
      quote(undefined);
      endSearch();
      await refresh();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      sending(false);
      requestAnimationFrame(() => text.current?.focus());
    }
  }
  async function sendSticker(sticker: string, custom?: File) {
    if (busy) return;
    sending(true);
    try {
      if (!secure) throw Error("Waiting for chat keys.");
      const payload = custom
        ? {
            body: "",
            custom: true,
            filename: "Sticker." + custom.type.split("/")[1],
            mime: custom.type,
          }
        : { body: "Sticker · " + labels[sticker], sticker };
      await api(
        path,
        await secure.send(
          payload,
          reply?.id,
          custom ? await custom.arrayBuffer() : undefined,
        ),
      );
      quote(undefined);
      endSearch();
      await refresh();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      sending(false);
    }
  }
  async function react(id: string, emoji: string) {
    try {
      if (!secure) throw Error();
      const current = messages.find((m) => m.id === id)?.reactions?.[me.id];
      await api(
        "/react/" + id,
        await secure.react(id, current === emoji ? null : emoji),
      );
      await refresh();
    } catch {
      toast.error("Unable to react to this message.");
    }
  }
  async function remove(id: string) {
    if (!confirm("Delete this message for both of you?")) return;
    try {
      await api("/delete/" + id, {});
      await refresh();
    } catch {
      toast.error("Unable to delete message");
    }
  }
  function change(actionName: string) {
    if (
      confirm(
        (actionName === "block" ? "Block " : "Remove ") +
          friend.username +
          "? This will close your chat.",
      )
    ) {
      details(false);
      action(friend.id, actionName);
    }
  }
  useEffect(() => {
    let timeout: number;
    const listener = (event: MessageEvent) => {
      if (event.data !== friend.id) return;
      clearTimeout(timeout);
      setTyping(true);
      timeout = window.setTimeout(() => setTyping(false), 3200);
    };
    setTyping(false);
    window.addEventListener("hike-typing", listener);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener("hike-typing", listener);
    };
  }, [friend.id, last?.seq]);
  const status = offline
    ? "Reconnecting…"
    : typing && friend.share_activity
      ? "Typing…"
      : friend.online
        ? "Online"
        : friend.last_seen
          ? "Last seen " +
            day(friend.last_seen).toLowerCase() +
            " at " +
            time(friend.last_seen)
          : friend.status || (friend.share_activity ? "Offline" : "");
  return (
    <section className="conversation">
      <header>
        <div className="back">
          <Icon label="Back to chats" onClick={back}>
            <ArrowLeft />
          </Icon>
        </div>
        <button className="identity" onClick={() => details(true)}>
          <Avatar person={friend} online={friend.online} />
          <div>
            <b>{friend.username}</b>
            <small
              title={status}
              className={friend.online && !offline ? "online" : ""}
            >
              {status}
            </small>
          </div>
        </button>
        <Icon label="Voice call" onClick={() => call(false)}>
          <Phone />
        </Icon>
        <Icon label="Video call" onClick={() => call(true)}>
          <Video />
        </Icon>
        <Icon
          label="Search messages"
          active={searching}
          onClick={() => (searching ? endSearch() : search(true))}
        >
          <Search />
        </Icon>
        <Icon label="Contact details" onClick={() => details(true)}>
          <EllipsisVertical />
        </Icon>
      </header>
      <button className="security-line" onClick={() => details(true)}>
        <LockKeyhole size={13} />
        {secure
          ? "New messages are end-to-end encrypted"
          : keys.isError
            ? "Key verification failed. Sending paused."
            : keys.isLoading
              ? "Checking chat keys…"
              : "Waiting for " + friend.username + " to open the updated app"}
      </button>
      {searching && (
        <div className="find">
          <SearchBox label="Search this chat" value={q} change={query} focus />
          <Icon label="Close search" onClick={endSearch}>
            <X />
          </Icon>
        </div>
      )}
      <div
        className="messages wallpaper"
        ref={scroll}
        onScroll={(e) => {
          const el = e.currentTarget;
          bottom.current =
            el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
      >
        {history.hasNextPage && (
          <button
            className="date"
            disabled={history.isFetching}
            onClick={() => history.fetchNextPage()}
          >
            {term ? "Search earlier messages" : "Load earlier messages"}
          </button>
        )}
        {history.isError ? (
          <button className="date" onClick={() => history.refetch()}>
            Couldn’t load messages. Retry
          </button>
        ) : (
          !messages.length && (
            <div className="date">
              {history.isLoading
                ? "Loading…"
                : term
                  ? "No matches in loaded messages"
                  : "Start your conversation with " + friend.username}
            </div>
          )
        )}
        {messages.map((message, i) => {
          const mine = me.id === message.sender;
          const newDay = !i || day(messages[i - 1].sent) !== day(message.sent);

          return (
            <Fragment key={message.id}>
              {newDay && <div className="date">{day(message.sent)}</div>}
              <div className={"message " + (mine ? "mine" : "")}>
                <article
                  className={
                    (message.sticker || message.custom) && !message.quote_sender
                      ? "sticker-bubble"
                      : ""
                  }
                >
                  {message.removed ? (
                    <em>Message deleted</em>
                  ) : (
                    <>
                      {message.quote_sender && (
                        <blockquote>
                          <b>
                            {message.quote_sender === me.id
                              ? "You"
                              : friend.username}
                          </b>
                          {message.quote_removed
                            ? "Message deleted"
                            : message.quote}
                        </blockquote>
                      )}
                      {message.sticker && <Sticker id={message.sticker} />}
                      {message.filename && (
                        <Attachment
                          user={me.id}
                          received={!mine}
                          message={message}
                          secure={secure}
                          onLoad={() => {
                            if (bottom.current && scroll.current)
                              scroll.current.scrollTop =
                                scroll.current.scrollHeight;
                          }}
                        />
                      )}
                      {!message.sticker && message.body}
                    </>
                  )}
                  <time>
                    {!message.sealed && !message.removed && (
                      <span title="Sent before encryption was enabled">
                        Unencrypted
                      </span>
                    )}
                    {time(message.sent)}
                    {mine &&
                      (message.seen ? (
                        <CheckCheck aria-label="Read" />
                      ) : (
                        <Check aria-label="Sent" />
                      ))}
                  </time>
                  {!message.removed && message.reactions && (
                    <button
                      className="reactions"
                      aria-label="Message reactions"
                      title={Object.entries(message.reactions)
                        .map(
                          ([id, value]) =>
                            (id === me.id ? "You" : friend.username) +
                            " " +
                            value,
                        )
                        .join(", ")}
                      onClick={() => {
                        const value = message.reactions[me.id];
                        if (value) react(message.id, value);
                      }}
                    >
                      {Object.values(message.reactions).join(" ")}
                    </button>
                  )}
                </article>
                {!message.removed && !message.locked && secure && (
                  <Popover.Root>
                    <Popover.Trigger
                      aria-label="Message options"
                      className="icon more"
                    >
                      <ChevronDown size={16} />
                    </Popover.Trigger>
                    <Popover.Portal>
                      <Popover.Content
                        className="popup"
                        sideOffset={4}
                        collisionPadding={10}
                      >
                        <div className="react-bar">
                          {["👍", "❤️", "😂", "😮", "😢", "🙏"].map((e) => (
                            <Popover.Close
                              key={e}
                              aria-label={"React " + e}
                              aria-pressed={message.reactions?.[me.id] === e}
                              onClick={() => react(message.id, e)}
                            >
                              {e}
                            </Popover.Close>
                          ))}
                        </div>
                        <Popover.Close
                          onClick={() => {
                            quote(message);
                            requestAnimationFrame(() => text.current?.focus());
                          }}
                        >
                          <Reply />
                          Reply
                        </Popover.Close>
                        <Popover.Close
                          onClick={() =>
                            navigator.clipboard
                              .writeText(preview(message))
                              .then(
                                () => toast.success("Copied"),
                                () => toast.error("Clipboard unavailable"),
                              )
                          }
                        >
                          <Copy />
                          Copy
                        </Popover.Close>
                        {mine && (
                          <Popover.Close
                            className="danger"
                            onClick={() => remove(message.id)}
                          >
                            <Trash2 />
                            Delete
                          </Popover.Close>
                        )}
                      </Popover.Content>
                    </Popover.Portal>
                  </Popover.Root>
                )}
              </div>
            </Fragment>
          );
        })}
      </div>
      {secure && (
        <form className="composer" onSubmit={send}>
          {reply && (
            <div className="pending">
              <Reply size={18} />
              <span>{preview(reply)}</span>
              <Icon label="Cancel reply" onClick={() => quote(undefined)}>
                <X />
              </Icon>
            </div>
          )}
          {file && (
            <div className="pending">
              <FileText size={18} />
              <span>{file.name}</span>
              <Icon label="Remove file" onClick={() => attach(undefined)}>
                <X />
              </Icon>
            </div>
          )}
          <div className="tools">
            <Expressions
              user={me.id}
              insert={(emoji) => {
                const el = text.current;
                const start = el?.selectionStart ?? draft.length;
                const value =
                  draft.slice(0, start) +
                  emoji +
                  draft.slice(el?.selectionEnd ?? start);
                if (value.length > 4000) return;
                write(value);
                requestAnimationFrame(() => {
                  el?.focus();
                  el?.setSelectionRange(
                    start + emoji.length,
                    start + emoji.length,
                  );
                });
              }}
              send={sendSticker}
            />
            <input
              hidden
              type="file"
              ref={upload}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f?.size > 5 * 1024 * 1024)
                  toast.error("Choose a file up to 5 MB");
                else attach(f);
                e.target.value = "";
              }}
            />
            <Icon label="Attach file" onClick={() => upload.current?.click()}>
              <Paperclip />
            </Icon>
            <textarea
              ref={text}
              rows={1}
              maxLength={4000}
              placeholder="Type a message"
              aria-label="Type a message"
              value={draft}
              disabled={busy}
              onChange={(e) => {
                write(e.target.value);
                if (
                  me.share_activity &&
                  friend.online &&
                  e.target.value &&
                  Date.now() - lastTyped.current > 2000
                ) {
                  lastTyped.current = Date.now();
                  api("/typing/" + friend.id, {}).catch(() => {});
                }
              }}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
            />
            {!file && !draft.trim() && !busy ? (
              <VoiceNote attach={attach} />
            ) : (
              <button
                className="send"
                aria-label="Send message"
                disabled={busy || (!draft.trim() && !file)}
              >
                <Send size={19} />
              </button>
            )}
          </div>
        </form>
      )}
      {info && (
        <Modal title="Contact details" close={() => details(false)}>
          <div className="person">
            <Avatar person={friend} />
            <b>{friend.username}</b>
          </div>
          <p>{status}</p>
          {status !== friend.status && <p>{friend.status}</p>}
          {secure && (
            <section className="verification">
              <b>Chat safety code</b>
              <p>
                Compare this with {friend.username} in person or over another
                trusted channel. Both screens should match.
              </p>
              <code>{secure.safety.match(/.{4}/g).join(" ")}</code>
              <p>
                New messages and files are encrypted. Older unencrypted messages
                are labelled. Calls use WebRTC separately.
              </p>
            </section>
          )}
          <p>{friend.bio}</p>
          <button className="secondary" onClick={() => change("remove")}>
            Remove friend
          </button>
          <button className="secondary danger" onClick={() => change("block")}>
            Block user
          </button>
        </Modal>
      )}
    </section>
  );
}
