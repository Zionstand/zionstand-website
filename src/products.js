// Single source of truth for products. Edit here; the site and /api/status both read it.
// status: "live" products are health-checked by the Worker. "soon" products are teasers.
export const PRODUCTS = [
  {
    id: "staxis",
    name: "STAXIS",
    tagline: "A Zionstand product.",
    url: "https://staxis.zionstand.com",
    check: "https://staxis.zionstand.com",
    state: "live",
  },
  {
    id: "sitestand",
    name: "Sitestand",
    tagline: "A Zionstand product.",
    url: "https://sitestand.zionstand.com",
    check: "https://sitestand.zionstand.com",
    state: "live",
  },
];
