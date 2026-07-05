import Link from "next/link";
import { FileSearch } from "lucide-react";

export function EmptyState({
  title,
  message,
  ctaHref,
  ctaLabel,
}: {
  title: string;
  message: string;
  ctaHref?: string;
  ctaLabel?: string;
}) {
  return (
    <div className="card flex flex-col items-center gap-4 px-8 py-16 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-navy-50">
        <FileSearch className="h-6 w-6 text-navy-400" />
      </div>
      <div>
        <h3 className="font-display text-lg font-semibold text-navy-900">
          {title}
        </h3>
        <p className="mt-1 max-w-md text-sm text-navy-500">{message}</p>
      </div>
      {ctaHref && ctaLabel && (
        <Link href={ctaHref} className="btn-primary mt-2">
          {ctaLabel}
        </Link>
      )}
    </div>
  );
}
