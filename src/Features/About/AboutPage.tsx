import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { LeadershipStackSection } from "../../Components/LeadershipStackSection";
import { AboutHero } from "./AboutHero";
import { AboutPrinciples, AboutJourney, AboutClosing } from "./AboutSections";
import { useAboutMotion } from "./useAboutMotion";
import "../../Styles/home.css";
import "../../Styles/about.css";

const engineeringDepartments = ["construction", "design"] as const;

export default function AboutPage() {
  const root = useRef<HTMLDivElement>(null);
  const scroll = useAboutMotion(root);
  const { t } = useTranslation("about");
  const { t: home } = useTranslation("home");
  const engineeringPartners = engineeringDepartments.map((department) => ({
    id: department,
    name: t(`engineeringPartners.${department}.name`),
    role: t(`engineeringPartners.${department}.role`),
    initials: t(`engineeringPartners.${department}.initials`),
    statement: t(`engineeringPartners.${department}.statement`),
    bio: t(`engineeringPartners.${department}.bio`),
  }));
  return (
    <div ref={root} className="about-page">
      <AboutHero />
      <AboutPrinciples />
      <LeadershipStackSection
        id="about-leaders"
        eyebrow={t("leadership.eyebrow")}
        title={home("leadership.title")}
        subtitle={t("leadership.intro")}
        scroll={scroll}
      />
      <AboutJourney />
      <LeadershipStackSection
        id="about-engineering-partners"
        eyebrow={t("engineeringPartners.eyebrow")}
        title={t("engineeringPartners.title")}
        people={engineeringPartners}
        scroll={scroll}
      />
      <AboutClosing />
    </div>
  );
}
