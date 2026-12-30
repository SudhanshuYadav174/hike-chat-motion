import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  UserRound,
} from "lucide-react";
import { api } from "../lib/api";
import { Icon } from "./Shared";

export function AuthModal({
  google,
  ready,
}: {
  google: boolean;
  ready: () => void;
}) {
  const [signup, setSignup] = useState(false);
  const [visible, show] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(
    location.search.includes("auth=failed")
      ? "Google sign-in failed. Try your original sign-in method."
      : "",
  );
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError("");
    try {
      await api(
        signup ? "/auth/register" : "/auth/login",
        Object.fromEntries(new FormData(e.currentTarget)),
      );
      history.replaceState(null, "", "/");
      ready();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(false);
    }
  }
  return (
    <main className="signin">
      <aside className="scenery">
        <div className="brand">
          <img src="/hike.svg" alt="" />
          hike
        </div>
        <div className="slogan">
          Stay close,
          <br />
          wherever you go<span>.</span>
        </div>
      </aside>
      <section className="entry">
        <form onSubmit={submit}>
          <h1>{signup ? "Create your account" : "Welcome back"}</h1>
          <p>
            {signup
              ? "Choose a name your friends will recognise."
              : "Sign in to Hike to continue chatting."}
          </p>
          {signup && (
            <label>
              Username
              <div className="field">
                <UserRound />
                <input
                  name="username"
                  placeholder="Your name"
                  autoComplete="username"
                  required
                  minLength={2}
                  maxLength={40}
                />
              </div>
            </label>
          )}
          <label>
            Email address
            <div className="field">
              <Mail />
              <input
                type="email"
                name="email"
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
            </div>
          </label>
          <label>
            Password
            <div className="field">
              <LockKeyhole />
              <input
                name="password"
                type={visible ? "text" : "password"}
                placeholder={
                  signup ? "At least 8 characters" : "Enter your password"
                }
                autoComplete={signup ? "new-password" : "current-password"}
                required
                minLength={signup ? 8 : 1}
              />
              <Icon
                label={visible ? "Hide password" : "Show password"}
                onClick={() => show(!visible)}
              >
                {visible ? <EyeOff /> : <Eye />}
              </Icon>
            </div>
          </label>
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          <button disabled={pending} className="primary">
            {pending ? "Please wait…" : signup ? "Create account" : "Sign in"}
            <ArrowRight size={19} />
          </button>
          {google && (
            <a className="secondary" href="/api/auth/google">
              Continue with Google
            </a>
          )}
          <div className="switch">
            {signup ? "Already on Hike?" : "New to Hike?"}{" "}
            <button
              type="button"
              className="link"
              onClick={() => {
                setSignup(!signup);
                setError("");
              }}
            >
              {signup ? "Sign in" : "Create an account"}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
