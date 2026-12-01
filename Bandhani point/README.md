# Bandhani Point — Women's ethnic wear marketplace

A full-stack learning marketplace starter with React, React Router, Axios, Express, MongoDB/Mongoose and Razorpay.

## Requirements
- Node.js 18+
- MongoDB running locally or a MongoDB Atlas connection
- Razorpay test keys for online payments (COD works without Razorpay keys)

## Windows PowerShell setup
1. Extract the ZIP.
2. Open PowerShell in the Bandhani Point project folder.
3. Run:
   ```powershell
   Copy-Item .env.example server/.env
   npm run install:all
   npm run seed
   npm run dev
   ```
4. Open http://localhost:5173

Backend: http://localhost:8000/api

## Razorpay setup
Add `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` to `server/.env`. Configure the Razorpay webhook URL as `https://YOUR_PUBLIC_DOMAIN/api/payments/webhook` and subscribe to `payment.captured` and `payment.failed`. Never put the secret in the client.

## Included
- Home, category/search listing, product detail, login, registration, cart, wishlist, checkout, orders and account pages
- Product search, category/brand/price/rating filters and sorting
- MongoDB models: User, Product, Category, Cart, Wishlist, Address, Order, Payment, Review, Coupon, Return, Refund, OTP, Notification and Support
- Cart/wishlist persistence, quantity changes, address management and COD checkout
- Razorpay order creation, server signature verification, webhook signature verification, idempotent payment update, stock decrement and purchased-cart-item clearing
- Seed catalog with sample products; replace/extend with your own supplier/API catalog
- Wishlist se "Add to Cart" karne par item apne aap wishlist se hat jata hai

## Important notes
This is a dedicated women's ethnic-wear storefront. Configure licensed product data and email/Razorpay credentials before production. Email confirmation is attempted only when SMTP credentials are configured. Payment webhooks require a publicly reachable HTTPS backend.

## Email setup (OTP + order/payment mails)
`server/.env` mein SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM bharo (Gmail ke liye App Password use karo).
Local development mein (`NODE_ENV` unset ya `development` ho) OTP backend terminal mein dikhaya jayega, email fail hone par bhi. Production mein OTP terminal mein nahi dikhaya jata.
Emails jo jaate hain:
1. Registration par 6 digit OTP
2. Account ban jaane par Welcome / Thank you mail
3. Order successful (COD aur online dono)
4. Online payment successful
SMTP na bhara ho to OTP server ke terminal mein print hota hai (testing ke liye).

## Admin panel
Set `ADMIN_EMAILS` in `server/.env` to a comma-separated list of administrator email addresses, for example `ADMIN_EMAILS=owner@example.com`. Those users must sign in through the regular login page; administrator access is not available through public sign-up unless the email is explicitly allowlisted. Open `/admin` to manage products, upload product images (JPG, PNG, or WebP up to 5 MB), product visibility, and order fulfillment statuses. Product images are stored in MongoDB GridFS (`productImages.files` and `productImages.chunks`); the product document stores their image URL. Admin API routes verify the signed-in account on the server.

## Sweet alerts aur payment OTP
- Online payment (Razorpay) se pehle email par OTP aata hai. OTP sahi daalne par hi payment khulti hai.
- Cart / wishlist / payment par notification popups (SweetAlert2 library, `client/src/alerts.js`).
- Account banne par aur order / payment hone par Thank you popup + email.
- Nayi library ke liye: `npm install --prefix client`

## Women-wear catalog
- Source: `server/women_wear_api_bundle/women_wear_products_1000.json`
- MongoDB API: `http://localhost:8000/api/products`
- MongoDB se seed karne ke liye: `npm run seed`

## Women-wear sub-categories and home page
- Categories aur sub-categories `server/catalog.js` mein hain.
- Home par hero cards `client/src/Storefront.jsx` ki `HERO_CARDS` list se aate hain.

## Email (OTP) check karna
`npm run test:mail` -> `server/.env` ke SMTP se test mail bhejta hai.
Local development mein OTP `server` ke terminal mein `[DEV] ... OTP ...` line par dikhega.

## Products / filter theek karne ke commands
- `npm run stats` -> category/sub-category ke hisaab se kitne products hain
- `npm run retag` -> purane bina sub-category wale products ko title ke words se sub-category dena
