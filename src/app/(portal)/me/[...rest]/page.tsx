import { notFound } from "next/navigation";

/** Any other /me/... address: the portal's own "not here" page, inside the portal frame. */
export default function UnknownPortalPage() {
  notFound();
}
