"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Upload, ScrollText, Trophy } from "lucide-react";
import clsx from "clsx";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/upload", label: "New Evaluation", icon: Upload },
  { href: "/rank", label: "Ranking", icon: Trophy },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-screen">
      {/* ── Sidebar ─────────────────────────────────────────── */}
      <aside className="fixed inset-y-0 left-0 z-20 flex w-64 flex-col bg-navy-950 text-white">
        <div className="flex items-center gap-3 px-6 py-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gold-400 font-display text-lg font-bold text-navy-950">
            K
          </div>
          <div>
            <p className="font-display text-base font-semibold leading-tight">
              KPSF
            </p>
            <p className="text-[11px] uppercase tracking-widest text-navy-300">
              Evaluation Agent
            </p>
          </div>
        </div>

        <nav className="mt-4 flex-1 space-y-1 px-3">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active =
              href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={clsx(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-navy-800 text-gold-300"
                    : "text-navy-200 hover:bg-navy-900 hover:text-white"
                )}
              >
                <Icon className="h-4 w-4" strokeWidth={2} />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-navy-800 px-6 py-4">
          <div className="flex items-center gap-2 text-navy-300">
            <ScrollText className="h-4 w-4" />
            <p className="text-xs leading-snug">
              Due diligence briefs,
              <br />
              board-ready in a minute.
            </p>
          </div>
        </div>
      </aside>

      {/* ── Main ────────────────────────────────────────────── */}
      <main className="ml-64 flex-1 px-10 py-8">{children}</main>
    </div>
  );
}
