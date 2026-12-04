import { retrieveLocal } from "./local-search.mjs";
import { TOP_K, type SourceType } from "./config";
import type { Retrieved } from "./types";

export async function hybridSearch(
  query: string,
  sourceType: SourceType | SourceType[],
  k: number = TOP_K
): Promise<Retrieved[]> {
  return retrieveLocal(query, sourceType, k);
}
