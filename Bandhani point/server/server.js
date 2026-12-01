// ============================================================
// server.js
// Kaam: Express backend. Saare API routes yahin hain.
// Import:
//   ./models  -> saare database models
//   ./utils   -> auth (login guard), makeToken, sendMail
// Chalta hai: npm run dev --prefix server
// ============================================================
const path = require("path");
const dotenv = require("dotenv");
dotenv.config({ path: path.resolve(__dirname, ".env") });
dotenv.config({ path: path.resolve(__dirname, "..", ".env") });
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const multer = require("multer");
const crypto = require("crypto");
const Razorpay = require("razorpay");
const {
  User, Product, Category, Cart, Wishlist, Address, Order,
  Payment, Review, Coupon, Return, Refund, OTP, Notification, Support,
} = require("./models");
const { auth, adminAuth, isAdminEmail, makeToken, sendMail } = require("./utils");
const { catalog } = require("./catalog"); // categories aur sub-categories ki list
const { loadCatalog, normalizeCatalogProduct } = require("./catalogData");

const app = express();

// ---------- MIDDLEWARE (har request ke beech ke helpers) ----------
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true,
  })
);
app.use(cookieParser());

// rawBody save karte hain, Razorpay webhook ki signature check ke liye chahiye
app.use(
  express.json({
    verify: (req, res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// ---------- HELPER FUNCTIONS ----------

function getProductImageBucket() {
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: "productImages",
  });
}

// wrap: har route ko try/catch mein lapet deta hai, error aaye to 500 bhej deta hai
const wrap = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (error) {
    res.status(500).json({ message: error.message || "Server error" });
  }
};

// User ka cart nikalo (products ki poori detail ke saath)
const getCart = async (userId) => {
  return Cart.findOne({ user: userId }).populate("items.product");
};

async function findProduct(productId) {
  const id = String(productId);
  let product = null;

  if (/^[a-f\d]{24}$/i.test(id)) {
    product = await Product.findById(id);
  }
  if (!product) {
    product = await Product.findOne({ externalId: id });
  }
  if (!product && /^women-wear-\d{4}$/.test(id)) {
    const index = Number(id.slice("women-wear-".length)) - 1;
    const products = loadCatalog();
    if (index >= 0 && index < products.length) {
      const catalogProduct = normalizeCatalogProduct(products[index], index);
      const { id: externalId, _id, ...productData } = catalogProduct;
      product = await Product.findOneAndUpdate(
        { externalId },
        { $setOnInsert: { ...productData, externalId } },
        { new: true, upsert: true, setDefaultsOnInsert: true }
      );
    }
  }

  return product;
}

// Cart ka total nikalo: Rs 499 se upar delivery free, warna Rs 49
const totals = (items) => {
  let subtotal = 0;
  items.forEach((item) => {
    if (item.product) {
      subtotal += item.product.price * item.quantity;
    }
  });

  const deliveryFree = subtotal >= 499 || subtotal === 0;
  const delivery = deliveryFree ? 0 : 49;

  return { subtotal: subtotal, delivery: delivery, total: subtotal + delivery };
};

// Mail bhejne ka safe tarika: mail fail ho jaye to bhi website na ruke
async function safeMail(to, subject, text) {
  try {
    await sendMail(to, subject, text);
  } catch (error) {
    console.error("Mail failed:", error.message);
  }
}

function logDevOtp(purpose, email, code) {
  if (process.env.NODE_ENV && process.env.NODE_ENV !== "development") {
    return;
  }
  console.log(`[DEV] ${purpose} OTP for ${email} is ${code}`);
}

async function sendOtpMail(to, subject, text) {
  const password = process.env.SMTP_PASS || process.env.SMTP_PASSWORD;
  const mailConfigured = process.env.SMTP_HOST && process.env.SMTP_USER && password;

  if (!mailConfigured) {
    if (!process.env.NODE_ENV || process.env.NODE_ENV === "development") {
      console.log("[DEV] OTP generated locally; no email was sent.");
      return false;
    }
    throw new Error("Email service is not configured");
  }

  try {
    await sendMail(to, subject, text);
  } catch (error) {
    if (!process.env.NODE_ENV || process.env.NODE_ENV === "development") {
      console.log("[DEV] OTP generated successfully. Use the code shown above; email was not sent.");
      return false;
    }
    console.error("OTP email delivery failed:", error.message);
    throw error;
  }

  console.log("otp sent succesfully");
  return true;
}

// ============================================================
// HEALTH, CATEGORIES, PRODUCTS
// ============================================================
app.get("/api/health", (req, res) => res.json({ status: "ok" }));

app.get(
  "/api/categories",
  wrap(async (req, res) => {
    res.json(await Category.find({ active: true }).sort({ name: 1 }));
  })
);

// Ek category ki sub-categories (jaise Electronics -> Mobiles, Headphones) aur har ek ke products ki ginti
// Products page ke left filter mein ye list dikhti hai
app.get(
  "/api/subcategories",
  wrap(async (req, res) => {
    const slug = String(req.query.category || "");
    const cat = catalog.find((c) => c.slug === slug);
    if (!cat) {
      return res.json({ category: null, subs: [] });
    }

    // Har sub-category mein kitne products hain
    const rows = await Product.aggregate([
      { $match: { active: true, category: slug, subcategory: { $exists: true, $ne: "" } } },
      { $group: { _id: "$subcategory", count: { $sum: 1 } } },
    ]);
    const counts = {};
    rows.forEach((row) => {
      counts[row._id] = row.count;
    });

    // Sirf wahi dikhao jinme products hain, catalog.js ke order mein
    const subs = cat.subs
      .filter((s) => counts[s.slug] > 0)
      .map((s) => ({ slug: s.slug, name: s.name, count: counts[s.slug] }));

    res.json({ category: { slug: cat.slug, name: cat.name }, subs: subs });
  })
);

// Home page ke "Shop by category" cards ka data
// Har category ke liye 4 tiles: sub-category ka naam + uska sabse popular product ki photo
app.get(
  "/api/home/categories",
  wrap(async (req, res) => {
    // Har (category, sub-category) ke liye sabse zyada reviews wale product ki photo
    const rows = await Product.aggregate([
      {
        $match: {
          active: true,
          subcategory: { $exists: true, $ne: "" },
          image: { $exists: true, $ne: "" },
        },
      },
      { $sort: { reviewCount: -1, rating: -1 } },
      {
        $group: {
          _id: { category: "$category", sub: "$subcategory" },
          image: { $first: "$image" },
        },
      },
    ]);
    const lookup = {};
    rows.forEach((row) => {
      lookup[row._id.category + "|" + row._id.sub] = row;
    });

    const cards = [];
    for (const cat of catalog) {
      let tiles = [];

      for (const sub of cat.subs) {
        const row = lookup[cat.slug + "|" + sub.slug];
        if (row && tiles.length < 4) {
          tiles.push({
            label: sub.name,
            image: row.image,
            to: "/products?category=" + cat.slug + "&sub=" + sub.slug,
          });
        }
      }

      // Sub-category ka data abhi nahi hai (import nahi hua) to category ke top products dikhao
      if (tiles.length === 0) {
        const top = await Product.find({ active: true, category: cat.slug })
          .sort({ reviewCount: -1, rating: -1 })
          .limit(4);
        tiles = top.map((p) => ({
          label: p.title.slice(0, 28),
          image: p.image,
          to: "/product/" + p._id,
        }));
      }

      if (tiles.length > 0) {
        cards.push({ slug: cat.slug, name: cat.name, tiles: tiles });
      }
    }

    res.json(cards);
  })
);

// Products list: search, filter, sort, page
app.get(
  "/api/products",
  wrap(async (req, res) => {
    const { q, category, sub, brand, min, max, rating, sort, page = 1 } = req.query;
    const filter = { active: true };

    // Search: title, brand ya description mein dhundho
    if (q) {
      filter.$or = [
        { title: { $regex: q, $options: "i" } },
        { brand: { $regex: q, $options: "i" } },
        { description: { $regex: q, $options: "i" } },
      ];
    }
    if (category) filter.category = category;
    if (sub) filter.subcategory = sub; // sub-category (jaise mobiles, headphones)
    if (brand) filter.brand = brand;

    // Price filter
    if (min || max) {
      filter.price = {
        ...(min ? { $gte: Number(min) } : {}),
        ...(max ? { $lte: Number(max) } : {}),
      };
    }
    if (rating) filter.rating = { $gte: Number(rating) };

    // Sorting
    let query = Product.find(filter);
    if (sort === "price-low") {
      query = query.sort({ price: 1 });
    } else if (sort === "price-high") {
      query = query.sort({ price: -1 });
    } else if (sort === "rating") {
      query = query.sort({ rating: -1 });
    } else if (sort === "newest") {
      query = query.sort({ createdAt: -1 });
    } else {
      query = query.sort({ featured: -1, createdAt: -1 });
    }

    // Pagination: ek page par 24 products
    const pageSize = 24;
    const [products, count] = await Promise.all([
      query.skip((Number(page) - 1) * pageSize).limit(pageSize),
      Product.countDocuments(filter),
    ]);

    res.json({ products: products, count: count, pages: Math.ceil(count / pageSize) });
  })
);

// Women-wear JSON bundle se seed-free read-only API
app.get(
  "/api/catalog",
  wrap(async (req, res) => {
    const { q, sub, min, max, rating, sort, page = 1 } = req.query;
    let products = loadCatalog().map(normalizeCatalogProduct);

    if (q) {
      const search = String(q).toLowerCase();
      products = products.filter((product) =>
        `${product.title} ${product.brand} ${product.description}`.toLowerCase().includes(search)
      );
    }
    if (sub) products = products.filter((product) => product.subcategory === sub);
    if (min) products = products.filter((product) => product.price >= Number(min));
    if (max) products = products.filter((product) => product.price <= Number(max));
    if (rating) products = products.filter((product) => product.rating >= Number(rating));

    if (sort === "price-low") products.sort((a, b) => a.price - b.price);
    if (sort === "price-high") products.sort((a, b) => b.price - a.price);
    if (sort === "rating") products.sort((a, b) => b.rating - a.rating);
    if (sort === "newest") products.reverse();

    const pageSize = 24;
    const pageNumber = Math.max(1, Number(page) || 1);
    const pages = Math.max(1, Math.ceil(products.length / pageSize));

    res.json({
      products: products.slice((pageNumber - 1) * pageSize, pageNumber * pageSize),
      count: products.length,
      pages,
    });
  })
);

app.get(
  "/api/catalog/:id",
  wrap(async (req, res) => {
    const index = loadCatalog().findIndex((item, position) =>
      `women-wear-${String(position + 1).padStart(4, "0")}` === req.params.id
    );
    if (index < 0) return res.status(404).json({ message: "Product not found" });
    res.json(normalizeCatalogProduct(loadCatalog()[index], index));
  })
);

// Ek product ki detail
app.get(
  "/api/products/:id",
  wrap(async (req, res) => {
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }
    res.json(product);
  })
);

// ============================================================
// AUTH (register, login, logout, me)
// ============================================================
// STEP 1 (register se pehle): email par 6 digit OTP bhejo
app.post(
  "/api/auth/send-otp",
  wrap(async (req, res) => {
    const email = (req.body.email || "").toLowerCase().trim();
    if (!email) {
      return res.status(400).json({ message: "Email is required" });
    }
    if (await User.findOne({ email })) {
      return res.status(409).json({ message: "Email already registered" });
    }

    // 6 digit random OTP
    const code = String(Math.floor(100000 + Math.random() * 900000));

    // Is email ka purana OTP hatao, naya 10 minute ke liye save karo
    await OTP.deleteMany({ email, purpose: "register" });
    await OTP.create({
      email,
      code,
      purpose: "register",
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });
    logDevOtp("Registration", email, code);

    let emailSent;
    try {
      emailSent = await sendOtpMail(
        email,
        "Your Bandhani Point verification OTP",
        `Your OTP is ${code}. It is valid for 10 minutes. Do not share it with anyone.`
      );
    } catch (error) {
      await OTP.deleteMany({ email, purpose: "register" });
      throw new Error("Could not send OTP email. Please try again.");
    }

    res.json({
      message: emailSent
        ? "OTP sent to your email"
        : "otp sent succesfully (check server console; no email was sent)",
    });
  })
);

// STEP 2: OTP ke saath register
app.post(
  "/api/auth/register",
  wrap(async (req, res) => {
    const { name, email, password, phone, otp } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: "Name, email and password are required" });
    }
    if (await User.findOne({ email })) {
      return res.status(409).json({ message: "Email already registered" });
    }

    // OTP check: sahi ho aur expire na hua ho
    const record = await OTP.findOne({
      email: email.toLowerCase().trim(),
      purpose: "register",
    });
    if (!otp || !record || record.code !== String(otp).trim() || record.expiresAt < new Date()) {
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }
    await OTP.deleteMany({ email: email.toLowerCase().trim(), purpose: "register" });

    const user = await User.create({ name, email, password, phone });

    // Account ban gaya: Thank you mail
    await safeMail(
      user.email,
      "Welcome to Bandhani Point",
      `Hi ${user.name}, thank you for creating your Bandhani Point account. Happy shopping!`
    );

    // Token cookie mein daal do
    res.cookie("rangrani_token", makeToken(user), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 7 * 86400000,
    });
    res.status(201).json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: isAdminEmail(user.email) ? "admin" : "customer",
      },
    });
  })
);

app.post(
  "/api/auth/login",
  wrap(async (req, res) => {
    const user = await User.findOne({ email: req.body.email });

    if (!user || !(await user.comparePassword(req.body.password))) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    res.cookie("rangrani_token", makeToken(user), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 7 * 86400000,
    });
    res.json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: isAdminEmail(user.email) ? "admin" : "customer",
      },
    });
  })
);

app.post("/api/auth/logout", (req, res) => {
  res.clearCookie("rangrani_token");
  res.json({ message: "Logged out" });
});

// "auth" laga hai, matlab login zaroori
app.get(
  "/api/auth/me",
  auth,
  wrap(async (req, res) => {
    res.json({
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      phone: req.user.phone,
      role: isAdminEmail(req.user.email) ? "admin" : "customer",
    });
  })
);

// ============================================================
// ADMIN
// ============================================================
app.get(
  "/api/admin/summary",
  adminAuth,
  wrap(async (req, res) => {
    const [products, activeProducts, orders, customers, lowStock, sales] = await Promise.all([
      Product.countDocuments({}),
      Product.countDocuments({ active: true }),
      Order.countDocuments({}),
      User.countDocuments({}),
      Product.countDocuments({ active: true, stock: { $lte: 5 } }),
      Order.aggregate([
        { $match: { paymentStatus: "paid", status: { $ne: "cancelled" } } },
        { $group: { _id: null, total: { $sum: "$total" } } },
      ]),
    ]);

    res.json({
      products,
      activeProducts,
      orders,
      customers,
      lowStock,
      sales: sales.length ? sales[0].total : 0,
    });
  })
);

app.get(
  "/api/admin/products",
  adminAuth,
  wrap(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = 30;
    const filter = {};
    const search = String(req.query.q || "").trim().slice(0, 100);

    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.title = { $regex: escaped, $options: "i" };
    }
    if (req.query.status === "active") filter.active = true;
    if (req.query.status === "inactive") filter.active = false;

    const [products, count] = await Promise.all([
      Product.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * pageSize).limit(pageSize),
      Product.countDocuments(filter),
    ]);
    res.json({ products, count, pages: Math.max(1, Math.ceil(count / pageSize)) });
  })
);

const adminImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, done) => {
    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!allowedTypes.includes(file.mimetype)) {
      return done(new Error("Choose a JPG, PNG, or WebP image"));
    }
    done(null, true);
  },
});

app.post("/api/admin/upload", adminAuth, (req, res, next) => {
  adminImageUpload.single("image")(req, res, async (error) => {
    if (error) {
      const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
      return res.status(status).json({ message: error.message });
    }
    if (!req.file) {
      return res.status(400).json({ message: "Choose an image to upload" });
    }

    const bytes = req.file.buffer;
    let extension = "";
    if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) {
      extension = ".jpg";
    } else if (
      bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    ) {
      extension = ".png";
    } else if (
      bytes.subarray(0, 4).toString() === "RIFF" &&
      bytes.subarray(8, 12).toString() === "WEBP"
    ) {
      extension = ".webp";
    }
    if (!extension) {
      return res.status(400).json({ message: "The uploaded file is not a valid JPG, PNG, or WebP image" });
    }

    const filename = crypto.randomBytes(16).toString("hex") + extension;
    try {
      const contentType = {
        ".jpg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
      }[extension];
      const uploadStream = getProductImageBucket().openUploadStream(filename, {
        contentType,
        metadata: { uploadedBy: req.user._id },
      });
      await new Promise((resolve, reject) => {
        uploadStream.once("error", reject);
        uploadStream.once("finish", resolve);
        uploadStream.end(bytes);
      });
      res.status(201).json({
        url: "/api/product-images/" + uploadStream.id.toString(),
      });
    } catch (storageError) {
      next(storageError);
    }
  });
});

app.get(
  "/api/product-images/:id",
  wrap(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid image id" });
    }

    const fileId = new mongoose.Types.ObjectId(req.params.id);
    const bucket = getProductImageBucket();
    const file = await bucket.find({ _id: fileId }).next();
    if (!file) return res.status(404).json({ message: "Image not found" });

    res.set("Content-Type", file.contentType || "application/octet-stream");
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Cache-Control", "public, max-age=31536000, immutable");
    const downloadStream = bucket.openDownloadStream(fileId);
    downloadStream.on("error", (error) => {
      console.error("Product image read failed:", error.message);
      if (!res.headersSent) {
        res.status(500).json({ message: "Could not read product image" });
      } else {
        res.destroy(error);
      }
    });
    downloadStream.pipe(res);
  })
);

function adminProductData(body, partial) {
  const data = {};
  const stringFields = ["title", "brand", "description", "category", "subcategory", "image"];
  stringFields.forEach((field) => {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      data[field] = String(body[field] || "").trim();
    }
  });
  if (partial && Object.prototype.hasOwnProperty.call(data, "title") && !data.title) {
    throw new Error("Product title is required");
  }

  ["price", "mrp", "stock"].forEach((field) => {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      const value = Number(body[field]);
      if (
        !Number.isFinite(value) ||
        value < 0 ||
        (field === "price" && value === 0) ||
        (field === "stock" && !Number.isInteger(value))
      ) {
        throw new Error(`Please enter a valid ${field}`);
      }
      data[field] = value;
    }
  });

  ["active", "featured"].forEach((field) => {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      if (typeof body[field] !== "boolean") throw new Error(`Please enter a valid ${field}`);
      data[field] = body[field];
    }
  });

  ["colors", "sizes"].forEach((field) => {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      if (!Array.isArray(body[field])) throw new Error(`Please enter a valid ${field}`);
      data[field] = body[field].map((item) => String(item).trim()).filter(Boolean);
    }
  });

  if (!partial && (!data.title || data.price === undefined || data.price <= 0)) {
    throw new Error("Product title and a price greater than zero are required");
  }
  return data;
}

app.post(
  "/api/admin/products",
  adminAuth,
  wrap(async (req, res) => {
    let data;
    try {
      data = adminProductData(req.body, false);
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
    res.status(201).json(await Product.create(data));
  })
);

app.patch(
  "/api/admin/products/:id",
  adminAuth,
  wrap(async (req, res) => {
    let data;
    try {
      data = adminProductData(req.body, true);
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
    if (!Object.keys(data).length) {
      return res.status(400).json({ message: "No product changes provided" });
    }

    const product = await Product.findByIdAndUpdate(req.params.id, { $set: data }, {
      new: true,
      runValidators: true,
    });
    if (!product) return res.status(404).json({ message: "Product not found" });
    res.json(product);
  })
);

app.get(
  "/api/admin/orders",
  adminAuth,
  wrap(async (req, res) => {
    const orders = await Order.find({})
      .populate("user", "name email")
      .sort({ createdAt: -1 })
      .limit(100);
    res.json(orders);
  })
);

app.patch(
  "/api/admin/orders/:id",
  adminAuth,
  wrap(async (req, res) => {
    const allowedStatuses = ["placed", "confirmed", "shipped", "delivered", "cancelled"];
    if (!allowedStatuses.includes(req.body.status)) {
      return res.status(400).json({ message: "Invalid order status" });
    }

    const order = await Order.findByIdAndUpdate(
      req.params.id,
      { $set: { status: req.body.status } },
      { new: true, runValidators: true }
    ).populate("user", "name email");
    if (!order) return res.status(404).json({ message: "Order not found" });
    res.json(order);
  })
);

// ============================================================
// CART
// ============================================================
app.get(
  "/api/cart",
  auth,
  wrap(async (req, res) => {
    let cart = await getCart(req.user._id);
    if (!cart) {
      cart = await Cart.create({ user: req.user._id, items: [] });
    }
    res.json({ items: cart.items, ...totals(cart.items) });
  })
);

// Cart mein product daalo
app.post(
  "/api/cart",
  auth,
  wrap(async (req, res) => {
    const { productId, quantity = 1 } = req.body;
    const product = await findProduct(productId);
    if (!product || product.stock < 1) {
      return res.status(404).json({ message: "Product unavailable" });
    }

    let cart = await Cart.findOne({ user: req.user._id });
    if (!cart) {
      cart = await Cart.create({ user: req.user._id, items: [] });
    }

    // Product cart mein pehle se hai to quantity badhao, warna naya daalo
    const found = cart.items.find((item) => item.product.toString() === product._id.toString());
    if (found) {
      found.quantity = Math.min(product.stock, found.quantity + Number(quantity));
    } else {
      cart.items.push({
        product: product._id,
        quantity: Math.min(product.stock, Number(quantity)),
      });
    }

    await cart.save();
    res.json({ message: "Added to cart" });
  })
);

// Quantity badlo
app.patch(
  "/api/cart/:productId",
  auth,
  wrap(async (req, res) => {
    const cart = await Cart.findOne({ user: req.user._id });
    const item = cart && cart.items.find((entry) => entry.product.toString() === req.params.productId);

    if (!item) {
      return res.status(404).json({ message: "Cart item not found" });
    }

    if (Number(req.body.quantity) <= 0) {
      cart.items = cart.items.filter((entry) => entry !== item);
    } else {
      item.quantity = Number(req.body.quantity);
    }

    await cart.save();
    res.json({ message: "Cart updated" });
  })
);

// Cart se item hatao
app.delete(
  "/api/cart/:productId",
  auth,
  wrap(async (req, res) => {
    const cart = await Cart.findOne({ user: req.user._id });
    if (cart) {
      cart.items = cart.items.filter((item) => item.product.toString() !== req.params.productId);
      await cart.save();
    }
    res.json({ message: "Removed" });
  })
);

// ============================================================
// WISHLIST
// ============================================================
app.get(
  "/api/wishlist",
  auth,
  wrap(async (req, res) => {
    let list = await Wishlist.findOne({ user: req.user._id }).populate("products");
    if (!list) {
      list = await Wishlist.create({ user: req.user._id, products: [] });
    }
    res.json(list.products.filter(Boolean));
  })
);

// Toggle: product wishlist mein hai to hatao, nahi hai to daalo
app.post(
  "/api/wishlist/:productId",
  auth,
  wrap(async (req, res) => {
    const product = await findProduct(req.params.productId);
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    let list = await Wishlist.findOne({ user: req.user._id });
    if (!list) {
      list = await Wishlist.create({ user: req.user._id, products: [] });
    }

    const id = product._id.toString();
    if (list.products.some((item) => item.toString() === id)) {
      list.products = list.products.filter((item) => item.toString() !== id);
    } else {
      list.products.push(product._id);
    }

    await list.save();

    // added: true = wishlist mein daala, false = wishlist se hataya
    const nowAdded = list.products.some((p) => p.toString() === id);
    res.json({ message: "Wishlist updated", added: nowAdded });
  })
);

// Wishlist se ek item hatao
app.delete(
  "/api/wishlist/:productId",
  auth,
  wrap(async (req, res) => {
    await Wishlist.updateOne(
      { user: req.user._id },
      { $pull: { products: req.params.productId } },
      { upsert: true }
    );
    res.json({ message: "Removed from wishlist" });
  })
);

// ============================================================
// ADDRESSES AND ORDERS LIST
// ============================================================
app.get(
  "/api/addresses",
  auth,
  wrap(async (req, res) => {
    // sort: pehla address hi "main address" hota hai (navbar aur checkout isi ko use karte hain)
    res.json(await Address.find({ user: req.user._id }).sort({ createdAt: 1 }));
  })
);

app.post(
  "/api/addresses",
  auth,
  wrap(async (req, res) => {
    const address = await Address.create({ ...req.body, user: req.user._id });
    res.status(201).json(address);
  })
);

app.get(
  "/api/orders",
  auth,
  wrap(async (req, res) => {
    res.json(
      await Order.find({ user: req.user._id }).populate("items.product").sort({ createdAt: -1 })
    );
  })
);

// ============================================================
// PROFILE (name, phone, address, password)
// ============================================================

// Text ko saaf karne ka helper: undefined ho to "" aur aage-peeche ke space hata do
const clean = (value) => String(value || "").trim();

// Name aur phone update karo
app.put(
  "/api/profile",
  auth,
  wrap(async (req, res) => {
    const name = clean(req.body.name);
    const phone = clean(req.body.phone);

    if (!name) {
      return res.status(400).json({ message: "Name is required" });
    }
    if (phone && !/^[0-9+\-\s]{7,15}$/.test(phone)) {
      return res.status(400).json({ message: "Please enter a valid phone number" });
    }

    req.user.name = name;
    req.user.phone = phone;
    await req.user.save();

    res.json({
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      phone: req.user.phone,
      role: isAdminEmail(req.user.email) ? "admin" : "customer",
    });
  })
);

// Main address update karo (address nahi hai to naya bana do)
app.put(
  "/api/profile/address",
  auth,
  wrap(async (req, res) => {
    const data = {
      name: clean(req.body.name),
      phone: clean(req.body.phone),
      line1: clean(req.body.line1),
      line2: clean(req.body.line2),
      city: clean(req.body.city),
      state: clean(req.body.state),
      pincode: clean(req.body.pincode),
    };

    if (!data.name || !data.phone || !data.line1 || !data.city || !data.state || !data.pincode) {
      return res.status(400).json({
        message: "Please fill name, phone, address line 1, city, state and pincode",
      });
    }
    if (!/^[0-9]{6}$/.test(data.pincode)) {
      return res.status(400).json({ message: "Pincode must be 6 digits" });
    }

    // User ka pehla address dhundho
    let address = await Address.findOne({ user: req.user._id }).sort({ createdAt: 1 });

    if (address) {
      address.set(data);
      await address.save();
    } else {
      address = await Address.create({ ...data, user: req.user._id, isDefault: true });
    }

    res.json(address);
  })
);

// Password badalne se pehle: email par OTP bhejo
app.post(
  "/api/profile/password/send-otp",
  auth,
  wrap(async (req, res) => {
    const email = req.user.email;
    const code = String(Math.floor(100000 + Math.random() * 900000));

    await OTP.deleteMany({ email, purpose: "password" });
    await OTP.create({
      email,
      code,
      purpose: "password",
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });
    logDevOtp("Password", email, code);

    let emailSent;
    try {
      emailSent = await sendOtpMail(
        email,
        "Your Bandhani Point password change OTP",
        `Your OTP to change your password is ${code}. It is valid for 10 minutes. If you did not request this, please ignore this email.`
      );
    } catch (error) {
      await OTP.deleteMany({ email, purpose: "password" });
      throw new Error("Could not send OTP email. Please try again.");
    }

    res.json({
      message: emailSent
        ? "OTP sent to your email"
        : "otp sent succesfully (check server console; no email was sent)",
    });
  })
);

// OTP sahi ho to naya password save karo
app.post(
  "/api/profile/password",
  auth,
  wrap(async (req, res) => {
    const { otp, newPassword } = req.body;

    if (!newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters" });
    }

    const record = await OTP.findOne({ email: req.user.email, purpose: "password" });
    if (!otp || !record || record.code !== String(otp).trim() || record.expiresAt < new Date()) {
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }

    // Password set karo (models.js ka pre-save apne aap hash kar dega)
    req.user.password = String(newPassword);
    await req.user.save();
    await OTP.deleteMany({ email: req.user.email, purpose: "password" });

    await safeMail(
      req.user.email,
      "Your Bandhani Point password was changed",
      "Your password was changed successfully. If this was not you, please contact support immediately."
    );

    res.json({ message: "Password updated" });
  })
);

// ============================================================
// ORDER BANANE KE HELPER FUNCTIONS
// ============================================================

// Cart se order banata hai (stock check karke)
async function createOrder(userId, paymentMethod) {
  const cart = await getCart(userId);
  if (!cart || !cart.items.length) {
    throw new Error("Your cart is empty");
  }

  for (const item of cart.items) {
    if (!item.product || item.product.stock < item.quantity) {
      throw new Error("Some products are out of stock");
    }
  }

  const price = totals(cart.items);

  const order = await Order.create({
    user: userId,
    items: cart.items.map((item) => ({
      product: item.product._id,
      title: item.product.title,
      image: item.product.image,
      price: item.product.price,
      quantity: item.quantity,
    })),
    subtotal: price.subtotal,
    delivery: price.delivery,
    total: price.total,
    paymentMethod: paymentMethod,
    paymentStatus: paymentMethod === "COD" ? "pending" : "created",
    status: "placed",
  });

  return { order, cart };
}

// Payment hone ke baad: stock kam karo, order paid karo, cart saaf karo, mail bhejo
async function finalizePaidOrder(order, payment) {
  // Pehle se paid hai to dobara kuch mat karo
  if (order.paymentStatus === "paid") {
    return order;
  }

  for (const item of order.items) {
    const updated = await Product.findOneAndUpdate(
      { _id: item.product, stock: { $gte: item.quantity } },
      { $inc: { stock: -item.quantity } },
      { new: true }
    );
    if (!updated) {
      throw new Error("Stock changed; contact support for this payment");
    }
  }

  order.paymentStatus = "paid";
  order.status = "confirmed";
  await order.save();

  await Payment.updateOne(
    { order: order._id },
    { $set: { status: "captured", razorpayPaymentId: payment.id, details: payment } },
    { upsert: true }
  );

  // Jo items kharide, unhe cart se hatao
  const cart = await Cart.findOne({ user: order.user });
  if (cart) {
    const purchased = order.items.map((item) => item.product.toString());
    cart.items = cart.items.filter((item) => !purchased.includes(item.product.toString()));
    await cart.save();
  }

  const user = await User.findById(order.user);
  if (user) {
    // Mail 1: online payment successful
    await safeMail(
      user.email,
      "Payment successful - Bandhani Point",
      `Your online payment of Rs ${order.total} was successful. Payment ID: ${payment.id}.`
    );

    // Mail 2: order successful
    await safeMail(
      user.email,
      "Your Bandhani Point order is successful",
      `Your order ${order._id} has been placed successfully. Total: Rs ${order.total}. Thank you for shopping!`
    );
  }

  return order;
}

// ============================================================
// COD ORDER
// ============================================================
app.post(
  "/api/orders/cod",
  auth,
  wrap(async (req, res) => {
    const { order, cart } = await createOrder(req.user._id, "COD");

    // Stock kam karo
    for (const item of order.items) {
      await Product.updateOne(
        { _id: item.product, stock: { $gte: item.quantity } },
        { $inc: { stock: -item.quantity } }
      );
    }

    // Cart khali karo
    cart.items = [];
    await cart.save();

    // Mail: order successful (COD)
    await safeMail(
      req.user.email,
      "Your Bandhani Point order is successful",
      `Your Cash on Delivery order ${order._id} has been placed successfully. Total: Rs ${order.total}. Thank you for shopping!`
    );
    res.status(201).json(order);
  })
);

// ============================================================
// RAZORPAY PAYMENTS
// ============================================================

// Step 0: Payment se pehle email par OTP bhejo
app.post(
  "/api/payments/send-otp",
  auth,
  wrap(async (req, res) => {
    const cart = await getCart(req.user._id);
    if (!cart || !cart.items.length) {
      return res.status(400).json({ message: "Your cart is empty" });
    }

    const price = totals(cart.items);
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const key = "payment:" + req.user._id; // OTP model ke email field mein save kar rahe hain

    await OTP.deleteMany({ email: key });
    await OTP.create({ email: key, code, expiresAt: new Date(Date.now() + 10 * 60 * 1000) });
    logDevOtp("Payment", req.user.email, code);

    let emailSent;
    try {
      emailSent = await sendOtpMail(
        req.user.email,
        "Bandhani Point payment confirmation OTP",
        `Your OTP to confirm payment of Rs ${price.total} is ${code}. It is valid for 10 minutes. Do not share it with anyone.`
      );
    } catch (error) {
      await OTP.deleteMany({ email: key });
      throw new Error("Could not send OTP email. Please try again.");
    }

    res.json({
      message: emailSent
        ? "OTP sent to your email"
        : "otp sent succesfully (check server console; no email was sent)",
      email: req.user.email,
    });
  })
);

// Step 1: OTP check karke Razorpay order banao
app.post(
  "/api/payments/create-order",
  auth,
  wrap(async (req, res) => {
    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
      return res.status(503).json({ message: "Razorpay keys are not configured" });
    }

    // Payment OTP sahi hona chahiye, tabhi aage badhenge
    const otpKey = "payment:" + req.user._id;
    const otpRecord = await OTP.findOne({ email: otpKey });
    const enteredOtp = String(req.body.otp || "").trim();
    if (!otpRecord || otpRecord.code !== enteredOtp || otpRecord.expiresAt < new Date()) {
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }
    await OTP.deleteMany({ email: otpKey });

    const { order } = await createOrder(req.user._id, "RAZORPAY");

    const razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });

    // Razorpay paise mein amount leta hai, isliye *100
    const rpOrder = await razorpay.orders.create({
      amount: Math.round(order.total * 100),
      currency: "INR",
      receipt: order._id.toString(),
    });

    order.razorpayOrderId = rpOrder.id;
    await order.save();

    await Payment.create({
      user: req.user._id,
      order: order._id,
      razorpayOrderId: rpOrder.id,
      amount: order.total,
      status: "created",
    });

    res.json({ key: process.env.RAZORPAY_KEY_ID, razorpayOrder: rpOrder, orderId: order._id });
  })
);

// Step 2: Payment ke baad signature verify karo
app.post(
  "/api/payments/verify",
  auth,
  wrap(async (req, res) => {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, orderId } = req.body;

    const order = await Order.findOne({ _id: orderId, user: req.user._id });
    if (!order || order.razorpayOrderId !== razorpay_order_id) {
      return res.status(404).json({ message: "Order not found" });
    }

    const expected = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    if (expected !== razorpay_signature) {
      return res.status(400).json({ message: "Payment signature verification failed" });
    }

    await finalizePaidOrder(order, { id: razorpay_payment_id, order_id: razorpay_order_id });
    res.json({ message: "Payment verified", orderId: order._id });
  })
);

// Razorpay khud server ko payment ki khabar deta hai (webhook)
app.post(
  "/api/payments/webhook",
  wrap(async (req, res) => {
    const signature = req.headers["x-razorpay-signature"];
    const expected = crypto
      .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET || "")
      .update(req.rawBody)
      .digest("hex");

    if (!signature || !process.env.RAZORPAY_WEBHOOK_SECRET || signature !== expected) {
      return res.status(400).send("Invalid webhook signature");
    }

    const event = req.body;

    if (event.event === "payment.captured") {
      const entity = event.payload.payment.entity;
      const order = await Order.findOne({ razorpayOrderId: entity.order_id });
      if (order) {
        await finalizePaidOrder(order, entity);
      }
    } else if (event.event === "payment.failed") {
      const entity = event.payload.payment.entity;
      await Payment.updateOne(
        { razorpayOrderId: entity.order_id },
        { $set: { status: "failed", details: entity } }
      );
      await Order.updateOne(
        { razorpayOrderId: entity.order_id, paymentStatus: { $ne: "paid" } },
        { $set: { paymentStatus: "failed" } }
      );
    }

    res.json({ received: true });
  })
);

// ============================================================
// REVIEWS, COUPONS, SUPPORT, NOTIFICATIONS, RETURNS, REFUNDS
// ============================================================
app.post(
  "/api/reviews",
  auth,
  wrap(async (req, res) => {
    const review = await Review.create({ ...req.body, user: req.user._id });

    // Product ki average rating dobara nikalo
    const reviews = await Review.find({ product: review.product });
    const rating = reviews.reduce((sum, item) => sum + item.rating, 0) / reviews.length;
    await Product.updateOne(
      { _id: review.product },
      { $set: { rating: rating, reviewCount: reviews.length } }
    );

    res.status(201).json(review);
  })
);

app.get(
  "/api/reviews/:productId",
  wrap(async (req, res) => {
    res.json(
      await Review.find({ product: req.params.productId })
        .populate("user", "name")
        .sort({ createdAt: -1 })
    );
  })
);

app.get(
  "/api/coupons/:code",
  wrap(async (req, res) => {
    const coupon = await Coupon.findOne({
      code: req.params.code.toUpperCase(),
      active: true,
      expiresAt: { $gt: new Date() },
    });
    if (!coupon) {
      return res.status(404).json({ message: "Coupon is invalid or expired" });
    }
    res.json(coupon);
  })
);

app.post(
  "/api/support",
  auth,
  wrap(async (req, res) => {
    res.status(201).json(await Support.create({ ...req.body, user: req.user._id }));
  })
);

app.get(
  "/api/notifications",
  auth,
  wrap(async (req, res) => {
    res.json(await Notification.find({ user: req.user._id }).sort({ createdAt: -1 }));
  })
);

app.post(
  "/api/returns",
  auth,
  wrap(async (req, res) => {
    res.status(201).json(await Return.create({ ...req.body, user: req.user._id }));
  })
);

app.post(
  "/api/refunds",
  auth,
  wrap(async (req, res) => {
    res.status(201).json(await Refund.create({ ...req.body, user: req.user._id }));
  })
);

// ============================================================
// SERVER START: pehle MongoDB se connect, phir port par sunna shuru
// ============================================================
const port = process.env.PORT || 8000;

mongoose
  .connect(process.env.MONGO_URI || "mongodb://127.0.0.1:27017/rangrani")
  .then(() => {
    app.listen(port, () => console.log(`Bandhani Point API running on ${port}`));
  })
  .catch((error) => {
    console.error("MongoDB connection failed:", error.message);
    process.exit(1);
  });
