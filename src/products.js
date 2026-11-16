// Single source of truth for products. Edit here; the site and /api/status both read it.
// state "live": health-checked by the Worker and shown with a live status badge.
// state "soon": shown as "Coming soon", never probed. `cta` and `ctaHref` set the link.
export const PRODUCTS = [
  {
    id: "staxis",
    name: "STAXIS",
    tagline:
      "Managed IT and digital operations for growing businesses. We run your email, domains, hosting access, monitoring, data and AI workflows, with renewals, invoices and live service health in one client dashboard.",
    url: "https://staxis.zionstand.com",
    check: "https://staxis.zionstand.com",
    state: "live",
    cta: "Open STAXIS",
  },
  {
    id: "sitestand",
    name: "SiteStand",
    tagline:
      "Build a professional website or online shop in minutes with AI, on your own domain. Plans from ₦35k a year with the domain included, with social links, WhatsApp ordering and online payments built in.",
    url: "https://sitestand.zionstand.com",
    check: "https://sitestand.zionstand.com",
    state: "live",
    cta: "Open SiteStand",
  },
  {
    id: "academy",
    name: "Academy",
    tagline:
      "Practical courses on AI, automation and digital operations, taught from real client work. Free and paid lessons in video and text. Join the list to get first access.",
    url: "https://academy.zionstand.com",
    state: "soon",
    cta: "Join the waitlist",
    ctaHref: "/academy/#waitlist",
  },
];
