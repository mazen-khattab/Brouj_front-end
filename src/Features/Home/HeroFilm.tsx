import { useEffect, useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { homeFilms } from "./homeFilms";

export function HeroFilm({ cardRef }: { cardRef: RefObject<HTMLElement | null> }) {
  const { t } = useTranslation("home");
  const inline = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [failed, setFailed] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const { poster, video } = homeFilms.initiative;

  useEffect(() => {
    const player = inline.current;
    if (!player) return;
    if (paused) {
      player.pause();
      return;
    }
    let active = true;
    void player.play().catch(() => {
      if (active) setPaused(true);
    });
    return () => { active = false; };
  }, [paused]);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pauseForReducedMotion = (event: MediaQueryListEvent) => {
      if (event.matches) setPaused(true);
    };
    const updateFullscreen = () => setFullscreen(Boolean(inline.current && document.fullscreenElement === inline.current));
    motion.addEventListener("change", pauseForReducedMotion);
    document.addEventListener("fullscreenchange", updateFullscreen);
    return () => {
      motion.removeEventListener("change", pauseForReducedMotion);
      document.removeEventListener("fullscreenchange", updateFullscreen);
    };
  }, []);

  return (
    <div className="hero-film-entrance">
      <div className="hero-film-perspective">
        <figure ref={cardRef} className="hero-film-card">
          <div className="hero-film-shadow" aria-hidden="true" />
          <div className="hero-film-window">
            <div className="hero-film-media">
              {failed ? <img className="hero-film-poster" src={poster} alt="" /> : (
                <video
                  ref={inline}
                  className="hero-film-video"
                  src={video}
                  poster={poster}
                  aria-label={t("films.initiative")}
                  autoPlay={!paused}
                  loop
                  muted={muted}
                  controls={fullscreen}
                  playsInline
                  preload={paused ? "none" : "auto"}
                  onPause={() => setPaused(true)}
                  onPlay={() => setPaused(false)}
                  onVolumeChange={(event) => setMuted(event.currentTarget.muted)}
                  onError={() => setFailed(true)}
                />
              )}
            </div>
          </div>
          <div className="hero-film-frame" aria-hidden="true" />
          <figcaption className="hero-film-controls">
            {failed ? <p role="status">{t("films.error")}</p> : (
              <>
                <p className="hero-film-caption">{t("hero.filmLabel")}</p>
                <div className="hero-film-transport">
                  <button type="button" onClick={() => setPaused(value => !value)} aria-label={t(paused ? "hero.play" : "hero.pause")}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">{paused ? <path d="m9 5 11 7-11 7Z" /> : <path d="M8 5v14M16 5v14" />}</svg>
                  </button>
                  <button type="button" onClick={() => setMuted(value => !value)} aria-label={t(muted ? "hero.unmute" : "hero.mute")}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4 5 9H2v6h3l6 5Z" />{muted ? <path d="m16 9 6 6m0-6-6 6" /> : <path d="M15 8q5 4 0 8m3-11q8 7 0 14" />}</svg>
                  </button>
                  {document.fullscreenEnabled && (
                    <button type="button" className="hero-film-expand" aria-label={t("hero.expand")}
                      onClick={() => { void inline.current?.requestFullscreen().catch(() => undefined); }}>
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5" /></svg>
                    </button>
                  )}
                </div>
              </>
            )}
          </figcaption>
        </figure>
      </div>
    </div>
  );
}
