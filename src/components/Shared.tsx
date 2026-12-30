import { useEffect, useRef, type ReactNode } from "react";
import { Search, X } from "lucide-react";
import type { Person } from "../lib/api";

export function Avatar({
  person,
  online,
}: {
  person: Person;
  online?: boolean;
}) {
  const initials = person.username
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => x[0])
    .join("")
    .toUpperCase();
  return (
    <span className={"avatar tint" + (person.username.charCodeAt(0) % 5)}>
      {person.avatar_version ? (
        <img
          alt=""
          src={"/api/avatars/" + person.id + "?v=" + person.avatar_version}
        />
      ) : (
        initials
      )}
      {online && <i />}
    </span>
  );
}
export function Icon({
  label,
  children,
  onClick,
  active = false,
}: {
  label: string;
  children: ReactNode;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      className={"icon " + (active ? "active" : "")}
      title={label}
      aria-label={label}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
export function SearchBox({
  value,
  change,
  label,
  focus = false,
}: {
  value: string;
  change: (s: string) => void;
  label: string;
  focus?: boolean;
}) {
  return (
    <div className="search">
      <Search size={18} />
      <input
        autoFocus={focus}
        maxLength={40}
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
      {value && (
        <Icon label="Clear" onClick={() => change("")}>
          <X />
        </Icon>
      )}
    </div>
  );
}
export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section className="modal">
        <header>
          <h2>{title}</h2>
          <Icon label="Close" onClick={close}>
            <X />
          </Icon>
        </header>
        {children}
      </section>
    </dialog>
  );
}
