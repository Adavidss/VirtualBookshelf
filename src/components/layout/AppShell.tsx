import { Suspense } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { LibraryBig, Rows3, Settings2 } from "lucide-react";
import { cn } from "@/lib/utils";

/* Route chunks load behind this, so the header and nav stay put while a page
   arrives instead of the whole shell being replaced by a fallback. */
const PageFallback = () => (
  <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
    <div className="skeleton h-9 w-56" />
    <div className="skeleton mt-3 h-4 w-72 max-w-full" />
    <div className="skeleton mt-8 h-96 w-full rounded-card" />
  </div>
);

const NAV = [
  { to: "/", label: "Bookcase", icon: LibraryBig, end: true },
  { to: "/browse", label: "Browse", icon: Rows3, end: false },
  { to: "/settings", label: "Settings", icon: Settings2, end: false },
];

export const AppShell = () => (
  <div className="grain flex min-h-dvh flex-col">
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-[110] focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:shadow-lg"
    >
      Skip to content
    </a>

    <header className="glass sticky top-0 z-50 border-b border-line">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-4 px-4 sm:px-6 lg:px-8">
        <NavLink to="/" className="flex items-center gap-2 font-display text-lg tracking-tight">
          <span aria-hidden className="grid size-7 place-items-center rounded-md bg-walnut text-primary-ink">
            <LibraryBig className="size-4" />
          </span>
          Bookshelf
        </NavLink>

        <nav aria-label="Main" className="ml-auto flex items-center gap-1">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "press flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors",
                  isActive ? "bg-surface-2 text-ink" : "text-ink-muted hover:bg-surface-2/60 hover:text-ink"
                )
              }
            >
              <item.icon className="size-4" aria-hidden />
              <span className="hidden sm:inline">{item.label}</span>
              <span className="sr-only sm:hidden">{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>
    </header>

    <main id="main" className="flex-1">
      <Suspense fallback={<PageFallback />}>
        <Outlet />
      </Suspense>
    </main>

    <footer className="border-t border-line px-4 py-6 text-center text-xs text-ink-muted sm:px-6">
      <p>
        Book data from{" "}
        <a href="https://openlibrary.org" target="_blank" rel="noreferrer" className="text-accent hover:underline">
          Open Library
        </a>
        . Your library is stored only in this browser.
      </p>
    </footer>
  </div>
);
