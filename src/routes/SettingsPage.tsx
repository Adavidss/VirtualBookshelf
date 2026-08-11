import { useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import type { Theme } from "@/types";
import { useLibrary } from "@/lib/library";
import { useSettings } from "@/lib/settings";
import { exportCsv, exportJson, readJsonFile } from "@/lib/backup";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Segmented } from "@/components/ui/Segmented";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import { BackupCard } from "@/components/shared/BackupCard";
import { ImportGoodreadsSheet } from "@/components/book/ImportGoodreadsSheet";
import { Container, PageHeader, useDocumentMeta } from "@/components/shared/Page";
import { pluralize } from "@/lib/utils";

const SettingsPage = () => {
  useDocumentMeta("Settings", "Theme, cover images, and backing up your library.");

  const { settings, update, setTheme } = useSettings();
  const { library, allBooks, shelves, replaceLibrary, resetLibrary } = useLibrary();
  const { toast } = useToast();

  const fileInput = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const importFile = async (file: File) => {
    try {
      const parsed = await readJsonFile(file);
      replaceLibrary(parsed);
      toast("Library imported.", { tone: "success" });
    } catch (error) {
      toast(error instanceof Error ? error.message : "That file could not be imported.", { tone: "danger" });
    }
  };

  return (
    <Container className="max-w-2xl">
      <PageHeader eyebrow="Preferences" title="Settings" />

      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Appearance</CardTitle>
          </CardHeader>
          <CardBody className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm font-medium">Theme</span>
              <Segmented
                label="Theme"
                value={settings.theme}
                onChange={(theme: Theme) => setTheme(theme)}
                options={[
                  { value: "light", label: "Light" },
                  { value: "dark", label: "Dark" },
                  { value: "system", label: "System" },
                ]}
              />
            </div>

            <Switch
              checked={settings.livelyShelves}
              onChange={(livelyShelves) => update({ livelyShelves })}
              label="Lively shelves"
              description="Books tip out of the case when you point at them. Turning this off leaves them still."
            />

            <Switch
              checked={settings.showCovers}
              onChange={(showCovers) => update({ showCovers })}
              label="Load cover images"
              description="Covers come from Open Library's servers. With this off, no image request is made at all and every book uses its generated art."
            />
          </CardBody>
        </Card>

        <BackupCard />

        <Card>
          <CardHeader>
            <CardTitle>Goodreads</CardTitle>
            <CardDescription>
              Bring across your shelves, ratings, reviews and read dates. Goodreads retired its public API in 2020, so
              nothing can connect to your account directly — but re-importing a fresh export updates what is already
              here rather than duplicating it, which is as close to syncing as Goodreads allows.
            </CardDescription>
          </CardHeader>
          <CardBody>
            <Button variant="secondary" size="sm" onClick={() => setImportOpen(true)}>
              <Upload className="size-4" />
              Import from Goodreads
            </Button>
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Your data</CardTitle>
            <CardDescription>
              {pluralize(allBooks.length, "book")} on {pluralize(shelves.length, "shelf", "shelves")}, held in this
              browser's local storage. Nothing is uploaded anywhere.
            </CardDescription>
          </CardHeader>
          <CardBody className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={() => exportJson(library)}>
                <Download className="size-4" />
                Export JSON
              </Button>
              <Button variant="secondary" size="sm" onClick={() => exportCsv(library)}>
                <Download className="size-4" />
                Export CSV
              </Button>
              <Button variant="secondary" size="sm" onClick={() => fileInput.current?.click()}>
                <Upload className="size-4" />
                Import JSON
              </Button>
              <input
                ref={fileInput}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void importFile(file);
                  event.target.value = "";
                }}
              />
            </div>
            <p className="text-xs text-ink-muted">
              Importing replaces your whole library. The JSON export is the format it expects.
            </p>
          </CardBody>
        </Card>

        <Card className="border-clay/30">
          <CardBody>
            {confirmReset ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-ink-soft">
                  Erase all {pluralize(allBooks.length, "book")} and start over? This cannot be undone.
                </p>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => setConfirmReset(false)}>
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      resetLibrary();
                      setConfirmReset(false);
                      toast("Library cleared.");
                    }}
                  >
                    Erase everything
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">Start over</p>
                  <p className="mt-0.5 text-xs text-ink-muted">Empties the case and restores the default shelves.</p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => setConfirmReset(true)}>
                  Reset library
                </Button>
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>About</CardTitle>
          </CardHeader>
          <CardBody className="space-y-2 text-sm leading-relaxed text-ink-muted">
            <p>
              Book records, subjects and cover images come from{" "}
              <a href="https://openlibrary.org" target="_blank" rel="noreferrer" className="text-accent hover:underline">
                Open Library
              </a>
              , a project of the Internet Archive.
            </p>
            <p>
              Spines are drawn, not photographed. Thickness comes from the median page count across editions, so it is
              approximate; height follows the format its subjects imply; colour comes from its genre. No rating, blurb or
              fact about a book is ever invented — where Open Library has nothing, this app shows nothing.
            </p>
          </CardBody>
        </Card>
      </div>

      <ImportGoodreadsSheet open={importOpen} onClose={() => setImportOpen(false)} />
    </Container>
  );
};

export default SettingsPage;
