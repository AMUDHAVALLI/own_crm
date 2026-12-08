"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface SkeletonProps {
  className?: string;
  width?: string | number;
  height?: string | number;
  radius?: string;
}

export function Skeleton({
  className,
  width = "100%",
  height = "16px",
  radius = "4px",
}: SkeletonProps) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-md bg-muted",
        className
      )}
      style={{ width, height, borderRadius: radius }}
    />
  );
}

interface SkeletonTextProps {
  lines?: number;
  className?: string;
}

export function SkeletonText({ lines = 3, className }: SkeletonTextProps) {
  return (
    <div className={cn("space-y-3", className)}>
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton
          key={i}
          width={i === lines - 1 ? "60%" : "100%"}
          height="14px"
        />
      ))}
    </div>
  );
}

interface SkeletonCardProps {
  className?: string;
}

export function SkeletonCard({ className }: SkeletonCardProps) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-xl border border-border bg-muted p-5",
        className
      )}
    >
      <div className="space-y-4">
        <Skeleton width="40%" height="10px" radius="2px" />
        <Skeleton width="100%" height="10px" radius="2px" />
        <div className="space-y-2">
          <Skeleton width="100%" height="40px" radius="4px" />
          <Skeleton width="80%" height="40px" radius="4px" />
        </div>
      </div>
    </div>
  );
}

interface SkeletonTableRowProps {
  className?: string;
}

export function SkeletonTableRow({ className }: SkeletonTableRowProps) {
  return (
    <tr
      className={cn(
        "animate-pulse flex items-center justify-between gap-3 rounded-xl border p-4 bg-muted",
        className
      )}
    >
      <td className="min-w-0 flex-1">
        <Skeleton width="60%" height="14px" radius="2px" />
        <Skeleton width="100%" height="12px" radius="2px" className="mt-1" />
        <Skeleton width="100%" height="10px" radius="2px" className="mt-1" />
      </td>
      <td className="flex items-center gap-2 shrink-0">
        <Skeleton width="32px" height="32px" radius="9999px" />
        <Skeleton width="32px" height="32px" radius="9999px" />
      </td>
    </tr>
  );
}
