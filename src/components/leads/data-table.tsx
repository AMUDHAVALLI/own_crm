"use client";

import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Phone } from "lucide-react";

interface DataTableColumn<T> {
  key: string;
  label: string;
  render?: (item: T) => React.ReactNode;
  sortable?: boolean;
}

interface DataTableProps<T extends { id: string }> {
  columns: DataTableColumn<T>[];
  data: T[];
  loading?: boolean;
  onRowClick?: (item: T) => void;
  className?: string;
}

export function DataTable<T extends Record<string, unknown> & { id: string }>({
  columns,
  data,
  loading = false,
  onRowClick,
  className,
}: DataTableProps<T>) {
  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <p className="text-sm text-muted-foreground">Loading leads...</p>
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <p className="text-sm text-muted-foreground">No leads found.</p>
      </div>
    );
  }

  return (
    <div className={cn("rounded-xl border border-border bg-card", className)}>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/50 text-muted-foreground">
              {columns.map((col) => (
                <th key={col.key} className="px-4 py-3 text-left font-medium">
                  {col.label}
                </th>
              ))}
              <th className="px-4 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {data.map((item) => (
              <tr
                key={item.id}
                className="border-b border-border/60 hover:bg-accent/40 transition-colors"
                onClick={() => onRowClick?.(item)}
              >
                {columns.map((col) => {
                  const raw = item[col.key];
                  return (
                    <td key={col.key} className="px-4 py-3">
                      {col.render
                        ? col.render(item)
                        : raw !== null && raw !== undefined
                        ? String(raw)
                        : "—"}
                    </td>
                  );
                })}
                <td className="px-4 py-3 text-right">
                  <Button size="sm" asChild variant="outline">
                    <Link href={`/dashboard/leads/${item.id}`}>View</Link>
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface LeadRowProps {
  lead: {
    id: string;
    name: string;
    company: string | null;
    title: string | null;
    email: string | null;
    phone: string | null;
    status: string;
    source: string | null;
    owner: { name: string | null } | null;
    createdAt: Date | string;
    _count?: { calls: number; followUps: number; tasks: number };
  };
}

export function LeadRow({ lead }: LeadRowProps) {
  return (
    <tr className="border-b border-border/60 hover:bg-accent/40 transition-colors group">
      <td className="px-4 py-3 font-medium">{lead.name}</td>
      <td className="px-4 py-3 text-muted-foreground">
        {lead.company || "—"}
      </td>
      <td className="px-4 py-3 text-muted-foreground">
        {lead.title || "—"}
      </td>
      <td className="px-4 py-3">
        {lead.email ? (
          <a href={`mailto:${lead.email}`} className="text-brand-sky hover:underline">
            {lead.email}
          </a>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </td>
      <td className="px-4 py-3">
        {lead.phone ? (
          <a
            href={`tel:${lead.phone}`}
            className="inline-flex items-center gap-1 text-brand-sky hover:underline"
          >
            <Phone className="h-3 w-3" />
            {lead.phone}
          </a>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </td>
      <td className="px-4 py-3">
        <span className="text-xs font-medium uppercase tracking-tight text-muted-foreground">
          {lead.source || "—"}
        </span>
      </td>
      <td className="px-4 py-3">
        <span className="text-xs font-medium">
          {lead.owner?.name || "Unassigned"}
        </span>
      </td>
      <td className="px-4 py-3">
        <time className="text-xs text-muted-foreground">
          {new Date(lead.createdAt).toLocaleDateString()}
        </time>
      </td>
      <td className="px-4 py-3 text-right">
        <Button size="sm" asChild variant="outline">
          <Link href={`/dashboard/leads/${lead.id}`}>View</Link>
        </Button>
      </td>
    </tr>
  );
}
