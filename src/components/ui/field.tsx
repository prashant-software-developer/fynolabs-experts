import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "./cn";

export function Field({
  label,
  hint,
  error,
  children,
  className,
  htmlFor,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  className?: string;
  htmlFor?: string;
}) {
  return (
    <div className={cn("min-w-0 space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="block text-[13px] font-medium text-foreground/80">
        {label}
      </label>
      {children}
      {/* `${htmlFor}-msg` lets the control point at its hint or error with aria-describedby. */}
      {error ? (
        <p id={htmlFor ? `${htmlFor}-msg` : undefined} className="text-xs text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={htmlFor ? `${htmlFor}-msg` : undefined} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn("control", className)} {...props} />;
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn("control", className)} {...props} />;
}

export function Select({
  className,
  options,
  placeholder,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & {
  options: readonly (string | { value: string; label: string; disabled?: boolean })[];
  placeholder?: string;
}) {
  return (
    <select className={cn("control", className)} {...props}>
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

/**
 * A checkbox with its label, on a line of its own (14 Dec 2026 UI review: as an inline element two
 * checkboxes, or a checkbox and a Save button, ran together on one line). A long label wraps beside it.
 */
export function Checkbox({ label, className, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode }) {
  return (
    <label className={cn("flex w-fit max-w-full cursor-pointer items-start gap-2 text-sm text-foreground/80", className)}>
      <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 rounded-sm border-input" {...props} />
      <span className="min-w-0">{label}</span>
    </label>
  );
}

/** Two fields side by side on wide screens (form fields only; pages stay single-column). */
export function FieldRow({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2">{children}</div>;
}

