import { createContext } from "react";
import type { ResourceRead } from "../../Hooks/useResourceRead";
import type { PaginationResult, ProjectListDto } from "../../Types/contracts";
import { ProjectType } from "../../Types/contracts";

interface HomeRead<T> {
  result: ResourceRead<T>;
  reload: () => void;
}

export interface HomeCollection extends HomeRead<PaginationResult<ProjectListDto>> {
  page: number;
  changePage: (page: number) => void;
}

export interface HomeData {
  collections: {
    [ProjectType.Initiative]: HomeRead<ReadonlyArray<ProjectListDto>>;
    [ProjectType.Regular]: HomeCollection;
  };
}

export const HomeContext = createContext<HomeData | null>(null);
