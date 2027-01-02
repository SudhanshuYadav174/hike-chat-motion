import {
  Fragment,
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  type FormEvent,
} from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  Info,
  LockKeyhole,
  LogOut,
  Send,
  UserPlus,
  UsersRound,
} from "lucide-react";
import { toast } from "sonner";
import { api, day, time, type Group, type Chat } from "../lib/api";
import { groupHistory, postGroupMessage } from "../lib/keyring";
import type { Identity } from "../lib/secure";
import { Avatar, Icon, Modal, SearchBox } from "./Shared";
import { Expressions, Sticker } from "./Expressions";
import labels from "../lib/stickers.json";

export function GroupAvatar() {
  return (
    <span className="avatar group-avatar">
      <UsersRound size={23} />
    </span>
  );
}

export function GroupPicker({
  friends,
  group,
  done,
  find,
}: {
  friends: Chat[];
  group?: Group;
  done: (id: string) => void;
  find?: () => void;
}) {
  const [name, setName] = useState("");
  const [term, search] = useState("");
  const [selected, choose] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const candidates = friends.filter(
    (p) => !group?.members.some((m) => m.id === p.id),
  );
  const matches = candidates.filter((p) =>
    p.username.toLowerCase().includes(term.trim().toLowerCase()),
  );
  const max = 32 - (group?.members.length ?? 1);
  const min = group ? 1 : 2;
  const ready =
    (group || name.trim()) &&
    selected.length >= min &&
    selected.length <= max &&
    selected.every((id) => candidates.some((p) => p.id === id && p.public_key));
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError("");
    try {
      if (group) {
        await api("/groups/" + group.id + "/members", { members: selected });
        done(group.id);
      } else {
        const created = await api<{ id: string }>("/groups", {
          name: name.trim(),
          members: selected,
        });
        done(created.id);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="group-picker">
      {!group && (
        <label>
          Group name
          <input
            autoFocus
            required
            placeholder="e.g. Study circle"
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
      )}
      <div className="picker-label">
        <b>{group ? "Add friends" : "Choose at least 2 friends"}</b>
        <span>
          {selected.length} / {max}
        </span>
      </div>
      {candidates.length > 0 && (
        <SearchBox label="Search friends" value={term} change={search} />
      )}
      {candidates.length < min && (
        <p>
          {group
            ? "No other friends to add."
            : "You need two friends on Hike to start a group."}{" "}
          {find && (
            <button type="button" className="link" onClick={find}>
              Find friends
            </button>
          )}
        </p>
      )}
      <div className="member-list">
        {matches.map((friend) => {
          const picked = selected.includes(friend.id);
          return (
            <button
              key={friend.id}
              type="button"
              className="person pick"
              aria-label={friend.username}
              aria-pressed={picked}
              disabled={
                !friend.public_key ||
                busy ||
                (!picked && selected.length >= max)
              }
              onClick={() =>
                choose(
                  picked
                    ? selected.filter((id) => id !== friend.id)
                    : [...selected, friend.id],
                )
              }
            >
              <Avatar person={friend} />
              <b>{friend.username}</b>
              {friend.public_key ? (
                <span className="pick-mark">
                  {picked && <Check size={15} />}
                </span>
              ) : (
                <small>Needs to open Hike</small>
              )}
            </button>
          );
        })}
        {term && !matches.length && <p>No matching friends.</p>}
      </div>
      <p className="group-note">
        {group
          ? "New members only see messages sent after they join."
          : "Everyone in the group can see the member list. Messages are end-to-end encrypted."}
      </p>
      {error && (
        <div role="alert" className="error">
          {error}
        </div>
      )}
      <button className="primary" disabled={busy || !ready}>
        <UsersRound size={18} />
        {busy ? "Saving…" : group ? "Add members" : "Create group"}
      </button>
    </form>
  );
}

export function GroupWindow({
  group,
  friends,
  identity,
  back,
  offline,
}: {
  group: Group;
  friends: Chat[];
  identity: Identity;
  back: () => void;
  offline: boolean;
}) {
  const cache = useQueryClient();
  const [panel, setPanel] = useState<
    "Group info" | "Add members" | "Leave group" | null
  >(null);
  const [draft, write] = useState("");
  const [busy, saving] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  const bottom = useRef(true);
  const text = useRef<HTMLTextAreaElement>(null);
  const me = identity.id;
  const path = "/groups/" + group.id;
  const history = useInfiniteQuery({
    queryKey: ["history", "group", group.id, me, group.since_seq],
    initialPageParam: "",
    queryFn: ({ pageParam }) => groupHistory(identity, group, pageParam),
    getNextPageParam: (page) => (page.length === 50 ? page[0].seq : undefined),
  });
  const items = history.data?.pages.slice().reverse().flat() || [];
  const last = items[items.length - 1];
  useLayoutEffect(() => {
    const el = scroll.current;
    if (el && (bottom.current || last?.sender === me))
      el.scrollTop = el.scrollHeight;
  }, [last?.seq, last?.sender, me]);
  useEffect(() => {
    if (!group.unread || !last) return;
    const el = scroll.current;
    const mark = () => {
      if (!document.hidden && bottom.current)
        api(path + "/read", { seq: last.seq }).catch(() =>
          toast.error("Couldn’t mark group as read."),
        );
    };
    mark();
    el?.addEventListener("scroll", mark);
    document.addEventListener("visibilitychange", mark);
    return () => {
      el?.removeEventListener("scroll", mark);
      document.removeEventListener("visibilitychange", mark);
    };
  }, [group.unread, path, last]);
  const refresh = () => cache.invalidateQueries({ queryKey: ["inbox"] });
  async function send(sticker?: string) {
    const body = sticker ? "Sticker · " + labels[sticker] : draft.trim();
    if (!body || busy) return;
    saving(true);
    try {
      await postGroupMessage(identity, group, { body, sticker });
      if (!sticker) write("");
      bottom.current = true;
      void cache.invalidateQueries({
        queryKey: ["history", "group", group.id],
      });
      requestAnimationFrame(() => text.current?.focus());
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      saving(false);
      void refresh();
    }
  }
  async function leave() {
    saving(true);
    try {
      await api(path + "/leave", {});
      back();
      cache.removeQueries({ queryKey: ["history", "group", group.id] });
      void refresh();
    } catch (e) {
      toast.error((e as Error).message);
      saving(false);
    }
  }
  const count = group.members.length;
  return (
    <section className="conversation">
      <header>
        <div className="back">
          <Icon label="Back to chats" onClick={back}>
            <ArrowLeft />
          </Icon>
        </div>
        <button className="identity" onClick={() => setPanel("Group info")}>
          <GroupAvatar />
          <div>
            <b>{group.name}</b>
            <small>
              {offline
                ? "Reconnecting…"
                : count + " member" + (count === 1 ? "" : "s")}
            </small>
          </div>
        </button>
        <Icon label="Group info" onClick={() => setPanel("Group info")}>
          <Info />
        </Icon>
      </header>
      <button className="security-line" onClick={() => setPanel("Group info")}>
        <LockKeyhole size={13} />
        Group messages are end-to-end encrypted
      </button>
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
            Load earlier messages
          </button>
        )}
        {history.isError ? (
          <button className="date" onClick={() => history.refetch()}>
            Couldn’t load messages. Retry
          </button>
        ) : (
          !items.length && (
            <div className="date">
              {history.isLoading
                ? "Loading…"
                : "Say hello to " + group.name + " 👋"}
            </div>
          )
        )}
        {items.map((message, i) => {
          const mine = message.sender === me;
          return (
            <Fragment key={message.id}>
              {(!i || day(items[i - 1].sent) !== day(message.sent)) && (
                <div className="date">{day(message.sent)}</div>
              )}
              <div className={"message " + (mine ? "mine" : "")}>
                <article>
                  {!mine && <b className="author">{message.sender_name}</b>}
                  {message.sticker &&
                  Object.prototype.hasOwnProperty.call(
                    labels,
                    message.sticker,
                  ) ? (
                    <Sticker id={message.sticker} />
                  ) : (
                    message.body
                  )}
                  <time>
                    {time(message.sent)}
                    {mine && <Check aria-label="Sent" />}
                  </time>
                </article>
              </div>
            </Fragment>
          );
        })}
      </div>
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        {count < 2 ? (
          <button
            type="button"
            className="link"
            onClick={() => setPanel("Add members")}
          >
            Add friends to continue chatting
          </button>
        ) : (
          <div className="tools">
            <Expressions
              insert={(emoji) => {
                const field = text.current;
                const start = field.selectionStart,
                  end = field.selectionEnd;
                const next = draft.slice(0, start) + emoji + draft.slice(end);
                if (next.length > 4000) return;
                write(next);
                requestAnimationFrame(() => {
                  field.focus();
                  field.setSelectionRange(
                    start + emoji.length,
                    start + emoji.length,
                  );
                });
              }}
              send={(id) => send(id)}
            />
            <textarea
              ref={text}
              rows={1}
              maxLength={4000}
              placeholder="Type a message"
              aria-label="Type a message"
              value={draft}
              disabled={busy}
              onChange={(e) => write(e.target.value)}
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
            <button
              className="send"
              aria-label="Send message"
              disabled={busy || !draft.trim()}
            >
              <Send size={19} />
            </button>
          </div>
        )}
      </form>
      {panel && (
        <Modal title={panel} close={() => setPanel(null)}>
          {panel === "Group info" && (
            <>
              <div className="person">
                <GroupAvatar />
                <b>{group.name}</b>
                <small>{count}/32</small>
              </div>
              {group.owner === me && count < 32 && (
                <button
                  className="link"
                  onClick={() => setPanel("Add members")}
                >
                  <UserPlus size={17} />
                  Add members
                </button>
              )}
              <div className="member-list">
                {group.members.map((member) => (
                  <div key={member.id} className="person">
                    <Avatar person={member} />
                    <b>
                      {member.username}
                      {member.id === me ? " (you)" : ""}
                    </b>
                    {group.owner === member.id && <small>Admin</small>}
                  </div>
                ))}
              </div>
              <button
                className="group-leave"
                onClick={() => setPanel("Leave group")}
              >
                <LogOut size={17} />
                Leave group
              </button>
            </>
          )}
          {panel === "Add members" && (
            <GroupPicker
              friends={friends}
              group={group}
              done={() => {
                setPanel(null);
                void refresh();
              }}
            />
          )}
          {panel === "Leave group" && (
            <>
              <p>
                You’ll lose access to this group and its history.{" "}
                {count === 1
                  ? "As the last member, leaving will delete the group."
                  : group.owner === me
                    ? "Another member will become admin."
                    : ""}
              </p>
              <button
                className="secondary group-leave"
                disabled={busy}
                onClick={leave}
              >
                Confirm leave
              </button>
            </>
          )}
        </Modal>
      )}
    </section>
  );
}
