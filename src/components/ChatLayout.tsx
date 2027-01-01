import { GroupAvatar, GroupPicker, GroupWindow } from "./Groups";
import { Privacy, Unlock } from "./Privacy";
import { inboxFor } from "../lib/keyring";
import type { Identity } from "../lib/secure";
import { useState, useEffect, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  MessageCircle,
  MessagesSquare,
  LogOut,
  Sun,
  Moon,
  UserPlus,
  UsersRound,
  Check,
  Plus,
  Camera,
  ArrowRight,
} from "lucide-react";
import { toast } from "sonner";
import {
  api,
  encodeFile,
  preview,
  time,
  day,
  type Inbox,
  type Me,
  type Person,
  type Session,
} from "../lib/api";
import { Avatar, Icon, Modal, SearchBox } from "./Shared";
import { AuthModal } from "./AuthModal";
import { useCalls } from "../hooks/useCalls";
import { ChatWindow } from "./ChatWindow";

export function ChatLayout() {
  const cache = useQueryClient();
  const session = useQuery({
    queryKey: ["session"],
    queryFn: () => api<Session>("/session"),
  });
  useEffect(() => {
    const reset = () => cache.clear();
    const end = () => {
      reset();
      location.replace("/");
    };
    window.addEventListener("session-ended", end);
    return () => window.removeEventListener("session-ended", end);
  }, [cache]);
  if (!session.data)
    return (
      <div className="loading">
        <img width="54" src="/hike.svg" alt="Hike" />
        {session.isError ? (
          <button className="link" onClick={() => session.refetch()}>
            Connection failed. Retry
          </button>
        ) : (
          "Connecting…"
        )}
      </div>
    );
  if (!session.data.user)
    return (
      <AuthModal google={session.data.google} ready={() => session.refetch()} />
    );
  const me = session.data.user;
  return (
    <Unlock key={me.id} me={me}>
      {(identity) => <Messenger me={me} identity={identity} />}
    </Unlock>
  );
}

type Panel =
  | "New group"
  | "New chat"
  | "Friend requests"
  | "My profile"
  | "Blocked people";
const empty: Inbox = { chats: [], groups: [], requests: [], blocked: [] };
function Messenger({ me, identity }: { me: Me; identity: Identity }) {
  const cache = useQueryClient();
  const calls = useCalls();
  const [dark, theme] = useState(
    () => localStorage.getItem("hike-theme") === "dark",
  );
  const [remind, reminder] = useState(
    () => !localStorage.getItem("backup-notice:" + me.id),
  );
  const [panel, open] = useState<Panel | null>(null);
  const [selected, select] = useState("");
  const [filter, setFilter] = useState("All");
  const [query, search] = useState("");
  const [offline, setOffline] = useState(false);
  const inbox = useQuery({
    queryKey: ["inbox", me.id],
    queryFn: () => inboxFor(identity),
  });
  const { chats, groups = [], requests, blocked } = inbox.data || empty;
  const incoming = requests.filter((r) => !r.outgoing);
  const active = chats.find((p) => p.id === selected);
  const room = groups.find((g) => g.id === selected);
  const all = [
    ...chats.map((person) => ({
      ...person,
      room: false as const,
      when: person.sent,
    })),
    ...groups.map((group) => ({
      ...group,
      room: true as const,
      username: group.name,
      when: group.sent || group.created_at,
      online: false,
    })),
  ].sort((a, b) => (Date.parse(b.when) || 0) - (Date.parse(a.when) || 0));
  const visible = all.filter(
    (p) =>
      p.username.toLowerCase().includes(query.trim().toLowerCase()) &&
      (filter === "All" ||
        (filter === "Groups"
          ? p.room
          : filter === "Unread"
            ? p.unread
            : p.online)),
  );
  const created = (id: string) => {
    open(null);
    search("");
    setFilter("All");
    select(id);
    void cache.invalidateQueries({ queryKey: ["inbox"] });
  };
  useEffect(() => {
    const events = new EventSource("/api/events?tab=" + calls.tab);
    events.addEventListener("call", (event) =>
      window.dispatchEvent(new MessageEvent("hike-call", { data: event.data })),
    );
    events.addEventListener("typing", (event) =>
      window.dispatchEvent(
        new MessageEvent("hike-typing", { data: event.data }),
      ),
    );
    events.onmessage = () => {
      setOffline(false);
      cache.invalidateQueries({ queryKey: ["inbox"] });
      cache.invalidateQueries({ queryKey: ["history"] });
    };
    events.onerror = () => {
      setOffline(true);
      window.dispatchEvent(new Event("hike-disconnected"));
      cache.invalidateQueries({ queryKey: ["session"] });
    };
    return () => events.close();
  }, [cache, calls.tab]);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("hike-theme", dark ? "dark" : "light");
  }, [dark]);
  const close = () => open(null);
  async function action(id: string, action: string) {
    try {
      await api("/contacts/" + id, { action });
      await cache.invalidateQueries({ queryKey: ["inbox"] });
      if (action === "request") toast.success("Friend request sent");
      if (action === "accept") {
        select(id);
        close();
      }
      if (action === "remove" || action === "block") select("");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  async function logout() {
    try {
      await api("/logout", {});
      location.replace("/");
    } catch {
      toast.error("Sign out failed. Please try again.");
    }
  }
  const contact = (person: Person) => {
    const friend = chats.some((c) => c.id === person.id);
    const request = requests.find((c) => c.id === person.id);
    return (
      <div className="person" key={person.id}>
        <Avatar person={person} />
        <b>{person.username}</b>
        {friend ? (
          <button
            className="link"
            onClick={() => {
              select(person.id);
              close();
            }}
          >
            Chat
          </button>
        ) : !request ? (
          <button
            className="small"
            onClick={() => action(person.id, "request")}
          >
            <UserPlus size={16} />
            Add
          </button>
        ) : request.outgoing ? (
          <button className="link" onClick={() => action(person.id, "cancel")}>
            Cancel
          </button>
        ) : (
          <>
            <button
              className="link"
              onClick={() => action(person.id, "decline")}
            >
              Decline
            </button>
            <button
              className="small"
              onClick={() => action(person.id, "accept")}
            >
              <Check size={16} />
              Accept
            </button>
          </>
        )}
      </div>
    );
  };
  return (
    <main className={"messenger " + (active || room ? "opened" : "")}>
      <nav>
        <img width="42" src="/hike.svg" alt="Hike" />
        <Icon
          label="Chats"
          active={!panel}
          onClick={() => {
            select("");
            setFilter("All");
            search("");
          }}
        >
          <MessageCircle />
        </Icon>
        <Icon label="Friend requests" onClick={() => open("Friend requests")}>
          <UsersRound />
          {!!incoming.length && (
            <span className="counter">{incoming.length}</span>
          )}
        </Icon>
        <div className="spacer" />
        <Icon
          label={dark ? "Light mode" : "Dark mode"}
          onClick={() => theme(!dark)}
        >
          {dark ? <Sun /> : <Moon />}
        </Icon>
        <Icon label="Sign out" onClick={logout}>
          <LogOut />
        </Icon>
        <button
          aria-label="My profile"
          title="My profile"
          onClick={() => open("My profile")}
        >
          <Avatar person={me} />
        </button>
      </nav>
      <aside className="inbox">
        <header>
          <h1>Chats</h1>
          <button className="new-group" onClick={() => open("New group")}>
            <UsersRound size={17} />
            New group
          </button>
          <Icon label="New chat" onClick={() => open("New chat")}>
            <Plus />
          </Icon>
        </header>
        <SearchBox label="Search chats" value={query} change={search} />
        <div className="filters">
          {["All", "Unread", "Groups", "Online"].map((f) => (
            <button
              key={f}
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
            >
              {f}
            </button>
          ))}
        </div>
        {remind && (
          <div className="backup-tip">
            <button onClick={() => open("My profile")}>
              Save your recovery code
            </button>
            <button
              aria-label="Dismiss reminder"
              onClick={() => {
                localStorage.setItem("backup-notice:" + me.id, "done");
                reminder(false);
              }}
            >
              ×
            </button>
          </div>
        )}
        {offline && <small role="status">Reconnecting…</small>}
        {inbox.isError && (
          <button className="link" onClick={() => inbox.refetch()}>
            Reload chats
          </button>
        )}
        <div className="rows">
          {visible.map((p) => (
            <button
              key={p.id}
              className={"row " + (p.id === selected ? "selected" : "")}
              onClick={() => select(p.id)}
            >
              {p.room ? (
                <GroupAvatar />
              ) : (
                <Avatar person={p} online={p.online} />
              )}
              <div className="summary">
                <div>
                  <b>{p.username}</b>
                  {p.sent && (
                    <time>
                      {day(p.sent) === "Today" ? time(p.sent) : day(p.sent)}
                    </time>
                  )}
                </div>
                <div>
                  <span>
                    {p.room === true
                      ? p.sent
                        ? (p.sender === me.id ? "You" : p.sender_name) +
                          ": " +
                          p.body
                        : p.members.length + " members"
                      : p.sent
                        ? (p.sender === me.id ? "You: " : "") + preview(p)
                        : "Say hello 👋"}
                  </span>
                  {p.unread > 0 && <strong>{p.unread}</strong>}
                </div>
              </div>
            </button>
          ))}
          {!visible.length && !inbox.isError && (
            <div className="hint">
              {inbox.isLoading ? (
                "Loading chats…"
              ) : filter === "Groups" && !groups.length ? (
                <>
                  <UsersRound />
                  <b>No groups yet</b>
                  <button className="link" onClick={() => open("New group")}>
                    Create a group <ArrowRight size={15} />
                  </button>
                </>
              ) : all.length ? (
                "No matching chats"
              ) : (
                <>
                  <MessagesSquare />
                  <b>No chats yet</b>
                  <button className="link" onClick={() => open("New chat")}>
                    Find a friend <ArrowRight size={15} />
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </aside>
      {room ? (
        <GroupWindow
          key={room.id}
          group={room}
          identity={identity}
          friends={chats}
          offline={offline}
          back={() => select("")}
        />
      ) : active ? (
        <ChatWindow
          key={active.id}
          friend={active}
          identity={identity}
          me={me}
          back={() => select("")}
          action={action}
          offline={offline}
          call={(video) => calls.start(active, video)}
        />
      ) : (
        <section className="welcome wallpaper">
          <div className="postcard" />
          <h2>Hike Messenger</h2>
          <p>
            {all.length
              ? "Choose a conversation or start a new one."
              : "Find a friend by username to start chatting."}
          </p>
          <button className="primary" onClick={() => open("New chat")}>
            <UserPlus size={18} />
            New chat
          </button>
        </section>
      )}
      {calls.sheet}
      {panel && (
        <Modal key={panel} title={panel} close={close}>
          {panel === "New group" && (
            <GroupPicker
              friends={chats}
              done={created}
              find={() => open("New chat")}
            />
          )}
          {panel === "New chat" && (
            <>
              <button
                className="new-group in-modal"
                onClick={() => open("New group")}
              >
                <UsersRound size={18} />
                New group
              </button>
              <Find people={chats} render={contact} />
            </>
          )}
          {panel === "Friend requests" && (
            <>
              <h3>Received</h3>
              {incoming.length ? (
                incoming.map(contact)
              ) : (
                <p>No pending requests.</p>
              )}
              <h3>Sent</h3>
              {requests.some((p) => p.outgoing) ? (
                requests.filter((p) => p.outgoing).map(contact)
              ) : (
                <p>No sent requests.</p>
              )}
            </>
          )}
          {panel === "My profile" && (
            <Profile
              identity={identity}
              me={me}
              close={close}
              blocked={() => open("Blocked people")}
            />
          )}
          {panel === "Blocked people" && (
            <>
              {!blocked.length && <p>You haven’t blocked anyone.</p>}
              {blocked.map((p) => (
                <div key={p.id} className="person">
                  <Avatar person={p} />
                  <b>{p.username}</b>
                  <button
                    className="link"
                    onClick={() => action(p.id, "unblock")}
                  >
                    Unblock
                  </button>
                </div>
              ))}
            </>
          )}
        </Modal>
      )}
    </main>
  );
}

function Find({
  people,
  render,
}: {
  people: Person[];
  render: (p: Person) => React.ReactNode;
}) {
  const [q, set] = useState("");
  const [term, update] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => update(q.trim()), 250);
    return () => clearTimeout(timer);
  }, [q]);
  const result = useQuery({
    queryKey: ["people", term],
    queryFn: () => api<Person[]>("/people?q=" + encodeURIComponent(term)),
    enabled: !!term,
  });
  return (
    <>
      <SearchBox label="Search by username" value={q} change={set} focus />
      {term !== q.trim() || result.isFetching ? (
        <p>Searching…</p>
      ) : term ? (
        result.isError ? (
          <p>Search unavailable. Please retry.</p>
        ) : result.data?.length ? (
          result.data.map(render)
        ) : (
          <p>No users found.</p>
        )
      ) : people.length ? (
        people.map(render)
      ) : (
        <p>Enter your friend’s username to send a request.</p>
      )}
    </>
  );
}

function Profile({
  me,
  identity,
  close,
  blocked,
}: {
  me: Me;
  identity: Identity;
  close: () => void;
  blocked: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [photo, setPhoto] = useState<File>();
  const cache = useQueryClient();
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const data = Object.fromEntries(new FormData(event.currentTarget));
      await api("/profile", {
        ...data,
        share_activity: data.activity === "on",
        share_reads: data.reads === "on",
        avatar: photo ? await encodeFile(photo, 2) : undefined,
      });
      await cache.invalidateQueries({ queryKey: ["session"] });
      close();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save}>
      <div className="person">
        <Avatar person={me} />
        <label className="link">
          <Camera size={18} />
          {photo?.name || "Change photo"}
          <input
            hidden
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={(e) => setPhoto(e.target.files?.[0])}
          />
        </label>
      </div>
      <p>{me.email}</p>
      <Privacy me={me} identity={identity} />
      <label>
        Username
        <input
          required
          name="name"
          minLength={2}
          maxLength={40}
          defaultValue={me.username}
        />
      </label>
      <label>
        Status
        <input name="status" maxLength={80} defaultValue={me.status || ""} />
      </label>
      <label>
        Bio
        <textarea name="bio" maxLength={300} defaultValue={me.bio || ""} />
      </label>
      <label>
        Phone (private)
        <input name="phone" maxLength={40} defaultValue={me.phone || ""} />
      </label>
      {error && <div className="error">{error}</div>}
      <button className="primary" disabled={busy}>
        Save changes
      </button>
      <button type="button" className="link" onClick={blocked}>
        Blocked people
      </button>
    </form>
  );
}
