// ============================================================
// seed.js
// Kaam: database mein sample categories, products aur coupon daalna
// Chalane ka tarika: npm run seed
// ============================================================
require("dotenv").config();
const mongoose = require("mongoose");
const { Product, Category, Coupon } = require("./models");
const { loadCatalog, normalizeCatalogProduct } = require("./catalogData");

// [naam, slug]
const categories = [
  ["Fashion", "fashion"],
];

async function seed() {
  // Database se connect
  await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/rangrani");

  await Category.deleteMany({});
  for (const [name, slug] of categories) {
    await Category.updateOne({ slug: slug }, { $set: { name: name, slug: slug, image: "" } }, { upsert: true });
  }

  const products = loadCatalog();
  const docs = products.map((item, index) => {
    const product = normalizeCatalogProduct(item, index);
    const { id, _id, ...databaseProduct } = product;
    return { ...databaseProduct, externalId: id };
  });

  // Purane products hatao, naye daalo
  await Product.deleteMany({});
  await Product.insertMany(docs);

  // Coupon WELCOME10 (10% off)
  await Coupon.updateOne(
    { code: "WELCOME10" },
    {
      $set: {
        code: "WELCOME10",
        type: "percent",
        value: 10,
        active: true,
        expiresAt: new Date("2030-12-31"),
      },
    },
    { upsert: true }
  );

  console.log("Seeded categories and sample catalog.");
  await mongoose.disconnect();
}

seed().catch((error) => {
  console.error(error);
  process.exit(1);
});
