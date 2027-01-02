import { useState, useEffect, type FormEvent } from "react";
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
  const [email, setEmail] = useState("");
  const [wait, count] = useState(0);
  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => count(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(
    location.search.includes("auth=failed")
      ? "Google sign-in failed. Try your original sign-in method."
      : "",
  );
  async function resend() {
    setError("");
    setPending(true);
    try {
      await api("/auth/resend", {});
      count(60);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(false);
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError("");
    try {
      const result = await api<{ verify?: boolean; email: string }>(
        email ? "/auth/verify" : signup ? "/auth/register" : "/auth/login",
        Object.fromEntries(new FormData(e.currentTarget)),
      );
      if (result.verify) {
        setEmail(result.email);
        count(60);
        return;
      }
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
        <form key={email || "credentials"} onSubmit={submit}>
          {email ? (
            <>
              <h1>Check your email</h1>
              <p className="code-copy">
                Enter the 6-digit code sent to <b>{email}</b>. It expires in 5
                minutes.
              </p>
              <label>
                Verification code
                <input
                  className="otp"
                  autoFocus
                  name="code"
                  required
                  autoComplete="one-time-code"
                  placeholder="000000"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  onInput={(e) =>
                    (e.currentTarget.value = e.currentTarget.value.replace(
                      /[^0-9]/g,
                      "",
                    ))
                  }
                />
              </label>
              <button
                type="button"
                className="link"
                disabled={pending || wait > 0}
                onClick={resend}
              >
                {wait ? "Resend in " + wait + "s" : "Resend code"}
              </button>
            </>
          ) : (
            <>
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
            </>
          )}
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          <button disabled={pending} className="primary">
            {pending
              ? "Please wait…"
              : email
                ? "Verify code"
                : signup
                  ? "Create account"
                  : "Sign in"}
            <ArrowRight size={19} />
          </button>
          {!email && google && (
            <a className="secondary" href="/api/auth/google">
              Continue with Google
            </a>
          )}
          <div className="switch">
            {email ? "" : signup ? "Already on Hike?" : "New to Hike?"}{" "}
            <button
              type="button"
              className="link"
              onClick={() => {
                if (email) setEmail("");
                else setSignup(!signup);
                setError("");
              }}
            >
              {email
                ? "Back to " + (signup ? "sign up" : "sign in")
                : signup
                  ? "Sign in"
                  : "Create an account"}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
