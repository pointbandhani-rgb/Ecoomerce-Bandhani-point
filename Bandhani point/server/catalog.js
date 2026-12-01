// ============================================================
// Women-wear categories and sub-categories
// ============================================================
const catalog = [
  {
    name: "Women",
    slug: "fashion",
    subs: [
      { slug: "womens-sarees", name: "Sarees", query: "women saree", priority: 1,
        keywords: ["sarees?"] },
      { slug: "womens-suits", name: "Suit Sets", query: "women ethnic suit", priority: 2,
        keywords: ["suits?"] },
      { slug: "womens-poshak", name: "Rajputi Poshak", query: "rajasthani poshak", priority: 3,
        keywords: ["poshak"] },
      { slug: "womens-dresses", name: "Dresses", query: "women dress", priority: 4,
        keywords: ["dress(es)?"] },
    ],
  },
];

module.exports = { catalog };
