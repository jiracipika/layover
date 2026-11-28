"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

const ROUTES = ["YYZ ICN", "ICN KIX", "GMP HND", "HND YYZ", "LHR DXB", "CDG BOG"];
const CHARSET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const HOLD_MS = 2800;
const TICK_MS = 48;
const LAND_DELAY_MS = [260, 360, 460, 0, 640, 740, 840];

const layer = (vars: Record<string, string>) => vars as CSSProperties;

function SplitFlap() {
  const [target, setTarget] = useState(0);
  const [chars, setChars] = useState<string[]>(() => ROUTES[0].split("").map(() => " "));
  const [tick, setTick] = useState(0);
  const reduced = useRef(false);

  useEffect(() => {
    reduced.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);

  // Spin each tile through random characters, then land left to right.
  useEffect(() => {
    const goal = ROUTES[target].split("");
    if (reduced.current) {
      setChars(goal);
      return;
    }
    const started = performance.now();
    const id = window.setInterval(() => {
      const elapsed = performance.now() - started;
      const next = goal.map((c, i) => {
        if (c === " ") return " ";
        if (elapsed >= LAND_DELAY_MS[i]) return c;
        return CHARSET[Math.floor(Math.random() * CHARSET.length)];
      });
      setChars(next);
      setTick((t) => t + 1);
      if (elapsed >= LAND_DELAY_MS[LAND_DELAY_MS.length - 1]) window.clearInterval(id);
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [target]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setTarget((t) => (t + 1) % ROUTES.length), HOLD_MS);
    return () => window.clearInterval(id);
  }, []);

  const label = `Departures board cycling routes such as ${ROUTES[target].replace(" ", " to ")}`;

  return (
    <div className="flex items-center gap-1.5 sm:gap-2" role="img" aria-label={label}>
      {chars.map((c, i) =>
        c === " " ? (
          <span
            key={i}
            aria-hidden
            className="w-3 self-center text-center text-3xl font-bold leading-none text-[#9db9e6] sm:w-5 sm:text-5xl"
          >
            ›
          </span>
        ) : (
          <span key={i} className="flap" aria-hidden>
            <span key={tick} className="flap-char">
              {c}
            </span>
          </span>
        ),
      )}
    </div>
  );
}

export function Hero() {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = ref.current;
    if (!el) return;

    const onMove = (e: MouseEvent) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", String(((e.clientX - r.left) / r.width - 0.5) * 2));
      el.style.setProperty("--my", String(((e.clientY - r.top) / r.height - 0.5) * 2));
    };
    const onLeave = () => {
      el.style.setProperty("--mx", "0");
      el.style.setProperty("--my", "0");
    };
    const onScroll = () => {
      el.style.setProperty("--sy", String(Math.min(window.scrollY, 900)));
    };

    el.addEventListener("mousemove", onMove);
    el.addEventListener("mouseleave", onLeave);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("mousemove", onMove);
      el.removeEventListener("mouseleave", onLeave);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  return (
    <section ref={ref} className="relative overflow-hidden bg-night">
      {/* Sky: three depth layers of opaque, skewed bands. Far layers are blurred,
          the whole sky drifts through the hue circle. */}
      <div className="hero-drift absolute inset-0" aria-hidden>
        <div className="hero-layer absolute inset-0" style={layer({ "--px": "44px", "--py": "30px", "--depth": "0.04", "--skew": "-18deg" })}>
          <div className="hero-band dur-a absolute left-[-10%] right-[-10%] top-[8%] h-16 bg-[#1d4f8c] blur-[9px]" />
          <div className="hero-band dur-b absolute left-[-10%] right-[-10%] top-[38%] h-24 bg-[#8c2a1e] blur-[9px]" />
          <div className="hero-band dur-c absolute left-[-10%] right-[-10%] top-[78%] h-20 bg-[#14524c] blur-[9px]" />
        </div>
        <div className="hero-layer absolute inset-0" style={layer({ "--px": "26px", "--py": "18px", "--depth": "0.09", "--skew": "-14deg" })}>
          <div className="hero-band dur-b absolute left-[-10%] right-[-10%] top-[22%] h-10 bg-[#2f5fa3] blur-[4px]" />
          <div className="hero-band dur-c absolute left-[-10%] right-[-10%] top-[58%] h-14 bg-[#d99a2b] blur-[4px]" />
          <div className="hero-band dur-a absolute left-[-10%] right-[-10%] top-[90%] h-12 bg-[#6d28d9] blur-[4px]" />
        </div>
        <div className="hero-layer absolute inset-0" style={layer({ "--px": "12px", "--py": "8px", "--depth": "0.16", "--skew": "-10deg" })}>
          <div className="hero-band dur-a absolute left-[-10%] right-[-10%] top-[48%] h-6 bg-[#bf3b2b]" />
          <div className="hero-band dur-c absolute left-[-10%] right-[-10%] top-[70%] h-3 bg-[#f3e3c3]" />
        </div>
      </div>

      {/* Content moves opposite the sky, so the mouse and scroll give it depth. */}
      <div
        className="hero-layer relative mx-auto w-full max-w-6xl px-6 pb-28 pt-14 sm:pt-20"
        style={layer({ "--px": "-14px", "--py": "-8px", "--depth": "-0.015", "--skew": "0deg" })}
      >
        {/* Solid sign board so the copy never sits on a moving band. */}
        <div className="max-w-xl border border-[#24344f] bg-night p-6 sm:p-8">
        <p className="text-sm font-semibold text-[#9db9e6]">Departures</p>
        <h1 className="mt-1 font-display text-8xl font-bold leading-none tracking-tight text-paper sm:text-9xl">
          Layover
        </h1>
        <div className="mt-6">
          <SplitFlap />
        </div>
        <p className="mt-6 max-w-xl text-lg leading-relaxed text-paper">
          Booked Toronto to Seoul on one site and Seoul to Osaka on another? Keep every ticket as its
          own leg, get the timezone math between them, and see the connections that would ruin your
          day before you buy.
        </p>
        <ul className="mt-6 flex flex-wrap gap-2 text-paper">
          {["Screenshot ingest", "Layover math across time zones", "Flight-number lookup"].map((f) => (
            <li key={f} className="rounded-sm border-2 border-paper px-2 py-0.5 font-display text-base font-bold tracking-wider">
              {f}
            </li>
          ))}
        </ul>
        </div>
      </div>
    </section>
  );
}
