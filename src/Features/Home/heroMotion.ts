import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

export function setupHeroMotion(section: HTMLElement, frame: HTMLElement, copy: HTMLElement, card: HTMLElement) {
  gsap.registerPlugin(ScrollTrigger);
  const media = gsap.matchMedia();
  const context = gsap.context(() => {
    media.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.from(frame.querySelector(".hero-film-entrance"), {
        scale: 0.96,
        autoAlpha: 0,
        duration: 1.05,
        ease: "power3.out",
        clearProps: "transform,opacity,visibility",
      });

      gsap.set(frame, { transformPerspective: 1200, transformOrigin: "center top" });
      gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: section,
          start: "top top",
          end: "bottom top",
          scrub: 0.8,
          invalidateOnRefresh: true,
        },
      })
        .fromTo(frame, { scale: 1, rotateX: 0, yPercent: 0, borderRadius: "0px" }, {
          scale: 0.92,
          rotateX: 4,
          yPercent: 5,
          borderRadius: "24px",
        }, 0)
        .fromTo(copy, { y: 0, opacity: 1 }, { y: -40, opacity: 0.35 }, 0);

      return trackHeroPointer(section, card);
    });
  }, section);

  return () => {
    media.revert();
    context.revert();
  };
}

function trackHeroPointer(section: HTMLElement, card: HTMLElement) {
  const media = card.querySelector(".hero-film-media");
  const shadow = card.querySelector(".hero-film-shadow");
  const follow = { duration: 0.45, ease: "power3.out" };
  const clampPointer = gsap.utils.clamp(-1, 1);
  const clampTravel = gsap.utils.clamp(-25, 25);

  gsap.set(card, { transformPerspective: 1100, transformStyle: "preserve-3d" });
  const xTo = gsap.quickTo(card, "x", follow);
  const yTo = gsap.quickTo(card, "y", follow);
  const tiltX = gsap.quickTo(card, "rotationX", follow);
  const tiltY = gsap.quickTo(card, "rotationY", follow);
  const mediaX = gsap.quickTo(media, "x", follow);
  const mediaY = gsap.quickTo(media, "y", follow);
  const shadowX = gsap.quickTo(shadow, "x", follow);
  const shadowY = gsap.quickTo(shadow, "y", follow);

  function tilt(x: number, y: number) {
    xTo(clampTravel(25 * x));
    yTo(clampTravel(25 * y));
    tiltX(-6 * y);
    tiltY(8 * x);
    mediaX(-6 * x);
    mediaY(-6 * y);
    shadowX(-9 * x);
    shadowY(-9 * y);
  }

  const move = (event: PointerEvent) => {
    if (event.pointerType === "touch") return;
    const { left, top, width, height } = section.getBoundingClientRect();
    // Measure the stationary section so the moving card can't feed back into the tilt.
    tilt(clampPointer(2 * (event.clientX - left) / width - 1), clampPointer(2 * (event.clientY - top) / height - 1));
  };
  const reset = (event: PointerEvent) => {
    if (event.pointerType === "touch") return;
    tilt(0, 0);
  };
  section.addEventListener("pointermove", move);
  section.addEventListener("pointerleave", reset);
  return () => {
    section.removeEventListener("pointermove", move);
    section.removeEventListener("pointerleave", reset);
  };
}
