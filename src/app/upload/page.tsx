import { UploadForm } from "@/components/upload/UploadForm";

export const metadata = { title: "New Evaluation — KPSF" };

export default function UploadPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <header className="mb-8">
        <p className="section-label mb-1">New Evaluation</p>
        <h1 className="font-display text-3xl font-semibold text-navy-900">
          Drop proposal documents
        </h1>
        <p className="mt-1 text-sm text-navy-500">
          Upload the NGO&apos;s grant proposal, annual report, audited
          financials and any supporting documents. We&apos;ll read everything
          and produce a board-ready brief.
        </p>
      </header>

      <UploadForm />
    </div>
  );
}
