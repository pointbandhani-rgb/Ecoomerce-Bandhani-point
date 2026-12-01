const fs = require("fs");
const path = require("path");

const sourcePath = path.join(__dirname, "women_wear_api_bundle", "women_wear_products_1000.json");

function getSubcategory(title) {
  if (/saree/i.test(title)) return "womens-sarees";
  if (/suit/i.test(title)) return "womens-suits";
  if (/poshak/i.test(title)) return "womens-poshak";
  return "womens-dresses";
}

function getBrand(title) {
  const match = title.match(/^(Red|Maroon|Yellow|Mustard|Pink|Rani Pink|Green|Blue|Purple|Orange|Black|White|Teal|Peach|Navy)\s+([A-Za-z-]+)\s+/i);
  return match ? match[2] : "Rajasthani Ethnic";
}

function getColor(title) {
  const match = title.match(/\b(Red|Maroon|Yellow|Mustard|Pink|Green|Blue|Purple|Orange|Black|White|Teal|Peach|Navy)\b/i);
  return match ? match[1] : "Multicolor";
}

function loadCatalog() {
  const source = JSON.parse(fs.readFileSync(sourcePath, "utf8"));
  return Array.isArray(source.products) ? source.products : [];
}

function normalizeCatalogProduct(item, index) {
  const price = 1299 + ((index * 137) % 3001);
  const mrp = price + 500 + ((index * 211) % 2501);
  const subcategory = getSubcategory(item.title);

  return {
    id: `women-wear-${String(index + 1).padStart(4, "0")}`,
    _id: `women-wear-${String(index + 1).padStart(4, "0")}`,
    title: item.title,
    brand: getBrand(item.title),
    category: "fashion",
    subcategory,
    price,
    mrp,
    rating: Number(item.rating) || 0,
    reviewCount: 20 + ((index * 47) % 480),
    image: item.image,
    images: [item.image],
    description: item.description || `${item.title}. A premium women's ethnic wear selection.`,
    stock: 10 + ((index * 13) % 40),
    featured: index < 24,
    active: true,
    colors: [getColor(item.title)],
    sizes: ["S", "M", "L", "XL", "XXL"],
  };
}

module.exports = { loadCatalog, normalizeCatalogProduct };
