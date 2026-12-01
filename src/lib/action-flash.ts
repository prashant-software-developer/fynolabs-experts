// Small helpers for plain form actions: where to go back to, with a message (?ok= / ?error=).
import { safePath } from "@/lib/auth/account";

export const withFlash = (path: string, kind: "ok" | "error", msg: string) => {
  const clean = path.replace(/([?&])(ok|error)=[^&]*/g, "$1").replace(/[?&]+$/, "").replace(/\?&/, "?");
  return `${clean}${clean.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(msg)}`;
};

/** A same-site path from the form (returnTo), or the fallback. */
export function returnPath(fd: FormData, fallback: string): string {
  // safePath also refuses tabs, other control characters and encoded slashes ("/\t/evil.com" reads as //evil.com).
  return safePath(String(fd.get("returnTo") ?? "")) ?? fallback;
}

export const ids = (fd: FormData, key = "ids") => fd.getAll(key).map(String).filter(Boolean);
export const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();
