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

/**
 * This is a phone app that also runs on a desktop, so navigation lives at the
 * bottom of the screen where a thumb reaches, and only moves into the header
 * from `sm` up. Both bars render the same three destinations; the header's copy
 * is hidden from assistive tech on small screens so the tabs are not announced
 * twice.
 */
export const AppShell = () => (
  // The bottom padding lives here rather than on <main> so the footer clears
  // the fixed tab bar too.
  <div className="grain flex min-h-dvh flex-col pb-[calc(4.25rem+env(safe-area-inset-bottom))] sm:pb-0">
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-[110] focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:shadow-lg"
    >
      Skip to content
    </a>

    <header className="glass sticky top-0 z-50 border-b border-line pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-4 px-4 sm:px-6 lg:px-8">
        <NavLink to="/" className="flex items-center gap-2 font-display text-lg tracking-tight">
          <span aria-hidden className="grid size-7 place-items-center rounded-md bg-walnut text-primary-ink">
            <LibraryBig className="size-4" />
          </span>
          Bookshelf
        </NavLink>

        <nav aria-label="Main" className="ml-auto hidden items-center gap-1 sm:flex">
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
              {item.label}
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
      <p className="text-pretty">
        Book data from{" "}
        <a href="https://openlibrary.org" target="_blank" rel="noreferrer" className="text-accent hover:underline">
          Open Library
        </a>
        . Your library is stored only in this browser.
      </p>
    </footer>

    {/* Thumb-reach navigation. Phones only; the header carries it from sm up. */}
    <nav
      aria-label="Main"
      className="glass fixed inset-x-0 bottom-0 z-50 border-t border-line pb-[env(safe-area-inset-bottom)] sm:hidden"
    >
      <ul className="flex items-stretch">
        {NAV.map((item) => (
          <li key={item.to} className="flex-1">
            <NavLink
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "flex h-[4.25rem] flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                  isActive ? "text-accent" : "text-ink-muted"
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    aria-hidden
                    className={cn(
                      "grid h-7 w-12 place-items-center rounded-full transition-colors",
                      isActive && "bg-accent/15"
                    )}
                  >
                    <item.icon className="size-5" />
                  </span>
                  {item.label}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  </div>
);
