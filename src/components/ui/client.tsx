"use client";
// Small interactive pieces. Everything else renders on the server.
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useFormStatus } from "react-dom";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { buttonClass } from "./button";
import { Spinner } from "./spinner";

/** While a side panel is open: Escape goes to `href` (closes it), and the page behind doesn't scroll. */
export function EscapeTo({ href }: { href: string }) {
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) router.push(href, { scroll: false });
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [href, router]);
  return null;
}

export function SubmitButton({
  children,
  pendingText,
  variant = "primary",
  size = "md",
  className,
  confirm,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  pendingText?: string;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
  confirm?: string;
  children: ReactNode;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      {...props}
      type="submit"
      disabled={pending || props.disabled}
      className={buttonClass(variant, size, className)}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) {
          e.preventDefault();
          return;
        }
        // React sends the clicked button's name/value through a temporary input tied to the form by
        // `form.id`. A field named "id" in the form shadows that property, so the value was lost (the
        // message reply's "I sent it" only saved a draft). In that case add the value ourselves.
        const button = e.currentTarget;
        const form = button.form;
        if (button.name && form && typeof form.id !== "string") {
          const field = document.createElement("input");
          field.type = "hidden";
          field.name = button.name;
          field.value = button.value;
          form.appendChild(field);
          setTimeout(() => field.remove(), 0);
        }
      }}
    >
      {pending ? (
        <>
          <Spinner className="h-3.5 w-3.5" />
          {pendingText && !/^[.…]+$/.test(pendingText) ? pendingText : children}
        </>
      ) : (
        children
      )}
    </button>
  );
}

/** Ticks or unticks every `name="ids"` checkbox of the same form (including ones linked with form="..."). */
export function SelectAll({ label = "Select all", form }: { label?: string; form?: string }) {
  return (
    <input
      type="checkbox"
      form={form}
      aria-label={label}
      data-select-all=""
      className="h-4 w-4 rounded-sm border-input align-middle"
      onChange={(e) => {
        const f = e.currentTarget.form;
        if (!f) return;
        const checked = e.currentTarget.checked;
        Array.from(f.elements).forEach((el) => {
          if (el instanceof HTMLInputElement && el.type === "checkbox" && el.name === "ids") el.checked = checked;
        });
      }}
    />
  );
}

/** A select that submits its form as soon as it changes (status pickers). */
export function AutoSubmitSelect(props: React.SelectHTMLAttributes<HTMLSelectElement> & { children: ReactNode }) {
  return <select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}

/**
 * A list filter in a toolbar (src/components/ui/toolbar.tsx): applies as soon as it changes. A filter
 * that is set reads darker, so the active ones stand out. Sized to its words.
 */
export function FilterSelect({
  name,
  defaultValue,
  options,
  placeholder,
  label,
  className,
  form,
}: {
  name: string;
  defaultValue?: string;
  options: readonly (string | { value: string; label: string; disabled?: boolean })[];
  placeholder?: string;
  label: string;
  className?: string;
  form?: string;
}) {
  const on = Boolean(defaultValue);
  return (
    <select
      name={name}
      form={form}
      defaultValue={defaultValue ?? ""}
      aria-label={label}
      title={label}
      onChange={(e) => e.currentTarget.form?.requestSubmit()}
      className={["control w-auto max-w-[15rem] min-w-0", on ? "border-foreground/30 font-medium text-foreground" : "text-foreground/75", className].filter(Boolean).join(" ")}
    >
      {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
      {options.map((o) => {
        const opt = typeof o === "string" ? { value: o, label: o } : o;
        return (
          <option key={opt.value} value={opt.value} disabled={"disabled" in opt ? opt.disabled : undefined}>
            {opt.label}
          </option>
        );
      })}
    </select>
  );
}

/** A <details> menu or popover that closes on a click outside it or on Escape (Columns, bulk actions, Save view). */
export function Popover({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const el = ref.current;
      if (el?.open && e.target instanceof Node && !el.contains(e.target)) el.open = false;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && ref.current?.open) ref.current.open = false;
    };
    // A form inside sent: close, so the menu doesn't sit over the page while it loads (the top bar shows progress).
    const onSubmit = (e: SubmitEvent) => {
      const el = ref.current;
      if (el?.open && e.target instanceof Node && el.contains(e.target)) window.setTimeout(() => (el.open = false), 0);
    };
    // Keep an opened panel on screen (9 Dec 2026 audit: the bulk bar's "More" opened past the right edge
    // of the window; panels anchored to a button near an edge ran off it). Phones use a fixed sheet,
    // pinned to the bottom of the screen (14 Dec 2026: placed at the button it could open off-screen).
    const fit = () => {
      const el = ref.current;
      const panel = el ? ([...el.children].find((c) => c.tagName !== "SUMMARY") as HTMLElement | undefined) : undefined;
      if (!el || !panel) return;
      panel.style.translate = "";
      if (!el.open || getComputedStyle(panel).position !== "absolute") return;
      const r = panel.getBoundingClientRect();
      const w = document.documentElement.clientWidth;
      let dx = r.right > w - 8 ? w - 8 - r.right : 0;
      if (r.left + dx < 8) dx = 8 - r.left;
      if (dx) panel.style.translate = `${Math.round(dx)}px 0`;
    };
    const details = ref.current;
    details?.addEventListener("toggle", fit);
    window.addEventListener("resize", fit);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    document.addEventListener("submit", onSubmit);
    return () => {
      details?.removeEventListener("toggle", fit);
      window.removeEventListener("resize", fit);
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("submit", onSubmit);
    };
  }, []);
  return (
    <details ref={ref} className={className}>
      {children}
    </details>
  );
}
