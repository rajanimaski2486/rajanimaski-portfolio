import type { SourceType } from "./config";

export type Chunk = {
  id: string;
  source_type: SourceType;
  title: string;
  section: string;
  text: string;
  url?: string;
  tags?: string[];
};

// Semantic similarity gates confidence; fused relevance ranks across tools.
export type Retrieved = Chunk & { score: number; relevance: number };
