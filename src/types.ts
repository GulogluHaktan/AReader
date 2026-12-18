export type Status = 'saved' | 'reading' | 'finished';

export interface Paper {
  /** Key usable with Semantic Scholar: paperId, or ARXIV:xxxx / DOI:xxxx */
  id: string;
  arxivId?: string;
  doi?: string;
  title: string;
  abstract?: string;
  tldr?: string;
  authors: string[];
  year?: number;
  venue?: string;
  pdfUrl?: string;
  citationCount?: number;
}

export interface LibraryPaper extends Paper {
  status: Status;
  progress: number; // 0..1
  addedAt: number;
  updatedAt: number;
  finishedAt?: number;
  hasOffline: boolean;
}
