import { useId } from "react";
import { useTranslation } from "react-i18next";
import { useLocale } from "../Hooks/useLocale";
import { formatNumber } from "../i18n/format";
import "../Styles/reservation-summary.css";

export function ReservationSummary({
  counts,
  scope,
}: {
  counts: {
    reservationsWithoutOrderCount: number | null;
    reservationsWithPendingOrderCount: number | null;
  };
  scope: "project" | "unit";
}) {
  const { t } = useTranslation("catalogue");
  const { locale } = useLocale();
  const titleId = useId();
  const { reservationsWithoutOrderCount, reservationsWithPendingOrderCount } = counts;
  if (reservationsWithoutOrderCount == null || reservationsWithPendingOrderCount == null) return null;

  const metrics = [
    {
      label: t(scope === "unit" ? "reservationCount" : "projectSummary.withoutOrder"),
      value: reservationsWithoutOrderCount,
    },
    {
      label: t(scope === "unit" ? "reservationWithOrderCount" : "projectSummary.pendingOrder"),
      value: reservationsWithPendingOrderCount,
    },
  ];

  return (
    <section className="reservation-summary" aria-labelledby={titleId}>
      <h2 id={titleId}>{t("projectSummary.reservations")}</h2>
      <dl>
        {metrics.map(({ label, value }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd><bdi>{formatNumber(value, locale)}</bdi></dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
