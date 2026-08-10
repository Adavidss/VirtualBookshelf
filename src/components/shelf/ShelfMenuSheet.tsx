import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import type { Shelf } from "@/types";
import { useLibrary } from "@/lib/library";
import { useToast } from "@/components/ui/Toast";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Field";
import { Sheet } from "@/components/ui/Sheet";
import { pluralize } from "@/lib/utils";

export const ShelfMenuSheet = ({ shelf, open, onClose }: { shelf: Shelf | null; open: boolean; onClose: () => void }) => (
  <Sheet open={open && Boolean(shelf)} onClose={onClose} title={shelf ? `Shelf: ${shelf.name}` : ""}>
    {shelf ? <ShelfMenu shelf={shelf} onClose={onClose} /> : null}
  </Sheet>
);

const ShelfMenu = ({ shelf, onClose }: { shelf: Shelf; onClose: () => void }) => {
  const { shelves, renameShelf, moveShelf, removeShelf } = useLibrary();
  const { toast } = useToast();

  const [name, setName] = useState(shelf.name);
  const [confirming, setConfirming] = useState(false);
  const [destination, setDestination] = useState("");

  useEffect(() => {
    setName(shelf.name);
    setConfirming(false);
    setDestination(shelves.find((item) => item.id !== shelf.id)?.id ?? "");
  }, [shelf.id, shelf.name, shelves]);

  const index = shelves.findIndex((item) => item.id === shelf.id);
  const isOnly = shelves.length <= 1;

  return (
    <div className="space-y-5">
      <Field label="Name">
        {(id) => (
          <Input
            id={id}
            value={name}
            onChange={(event) => setName(event.target.value)}
            onBlur={() => renameShelf(shelf.id, name)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                renameShelf(shelf.id, name);
                toast("Shelf renamed.");
              }
            }}
          />
        )}
      </Field>

      <div>
        <p className="mb-2 text-sm font-medium text-ink-soft">Position in the case</p>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={index <= 0}
            onClick={() => moveShelf(shelf.id, -1)}
            className="flex-1"
          >
            <ArrowUp className="size-4" />
            Move up
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={index >= shelves.length - 1}
            onClick={() => moveShelf(shelf.id, 1)}
            className="flex-1"
          >
            <ArrowDown className="size-4" />
            Move down
          </Button>
        </div>
      </div>

      <div className="rounded-xl border border-clay/30 bg-clay/5 p-3.5">
        {isOnly ? (
          <p className="text-sm text-ink-muted">
            This is your only shelf, so it cannot be removed — your books would have nowhere to stand. Add another shelf
            first.
          </p>
        ) : confirming ? (
          <div className="space-y-3">
            <p className="text-sm text-ink-soft">
              {shelf.bookIds.length > 0
                ? `“${shelf.name}” holds ${pluralize(shelf.bookIds.length, "book")}. What should happen to them?`
                : `Remove the empty shelf “${shelf.name}”?`}
            </p>

            {shelf.bookIds.length > 0 ? (
              <Field label="Move the books to">
                {(id) => (
                  <Select id={id} value={destination} onChange={(event) => setDestination(event.target.value)}>
                    {shelves
                      .filter((item) => item.id !== shelf.id)
                      .map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    <option value="">Delete them along with the shelf</option>
                  </Select>
                )}
              </Field>
            ) : null}

            <div className="flex justify-end gap-2">
              <Button size="sm" variant="secondary" onClick={() => setConfirming(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() => {
                  const count = shelf.bookIds.length;
                  removeShelf(shelf.id, destination || undefined);
                  toast(
                    count && destination
                      ? `Shelf removed. ${pluralize(count, "book")} moved.`
                      : count
                        ? `Shelf and ${pluralize(count, "book")} removed.`
                        : "Shelf removed."
                  );
                  onClose();
                }}
              >
                Remove shelf
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium">Remove this shelf</p>
              <p className="mt-0.5 text-xs text-ink-muted">You choose what happens to the books on it.</p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => setConfirming(true)}>
              <Trash2 className="size-4" />
              Remove
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};
