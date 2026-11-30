"use client";
// Drag and drop on the boards (30 Nov 2026, Prashant: cards couldn't be dragged). Wrap a board in
// <BoardDnd action field returnTo>: cards marked with BoardCard's `drag` and columns with BoardColumn's
// `drop` can then be dragged between columns, and the drop posts the same server action the card's
// menu uses (id + field + returnTo), so the same checks and the same activity log apply. The menus stay
// for keyboards and phones (touch screens don't drag). A column listed in `ask` (Rejected) asks for a
// reason first, as its menu does.
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";

type Action = (fd: FormData) => void | Promise<void>;
const OVER = ["ring-2", "ring-primary/40", "bg-primary/[0.04]"];

export function BoardDnd({
  action,
  field,
  returnTo,
  ask,
  children,
}: {
  action: Action;
  field: string;
  returnTo: string;
  /** Columns that need a reason first, with the reason field's name and choices. */
  ask?: { values: string[]; field: string; label: string; options: { value: string; label: string }[] };
  children: ReactNode;
}) {
  const form = useRef<HTMLFormElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; from: string; el: HTMLElement } | null>(null);
  const [asking, setAsking] = useState<{ id: string; to: string; name: string } | null>(null);
  const [reason, setReason] = useState("");
  const params = useSearchParams();

  // A new page (after the move, or its error) clears what the drag left on cards and columns.
  useEffect(() => {
    root.current?.querySelectorAll<HTMLElement>("[data-drag-id]").forEach((el) => el.classList.remove("opacity-40", "pointer-events-none"));
    root.current?.querySelectorAll<HTMLElement>("[data-drop]").forEach((el) => el.classList.remove(...OVER));
  }, [params]);

  const column = (e: DragEvent) => (e.target as HTMLElement).closest<HTMLElement>("[data-drop]");
  const clearOver = () => root.current?.querySelectorAll<HTMLElement>("[data-drop]").forEach((el) => el.classList.remove(...OVER));

  const send = (id: string, to: string, why?: string) => {
    const f = form.current;
    if (!f) return;
    (f.elements.namedItem("id") as HTMLInputElement).value = id;
    (f.elements.namedItem(field) as HTMLInputElement).value = to;
    if (ask) (f.elements.namedItem(ask.field) as HTMLInputElement).value = why ?? "";
    f.requestSubmit();
  };

  return (
    <div
      ref={root}
      onDragStart={(e) => {
        const card = (e.target as HTMLElement).closest<HTMLElement>("[data-drag-id]");
        if (!card) return;
        drag.current = { id: card.dataset.dragId!, from: card.dataset.dragFrom ?? "", el: card };
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", card.dataset.dragName ?? card.dataset.dragId!);
        const r = card.getBoundingClientRect();
        e.dataTransfer.setDragImage(card, Math.min(e.clientX - r.left, r.width), Math.min(e.clientY - r.top, r.height));
        requestAnimationFrame(() => card.classList.add("opacity-40"));
      }}
      onDragOver={(e) => {
        const col = column(e);
        if (!col || !drag.current) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        if (!col.classList.contains("ring-2")) {
          clearOver();
          if (!(col.dataset.dropHas ?? "").split(",").includes(drag.current.from)) col.classList.add(...OVER);
        }
      }}
      onDragLeave={(e) => {
        const col = column(e);
        if (col && !col.contains(e.relatedTarget as Node)) col.classList.remove(...OVER);
      }}
      onDrop={(e) => {
        const col = column(e);
        const d = drag.current;
        clearOver();
        if (!col || !d) return;
        e.preventDefault();
        const to = col.dataset.drop!;
        const already = (col.dataset.dropHas ?? to).split(",").includes(d.from);
        if (already) {
          d.el.classList.remove("opacity-40");
          return;
        }
        if (ask?.values.includes(to)) {
          setReason("");
          setAsking({ id: d.id, to, name: d.el.dataset.dragName ?? "" });
          d.el.classList.remove("opacity-40");
          return;
        }
        d.el.classList.add("opacity-40", "pointer-events-none");
        send(d.id, to);
      }}
      onDragEnd={() => {
        const d = drag.current;
        drag.current = null;
        clearOver();
        if (d && !d.el.classList.contains("pointer-events-none")) d.el.classList.remove("opacity-40");
      }}
    >
      <form ref={form} action={action} hidden>
        <input type="hidden" name="id" />
        <input type="hidden" name={field} />
        {ask ? <input type="hidden" name={ask.field} /> : null}
        <input type="hidden" name="returnTo" value={returnTo} />
      </form>
      {children}
      {asking && ask ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-foreground/15 p-4" role="dialog" aria-modal="true" aria-label={ask.label}>
          <div className="w-full max-w-sm space-y-4 rounded-md border border-border bg-popover p-5 shadow-raised">
            <p className="text-sm text-foreground">
              {ask.label}
              {asking.name ? <span className="text-muted-foreground"> · {asking.name}</span> : null}
            </p>
            <select value={reason} onChange={(e) => setReason(e.currentTarget.value)} className="control w-full" aria-label={ask.label} autoFocus>
              <option value="">Choose a reason</option>
              {ask.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAsking(null)} className="inline-flex h-8 items-center rounded-md px-3 text-[13px] text-muted-foreground hover:bg-accent hover:text-foreground">
                Cancel
              </button>
              <button
                type="button"
                disabled={!reason}
                onClick={() => {
                  send(asking.id, asking.to, reason);
                  setAsking(null);
                }}
                className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-[13px] font-medium text-primary-foreground disabled:opacity-50"
              >
                Move
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
