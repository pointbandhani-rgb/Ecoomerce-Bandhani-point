// ============================================================
// retag.js
// Kaam: jin products ki sub-category nahi hai (purane import wale), unhe title ke
//       words (catalog.js ke "keywords") dekhkar sahi sub-category mein daalna.
//
// Ye FREE hai (SerpApi ka koi credit nahi lagta) aur sirf bina sub-category wale products badalta hai.
// Chalane ka tarika (project ke main folder se):  npm run retag
//
// Dhyan do: ye title ke words se andaza lagata hai, isliye kabhi-kabhi koi product galat
// ya bina sub-category ke reh sakta hai. Wo "All" mein dikhta rahega.
// ============================================================
require("dotenv").config();
const mongoose = require("mongoose");
const { Product } = require("./models");
const { catalog } = require("./catalog");

async function run() {
  await mongoose.connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/rangrani");

  let totalTagged = 0;
  let totalLeft = 0;

  for (const cat of catalog) {
    // Rules: priority ke hisaab se (chhota number pehle check hota hai)
    const rules = cat.subs
      .filter((s) => s.keywords && s.keywords.length > 0)
      .slice()
      .sort((a, b) => (a.priority || 5) - (b.priority || 5))
      .map((s) => ({
        slug: s.slug,
        name: s.name,
        regex: new RegExp("\\b(?:" + s.keywords.join("|") + ")\\b", "i"),
      }));

    // Is category ke wo products jinki sub-category nahi hai
    const products = await Product.find({
      category: cat.slug,
      $or: [{ subcategory: null }, { subcategory: "" }],
    }).select("title");

    const counts = {};
    let left = 0;

    for (const product of products) {
      const rule = rules.find((r) => r.regex.test(product.title));

      if (rule) {
        await Product.updateOne({ _id: product._id }, { $set: { subcategory: rule.slug } });
        counts[rule.name] = (counts[rule.name] || 0) + 1;
        totalTagged++;
      } else {
        left++;
        totalLeft++;
      }
    }

    console.log("\n" + cat.name + ": " + products.length + " bina sub-category wale products the");
    Object.keys(counts).forEach((name) => {
      console.log("   " + name + ": +" + counts[name]);
    });
    console.log("   abhi bhi bina sub-category: " + left);
  }

  console.log("\nKul " + totalTagged + " products ko sub-category mil gayi. " + totalLeft + " abhi bhi bina sub-category ke hain.");
  await mongoose.disconnect();
}

run().catch((error) => {
  console.error("Error: " + error.message);
  process.exit(1);
});
