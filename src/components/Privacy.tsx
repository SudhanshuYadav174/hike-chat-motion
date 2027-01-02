import { useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, ShieldCheck, Copy, LockKeyhole } from "lucide-react";
import { toast } from "sonner";
import { api, type Me } from "../lib/api";
import { unlock, recovery } from "../lib/keyring";
import type { Identity } from "../lib/secure";

export function Unlock({
  me,
  children,
}: {
  me: Me;
  children: (identity: Identity) => ReactNode;
}) {
  const cache = useQueryClient();
  const queryKey = ["identity", me.id];
  const result = useQuery({
    queryKey,
    queryFn: () => unlock(me.id),
    staleTime: Infinity,
    retry: false,
  });
  const [error, setError] = useState("");
  const [pending, wait] = useState(false);
  if (result.data) return <>{children(result.data)}</>;
  if (result.isLoading)
    return (
      <div className="loading">
        <LockKeyhole />
        Setting up private chats…
      </div>
    );
  return (
    <div className="loading">
      <section className="unlock">
        <KeyRound />
        <h2>Unlock your chats</h2>
        {result.isError ? (
          <>
            <p>
              Unable to open your keys. Allow site storage and retry in a
              browser with Web Crypto.
            </p>
            <button className="primary" onClick={() => result.refetch()}>
              Retry
            </button>
          </>
        ) : (
          <>
            <p>
              Enter the recovery code for {me.email}. On a device where Hike is
              unlocked, open <b>My profile → Show recovery code</b>.
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const code = String(
                  new FormData(e.currentTarget).get("recovery"),
                );
                wait(true);
                try {
                  const identity = await unlock(me.id, code);
                  if (!identity) throw Error();
                  cache.setQueryData(queryKey, identity);
                } catch {
                  setError(
                    "Could not unlock these chats. Check your recovery code.",
                  );
                } finally {
                  wait(false);
                }
              }}
            >
              <input
                type="password"
                name="recovery"
                autoComplete="off"
                placeholder="Recovery code"
                aria-label="Recovery code"
                required
              />
              {error && (
                <p role="alert" className="error">
                  {error}
                </p>
              )}
              <button disabled={pending} className="primary">
                Unlock chats
              </button>
            </form>
            <p>
              Without this code or a previously linked browser, your encryption
              key cannot be recovered.
            </p>
          </>
        )}
        <button
          className="link"
          onClick={async () => {
            await api("/logout", {});
            location.replace("/");
          }}
        >
          Sign out
        </button>
      </section>
    </div>
  );
}

export function Privacy({ me, identity }: { me: Me; identity: Identity }) {
  const [code, set] = useState("");
  return (
    <fieldset className="privacy">
      <legend>
        <ShieldCheck size={18} /> Privacy
      </legend>
      <label>
        <input
          type="checkbox"
          name="activity"
          defaultChecked={me.share_activity}
        />
        Show friends when I’m online, typing or last seen
      </label>
      <label>
        <input type="checkbox" name="reads" defaultChecked={me.share_reads} />
        Send read receipts for new messages
      </label>
      <button
        type="button"
        className="link"
        onClick={async () => {
          if (code) {
            set("");
            return;
          }
          const value = await recovery(identity);
          if (value) set(value);
          else toast.error("Recovery code is unavailable on this browser.");
        }}
      >
        <KeyRound size={16} />
        {code ? "Hide" : "Show"} recovery code
      </button>
      {code && (
        <>
          <p>
            Keep this code private. Store it somewhere safe before clearing
            browser data or changing devices.
          </p>
          <code>{code}</code>
          <button
            className="link"
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(code);
                toast.success("Code copied. Store it privately.");
              } catch {
                toast.error("Select and copy the code manually.");
              }
            }}
          >
            <Copy size={16} />
            Copy recovery code
          </button>
        </>
      )}
    </fieldset>
  );
}
