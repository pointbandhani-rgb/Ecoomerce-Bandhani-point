// ============================================================
// utils.js
// Kaam: login token banana, login check karna (auth), email bhejna
// Kaun use karta hai: server.js
// ============================================================
const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");
const { User } = require("./models"); // models.js se User

function isAdminEmail(email) {
  const adminEmails = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

  return adminEmails.includes(String(email || "").trim().toLowerCase());
}

// Login ke baad user ko ek token dete hain (7 din chalta hai)
function makeToken(user) {
  return jwt.sign(
    { id: user._id },
    process.env.JWT_SECRET || "development_secret_change_me",
    { expiresIn: "7d" }
  );
}

// auth = guard (chowkidar). Jin routes par laga hai, wahan login zaroori hai.
async function auth(req, res, next) {
  try {
    // Token pehle cookie mein dhundho, nahi mila to Authorization header mein
    let token = req.cookies.rangrani_token;
    if (!token && req.headers.authorization) {
      token = req.headers.authorization.split(" ")[1];
    }

    if (!token) {
      return res.status(401).json({ message: "Please login first" });
    }

    // Token sahi hai ya nahi check karo
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || "development_secret_change_me"
    );

    // Token ke andar ki id se user dhundho
    req.user = await User.findById(decoded.id);
    if (!req.user) {
      return res.status(401).json({ message: "User not found" });
    }

    // Sab sahi hai, aage badho
    next();
  } catch (error) {
    res.status(401).json({ message: "Authentication required" });
  }
}

function adminAuth(req, res, next) {
  auth(req, res, () => {
    if (!isAdminEmail(req.user.email)) {
      return res.status(403).json({ message: "Admin access required" });
    }
    next();
  });
}

// Email bhejne wala function (sirf tab chalta hai jab .env mein SMTP details ho)
async function sendMail(to, subject, text) {
  const password = process.env.SMTP_PASS || process.env.SMTP_PASSWORD;
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !password) {
    throw new Error("Email service is not configured");
  }

  const port = Number(process.env.SMTP_PORT || 587);
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: password,
    },
  });

  const result = await transporter.sendMail({
    from: process.env.MAIL_FROM || process.env.EMAIL_FROM || process.env.SMTP_USER,
    to: to,
    subject: subject,
    text: text,
  });

  if (!result.accepted.length) {
    throw new Error("SMTP server did not accept the email");
  }

  return result;
}

module.exports = { auth, adminAuth, isAdminEmail, makeToken, sendMail };
