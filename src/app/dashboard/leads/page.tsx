"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Search,
  Filter,
  Plus,
  Trash2,
  RefreshCw,
  ArrowUpDown,
  LayoutGrid,
  Table2,
  Phone,
  Mail,
  Upload,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { LeadStatusBadge, LEAD_STATUSES } from "@/components/leads/lead-status-badge";
import { LeadFormModal } from "@/components/leads/lead-form-modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { Skeleton, SkeletonTableRow, SkeletonCard } from "@/components/ui/skeleton";

interface Lead {
  id: string;
  name: string;
  company: string | null;
  title: string | null;
  email: string | null;
  phone: string | null;
  linkedinUrl: string | null;
  status: string;
  source: string | null;
  tags: string | null;
  owner: { id: string; name: string | null; email: string | null } | null;
  createdAt: string;
  _count?: { calls: number; followUps: number; tasks: number };
}

interface PaginatedResponse {
  leads: Lead[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  sources?: string[];
}

interface UserOption {
  id: string;
  name: string | null;
  email: string | null;
}

type SortByField = "name" | "company" | "status" | "createdAt";

function LeadsPageContent() {
  const searchParams = useSearchParams();
  const initialStatus = searchParams.get("status") || "";
  const { toast } = useToast();

  const [leads, setLeads] = React.useState<Lead[]>([]);
  const [total, setTotal] = React.useState(0);
  const [sources, setSources] = React.useState<string[]>([]);
  const [users, setUsers] = React.useState<UserOption[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [viewMode, setViewMode] = React.useState<"table" | "kanban">("table");

  const [filters, setFilters] = React.useState<{
    search: string;
    status: string;
    source: string;
    page: number;
    pageSize: number;
    sortBy: SortByField;
    sortOrder: "asc" | "desc";
  }>({
    search: "",
    status: initialStatus,
    source: "",
    page: 1,
    pageSize: 20,
    sortBy: "createdAt",
    sortOrder: "desc",
  });

  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [bulkAction, setBulkAction] = React.useState<"" | "assign" | "tag" | "status">("");
  const [bulkValue, setBulkValue] = React.useState("");
  const [bulkLoading, setBulkLoading] = React.useState(false);

  const [addModalOpen, setAddModalOpen] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<
    { type: "single"; id: string; name: string } | { type: "bulk" } | null
  >(null);
  const [deleting, setDeleting] = React.useState(false);
  const [draggedLeadId, setDraggedLeadId] = React.useState<string | null>(null);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(filters.search);
    }, 220);
    return () => clearTimeout(timer);
  }, [filters.search]);

  const fetchLeads = React.useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (filters.status) params.set("status", filters.status);
      if (filters.source) params.set("source", filters.source);
      params.set("page", String(viewMode === "kanban" ? 1 : filters.page));
      params.set("pageSize", String(viewMode === "kanban" ? 100 : filters.pageSize));
      params.set("sortBy", filters.sortBy);
      params.set("sortOrder", filters.sortOrder);

      const res = await fetch(`/api/leads?${params.toString()}`);
      if (res.ok) {
        const data: PaginatedResponse = await res.json();
        setLeads(data.leads || []);
        setTotal(data.total || 0);
        if (data.sources) setSources(data.sources);
      }
    } catch {
      toast({ type: "error", title: "Failed to load leads" });
    } finally {
      setLoading(false);
    }
  }, [
    debouncedSearch,
    filters.status,
    filters.source,
    filters.page,
    filters.pageSize,
    filters.sortBy,
    filters.sortOrder,
    viewMode,
    toast,
  ]);

  // Single fetch effect - the fetchLeads callback above handles all data loading
  // This effect is intentionally minimal; fetchLeads handles the actual API call

  React.useEffect(() => {
    const onRefresh = () => void fetchLeads();
    window.addEventListener("crm:lead-created", onRefresh);
    return () => window.removeEventListener("crm:lead-created", onRefresh);
  }, [fetchLeads]);

  React.useEffect(() => {
    fetch("/api/users")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.users) setUsers(data.users);
      })
      .catch(() => {});
  }, []);

  const handleSort = (field: SortByField) => {
    setLoading(true);
    setFilters((prev) => ({
      ...prev,
      sortBy: field,
      sortOrder:
        prev.sortBy === field && prev.sortOrder === "asc" ? "desc" : "asc",
      page: 1,
    }));
  };

  const handleInlineStatusChange = async (leadId: string, newStatus: string) => {
    const previous = leads;
    setLeads((prev) =>
      prev.map((l) => (l.id === leadId ? { ...l, status: newStatus } : l))
    );

    try {
      const res = await fetch(`/api/leads/${leadId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) {
        setLeads(previous);
        toast({ type: "error", title: "Failed to update status" });
        return;
      }
      toast({
        type: "success",
        title: "Stage updated",
        description: `Moved lead to ${newStatus}.`,
      });
    } catch {
      setLeads(previous);
      toast({ type: "error", title: "Network error" });
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === leads.length && leads.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(leads.map((l) => l.id));
    }
  };

  const handleBulkAction = async (
    action: "assign" | "tag" | "status" | "delete",
    value?: string
  ) => {
    if (selectedIds.length === 0) return;
    setBulkLoading(true);
    try {
      const res = await fetch("/api/leads/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadIds: selectedIds, action, value }),
      });
      const data = await res.json();
      if (res.ok) {
        toast({
          type: "success",
          title: "Bulk action completed",
          description: `Updated ${data.count ?? selectedIds.length} lead(s).`,
        });
        setSelectedIds([]);
        setBulkAction("");
        setBulkValue("");
        await fetchLeads();
      } else {
        toast({
          type: "error",
          title: "Bulk action failed",
          description: data.error || "Please try again.",
        });
      }
    } catch {
      toast({ type: "error", title: "Network error during bulk action" });
    } finally {
      setBulkLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.type === "bulk") {
        await handleBulkAction("delete");
      } else {
        const res = await fetch(`/api/leads/${deleteTarget.id}`, {
          method: "DELETE",
        });
        if (res.ok) {
          toast({
            type: "success",
            title: "Lead deleted",
            description: `${deleteTarget.name} was removed.`,
          });
          setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.id));
          await fetchLeads();
        } else {
          toast({ type: "error", title: "Failed to delete lead" });
        }
      }
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Leads</h1>
          <p className="text-sm text-muted-foreground">
            Manage your outbound sales pipeline in table or Kanban view
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-card p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                viewMode === "table"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Table2 className="h-3.5 w-3.5" />
              Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode("kanban")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                viewMode === "kanban"
                  ? "bg-[#0084d1] text-white"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Pipeline
            </button>
          </div>

          <Button
            variant="outline"
            size="icon"
            onClick={() => {
              setLoading(true);
              void fetchLeads();
            }}
            aria-label="Refresh leads"
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
          <Button variant="outline" asChild>
            <Link href="/dashboard/import">
              <Upload className="h-4 w-4" />
              Import CSV
            </Link>
          </Button>
          <Button variant="gradient" onClick={() => setAddModalOpen(true)}>
            <Plus className="h-4 w-4" />
            Add Lead
          </Button>
        </div>
      </div>

      {/* Filters & Search */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col gap-3 md:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by name, company, email, phone, or tags..."
                value={filters.search}
                onChange={(e) => {
                  setFilters((prev) => ({
                    ...prev,
                    search: e.target.value,
                    page: 1,
                  }));
                }}
                className="pl-10"
              />
            </div>

            <div className="relative w-full md:w-44">
              <Filter className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Select
                value={filters.status}
                onChange={(e) => {
                  setLoading(true);
                  setFilters((prev) => ({
                    ...prev,
                    status: e.target.value,
                    page: 1,
                  }));
                }}
                className="pl-9"
              >
                <option value="">All Statuses</option>
                {LEAD_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </div>

            <div className="w-full md:w-44">
              <Select
                value={filters.source}
                onChange={(e) => {
                  setLoading(true);
                  setFilters((prev) => ({
                    ...prev,
                    source: e.target.value,
                    page: 1,
                  }));
                }}
              >
                <option value="">All Sources</option>
                {sources.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <Card className="border-brand-sky bg-accent/50">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Badge variant="sky">{selectedIds.length} selected</Badge>
              <button
                type="button"
                onClick={() => {
                  setSelectedIds([]);
                  setBulkAction("");
                  setBulkValue("");
                }}
                className="text-xs text-muted-foreground hover:text-foreground underline cursor-pointer"
              >
                Clear
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={bulkAction}
                onChange={(e) => {
                  const val = e.target.value as "" | "assign" | "tag" | "status";
                  setBulkAction(val);
                  setBulkValue("");
                }}
                className="h-9 w-44 text-xs"
              >
                <option value="">Choose bulk action...</option>
                <option value="status">Change status</option>
                <option value="tag">Add tag</option>
                {users.length > 0 && <option value="assign">Assign owner</option>}
              </Select>

              {bulkAction === "status" && (
                <Select
                  value={bulkValue}
                  onChange={(e) => setBulkValue(e.target.value)}
                  className="h-9 w-40 text-xs"
                >
                  <option value="">Select stage...</option>
                  {LEAD_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </Select>
              )}

              {bulkAction === "tag" && (
                <Input
                  value={bulkValue}
                  onChange={(e) => setBulkValue(e.target.value)}
                  placeholder="Tag name..."
                  className="h-9 w-40 text-xs"
                />
              )}

              {bulkAction === "assign" && (
                <Select
                  value={bulkValue}
                  onChange={(e) => setBulkValue(e.target.value)}
                  className="h-9 w-44 text-xs"
                >
                  <option value="">Select owner...</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name || u.email}
                    </option>
                  ))}
                </Select>
              )}

              {bulkAction && (
                <Button
                  size="sm"
                  variant="default"
                  disabled={!bulkValue || bulkLoading}
                  onClick={() => handleBulkAction(bulkAction, bulkValue)}
                >
                  <Check className="h-3.5 w-3.5" />
                  Apply
                </Button>
              )}

              <Button
                size="sm"
                variant="destructive"
                disabled={bulkLoading}
                onClick={() => setDeleteTarget({ type: "bulk" })}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Table vs Kanban View */}
      {viewMode === "kanban" ? (
        <div className="grid grid-cols-1 gap-4 overflow-x-auto pb-2 md:grid-cols-3 xl:grid-cols-7">
          {LEAD_STATUSES.map((stage) => {
            const stageLeads = leads.filter((l) => l.status === stage.value);
            return (
              <div
                key={stage.value}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (draggedLeadId) {
                    const dragged = leads.find((l) => l.id === draggedLeadId);
                    if (dragged && dragged.status !== stage.value) {
                      void handleInlineStatusChange(draggedLeadId, stage.value);
                    }
                    setDraggedLeadId(null);
                  }
                }}
                className="flex min-h-[320px] flex-col rounded-xl border border-border bg-card/60 p-3"
              >
                <div className="mb-3 flex items-center justify-between">
                  <LeadStatusBadge status={stage.value} size="sm" />
                  <span className="text-xs font-semibold text-muted-foreground">
                    {stageLeads.length}
                  </span>
                </div>
                <div className="flex-1 space-y-2.5">
                  {stageLeads.map((lead) => (
                    <div
                      key={lead.id}
                      draggable
                      onDragStart={() => setDraggedLeadId(lead.id)}
                      className="cursor-grab rounded-lg border border-border bg-card p-3 shadow-xs transition-all hover:border-brand-sky/50 active:cursor-grabbing"
                    >
                      <Link
                        href={`/dashboard/leads/${lead.id}`}
                        className="block truncate text-sm font-semibold text-foreground hover:text-brand-sky"
                      >
                        {lead.name}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">
                        {lead.company || "No company"}
                      </p>
                      <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                        {lead.phone && (
                          <a
                            href={`tel:${lead.phone}`}
                            className="hover:text-primary"
                            title={lead.phone}
                          >
                            <Phone className="h-3.5 w-3.5" />
                          </a>
                        )}
                        {lead.email && (
                          <a
                            href={`mailto:${lead.email}`}
                            className="hover:text-brand-sky"
                            title={lead.email}
                          >
                            <Mail className="h-3.5 w-3.5" />
                          </a>
                        )}
                        {lead.source && (
                          <span className="ml-auto truncate text-[10px] uppercase">
                            {lead.source}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                  {stageLeads.length === 0 && (
                    <div className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                      Drop lead here
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Lead List</CardTitle>
            <CardDescription>
              {total} lead{total !== 1 ? "s" : ""} found
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-border bg-muted/50">
                  <tr>
                    <th className="w-8 px-4 py-3 text-left">
                      <input
                        type="checkbox"
                        checked={
                          selectedIds.length === leads.length && leads.length > 0
                        }
                        onChange={toggleSelectAll}
                        aria-label="Select all leads"
                        className="h-4 w-4 rounded accent-primary cursor-pointer"
                      />
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">
                      <button
                        type="button"
                        onClick={() => handleSort("name")}
                        className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
                      >
                        Name
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">
                      <button
                        type="button"
                        onClick={() => handleSort("company")}
                        className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
                      >
                        Company
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">
                      Contact
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">
                      <button
                        type="button"
                        onClick={() => handleSort("status")}
                        className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
                      >
                        Status
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">
                      Source
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">
                      <button
                        type="button"
                        onClick={() => handleSort("createdAt")}
                        className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
                      >
                        Added
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-medium text-muted-foreground">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {loading ? (
                    <>
                      {[1, 2, 3, 4, 5].map((i) => (
                        <SkeletonTableRow key={i} />
                      ))}
                    </>
                  ) : leads.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-4 py-10 text-center text-muted-foreground"
                      >
                        No leads found. Click &quot;Add Lead&quot; or import a CSV to get started.
                      </td>
                    </tr>
                  ) : (
                    leads.map((lead) => (
                      <tr
                        key={lead.id}
                        className="group hover:bg-accent/35 transition-colors"
                      >
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(lead.id)}
                            onChange={() => toggleSelect(lead.id)}
                            aria-label={`Select ${lead.name}`}
                            className="h-4 w-4 rounded accent-primary cursor-pointer"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <Link
                            href={`/dashboard/leads/${lead.id}`}
                            className="font-semibold text-foreground hover:text-brand-sky transition-colors"
                          >
                            {lead.name}
                          </Link>
                          {lead.title && (
                            <p className="text-xs text-muted-foreground">
                              {lead.title}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {lead.company || "—"}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col gap-0.5 text-xs">
                            {lead.email ? (
                              <a
                                href={`mailto:${lead.email}`}
                                className="text-brand-sky hover:underline"
                              >
                                {lead.email}
                              </a>
                            ) : (
                              <span className="text-muted-foreground">No email</span>
                            )}
                            {lead.phone && (
                              <a
                                href={`tel:${lead.phone}`}
                                className="text-primary hover:underline"
                              >
                                {lead.phone}
                              </a>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <select
                            aria-label={`Change status for ${lead.name}`}
                            value={lead.status}
                            onChange={(e) =>
                              handleInlineStatusChange(lead.id, e.target.value)
                            }
                            className="rounded-lg border border-border bg-background px-2 py-1 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring cursor-pointer"
                          >
                            {LEAD_STATUSES.map((s) => (
                              <option key={s.value} value={s.value}>
                                {s.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {lead.source || "—"}
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {new Date(lead.createdAt).toLocaleDateString()}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button size="sm" asChild variant="outline">
                              <Link href={`/dashboard/leads/${lead.id}`}>View</Link>
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                              onClick={() =>
                                setDeleteTarget({
                                  type: "single",
                                  id: lead.id,
                                  name: lead.name,
                                })
                              }
                              aria-label={`Delete ${lead.name}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>

          {total > 0 && (
            <CardFooter className="flex flex-wrap items-center justify-between gap-4 border-t border-border/60 pt-4">
              <p className="text-sm text-muted-foreground">
                Showing {(filters.page - 1) * filters.pageSize + 1} to{" "}
                {Math.min(filters.page * filters.pageSize, total)} of {total}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={filters.page === 1}
                  onClick={() => {
                    setLoading(true);
                    setFilters((p) => ({ ...p, page: p.page - 1 }));
                  }}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={filters.page >= Math.ceil(total / filters.pageSize)}
                  onClick={() => {
                    setLoading(true);
                    setFilters((p) => ({ ...p, page: p.page + 1 }));
                  }}
                >
                  Next
                </Button>
              </div>
            </CardFooter>
          )}
        </Card>
      )}

      <LeadFormModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onSuccess={() => void fetchLeads()}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title={
          deleteTarget?.type === "bulk"
            ? `Delete ${selectedIds.length} selected leads?`
            : `Delete ${deleteTarget?.name || "lead"}?`
        }
        description="This action permanently deletes the lead and its associated calls, follow-ups, and activity timeline."
        confirmLabel="Delete"
      />
    </div>
  );
}

export default function LeadsPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
          Loading leads...
        </div>
      }
    >
      <LeadsPageContent />
    </React.Suspense>
  );
}
