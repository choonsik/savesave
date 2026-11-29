"use client";

import { Globe, Play, Camera } from "lucide-react";
import type { SourceType } from "@/lib/types";

interface SourceBadgeProps {
  sourceType: SourceType;
  size?: "sm" | "md";
}

export function SourceBadge({ sourceType, size = "sm" }: SourceBadgeProps) {
  const baseClass =
    size === "sm"
      ? "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium"
      : "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium";

  switch (sourceType) {
    case "THREADS":
      return (
        <span className={`${baseClass} bg-neutral-900 text-white`}>
          <svg
            viewBox="0 0 24 24"
            className={size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5"}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M19 12a7 7 0 1 0-7 7c2.8 0 5-1.2 6-3" />
            <path d="M15 12a3 3 0 1 1-3-3c1.6 0 3 1.2 3 3v1.5a1.5 1.5 0 0 0 3 0V12" />
          </svg>
          Threads
        </span>
      );
    case "X":
      return (
        <span className={`${baseClass} bg-slate-900 text-white`}>
          <svg
            viewBox="0 0 24 24"
            className={size === "sm" ? "h-2.5 w-2.5" : "h-3 w-3"}
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
          </svg>
          X
        </span>
      );
    case "INSTAGRAM":
      return (
        <span className={`${baseClass} bg-pink-50 text-pink-700 border border-pink-200/70`}>
          <Camera className={size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5"} />
          Instagram
        </span>
      );
    case "YOUTUBE":
      return (
        <span className={`${baseClass} bg-red-50 text-red-700 border border-red-200/70`}>
          <Play className={size === "sm" ? "h-3 w-3 fill-current" : "h-3.5 w-3.5 fill-current"} />
          YouTube
        </span>
      );
    default:
      return (
        <span className={`${baseClass} bg-slate-100 text-slate-700 border border-slate-200/80`}>
          <Globe className={size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5"} />
          웹
        </span>
      );
  }
}
