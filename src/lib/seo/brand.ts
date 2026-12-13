// One FynoLabs brand for search engines and AI assistants (13 Dec 2026, Prashant: Google was
// correcting "FynoLabs" to another company's name). The Expert Hub points at the same Organization
// as fynolabs.si (same @id, name, logo and profiles), so both sites read as one company, and names
// itself "FynoLabs Experts". Facts only: nothing here that the main site does not already say.

export const BRAND = {
  name: "FynoLabs",
  alternateNames: ["Fyno Labs", "FynoLabs AI", "fynolabs.si"],
  hubName: "FynoLabs Experts",
  mainSite: "https://fynolabs.si/",
  orgId: "https://fynolabs.si/#org",
  logo: "https://fynolabs.si/logo-dark.png",
  email: "hello@fynolabs.si",
  sameAs: [
    "https://www.linkedin.com/company/fynolabs",
    "https://x.com/fynolabs",
    "https://www.instagram.com/fynolabs.ai",
    "https://www.threads.net/@fynolabs.ai",
    "https://www.youtube.com/@FynoLabs",
    "https://www.reddit.com/r/fynolabs",
  ],
} as const;

/** Organization + WebSite JSON-LD for the job board's home page. */
export function brandJsonLd(base: string): object {
  const site = base.replace(/\/+$/, "");
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": BRAND.orgId,
        name: BRAND.name,
        alternateName: [...BRAND.alternateNames],
        url: BRAND.mainSite,
        logo: BRAND.logo,
        email: BRAND.email,
        address: { "@type": "PostalAddress", addressRegion: "Uttar Pradesh", addressCountry: "IN" },
        sameAs: [...BRAND.sameAs, `${site}/`],
      },
      {
        "@type": "WebSite",
        "@id": `${site}/#website`,
        name: BRAND.hubName,
        alternateName: ["FynoLabs", "FynoLabs Jobs", "FynoLabs Expert Hub"],
        url: `${site}/`,
        description: "The FynoLabs job board and expert portal: remote AI training and evaluation work for engineers, scientists and domain experts.",
        inLanguage: "en",
        publisher: { "@id": BRAND.orgId },
      },
    ],
  };
}

/** Safe to put inside a <script> tag. */
export const jsonLdHtml = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");
