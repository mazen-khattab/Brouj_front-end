import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { PublicReadPanel } from "../../Components/PublicReadPanel";
import { useLocale } from "../../Hooks/useLocale";
import { formatNumber } from "../../i18n/format";
import { routePaths } from "../../Router/routePaths";
import { getProjectById } from "../../Services/Projects";
import { ProjectType, type ProjectDto, type ProjectListDto } from "../../Types/contracts";
import { SpotlightCard } from "./SpotlightCard";
import { useHome } from "./useHome";
import { useSpotlightMotion } from "./useSpotlightMotion";

const stageId = "initiatives-slides";
const wrap = (index: number, count: number) => ((index % count) + count) % count;

function useSpotlightDetails(projects: readonly ProjectListDto[], index: number) {
  const [details, setDetails] = useState<ReadonlyMap<string, ProjectDto>>(() => new Map());
  const request = useRef<(id: string) => void>(() => {});

  useEffect(() => {
    const controller = new AbortController();
    const requested = new Set<string>();
    request.current = (id) => {
      if (requested.has(id)) return;
      requested.add(id);
      // The list already contains usable cards. Details enrich photos and draw dates.
      void getProjectById({ id }, { signal: controller.signal }).then(
        (project) => {
          if (!controller.signal.aborted) setDetails((current) => new Map(current).set(id, project));
        },
        () => { requested.delete(id); },
      );
    };
    return () => controller.abort();
  }, []);

  useEffect(() => {
    for (const offset of [0, -1, 1]) {
      const position = index + offset;
      const project = projects[projects.length >= 3 ? wrap(position, projects.length) : position];
      if (project) request.current(project.id);
    }
  }, [index, projects]);

  return details;
}

function SpotlightControls({ index, count, title, move }: { index: number; count: number; title?: string; move: (step: number) => void }) {
  const { t } = useTranslation("home");
  const { locale } = useLocale();
  const padded = (value: number) => formatNumber(value, locale, { minimumIntegerDigits: 2 });
  const dotCount = Math.min(count, 7);
  const firstDot = Math.max(0, Math.min(index - 3, count - dotCount));
  const arrow = (step: -1 | 1) => (
    <button
      type="button"
      className="spotlight-arrow"
      onClick={() => move(step)}
      aria-label={t(step === 1 ? "projects.next" : "projects.previous")}
      aria-controls={stageId}
      disabled={count < 3 && (index + step < 0 || index + step >= count)}
    >
      <span aria-hidden="true">{step === 1 ? "→" : "←"}</span>
    </button>
  );

  return (
    <div className="spotlight-controls home-container" dir="ltr">
      {arrow(-1)}
      <div className="spotlight-progress">
        {count > 0 && (
          <>
            <p role="status">
              <span className="sr-only" dir="auto">
                {t("projects.slidePosition", { current: padded(index + 1), total: padded(count) })} <bdi>{title}</bdi>
              </span>
              <bdi dir="ltr" aria-hidden="true">{padded(index + 1)} / {padded(count)}</bdi>
            </p>
            <div className="spotlight-dots" aria-hidden="true">
              {Array.from({ length: dotCount }, (_, offset) => {
                const dot = firstDot + offset;
                return <span key={dot} data-current={dot === index || undefined} />;
              })}
            </div>
          </>
        )}
      </div>
      {arrow(1)}
    </div>
  );
}

function ProjectSpotlight({ projects }: { projects: readonly ProjectListDto[] }) {
  const { t } = useTranslation("home");
  const count = projects.length;
  const { stage, selection, move, gestures } = useSpotlightMotion(count);
  const current = wrap(selection.index, count);
  const details = useSpotlightDetails(projects, selection.index);
  // Keep each moving image mounted until it has cleared the stage.
  const first = count >= 3 ? Math.min(selection.index, selection.from) - 2 : 0;
  const last = count >= 3 ? Math.max(selection.index, selection.from) + 2 : count - 1;

  return (
    <div
      role="region"
      aria-roledescription={t("projects.carousel")}
      aria-labelledby="initiatives-title"
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (count < 2 || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
        event.preventDefault();
        move(event.key === "ArrowRight" ? 1 : -1);
      }}
    >
      <div
        id={stageId}
        ref={stage}
        className="spotlight-stage"
        dir="ltr"
        data-moving={selection.index !== selection.from || undefined}
        tabIndex={count > 1 ? 0 : undefined}
        {...gestures}
      >
        {Array.from({ length: last - first + 1 }, (_, offset) => {
          const position = first + offset;
          const index = wrap(position, count);
          const project = projects[index]!;
          const relative = position - selection.index;
          const slot = relative === 0 ? "active" : relative === -1 ? "previous" : relative === 1 ? "next" : "offstage";
          return (
            <SpotlightCard
              key={position}
              project={project}
              detail={details.get(project.id)}
              index={index}
              count={count}
              position={position}
              slot={slot}
              onSelect={() => move(relative)}
            />
          );
        })}
      </div>
      <SpotlightControls index={current} count={count} title={projects[current]!.name} move={move} />
    </div>
  );
}

export function ProjectCarousel() {
  const { t } = useTranslation("home");
  const { collections } = useHome();
  const { result, reload } = collections[ProjectType.Initiative];
  return (
    <section id="initiatives" className="home-band home-initiatives" aria-labelledby="initiatives-title">
      <header className="home-container spotlight-section-heading">
        <div>
          <p className="spotlight-eyebrow">{t("projects.eyebrow")}</p>
          <h2 id="initiatives-title" className="home-display">{t("projects.title")}</h2>
        </div>
        <Link to={`${routePaths.projects}?projectType=${ProjectType.Initiative}`} className="home-text-link">
          {t("projects.viewAll")}
          <span className="home-arrow" aria-hidden="true">→</span>
        </Link>
      </header>
      {result.status === "success" && result.data.length > 0 ? <ProjectSpotlight projects={result.data} /> : (
        <>
          <div id={stageId} className="home-container">
            <PublicReadPanel result={result} reload={reload}>
              {() => (
                <div className="home-empty">
                  <h3>{t("projects.empty")}</h3>
                  <p>{t("projects.emptyDescription")}</p>
                </div>
              )}
            </PublicReadPanel>
          </div>
          <SpotlightControls index={0} count={0} move={() => {}} />
        </>
      )}
    </section>
  );
}
