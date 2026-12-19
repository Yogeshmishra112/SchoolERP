"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  Menu,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { useAuth } from "@/lib/auth/auth-context";
import { IS_DEMO, SHOW_SUPER_ADMIN_DEMO } from '@/lib/demo'
import { RIBHAVA_LOGIN } from "@/lib/ribhava-login";

function AboutLinks({ className }: { className?: string }) {
  return (
    <div className={className}>
      {RIBHAVA_LOGIN.aboutLinks.map((item) => {
        const isExplore = item.label === "Explore more";
        return (
          <a
            key={item.label}
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            className={
              isExplore
                ? "inline-flex items-center gap-1.5 text-sm font-semibold underline underline-offset-4"
                : "text-sm font-semibold underline-offset-2 hover:underline"
            }
          >
            {item.label}
            {isExplore ? <ArrowRight className="size-3.5" aria-hidden /> : null}
          </a>
        );
      })}
    </div>
  );
}

/**
 * Seeded by `npm run seed` in school-api (fake people, demo only). Shown while testing; a server for a real school is
 * built with NEXT_PUBLIC_DEMO_LOGINS=false, which hides them (see src/lib/demo.ts).
 */
const SHOW_DEMO_LOGINS = IS_DEMO;
const DEMO_LOGINS = [
  {
    label: "Super admin",
    login: "superadmin@schoolerp.test",
    password: "SuperAdmin@123",
  },
  {
    label: "School admin (2 schools)",
    login: "admin@greenfield.test",
    password: "Admin@123",
  },
  {
    label: "Principal",
    login: "principal@sunrise.test",
    password: "Principal@123",
  },
  {
    label: "Accountant",
    login: "accounts@greenfield.test",
    password: "Accounts@123",
  },
  {
    label: "Teacher",
    login: "teacher@greenfield.test",
    password: "Teacher@123",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [loginValue, setLoginValue] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [keep, setKeep] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await login(loginValue, password);
    setBusy(false);
    if (!res.ok) {
      setError(res.error ?? "Could not sign in");
      return;
    }
    router.push(res.home ?? "/schools");
  }

  const product = RIBHAVA_LOGIN.product;

  const signInCard = (
    <div className="login-ribhava-panel w-full rounded-2xl p-5 sm:p-8">
      <div className="mb-5 sm:mb-6">
        <div className="mb-4 flex items-center gap-3 sm:mb-5">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--login-navy)] text-[color:var(--login-paper)] ring-1 ring-[color:var(--login-line)] sm:size-11">
            <GraduationCap className="size-5 sm:size-6" aria-hidden />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[color:var(--login-copper)]">
              {product.code}
            </p>
            <p className="mt-0.5 truncate text-sm font-bold tracking-tight text-[color:var(--login-navy)]">
              {product.name}
            </p>
          </div>
        </div>
        <h2 className="text-xl font-bold text-[color:var(--login-navy)] sm:text-[1.4rem]">
          Sign in
        </h2>
        <p className="mt-1 text-sm font-medium tracking-normal text-[color:var(--login-ink)]/60">
          Use your email or mobile number
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="login" className="text-[color:var(--login-ink)]">
            Email or mobile
          </Label>
          <Input
            id="login"
            autoComplete="username"
            value={loginValue}
            onChange={(e) => setLoginValue(e.target.value)}
            placeholder="admin@school.test or 90000 00000"
            className="login-ribhava-field h-11 rounded-xl"
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password" className="text-[color:var(--login-ink)]">
              Password
            </Label>
            <button
              type="button"
              className="text-xs font-semibold text-[color:var(--login-copper)] hover:underline"
              onClick={() =>
                toast.info(
                  "Ask your school admin to reset it from Access Control › Permission.",
                )
              }
            >
              Forgot password?
            </button>
          </div>
          <div className="relative">
            <Input
              id="password"
              type={show ? "text" : "password"}
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="login-ribhava-field h-11 rounded-xl pr-11"
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              className="absolute inset-y-0 right-0 flex items-center px-3 text-[color:var(--login-ink)]/45 hover:text-[color:var(--login-navy)]"
              aria-label={show ? "Hide password" : "Show password"}
              tabIndex={-1}
            >
              {show ? (
                <EyeOff className="size-4" />
              ) : (
                <Eye className="size-4" />
              )}
            </button>
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm text-[color:var(--login-ink)]/80">
          <Checkbox
            checked={keep}
            onCheckedChange={(v) => setKeep(Boolean(v))}
          />
          Keep me signed in on this device
        </label>

        {error ? (
          <p className="text-sm font-medium text-[#b42318]">{error}</p>
        ) : null}

        <Button
          type="submit"
          className="login-ribhava-submit mt-1 h-11 w-full rounded-xl text-[0.95rem] font-bold tracking-tight"
          disabled={busy}
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : "Sign in"}
        </Button>
      </form>

      {SHOW_DEMO_LOGINS ? (
        <div className="mt-4 rounded-xl bg-[color:var(--login-ivory)] p-3 text-xs text-[color:var(--login-ink)]/70">
          <p className="mb-2 font-semibold">Demo logins (tap to fill)</p>
          <div className="grid min-w-0 gap-1">
            {DEMO_LOGINS.filter((d) => SHOW_SUPER_ADMIN_DEMO || d.label !== "Super admin").map((d) => (
              <button
                key={d.login}
                type="button"
                className="flex w-full min-w-0 items-center justify-between gap-2 rounded-lg px-2 py-1 text-left hover:bg-black/5"
                onClick={() => {
                  setLoginValue(d.login);
                  setPassword(d.password);
                  setError(null);
                }}
              >
                <span className="min-w-0 truncate">
                  <b>{d.label}</b> · {d.login}
                </span>
                <span className="shrink-0 font-mono text-[11px] opacity-70">
                  {d.password}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {SHOW_DEMO_LOGINS ? (
        <p className="mt-4 text-center text-xs text-[color:var(--login-ink)]/55">
          New to School AI?{" "}
          <button
            type="button"
            className="font-semibold text-[color:var(--login-copper)] hover:underline"
            onClick={() => toast.info("Sign-up is not part of the demo.")}
          >
            Create an account
          </button>
        </p>
      ) : null}
    </div>
  );

  return (
    <div className="login-ribhava flex min-h-svh flex-col">
      {/* Capsule: mobile hamburger + Ribhava logo + Talk */}
      <header className="shrink-0 px-3 pt-3 sm:px-6 sm:pt-5 lg:hidden">
        <div className="login-ribhava-logo-capsule mx-auto flex w-full max-w-[70rem] items-center justify-between gap-2 px-2 py-1.5 sm:gap-4 sm:px-3 sm:py-2">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              className="login-ribhava-menu-btn inline-flex size-10 shrink-0 items-center justify-center rounded-full lg:hidden sm:size-11"
              aria-expanded={menuOpen}
              aria-controls="login-site-menu"
              onClick={() => setMenuOpen(true)}
            >
              <span className="sr-only">Open menu</span>
              <Menu className="size-5" aria-hidden />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/ribhava-logo.png"
              alt="Ribhava Software Technologies Pvt. Ltd."
              width={775}
              height={136}
              className="h-7 w-auto max-w-[7.5rem] object-contain sm:h-8 sm:max-w-[10rem] lg:h-9 lg:max-w-[12rem]"
              decoding="async"
            />
          </div>
          <a
            href={RIBHAVA_LOGIN.talkHref}
            target="_blank"
            rel="noopener noreferrer"
            className="login-ribhava-talk shrink-0 rounded-full px-4 py-2.5 text-sm font-semibold sm:px-5"
          >
            <span className="lg:hidden">Talk</span>
            <span className="hidden lg:inline">Talk to us</span>
          </a>
        </div>
      </header>

      {menuOpen ? (
        <div
          id="login-site-menu"
          role="dialog"
          aria-modal="true"
          aria-label="About menu"
          className="fixed inset-0 z-50 flex flex-col bg-[color:var(--login-ivory)] px-5 py-5 lg:hidden"
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[color:var(--login-copper)]">
              Menu
            </p>
            <button
              type="button"
              className="login-ribhava-menu-btn inline-flex size-10 items-center justify-center rounded-full"
              onClick={() => setMenuOpen(false)}
            >
              <span className="sr-only">Close menu</span>
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <nav className="mt-10 flex flex-col gap-1" aria-label="About">
            {RIBHAVA_LOGIN.aboutLinks.map((item) => (
              <a
                key={item.label}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-2xl px-3 py-3.5 text-lg font-bold tracking-tight text-[color:var(--login-navy)] transition hover:bg-white/70"
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
                {item.label === "Explore more" ? (
                  <ArrowRight className="size-4" aria-hidden />
                ) : null}
              </a>
            ))}
          </nav>
        </div>
      ) : null}

      {/* —— Mobile —— */}
      <div className="flex flex-1 flex-col px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 sm:px-4 lg:hidden">
        <div className="shrink-0 text-center">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[color:var(--login-copper)]">
            About
          </p>
          <h1 className="mx-auto mt-1.5 max-w-sm text-balance text-[1.05rem] font-bold leading-snug text-[color:var(--login-navy)]/75">
            {RIBHAVA_LOGIN.line}
          </h1>
          <p className="mx-auto mt-1.5 max-w-sm text-[12px] font-medium leading-5 text-[color:var(--login-ink)]/50">
            {RIBHAVA_LOGIN.tagline}
          </p>
        </div>
        <div className="mt-4 w-full shrink-0">{signInCard}</div>
        <p className="mt-auto pt-6 text-center text-[11px] font-medium text-[color:var(--login-ink)]/45">
          © {RIBHAVA_LOGIN.copyrightYear} {RIBHAVA_LOGIN.legalName}
        </p>
      </div>

      {/* —— Desktop —— */}
      <div className="hidden flex-1 flex-col px-8 pb-10 pt-8 lg:flex">
        <div className="flex flex-1 items-center justify-center">
          <div className="login-ribhava-shell grid w-full max-w-[70rem] items-center lg:grid-cols-[1fr_auto_minmax(20rem,24rem)]">
            <aside className="max-w-xl pr-12">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/ribhava-logo.png"
                alt="Ribhava Software Technologies Pvt. Ltd."
                width={775}
                height={136}
                className="mb-10 h-auto w-full max-w-[26rem] object-contain"
                decoding="async"
              />
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[color:var(--login-copper)]">
                About
              </p>
              <h1 className="mt-3 text-balance text-[clamp(1.75rem,3.1vw,2.4rem)] font-bold leading-[1.2] text-[color:var(--login-navy)]/80">
                {RIBHAVA_LOGIN.line}
              </h1>
              <p className="mt-4 text-base font-medium leading-7 tracking-normal text-[color:var(--login-ink)]/55">
                {RIBHAVA_LOGIN.tagline}
              </p>
              <div className="mt-6 flex items-center gap-6">
                <a
                  href={RIBHAVA_LOGIN.talkHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="login-ribhava-talk shrink-0 rounded-full px-5 py-2.5 text-sm font-semibold"
                >
                  Talk to us
                </a>
                <AboutLinks className="flex items-center gap-6" />
              </div>
            </aside>

            <div className="login-ribhava-divider" aria-hidden />

            <section className="pl-12">{signInCard}</section>
          </div>
        </div>
        <p className="shrink-0 pt-6 text-center text-[11px] font-medium text-[color:var(--login-ink)]/45">
          © {RIBHAVA_LOGIN.copyrightYear} {RIBHAVA_LOGIN.legalName}
        </p>
      </div>
    </div>
  );
}
