import { useRef, useEffect } from "react";
import { APP_NAME } from "../AppLogo";
import { AuthHeroPattern } from "./AuthHeroPattern";

const heroPanelClassName = [
  "group relative flex min-h-[min(320px,42vh)] shrink-0 flex-col overflow-hidden",
  "bg-[#E8E8ED] dark:bg-black",
  "md:w-[44%] md:max-w-xl md:border-r md:border-black/10 dark:md:border-white/10",
  "lg:w-[42%] lg:max-w-none",
].join(" ");

const heroImageClassName = [
  "h-auto max-h-[min(50vh,440px)] w-[min(95%,23rem)]",
  "animate-auth-float-y",
  "object-contain object-center select-none motion-reduce:animate-none",
  "sm:w-[min(92%,26rem)] md:max-h-[min(60vh,520px)] md:w-[min(92%,28rem)]",
].join(" ");

export function AuthHeroPanel() {
  const panelRef = useRef(null);
  const flapTimeoutRef = useRef(null);
  const rafIdRef = useRef(null);
  const lastXRef = useRef(undefined);
  const lastFlipRef = useRef(-1);

  useEffect(() => {
    return () => {
      if (flapTimeoutRef.current) clearTimeout(flapTimeoutRef.current);
      if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
    };
  }, []);

  const handleMouseMove = (e) => {
    const clientX = e.clientX;
    const clientY = e.clientY;

    if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
    rafIdRef.current = requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const rect = panel.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;

      let flip = lastFlipRef.current;
      if (lastXRef.current !== undefined) {
        if (x < lastXRef.current - 1) {
          flip = -1;
        } else if (x > lastXRef.current + 1) {
          flip = 1;
        }
      }
      lastXRef.current = x;
      lastFlipRef.current = flip;

      panel.style.setProperty("--mouse-x", `${x}px`);
      panel.style.setProperty("--mouse-y", `${y}px`);
      panel.style.setProperty("--butterfly-flip", `${flip}`);
      panel.style.setProperty("--flap-duration", "0.08s");

      if (flapTimeoutRef.current) {
        clearTimeout(flapTimeoutRef.current);
      }
      flapTimeoutRef.current = setTimeout(() => {
        if (panelRef.current) {
          panelRef.current.style.setProperty("--flap-duration", "0.4s");
        }
      }, 400);
    });
  };

  const handleMouseLeave = () => {
    if (flapTimeoutRef.current) {
      clearTimeout(flapTimeoutRef.current);
    }
    if (rafIdRef.current) {
      cancelAnimationFrame(rafIdRef.current);
    }
    if (!panelRef.current) return;
    panelRef.current.style.setProperty("--mouse-x", "88%");
    panelRef.current.style.setProperty("--mouse-y", "85%");
    panelRef.current.style.setProperty("--butterfly-flip", "-1");
    panelRef.current.style.setProperty("--flap-duration", "0.4s");
    lastFlipRef.current = -1;
    lastXRef.current = undefined;
  };

  return (
    <section
      ref={panelRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={heroPanelClassName}
      style={{
        "--mouse-x": "88%",
        "--mouse-y": "85%",
        "--butterfly-flip": "-1",
        "--flap-duration": "0.4s",
      }}
    >
      <AuthHeroPattern />

      <div className="relative z-1 flex flex-1 flex-col px-6 pb-6 pt-8 md:px-8 md:pb-8 md:pt-10">
        <div className="text-center md:text-left">
          <p className="mb-2.5 font-mono text-[10px] font-semibold uppercase tracking-[0.28em] text-zinc-500 dark:text-[#636366]">
            Secure gateway
          </p>
          <h2 className="text-balance font-mono text-[1.15rem] font-semibold uppercase leading-snug tracking-[0.06em] text-zinc-900 dark:text-white sm:text-[1.25rem]">
            Open {APP_NAME}
          </h2>
          <p className="mx-auto mt-2.5 max-w-[22rem] text-pretty font-mono text-[11px] font-medium leading-relaxed tracking-wide text-zinc-600 dark:text-[#98989D] md:mx-0 md:max-w-none">
            Chats, photos, and reactions stay in sync—sign in on the right to continue.
          </p>
        </div>

        <div className="flex flex-1 items-center justify-center py-6 md:py-4">
          <img
            src="/auth.png"
            alt=""
            width={640}
            height={640}
            className={heroImageClassName}
            draggable={false}
            decoding="async"
          />
        </div>

        <p className="text-center font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-zinc-500 dark:text-[#636366] md:text-left">
          End-to-end session · Encrypted in transit
        </p>
      </div>
    </section>
  );
}
