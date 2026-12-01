import { ReservationSummary } from "../../../Components/ReservationSummary";
import { ProjectType, type ProjectDto } from "../../../Types/contracts";

export function ProjectSummary({ project }: { project: ProjectDto }) {
  if (project.projectType !== ProjectType.Initiative) return null;
  return <ReservationSummary counts={project} scope="project" />;
}
