import { useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ArchitecturalDrawing } from "../../Components/ArchitecturalDrawing";
import { useLocale } from "../../Hooks/useLocale";
import { formatCurrency, formatDateTime, formatNumber } from "../../i18n/format";
import { resolveMedia } from "../../Media/delivery";
import { routePaths } from "../../Router/routePaths";
import type { ProjectDto, ProjectListDto } from "../../Types/contracts";

function SpotlightImage({ cover }: { cover: { url: string; alt: string | null } | undefined }) {
  const { t } = useTranslation("catalogue");
  const [failed, setFailed] = useState(false);
  return cover && !failed ? (
    <img src={cover.url} alt={cover.alt?.trim() ?? ""} decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
  ) : (
    <div className="spotlight-placeholder" role="img" aria-label={t("imageUnavailable")}>
      <div><ArchitecturalDrawing /></div>
    </div>
  );
}

export function SpotlightCard({ project, detail, index, count, position, slot, onSelect }: {
  project: ProjectListDto;
  detail: ProjectDto | undefined;
  index: number;
  count: number;
  position: number;
  slot: "active" | "previous" | "next" | "offstage";
  onSelect: () => void;
}) {
  const { t } = useTranslation("home");
  const { t: catalogue } = useTranslation("catalogue");
  const { locale, direction } = useLocale();
  const active = slot === "active";
  const preview = slot === "previous" || slot === "next";
  const cover = detail?.images.flatMap((image) => {
    const url = resolveMedia(image.imagePath);
    return url ? [{ url, alt: image.altText }] : [];
  })[0];
  const draw = detail?.drawDate && Number.isFinite(Date.parse(detail.drawDate)) ? detail.drawDate : null;
  const padded = (value: number) => formatNumber(value, locale, { minimumIntegerDigits: 2 });
  const number = padded(index + 1);
  const area = project.areaName?.trim();

  return (
    <article
      className="spotlight-card"
      data-slot={slot}
      data-position={position}
      data-tone={index % 3}
      aria-hidden={slot === "offstage" || undefined}
      style={{ "--spotlight-index": position } as CSSProperties}
    >
      <div className="spotlight-surface" aria-hidden="true" />
      <div className="spotlight-split" dir="ltr">
        <div className="spotlight-tray" dir={direction} inert={!active}>
          <div className="spotlight-card-heading" data-spotlight-reveal>
            <p className="spotlight-card-kicker">
              <bdi className="spotlight-card-number" dir="ltr" aria-hidden="true">{number} / {padded(count)}</bdi>
              {area && <bdi className="spotlight-district">{area}</bdi>}
            </p>
            <h3 dir="auto">{project.name}</h3>
          </div>
          <dl className="spotlight-card-meta" data-spotlight-reveal>
            <div>
              <dt>{catalogue("size")}</dt>
              <dd><bdi>{catalogue("squareMeters", { value: formatNumber(project.size, locale, { maximumFractionDigits: 4 }) })}</bdi></dd>
            </div>
            <div>
              <dt>{t("projects.price")}</dt>
              <dd><bdi>{Number.isFinite(project.price) ? formatCurrency(project.price, locale) : "—"}</bdi></dd>
            </div>
            <div>
              <dt>{t("projects.drawDate")}</dt>
              <dd>{draw ? <time dateTime={draw}>{formatDateTime(draw, locale, { dateStyle: "medium" })}</time> : "—"}</dd>
            </div>
          </dl>
          <Link className="home-action spotlight-action" to={routePaths.project(project.id)} aria-label={t("projects.exploreNamed", { title: project.name })} data-spotlight-reveal>
            {t("projects.details")}
            <span className="home-arrow" aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="spotlight-image" aria-hidden={!active || undefined}>
          <div className="spotlight-image-media">
            <SpotlightImage cover={cover} key={cover?.url ?? "placeholder"} />
          </div>
          <span className="spotlight-image-tag" dir={direction} aria-hidden="true">{catalogue("initiative")}</span>
          <span className="spotlight-side-number" aria-hidden="true">{number}</span>
        </div>
      </div>
      {preview && <button className="spotlight-side-target" type="button" aria-label={t("projects.focus", { title: project.name })} onClick={onSelect} />}
    </article>
  );
}
