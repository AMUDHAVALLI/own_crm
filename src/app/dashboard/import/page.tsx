"use client";

import * as React from "react";
import Link from "next/link";
import {
  Upload,
  CheckCircle2,
  Loader2,
  FileSpreadsheet,
  Download,
  AlertTriangle,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { cn, parseCsv } from "@/lib/utils";
import {
  DEFAULT_IMPORT_COLUMNS as DEFAULT_COLUMNS,
  buildAutoMapping,
} from "@/lib/import-mapping";

type ImportStep = "upload" | "mapping" | "preview" | "complete";

const cellToString = (cell: unknown): string => {
  if (cell === null || cell === undefined) return "";
  if (cell instanceof Date) {
    return Number.isNaN(cell.getTime()) ? "" : cell.toISOString().slice(0, 10);
  }
  return String(cell).trim();
};

async function parseSpreadsheetFile(
  selectedFile: File
): Promise<{ headers: string[]; rows: Record<string, string>[] }> {
  const buffer = await selectedFile.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  // Legacy binary .xls (OLE2) is not supported by the parser.
  if (
    bytes.length >= 4 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0
  ) {
    throw new Error("Legacy .xls files are not supported. Save the file as .xlsx or .csv and try again.");
  }

  // XLSX files are ZIP archives (they often arrive renamed as .csv).
  const isXlsx =
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04;

  if (!isXlsx && selectedFile.name.toLowerCase().endsWith(".xlsx")) {
    throw new Error("This file is not a valid .xlsx workbook. Re-export it from Excel and try again.");
  }

  if (isXlsx) {
    const { readSheet } = await import("read-excel-file/browser");
    const sheet = await readSheet(buffer);
    const matrix = sheet.map((row) => row.map(cellToString));
    const headerIndex = matrix.findIndex((row) => row.some((cell) => cell.length > 0));
    if (headerIndex === -1) return { headers: [], rows: [] };

    const rawHeaderRow = matrix[headerIndex];
    // Drop trailing empty header cells.
    let lastHeader = rawHeaderRow.length - 1;
    while (lastHeader >= 0 && !rawHeaderRow[lastHeader]) lastHeader--;
    const rawHeaders = rawHeaderRow.slice(0, lastHeader + 1);

    const headers = rawHeaders.map((header, index) =>
      header || `Column_${index + 1}`
    );

    const rows: Record<string, string>[] = [];
    for (const cells of matrix.slice(headerIndex + 1)) {
      if (!cells.some((cell) => cell.length > 0)) continue;
      const row: Record<string, string> = {};
      headers.forEach((header, index) => {
        row[header] = cells[index] ?? "";
      });
      rows.push(row);
    }

    return { headers, rows };
  }

  // Plain CSV / TSV text.
  const text = new TextDecoder("utf-8").decode(bytes);
  const firstLine = text.split("\n", 1)[0] || "";
  const delimiter =
    selectedFile.name.toLowerCase().endsWith(".tsv") ||
    (firstLine.includes("\t") && !firstLine.includes(","))
      ? "\t"
      : ",";
  return parseCsv(text, delimiter);
}

interface ImportResponse {
  success: number;
  duplicates: number;
  errors: number;
  details: Array<{
    status: "success" | "duplicate" | "error";
    name: string;
    message: string;
  }>;
}

export default function ImportPage() {
  const { toast } = useToast();
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const [step, setStep] = React.useState<ImportStep>("upload");
  const [file, setFile] = React.useState<File | null>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const [rawHeaders, setRawHeaders] = React.useState<string[]>([]);
  const [rows, setRows] = React.useState<Record<string, string>[]>([]);
  const [columnMapping, setColumnMapping] = React.useState<Record<string, string>>({});
  const [importing, setImporting] = React.useState(false);
  const [importResult, setImportResult] = React.useState<ImportResponse | null>(null);

  const processFile = async (selectedFile: File) => {
    const name = selectedFile.name.toLowerCase();
    const isCsv = name.endsWith(".csv") || name.endsWith(".tsv");
    const isExcel = name.endsWith(".xlsx") || name.endsWith(".xls");

    if (!isCsv && !isExcel) {
      toast({
        type: "error",
        title: "Unsupported file format",
        description: "Please upload a .csv, .tsv, .xlsx, or .xls file.",
      });
      return;
    }

    if (selectedFile.size > 10 * 1024 * 1024) {
      toast({
        type: "error",
        title: "File too large",
        description: "Please keep import files under 10MB.",
      });
      return;
    }

    setFile(selectedFile);

    try {
      const parsed = await parseSpreadsheetFile(selectedFile);
      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        toast({
          type: "error",
          title: "Empty spreadsheet",
          description: "Your file needs a header row and at least one lead row.",
        });
        return;
      }

      setRawHeaders(parsed.headers);
      setRows(parsed.rows);

      const autoMapping = buildAutoMapping(parsed.headers);
      setColumnMapping(autoMapping);
      setStep("mapping");

      const matched = Object.keys(autoMapping).length;
      toast({
        type: "success",
        title: `${matched} of ${DEFAULT_COLUMNS.length} fields matched`,
        description:
          matched === DEFAULT_COLUMNS.length
            ? "All columns were recognized automatically."
            : "Review the mapping below — you can adjust any field manually.",
      });
    } catch (error) {
      toast({
        type: "error",
        title: "Could not read file",
        description:
          error instanceof Error
            ? error.message
            : "Please upload a valid CSV or Excel workbook.",
      });
    }
  };

  const handleDownloadSample = () => {
    const sample = [
      "Company or brand name,Category and subcategory,Website,Physical address,City,Public business phone,Public business email,LinkedIn,Relevant social-media links,Publicly disclosed decision-maker,Decision-maker title,Relevant buying signal,Pain-point hypothesis (assumption),Why company fits ICP,Suggested polite call or email opening,Lead priority,Company source URLs,Contact source URLs,Verification status,Date verified",
      '"Acme Corp","SaaS / Enterprise","https://acme.com","123 Main St","New York","+1-555-0101","john@acme.com","https://linkedin.com/company/acme","https://twitter.com/acme","John Smith","CEO","Series A funding","Looking to reduce churn","Mid-market B2B","Hi John, love your work at Acme","High","https://acme.com/about","https://linkedin.com/in/johnsmith","Verified","2024-01-15"',
      '"Tech Solutions","AI / Machine Learning","https://techsolutions.io","456 Oak Ave","San Francisco","+1-555-0102","sarah@techsolutions.io","https://linkedin.com/company/techsolutions","","Sarah Johnson","CTO","Seed round","Scaling AI infrastructure","Early-stage AI","Hi Sarah, impressed by your seed round","Medium","https://techsolutions.io/team","https://linkedin.com/in/sarahjohnson","Pending","2024-01-10"',
    ].join("\n");
    const blob = new Blob([sample], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sample_leads_template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async () => {
    setImporting(true);
    try {
      const mappedLeads = rows.map((row) => {
        const leadData: Record<string, string | undefined> = {};
        DEFAULT_COLUMNS.forEach((col) => {
          const csvCol = columnMapping[col.key];
          leadData[col.key] = csvCol ? row[csvCol] || undefined : undefined;
        });
        return leadData;
      });

      const res = await fetch("/api/leads/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leads: mappedLeads }),
      });

      const data = await res.json();
      if (!res.ok) {
        toast({
          type: "error",
          title: "Import failed",
          description: data.error || "Please check your mapped columns.",
        });
        return;
      }

      setImportResult(data as ImportResponse);
      setStep("complete");
      toast({
        type: "success",
        title: "Import complete",
        description: `Imported ${data.success} lead(s).`,
      });
    } catch {
      toast({ type: "error", title: "Network error during import" });
    } finally {
      setImporting(false);
    }
  };

  const mappedColumns = Object.entries(columnMapping)
    .filter(([, csvCol]) => Boolean(csvCol))
    .map(([key, csvCol]) => ({
      key,
      label: DEFAULT_COLUMNS.find((c) => c.key === key)?.label || key,
      csvCol,
    }));

  const unmappedHeaders = rawHeaders.filter(
    (h) => !Object.values(columnMapping).includes(h)
  );

  const mappedFieldCount = DEFAULT_COLUMNS.filter((col) =>
    Boolean(columnMapping[col.key])
  ).length;

  const sortedColumns = [...DEFAULT_COLUMNS].sort(
    (a, b) =>
      Number(Boolean(columnMapping[b.key])) - Number(Boolean(columnMapping[a.key]))
  );

  const steps: Array<{ key: ImportStep; label: string }> = [
    { key: "upload", label: "1. Upload" },
    { key: "mapping", label: "2. Map Columns" },
    { key: "preview", label: "3. Preview" },
    { key: "complete", label: "4. Complete" },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Import Leads</h1>
          <p className="text-sm text-muted-foreground">
            Upload your lead list with automatic duplicate detection across email,
            phone, and LinkedIn.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={handleDownloadSample}>
          <Download className="h-4 w-4" />
          Sample CSV
        </Button>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-4 gap-2">
        {steps.map((item) => {
          const active = item.key === step;
          return (
            <div
              key={item.key}
              className={cn(
                "rounded-xl border px-3 py-2 text-center text-xs font-semibold transition-all",
                active
                  ? "border-transparent bg-gradient-to-r from-[oklch(60%_.118_184.704)] to-[#0084d1] text-white shadow-xs"
                  : "border-border bg-card text-muted-foreground"
              )}
            >
              {item.label}
            </div>
          );
        })}
      </div>

      {step === "upload" && (
        <Card>
          <CardHeader>
            <CardTitle>Upload CSV File</CardTitle>
            <CardDescription>
              Drag and drop your CSV file here, or click to browse from your computer.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) processFile(dropped);
              }}
              className={cn(
                "flex flex-col items-center justify-center rounded-2xl border-2 border-dashed py-14 px-6 text-center transition-colors",
                isDragging
                  ? "border-brand-sky bg-accent/50"
                  : "border-border bg-background/60 hover:border-brand-sky/50"
              )}
            >
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[oklch(60%_.118_184.704)]/15 to-[#0084d1]/15 text-brand-sky">
                <Upload className="h-7 w-7" />
              </div>
              <p className="text-sm font-semibold">
                Drop your CSV or Excel file here
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Max 10MB • Supports .csv, .tsv and .xlsx • Columns are matched
                automatically
              </p>

              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.tsv,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(e) => {
                  const selected = e.target.files?.[0];
                  if (selected) processFile(selected);
                  e.target.value = "";
                }}
                className="hidden"
              />
              <Button
                type="button"
                variant="gradient"
                className="mt-5"
                onClick={() => fileInputRef.current?.click()}
              >
                <FileSpreadsheet className="h-4 w-4" />
                Choose CSV File
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === "mapping" && file && (
        <Card>
          <CardHeader>
            <CardTitle>Map Columns</CardTitle>
            <CardDescription>
              Found {rows.length} row{rows.length !== 1 ? "s" : ""} in{" "}
              <span className="font-semibold text-foreground">{file.name}</span>.
              Matched <span className="font-semibold text-foreground">{mappedFieldCount}</span> of{" "}
              {DEFAULT_COLUMNS.length} CRM fields automatically. Unmatched fields
              are optional and can be filled in later from the lead record.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {sortedColumns.map((col) => {
              const isMapped = Boolean(columnMapping[col.key]);
              return (
                <div
                  key={col.key}
                  className={cn(
                    "flex flex-col gap-2 rounded-xl border p-3 transition-colors sm:flex-row sm:items-center sm:justify-between",
                    isMapped
                      ? "border-primary/30 bg-primary/5"
                      : "border-border bg-background/60"
                  )}
                >
                  <div>
                    <span className="text-sm font-medium">{col.label}</span>
                    {col.required && (
                      <span className="ml-1 text-destructive">*</span>
                    )}
                    {isMapped ? (
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-primary">
                        <Check className="h-3 w-3" />
                        Matched to “{columnMapping[col.key]}”
                      </p>
                    ) : (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Optional — not found in this file
                      </p>
                    )}
                  </div>
                  <Select
                    value={columnMapping[col.key] || ""}
                    onChange={(e) => {
                      const value = e.target.value;
                      setColumnMapping((prev) => {
                        const next = { ...prev };
                        if (value) {
                          next[col.key] = value;
                        } else {
                          delete next[col.key];
                        }
                        return next;
                      });
                    }}
                    className="w-full sm:w-64"
                  >
                    <option value="">— Skip —</option>
                    {rawHeaders.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </Select>
                </div>
              );
            })}

            {unmappedHeaders.length > 0 && (
              <div className="rounded-xl bg-muted/50 p-3">
                <p className="mb-2 text-xs text-muted-foreground">
                  Unmapped columns (will be skipped):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {unmappedHeaders.map((h) => (
                    <Badge key={h} variant="outline" className="text-xs">
                      {h}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
          <CardFooter className="justify-between border-t border-border/60 pt-4">
            <Button variant="outline" onClick={() => setStep("upload")}>
              Back
            </Button>
            <Button
              variant="gradient"
              onClick={() => setStep("preview")}
              disabled={!columnMapping.name && !columnMapping.company}
            >
              Continue to Preview
            </Button>
          </CardFooter>
        </Card>
      )}

      {step === "preview" && file && rows.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Preview &amp; Confirm</CardTitle>
            <CardDescription>
              Reviewing first {Math.min(rows.length, 10)} of {rows.length} row
              {rows.length !== 1 ? "s" : ""} before bulk import.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-sm">
                <thead className="border-b border-border bg-muted/50">
                  <tr>
                    {mappedColumns.map((col) => (
                      <th
                        key={col.key}
                        className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground"
                      >
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {rows.slice(0, 10).map((row, i) => (
                    <tr key={i}>
                      {mappedColumns.map((col) => (
                        <td
                          key={col.key}
                          className="px-4 py-2 text-xs text-foreground"
                        >
                          {row[col.csvCol] || "—"}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
          <CardFooter className="justify-between border-t border-border/60 pt-4">
            <Button variant="outline" onClick={() => setStep("mapping")}>
              Back to Mapping
            </Button>
            <Button
              variant="gradient"
              onClick={handleImport}
              disabled={importing}
            >
              {importing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Importing...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Import {rows.length} Lead{rows.length !== 1 ? "s" : ""}
                </>
              )}
            </Button>
          </CardFooter>
        </Card>
      )}

      {step === "complete" && importResult && (
        <Card>
          <CardHeader>
            <CardTitle>Import Complete</CardTitle>
            <CardDescription>
              Summary of your CSV import batch
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-teal-200 bg-teal-50 p-4 dark:border-teal-800 dark:bg-teal-950/50">
                <div className="text-2xl font-bold text-teal-700 dark:text-teal-300">
                  {importResult.success}
                </div>
                <div className="text-xs font-medium text-teal-600 dark:text-teal-400">
                  Imported
                </div>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/50">
                <div className="text-2xl font-bold text-amber-700 dark:text-amber-300">
                  {importResult.duplicates}
                </div>
                <div className="text-xs font-medium text-amber-600 dark:text-amber-400">
                  Duplicates skipped
                </div>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-800 dark:bg-rose-950/50">
                <div className="text-2xl font-bold text-rose-700 dark:text-rose-300">
                  {importResult.errors}
                </div>
                <div className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  Validation errors
                </div>
              </div>
            </div>

            <div className="max-h-64 overflow-y-auto rounded-xl border border-border p-3 text-xs space-y-1.5">
              {importResult.details.map((detail, i) => (
                <div key={i} className="flex items-center gap-2">
                  {detail.status === "success" ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-primary" />
                  ) : detail.status === "duplicate" ? (
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-destructive" />
                  )}
                  <span className="font-semibold">{detail.name}:</span>
                  <span className="text-muted-foreground">{detail.message}</span>
                </div>
              ))}
            </div>
          </CardContent>
          <CardFooter className="justify-between border-t border-border/60 pt-4">
            <Button
              variant="outline"
              onClick={() => {
                setFile(null);
                setRows([]);
                setRawHeaders([]);
                setImportResult(null);
                setStep("upload");
              }}
            >
              Import Another CSV
            </Button>
            <Button variant="gradient" asChild>
              <Link href="/dashboard/leads">View Pipeline</Link>
            </Button>
          </CardFooter>
        </Card>
      )}
    </div>
  );
}
