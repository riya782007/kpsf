"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { CloudUpload, FileText, X, Loader2 } from "lucide-react";
import clsx from "clsx";
import type { DocumentType } from "@/lib/types";
import { ProcessingScreen } from "./ProcessingScreen";

interface PendingFile {
  file: File;
  documentType: DocumentType;
}

const DOC_TYPE_OPTIONS: { value: DocumentType; label: string }[] = [
  { value: "proposal", label: "Grant Proposal" },
  { value: "annual_report", label: "Annual Report" },
  { value: "audited_financials", label: "Audited Financials" },
  { value: "supporting", label: "Supporting Document" },
];

/** Naive type inference from filename — user can always override. */
function inferType(name: string): DocumentType {
  const n = name.toLowerCase();
  if (n.includes("proposal")) return "proposal";
  if (n.includes("annual")) return "annual_report";
  if (n.includes("audit") || n.includes("financial")) return "audited_financials";
  return "supporting";
}

export function UploadForm() {
  const router = useRouter();
  const [granteeName, setGranteeName] = useState("");
  const [files, setFiles] = useState<PendingFile[]>([]);
  const [dragging, setDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addFiles = useCallback((incoming: FileList | File[]) => {
    const pdfs = Array.from(incoming).filter(
      (f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")
    );
    setFiles((prev) => [
      ...prev,
      ...pdfs.map((file) => ({ file, documentType: inferType(file.name) })),
    ]);
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      addFiles(e.dataTransfer.files);
    },
    [addFiles]
  );

  async function onSubmit() {
    setError(null);
    if (!granteeName.trim()) {
      setError("Please enter the NGO's name.");
      return;
    }
    if (files.length === 0) {
      setError("Please add at least one PDF document.");
      return;
    }

    setSubmitting(true);
    try {
      const form = new FormData();
      form.set("grantee_name", granteeName.trim());
      for (const { file, documentType } of files) {
        form.append("files", file);
        form.append("document_types", documentType);
      }

      const res = await fetch("/api/ingest", { method: "POST", body: form });
      const json = await res.json();

      if (!res.ok) {
        const failedDocs = (json.documents ?? [])
          .filter((d: { status: string }) => d.status === "failed")
          .map(
            (d: { filename: string; error?: string }) =>
              `${d.filename}: ${d.error ?? "unknown error"}`
          )
          .join("; ");
        throw new Error(
          json.error ??
            (failedDocs
              ? `Some documents failed — ${failedDocs}`
              : `Ingestion failed with status ${res.status}`)
        );
      }
      // Ingestion done — now run the evaluation before navigating, so the
      // user lands on a fully populated brief.
      const evalRes = await fetch("/api/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ grantee_id: json.grantee_id }),
      });
      const evalJson = await evalRes.json();
      if (!evalRes.ok) {
        throw new Error(evalJson.error ?? "Evaluation failed after ingestion.");
      }

      router.push(`/grantees/${json.grantee_id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setSubmitting(false);
    }
  }

  if (submitting && !error) {
    return <ProcessingScreen />;
  }

  return (
    <div className="space-y-6">
      {/* NGO name */}
      <div className="card px-6 py-5">
        <label
          htmlFor="grantee-name"
          className="block text-sm font-medium text-navy-800"
        >
          NGO name
        </label>
        <input
          id="grantee-name"
          type="text"
          value={granteeName}
          onChange={(e) => setGranteeName(e.target.value)}
          placeholder="e.g. Pratham Education Foundation"
          className="mt-2 w-full rounded-lg border border-navy-200 px-4 py-2.5 text-sm focus:border-navy-400 focus:outline-none focus:ring-2 focus:ring-gold-300"
        />
      </div>

      {/* Drop zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={clsx(
          "card flex flex-col items-center justify-center gap-3 border-2 border-dashed px-8 py-14 text-center transition-colors",
          dragging
            ? "border-gold-400 bg-gold-50"
            : "border-navy-200 hover:border-navy-300"
        )}
      >
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-navy-50">
          <CloudUpload className="h-6 w-6 text-navy-500" />
        </div>
        <div>
          <p className="font-medium text-navy-900">Drop proposal documents</p>
          <p className="mt-1 text-sm text-navy-500">
            PDF files — proposal, annual report, audited financials, supporting
            docs
          </p>
        </div>
        <label className="btn-secondary cursor-pointer">
          Browse files
          <input
            type="file"
            accept="application/pdf,.pdf"
            multiple
            className="hidden"
            onChange={(e) => e.target.files && addFiles(e.target.files)}
          />
        </label>
      </div>

      {/* File list */}
      {files.length > 0 && (
        <div className="card divide-y divide-navy-100">
          {files.map(({ file, documentType }, i) => (
            <div key={`${file.name}-${i}`} className="flex items-center gap-4 px-6 py-4">
              <FileText className="h-5 w-5 shrink-0 text-navy-400" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-navy-900">
                  {file.name}
                </p>
                <p className="text-xs text-navy-400">
                  {(file.size / 1024 / 1024).toFixed(1)} MB
                </p>
              </div>
              <select
                value={documentType}
                onChange={(e) =>
                  setFiles((prev) =>
                    prev.map((pf, j) =>
                      j === i
                        ? { ...pf, documentType: e.target.value as DocumentType }
                        : pf
                    )
                  )
                }
                className="rounded-lg border border-navy-200 px-3 py-1.5 text-xs text-navy-700 focus:outline-none focus:ring-2 focus:ring-gold-300"
              >
                {DOC_TYPE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() =>
                  setFiles((prev) => prev.filter((_, j) => j !== i))
                }
                className="rounded p-1 text-navy-400 hover:bg-navy-50 hover:text-red-500"
                aria-label={`Remove ${file.name}`}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {error && (
        <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onSubmit}
          disabled={submitting}
          className="btn-primary"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          Start evaluation
        </button>
      </div>
    </div>
  );
}
