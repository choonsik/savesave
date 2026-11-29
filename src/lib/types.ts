export type SourceType = "THREADS" | "X" | "INSTAGRAM" | "YOUTUBE" | "WEB";
export type BookmarkStatus = "UNREAD" | "READ";

export interface ExtractedMetadata {
  url: string;
  title: string;
  description: string | null;
  archivedContent: string | null;
  thumbnailUrl: string | null;
  faviconUrl: string | null;
  siteName: string | null;
  sourceType: SourceType;
  authorName: string | null;
  authorHandle: string | null;
  authorAvatar: string | null;
  extractionWarning?: string | null;
}

export interface CollectionItem {
  id: string;
  name: string;
  icon: string;
  color: string;
  sortOrder: number;
  _count?: {
    bookmarks: number;
  };
}

export interface TagItem {
  id: string;
  name: string;
  _count?: {
    bookmarks: number;
  };
}

export interface BookmarkItem {
  id: string;
  url: string;
  title: string;
  description: string | null;
  archivedContent: string | null;
  thumbnailUrl: string | null;
  faviconUrl: string | null;
  siteName: string | null;
  sourceType: SourceType;
  authorName: string | null;
  authorHandle: string | null;
  authorAvatar: string | null;
  status: BookmarkStatus;
  isFavorite: boolean;
  memo: string | null;
  collectionId: string | null;
  collection: {
    id: string;
    name: string;
    icon: string;
    color: string;
  } | null;
  tags: {
    tag: {
      id: string;
      name: string;
    };
  }[];
  createdAt: string;
  updatedAt: string;
  readAt: string | null;
}
