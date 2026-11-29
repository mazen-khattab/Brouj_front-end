import { useCallback, useState } from "react";
import type { ReactNode } from "react";
import { HomeContext, type HomeCollection } from "./HomeContext";
import { useResourceRead } from "../../Hooks/useResourceRead";
import { usePublicContentInvalidation } from "../../Realtime/publicContentInvalidation";
import { getProjects } from "../../Services/Projects";
import { ProjectType, type ProjectListDto } from "../../Types/contracts";

async function loadInitiatives(signal: AbortSignal) {
  const readPage = (pageNumber: number) =>
    getProjects({ query: { projectType: ProjectType.Initiative, pageNumber, pageSize: 100 } }, { signal });
  const first = await readPage(1);
  const projects = new Map<string, ProjectListDto>();
  const collect = (items: ReadonlyArray<ProjectListDto>) => {
    for (const project of items) {
      if (project.projectType === ProjectType.Initiative) projects.set(project.id, project);
    }
  };
  collect(first.items);
  for (let page = 2; page <= first.totalPages; page++) collect((await readPage(page)).items);
  return [...projects.values()];
}

function useCollection(projectType: ProjectType): HomeCollection {
  const [page, changePage] = useState(1);
  const loadProjects = useCallback(
    (signal: AbortSignal) => getProjects({ query: { projectType, pageNumber: page, pageSize: 3 } }, { signal }),
    [projectType, page],
  );
  const { result, reload } = useResourceRead(`home-projects:${projectType}:${page}`, loadProjects);
  return { result, reload, page, changePage };
}

export function HomeProvider({ children }: { children: ReactNode }) {
  const initiative = useResourceRead("home-initiative-projects", loadInitiatives);
  const regular = useCollection(ProjectType.Regular);
  const { reload: reloadInitiative } = initiative;
  const { reload: reloadRegular } = regular;
  const reload = useCallback(() => {
    reloadInitiative();
    reloadRegular();
  }, [reloadInitiative, reloadRegular]);

  usePublicContentInvalidation(reload);

  return (
    <HomeContext
      value={{
        collections: { [ProjectType.Initiative]: initiative, [ProjectType.Regular]: regular },
      }}
    >
      {children}
    </HomeContext>
  );
}
