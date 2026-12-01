// ============================================================
// stats.js
// Kaam: database mein kitne products hain, ye category aur sub-category ke hisaab se dikhana
// Chalane ka tarika (project ke main folder se):  npm run stats
// ============================================================
require("dotenv").config();
const mongoose = require("mongoose");
const { Product } = require("./models");
const { catalog } = require("./catalog");

async function run() {
  await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/rangrani");
  console.log("Database: " + mongoose.connection.name + " (" + mongoose.connection.host + ")");

  const total = await Product.countDocuments({});
  const withSub = await Product.countDocuments({ subcategory: { $exists: true, $ne: "" } });
  const imported = await Product.countDocuments({ externalId: { $exists: true } });

  console.log("Kul products: " + total);
  console.log("SerpApi se aaye hue: " + imported);
  console.log("Sub-category wale: " + withSub + " | bina sub-category ke: " + (total - withSub));

  for (const cat of catalog) {
    const catCount = await Product.countDocuments({ category: cat.slug });
    console.log("\n" + cat.name + ": " + catCount);

    for (const sub of cat.subs) {
      const n = await Product.countDocuments({ category: cat.slug, subcategory: sub.slug });
      console.log("   " + sub.name + ": " + n);
    }
  }

  await mongoose.disconnect();
}

run().catch((error) => {
  console.error("Error: " + error.message);
  process.exit(1);
});
