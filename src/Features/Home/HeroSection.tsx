import { useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { RouteHeading } from "../../Router/RouteFeedback";
import { routePaths } from "../../Router/routePaths";
import { HeroFilm } from "./HeroFilm";
import { setupHeroMotion } from "./heroMotion";
import { homeFilms } from "./homeFilms";

export function HeroSection() {
  const { t } = useTranslation("home");
  const title = t("hero.title");
  const lines = title.split("\n");
  const heroSectionRef = useRef<HTMLElement>(null);
  const heroFrameRef = useRef<HTMLDivElement>(null);
  const heroCopyRef = useRef<HTMLElement>(null);
  const videoCardRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const section = heroSectionRef.current;
    const frame = heroFrameRef.current;
    const copy = heroCopyRef.current;
    const card = videoCardRef.current;
    if (section && frame && copy && card) return setupHeroMotion(section, frame, copy, card);
  }, [title]);

  return (
    <section ref={heroSectionRef} aria-label={t("welcome", { ns: "common" })} className="home-hero">
      <div ref={heroFrameRef} className="home-hero-portal">
        <img className="home-hero-image" src={homeFilms.initiative.poster} alt="" fetchPriority="high" />
        <div className="home-hero-overlay" aria-hidden="true" />
        <div className="home-hero-frame" aria-hidden="true" />
        <div className="home-container home-hero-inner">
          <header ref={heroCopyRef} className="home-hero-copy">
            <p className="home-kicker">{t("hero.eyebrow")}</p>
            <RouteHeading title={lines.join(" ")}>
              {lines.map((line, index) => (
                <span className="home-hero-line" key={line}>{line}{index < lines.length - 1 && " "}</span>
              ))}
            </RouteHeading>
            <p className="home-hero-description">{t("hero.description")}</p>
            <Link className="home-action home-hero-action" to={routePaths.projects}>
              {t("hero.explore")}
              <span className="home-arrow" aria-hidden="true">→</span>
            </Link>
          </header>
          <div className="home-hero-stage">
            <HeroFilm cardRef={videoCardRef} />
          </div>
        </div>
        <a className="home-hero-scroll" href="#initiatives" aria-label={t("projects.title")}>
          <span aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
