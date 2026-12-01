// ============================================================
// testMail.js
// Kaam: ek test email bhejke check karna ki SMTP (server/.env) sahi hai ya nahi
// Ye utils.js ka wahi sendMail use karta hai jo OTP bhejta hai. SMTP ka code badla nahi hai.
//
// Chalane ka tarika (project ke main folder se):
//   npm run test:mail
// Mail aapko apne hi SMTP_USER email par aayegi.
// ============================================================
const path = require("path");
const dotenv = require("dotenv");
dotenv.config({ path: path.resolve(__dirname, ".env") });
dotenv.config({ path: path.resolve(__dirname, "..", ".env") });
const { sendMail } = require("./utils");

async function run() {
  const missing = [];
  if (!process.env.SMTP_HOST) missing.push("SMTP_HOST");
  if (!process.env.SMTP_USER) missing.push("SMTP_USER");
  if (!process.env.SMTP_PASS && !process.env.SMTP_PASSWORD) {
    missing.push("SMTP_PASS or SMTP_PASSWORD");
  }

  if (missing.length > 0) {
    console.log("server/.env mein ye khali hain: " + missing.join(", "));
    console.log("Jab tak ye khali hain, OTP email par nahi jayega, sirf terminal mein dikhega.");
    process.exit(1);
  }

  // Test mail apne hi email par
  const to = process.argv[2] || process.env.SMTP_USER;
  console.log("Test mail bhej rahe hain: " + to);

  try {
    await sendMail(to, "Bandhani Point test mail", "Agar ye mail mil gayi to SMTP sahi chal raha hai.");
    console.log("Mail bhej di gayi. Inbox aur Spam folder dono dekho.");
  } catch (error) {
    console.log("Mail fail hui: " + error.message);
  }
}

run();
