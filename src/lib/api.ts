export type Person = {
  id: string;
  username: string;
  avatar_version?: string;
  bio?: string;
  status?: string;
};
export type Me = Person & {
  email: string;
  phone?: string;
  share_activity: boolean;
  share_reads: boolean;
};
export type Session = { user: Me | null; google: boolean };
export type Preview = {
  body: string;
  sent: string;
  sealed?: string;
  reply?: string;
  removed?: string;
  sender: string;
  filename?: string;
};
export type Chat = Person &
  Preview & {
    public_key?: string;
    last_seen?: string;
    message_id?: string;
    share_activity: boolean;
    unread: number;
    online: boolean;
  };
export type Message = Preview & {
  id: string;
  seq: string;
  mime?: string;
  sticker?: string;
  reactions?: Record<string, string>;
  seen: boolean;
  locked?: boolean;
  custom?: boolean;
  quote_sealed?: string;
  quote_reply?: string;
  quote?: string;
  quote_sender?: string;
  quote_removed?: string;
};
export type GroupMember = Person & { public_key: string };
export type Group = {
  id: string;
  name: string;
  owner: string;
  members: GroupMember[];
  created_at: string;
  since_seq: string;
  unread: number;
  message_id?: string;
  sent?: string;
  sender?: string;
  sender_name?: string;
  public_key?: string;
  sealed?: string;
  body?: string;
};
export type GroupMessage = {
  id: string;
  seq: string;
  sent: string;
  sender: string;
  sender_name: string;
  public_key: string;
  sealed: string;
  body?: string;
  sticker?: string;
};
export type Inbox = {
  groups: Group[];
  chats: Chat[];
  requests: (Person & { outgoing: boolean })[];
  blocked: Person[];
};

export async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(
    "/api" + path,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Hike": "1" },
          body: JSON.stringify(body),
        },
  );
  if (res.status === 401 && !path.startsWith("/auth/"))
    window.dispatchEvent(new Event("session-ended"));
  if (!res.headers.get("content-type")?.includes("application/json"))
    throw Error("Unable to reach Hike. Please try again.");
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Please try again.");
  return data;
}
export function encodeFile(file: File, limit: number) {
  return new Promise<string>((resolve, reject) => {
    if (!file.size || file.size > limit * 1024 * 1024)
      return reject(Error("Choose a non-empty file up to " + limit + " MB."));
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(Error("Could not read the file."));
    reader.readAsDataURL(file);
  });
}
export function preview(message: Preview) {
  return message.removed ? "Message deleted" : message.filename || message.body;
}
export function time(sent: string) {
  return new Date(sent).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}
export function day(sent: string) {
  const d = new Date(sent),
    today = new Date();
  if (d.toDateString() === today.toDateString()) return "Today";
  today.setDate(today.getDate() - 1);
  return d.toDateString() === today.toDateString()
    ? "Yesterday"
    : d.toLocaleDateString([], {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
}
