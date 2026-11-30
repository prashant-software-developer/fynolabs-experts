import Link from "next/link";
import { PortalEmpty } from "@/components/portal/page";
import { buttonClass } from "@/components/ui/button";

/** A portal address that doesn't exist: said inside the portal (rail and all), with the way back. */
export default function PortalNotFound() {
  return (
    <PortalEmpty
      title="This page isn't here"
      description="The link may be wrong, or the page has moved. Everything you need is in the menu."
      action={
        <Link href="/me" className={buttonClass("secondary", "sm")}>
          Go to Home
        </Link>
      }
    />
  );
}
