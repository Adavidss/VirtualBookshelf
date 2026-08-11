import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Clock, ShieldCheck, Upload } from "lucide-react";
import { BackupCancelled, readLastBackup, saveBackupFile } from "@/lib/backup";
import { deleteSnapshot, listSnapshots, type Snapshot } from "@/lib/snapshots";
import { useLibrary } from "@/lib/library";
import { useToast } from "@/components/ui/Toast";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { pluralize } from "@/lib/utils";

const relativeTime = (iso: string) => {
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return "unknown";
  const minutes = Math.round((Date.now() - then) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${pluralize(minutes, "minute")} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${pluralize(hours, "hour")} ago`;
  const days = Math.round(hours / 24);
  return `${pluralize(days, "day")} ago`;
};

export const daysSinceBackup = () => {
  const last = readLastBackup();
  if (!last) return null;
  const then = Date.parse(last);
  return Number.isNaN(then) ? null : Math.floor((Date.now() - then) / 86400000);
};

export const BackupCard = () => {
  const { library, allBooks, replaceLibrary, snapshotsWorking } = useLibrary();
  const { toast } = useToast();

  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [lastBackup, setLastBackup] = useState<string | null>(() => readLastBackup());
  const [saving, setSaving] = useState(false);
  const [restoring, setRestoring] = useState<number | null>(null);

  const refresh = useCallback(() => {
    void listSnapshots().then(setSnapshots);
  }, []);

  useEffect(refresh, [refresh]);

  const save = async () => {
    setSaving(true);
    try {
      const how = await saveBackupFile(library);
      setLastBackup(readLastBackup());
      toast(
        how === "shared" ? "Backup ready — choose Save to Files or iCloud Drive." : "Backup file downloaded.",
        { tone: "success" }
      );
    } catch (error) {
      if (error instanceof BackupCancelled) return;
      toast("Could not create the backup file.", { tone: "danger" });
    } finally {
      setSaving(false);
    }
  };

  const restore = (snapshot: Snapshot) => {
    setRestoring(snapshot.id);
    replaceLibrary(snapshot.library);
    toast(`Restored ${pluralize(snapshot.books, "book")} from ${relativeTime(snapshot.savedAt)}.`, {
      tone: "success",
    });
    setRestoring(null);
  };

  const stale = lastBackup === null || (daysSinceBackup() ?? 0) > 30;
  const worthBackingUp = allBooks.length > 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Backups</CardTitle>
        <CardDescription>
          Your library lives in this browser's storage on this device. iOS clears that when you clear website data,
          and Safari can discard it on its own if you go a long stretch without opening the app — so the only copy
          that truly survives is a file you save off to Files or iCloud Drive.
        </CardDescription>
      </CardHeader>

      <CardBody className="space-y-4">
        <div
          className={
            worthBackingUp && stale
              ? "rounded-xl border border-accent/40 bg-accent/10 p-3.5"
              : "rounded-xl border border-line bg-surface-2/50 p-3.5"
          }
        >
          <div className="flex items-start gap-2.5">
            {worthBackingUp && stale ? (
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
            ) : (
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-moss" aria-hidden />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">
                {lastBackup ? `Last saved ${relativeTime(lastBackup)}` : "No backup saved yet"}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                {lastBackup
                  ? "Save again after adding books — a backup only holds what your library looked like when you made it."
                  : "Save one file now and keep it in iCloud Drive. It is the only thing that gets your shelves back on a new phone."}
              </p>
            </div>
          </div>

          <Button className="mt-3 w-full" loading={saving} onClick={save} disabled={!worthBackingUp}>
            {saving ? null : <Upload className="size-4" />}
            Save a backup file
          </Button>
        </div>

        <div>
          <h3 className="mb-1 text-sm font-medium">Restore points on this device</h3>
          <p className="mb-2.5 text-xs leading-relaxed text-ink-muted">
            {snapshotsWorking
              ? "Saved automatically as you go, roughly hourly. These undo an accidental delete, but they are wiped along with everything else if website data is cleared."
              : "Not available — this browser is blocking database storage, so nothing is being saved automatically."}
          </p>

          {snapshots.length === 0 ? (
            <p className="rounded-lg border border-line bg-surface-2/40 px-3 py-2.5 text-xs text-ink-muted">
              Nothing saved yet. The first restore point appears a few seconds after you add a book.
            </p>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line">
              {snapshots.map((snapshot) => (
                <li key={snapshot.id} className="flex items-center gap-3 bg-surface px-3 py-2.5">
                  <Clock className="size-3.5 shrink-0 text-ink-faint" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{relativeTime(snapshot.savedAt)}</p>
                    <p className="text-xs text-ink-muted">{pluralize(snapshot.books, "book")}</p>
                  </div>
                  <Button
                    size="xs"
                    variant="secondary"
                    loading={restoring === snapshot.id}
                    onClick={() => restore(snapshot)}
                  >
                    Restore
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    aria-label={`Delete the restore point from ${relativeTime(snapshot.savedAt)}`}
                    onClick={() => void deleteSnapshot(snapshot.id).then(refresh)}
                  >
                    Delete
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardBody>
    </Card>
  );
};
