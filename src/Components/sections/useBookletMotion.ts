import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type Lenis from "lenis";

const singlePageQuery = "(width < 64rem)";
const mobilePinQuery = "(min-width: 22rem) and (min-height: 42rem)";
const stepDuration = 1;
const readingDwell = stepDuration * 0.65;
const turnDuration = stepDuration - readingDwell;
const turnEase = "power2.inOut";
const mobileTurn = 110;
const depthStep = 2;
const pageLabel = (page: number) => (page === 0 ? "cover" : `chapter-${page}`);

// Invert the second half of power2.inOut so the fade and chapter handoff follow the leaf angle.
const mobileAngleTime = (angle: number) => turnDuration * (1 - Math.cbrt((1 - angle / mobileTurn) / 4));

function addFoldShadow(timeline: gsap.core.Timeline, sheet: HTMLElement, start: number, edge: number) {
  const shadows = sheet.querySelectorAll(".booklet-turn-shadow");
  timeline
    .to(shadows, { opacity: 1, duration: edge, ease: "power2.in" }, start)
    .to(shadows, { opacity: 0, duration: turnDuration - edge, ease: "power2.out" }, start + edge);
}

function addSinglePageFlip(timeline: gsap.core.Timeline, from: HTMLElement, to: HTMLElement, sign: number, start: number) {
  const edge = mobileAngleTime(90);
  const fade = mobileAngleTime(75);
  const inkClearance = mobileAngleTime(84);
  const outgoingPaper = from.querySelectorAll(".booklet-paper");
  const outgoingInk = from.querySelector(".booklet-ink");
  const incomingPaper = to.querySelector(".booklet-front .booklet-paper");
  const incomingInk = to.querySelector(".booklet-ink");
  const underprint = to.querySelector(".booklet-underprint");

  // Leave the incoming sheet flat beneath the turn. Fade the paper separately
  // so opacity never flattens the sheet or its 3D faces into a shared plane.
  timeline
    .set(to, { visibility: "visible" }, start)
    .set(incomingInk, { opacity: 0 }, start)
    .set(underprint, { opacity: 1 }, start)
    .fromTo(to, { scale: 0.96, y: 6 }, { scale: 1, y: 0, duration: edge, ease: "power2.out", immediateRender: false }, start)
    .to(to, { z: 0, duration: edge, ease: "power2.out" }, start)
    .fromTo(incomingPaper, { opacity: 0.88 }, { opacity: 1, duration: edge, ease: "power2.out", immediateRender: false }, start)
    // Reveal the full text block once the perspective puts the turning leaf inside the gutter.
    .to(incomingInk, { opacity: 1, duration: edge - inkClearance, ease: "power2.out" }, start + inkClearance)
    .to(underprint, { opacity: 0, duration: edge - inkClearance, ease: "power2.out" }, start + inkClearance)
    .to(from, { rotationY: sign * mobileTurn, duration: turnDuration, ease: turnEase }, start)
    .to(outgoingPaper, { opacity: 0, duration: turnDuration - fade, ease: "none" }, start + fade)
    .set(from, { visibility: "hidden" }, start + turnDuration);
  if (outgoingInk) {
    timeline.to(outgoingInk, { opacity: 0, duration: turnDuration * 0.2, ease: "power2.inOut" }, start + turnDuration * 0.36);
  }
  addFoldShadow(timeline, from, start, fade);
}

function addSpreadFlip(timeline: gsap.core.Timeline, book: HTMLElement, sheet: HTMLElement, index: number, count: number, sign: number, start: number) {
  const edge = turnDuration / 2;
  const raisedDepth = (2 * count + 1) * depthStep;
  const landingDepth = (count + index + 1) * depthStep;
  // Cross the spine above both stacks, then land above the previously turned leaf.
  timeline
    .to(sheet, { rotationY: sign * 180, duration: turnDuration, ease: turnEase }, start)
    .to(sheet, { z: raisedDepth, duration: edge, ease: "power2.out" }, start)
    .set(sheet, { zIndex: index + 1 }, start + edge)
    .to(sheet, { z: landingDepth, duration: edge, ease: "power2.inOut" }, start + edge);
  addFoldShadow(timeline, sheet, start, edge);
  if (index === 0) {
    timeline.to(book, { xPercent: 0, duration: turnDuration, ease: turnEase }, start);
  }
}

function createBookletTimeline(bookTilt: HTMLElement, book: HTMLElement, ground: HTMLElement, sheets: HTMLElement[], sign: number, single: boolean, animate: boolean) {
  const timeline = gsap.timeline({ paused: true });
  const closedPose = {
    rotateZ: -sign * (single ? 6 : 8),
    rotateY: sign * (single ? 12 : 18),
    rotateX: single ? 7 : 10,
    scale: 0.93,
    transformPerspective: single ? 1200 : 1400,
  };
  gsap.set(book, { x: 0, xPercent: single ? 0 : sign * 25 });
  gsap.set(bookTilt, closedPose);
  timeline.fromTo(bookTilt, closedPose, {
    rotateZ: 0,
    rotateY: 0,
    rotateX: 0,
    scale: 1,
    duration: readingDwell,
    ease: "power2.out",
    immediateRender: true,
  }, 0);
  if (animate) {
    gsap.set(ground, { x: sign * (single ? 9 : 16), y: 10, rotation: -sign * 5, scaleX: 0.82, opacity: 0.7 });
    timeline.to(ground, { x: 0, y: 0, rotation: 0, scaleX: 1, opacity: 1, duration: readingDwell, ease: "power2.out" }, 0);
  }
  gsap.set(sheets, {
    rotationY: 0,
    y: 0,
    scale: 1,
    visibility: (index: number) => (single && index > 0 ? "hidden" : "visible"),
    // Mobile pages rise out of the stack onto the unscaled focal plane for reading.
    z: (index: number) => (single ? -index : sheets.length - index) * depthStep,
    zIndex: (index: number) => 2 * sheets.length - index,
  });

  const lastStep = sheets.length - 1;
  for (const [index, sheet] of sheets.entries()) {
    timeline.addLabel(pageLabel(index), index === 0 ? 0 : index * stepDuration + readingDwell / 2);
    if (index === lastStep) break;
    const start = index * stepDuration + readingDwell;
    if (single) {
      addSinglePageFlip(timeline, sheet, sheets[index + 1]!, sign, start);
    } else {
      addSpreadFlip(timeline, book, sheet, index, sheets.length, sign, start);
    }
  }
  timeline.to({}, { duration: readingDwell }, lastStep * stepDuration);
  return timeline;
}

export function useBookletMotion(sectionRef: RefObject<HTMLElement | null>, bookTiltRef: RefObject<HTMLDivElement | null>, scroll: RefObject<Lenis | null>, direction: "rtl" | "ltr") {
  const [page, setPage] = useState(0);
  const renderedPage = useRef(0);
  const navigate = useRef<(page: number) => void>(null);

  useLayoutEffect(() => {
    const section = sectionRef.current;
    const runway = section?.querySelector<HTMLElement>(".booklet-runway");
    const layout = runway?.querySelector<HTMLElement>(".booklet-layout");
    const intro = runway?.querySelector<HTMLElement>(".booklet-intro");
    const reader = runway?.querySelector<HTMLElement>(".booklet-reader");
    const bookTilt = bookTiltRef.current;
    const book = bookTilt?.querySelector<HTMLElement>(".booklet-object");
    const ground = reader?.querySelector<HTMLElement>(".booklet-ground");
    if (!section || !runway || !layout || !intro || !reader || !bookTilt || !book || !ground) {
      return;
    }

    gsap.registerPlugin(ScrollTrigger);
    const sign = direction === "rtl" ? 1 : -1;
    const sheets = Array.from(book.querySelectorAll<HTMLElement>(".booklet-sheet"));
    const frontPages = Array.from(book.querySelectorAll<HTMLElement>(".booklet-front .booklet-paper"));
    const singlePage = window.matchMedia(singlePageQuery);
    const tallMobile = window.matchMedia(mobilePinQuery);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const navigationEase = gsap.parseEase(turnEase);
    const media = [singlePage, tallMobile, reducedMotion];
    const navbar = section.closest(".home-shell")?.querySelector<HTMLElement>(":scope > header");
    let scene: gsap.Context | undefined;
    let mode = "";
    let pinInset = 0;
    let pinViewport = 0;
    let frame = 0;

    const fit = () => {
      const header = navbar?.offsetHeight ?? 80;
      const single = singlePage.matches;
      const scrollLinked = !reducedMotion.matches;
      const headerSize = `${header}px`;
      if (section.style.getPropertyValue("--navbar-height") !== headerSize) section.style.setProperty("--navbar-height", headerSize);
      const mobileCandidate = scrollLinked && single && tallMobile.matches;
      section.toggleAttribute("data-booklet-pinned", mobileCandidate);
      const mobileFits = mobileCandidate && frontPages.every((paper) => paper.scrollHeight <= paper.clientHeight + 1);
      if (mobileCandidate && !mobileFits) section.removeAttribute("data-booklet-pinned");
      const pinned = scrollLinked && (single ? mobileFits : layout.offsetHeight + header + 24 <= window.innerHeight);
      const inset = single ? header : Math.round((window.innerHeight + header - layout.offsetHeight) / 2);
      const viewport = single && pinned ? layout.offsetHeight + header : window.innerHeight;
      const nextMode = `${single}:${scrollLinked}:${pinned}`;

      if (scene && mode === nextMode) {
        if (pinned && (inset !== pinInset || viewport !== pinViewport)) {
          pinInset = inset;
          pinViewport = viewport;
          ScrollTrigger.refresh();
        }
        return;
      }

      scene?.revert();
      mode = nextMode;
      pinInset = inset;
      pinViewport = viewport;
      if (scrollLinked) {
        section.dataset.scrollLinked = "true";
      } else {
        section.removeAttribute("data-scroll-linked");
      }

      scene = gsap.context(() => {
        const timeline = createBookletTimeline(bookTilt, book, ground, sheets, sign, single, scrollLinked);
        const lastStep = sheets.length - 1;
        const clampStep = gsap.utils.clamp(0, lastStep);
        const handoff = readingDwell + (single ? mobileAngleTime(90) : turnDuration / 2);
        const publish = (active: number) => {
          if (active === renderedPage.current) {
            return;
          }
          renderedPage.current = active;
          setPage(active);
        };
        const syncChapter = () => publish(clampStep(Math.floor((timeline.time() + stepDuration - handoff) / stepDuration)));
        timeline.eventCallback("onUpdate", syncChapter);
        const syncScroll = (trigger: ScrollTrigger) => {
          const progress = gsap.utils.clamp(0, 1, trigger.progress);
          if (progress === 0 || progress === 1) {
            // Finish the scrub before publishing either boundary label.
            if (timeline.progress() !== progress) {
              trigger.getTween()?.progress(1);
              timeline.progress(progress, true);
            }
            publish(progress === 1 ? lastStep : 0);
            return;
          }
          syncChapter();
        };

        // In short viewports the reader keeps moving past the header as the pages turn.
        const trigger = scrollLinked
          ? ScrollTrigger.create({
              animation: timeline,
              trigger: pinned ? runway : reader,
              start: pinned ? () => `top ${pinInset}px` : "top 82%",
              end: pinned
                ? () => `+=${Math.round(pinViewport * (single ? 0.64 : 0.82) * timeline.duration())}`
                : () => `center ${Math.round((window.innerHeight + (navbar?.offsetHeight ?? 80)) / 2)}px`,
              pin: pinned,
              scrub: 1,
              invalidateOnRefresh: true,
              onUpdate: syncScroll,
              onLeave: syncScroll,
              onLeaveBack: syncScroll,
              onRefresh: syncScroll,
              // Measure the pin spacing before the Leadership and Cinema triggers below it.
              refreshPriority: 1,
            })
          : undefined;

        if (!trigger) {
          timeline.seek(pageLabel(renderedPage.current), false);
        }
        navigate.current = (index) => {
          const label = pageLabel(clampStep(index));
          if (trigger) {
            const top = trigger.labelToScroll(label);
            if (scroll.current) {
              scroll.current.scrollTo(top, { duration: 1.15, easing: navigationEase });
            }
            else {
              window.scrollTo({ top, behavior: "smooth" });
            }
          } else {
            timeline.seek(label, false);
          }
        };

        return () => {
          timeline.eventCallback("onUpdate", null);
          navigate.current = null;
        };
      }, section);

      ScrollTrigger.refresh();
    };

    const scheduleFit = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    };
    const resize = new ResizeObserver(scheduleFit);
    resize.observe(layout);
    resize.observe(intro);
    resize.observe(reader);
    if (navbar) {
      resize.observe(navbar);
    }
    window.addEventListener("resize", scheduleFit);
    media.forEach((query) => query.addEventListener("change", scheduleFit));
    fit();

    return () => {
      resize.disconnect();
      window.removeEventListener("resize", scheduleFit);
      media.forEach((query) => query.removeEventListener("change", scheduleFit));
      cancelAnimationFrame(frame);
      scene?.revert();
      section.removeAttribute("data-scroll-linked");
      section.removeAttribute("data-booklet-pinned");
      section.style.removeProperty("--navbar-height");
    };
  }, [sectionRef, bookTiltRef, scroll, direction]);

  return { page, goTo: (index: number) => navigate.current?.(index) };
}
