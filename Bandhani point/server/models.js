// ============================================================
// models.js
// Kaam: MongoDB ki saari collections (tables) ka structure yahan define hai.
// Kaun use karta hai: server.js, seed.js, utils.js (require karke)
// ============================================================
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs"); // password ko hash (secret code) banane ke liye
const { Schema } = mongoose;

// ---------- USER ----------
const userSchema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, unique: true, required: true, lowercase: true },
    password: { type: String, required: true },
    phone: String,
    role: { type: String, enum: ["customer"], default: "customer" },
  },
  { timestamps: true }
);

// User save hone se pehle password hash kar do (sirf jab password badla ho)
userSchema.pre("save", async function () {
  if (this.isModified("password")) {
    this.password = await bcrypt.hash(this.password, 10);
  }
});

// Login ke time password check karne wala function
userSchema.methods.comparePassword = function (password) {
  return bcrypt.compare(password, this.password);
};

// ---------- PRODUCT ----------
const productSchema = new Schema(
  {
    title: { type: String, required: true },
    brand: String,
    description: String,
    category: { type: String, index: true },
    // subcategory: category ke andar ka hissa, jaise electronics ke andar "mobiles" ya "headphones"
    subcategory: { type: String, index: true },
    image: String,
    images: [String],
    price: Number,
    mrp: Number,
    rating: { type: Number, default: 0 },
    reviewCount: { type: Number, default: 0 },
    stock: { type: Number, default: 0 },
    featured: Boolean,
    colors: [String],
    sizes: [String],
    specifications: Schema.Types.Mixed,
    active: { type: Boolean, default: true },
    // Import kiye hue products ke liye: bahar ka id aur seller ka link
    externalId: { type: String, index: true },
    sourceUrl: String,
  },
  { timestamps: true }
);

// ---------- CATEGORY ----------
const categorySchema = new Schema({
  name: String,
  slug: String,
  image: String,
  active: { type: Boolean, default: true },
});

// ---------- CART ----------
const cartSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", unique: true },
    items: [
      {
        product: { type: Schema.Types.ObjectId, ref: "Product" },
        quantity: { type: Number, default: 1 },
      },
    ],
  },
  { timestamps: true }
);

// ---------- WISHLIST ----------
const wishlistSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", unique: true },
    products: [{ type: Schema.Types.ObjectId, ref: "Product" }],
  },
  { timestamps: true }
);

// ---------- ADDRESS ----------
const addressSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User" },
    name: String,
    phone: String,
    line1: String,
    line2: String,
    city: String,
    state: String,
    pincode: String,
    isDefault: Boolean,
  },
  { timestamps: true }
);

// ---------- ORDER ----------
const orderSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User" },
    items: [
      {
        product: { type: Schema.Types.ObjectId, ref: "Product" },
        title: String,
        image: String,
        price: Number,
        quantity: Number,
      },
    ],
    subtotal: Number,
    delivery: Number,
    total: Number,
    paymentMethod: String,
    paymentStatus: String,
    status: String,
    razorpayOrderId: String,
  },
  { timestamps: true }
);

// ---------- PAYMENT ----------
const paymentSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User" },
    order: { type: Schema.Types.ObjectId, ref: "Order" },
    razorpayOrderId: String,
    razorpayPaymentId: String,
    amount: Number,
    status: String,
    details: Schema.Types.Mixed,
  },
  { timestamps: true }
);

// ---------- REVIEW ----------
const reviewSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User" },
    product: { type: Schema.Types.ObjectId, ref: "Product" },
    rating: Number,
    title: String,
    comment: String,
  },
  { timestamps: true }
);

// ---------- COUPON ----------
const couponSchema = new Schema({
  code: String,
  type: String,
  value: Number,
  active: Boolean,
  expiresAt: Date,
});

// ---------- RETURN ----------
const returnSchema = new Schema(
  {
    user: Schema.Types.ObjectId,
    order: Schema.Types.ObjectId,
    reason: String,
    status: { type: String, default: "requested" },
  },
  { timestamps: true }
);

// ---------- REFUND ----------
const refundSchema = new Schema(
  {
    user: Schema.Types.ObjectId,
    order: Schema.Types.ObjectId,
    amount: Number,
    status: { type: String, default: "requested" },
  },
  { timestamps: true }
);

// ---------- OTP ----------
const otpSchema = new Schema(
  {
    email: String,
    code: String,
    // purpose: "register" (account banate time) ya "payment" (online payment se pehle)
    purpose: { type: String, default: "register" },
    // verified: payment OTP sahi daal diya gaya to true
    verified: { type: Boolean, default: false },
    expiresAt: Date,
  },
  { timestamps: true }
);

// ---------- NOTIFICATION ----------
const notificationSchema = new Schema(
  {
    user: Schema.Types.ObjectId,
    title: String,
    message: String,
    read: Boolean,
  },
  { timestamps: true }
);

// ---------- SUPPORT ----------
const supportSchema = new Schema(
  {
    user: Schema.Types.ObjectId,
    subject: String,
    message: String,
    status: { type: String, default: "open" },
  },
  { timestamps: true }
);

// Helper: model pehle se bana ho to wahi use karo, warna naya banao
// (nodemon restart par "model already exists" error se bachata hai)
const model = (name, schema) => mongoose.models[name] || mongoose.model(name, schema);

// Saare models bahar bhej rahe hain taaki dusri files require kar sakein
module.exports = {
  User: model("User", userSchema),
  Product: model("Product", productSchema),
  Category: model("Category", categorySchema),
  Cart: model("Cart", cartSchema),
  Wishlist: model("Wishlist", wishlistSchema),
  Address: model("Address", addressSchema),
  Order: model("Order", orderSchema),
  Payment: model("Payment", paymentSchema),
  Review: model("Review", reviewSchema),
  Coupon: model("Coupon", couponSchema),
  Return: model("Return", returnSchema),
  Refund: model("Refund", refundSchema),
  OTP: model("OTP", otpSchema),
  Notification: model("Notification", notificationSchema),
  Support: model("Support", supportSchema),
};
