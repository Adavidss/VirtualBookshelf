import { lazy } from "react";
import { createBrowserRouter, isRouteErrorResponse, Link, RouterProvider, useRouteError } from "react-router-dom";
import { LibraryBig } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button, buttonClasses } from "@/components/ui/Button";
import { ToastProvider } from "@/components/ui/Toast";
import { LibraryProvider } from "@/lib/library";
import { SettingsProvider } from "@/lib/settings";

const BookcasePage = lazy(() => import("@/routes/BookcasePage"));
const BrowsePage = lazy(() => import("@/routes/BrowsePage"));
const SettingsPage = lazy(() => import("@/routes/SettingsPage"));

const NotFound = () => (
  <div className="mx-auto flex min-h-[60dvh] max-w-lg flex-col items-center justify-center px-6 text-center">
    <h1 className="font-display text-3xl tracking-tight">No such shelf</h1>
    <p className="mt-3 leading-relaxed text-ink-muted">That page is not part of this library.</p>
    <Link to="/" className={buttonClasses({ className: "mt-7" })}>
      Back to the bookcase
    </Link>
  </div>
);

const RouteError = () => {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;

  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-lg flex-col items-center justify-center px-6 text-center">
      <span className="mb-6 grid size-14 place-items-center rounded-2xl bg-surface-2 text-ink-muted">
        <LibraryBig className="size-6" />
      </span>
      <h1 className="font-display text-3xl tracking-tight">{notFound ? "No such shelf" : "Something fell over"}</h1>
      <p className="mt-3 text-pretty leading-relaxed text-ink-muted">
        {notFound
          ? "That page is not part of this library."
          : "An unexpected error stopped this page from loading. Your books are untouched — they live in this browser's storage, not in the page."}
      </p>
      <div className="mt-7 flex gap-2">
        <Link to="/" className={buttonClasses()}>
          Back to the bookcase
        </Link>
        <Button variant="secondary" onClick={() => window.location.reload()}>
          Reload
        </Button>
      </div>
    </div>
  );
};

const router = createBrowserRouter(
  [
    {
      path: "/",
      element: <AppShell />,
      errorElement: <RouteError />,
      children: [
        { index: true, element: <BookcasePage /> },
        { path: "browse", element: <BrowsePage /> },
        { path: "settings", element: <SettingsPage /> },
        { path: "*", element: <NotFound /> },
      ],
    },
  ],
  // Vite injects the deploy subpath; React Router needs it without the trailing slash.
  { basename: import.meta.env.BASE_URL.replace(/\/$/, "") || "/" }
);

const App = () => (
  <SettingsProvider>
    <LibraryProvider>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </LibraryProvider>
  </SettingsProvider>
);

export default App;
