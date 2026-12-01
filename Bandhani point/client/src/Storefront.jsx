// Dependencies
import React, { useEffect, useState } from "react";
import {
  Routes,
  Route,
  Link,
  useNavigate,
  useParams,
  useSearchParams,
  useLocation,
} from "react-router-dom";
import api, { resolveImageUrl } from "./client";
import { useShop } from "./shop";
import { ToastContainer } from "react-toastify";
import { toastSuccess, toastError, toastInfo } from "./alerts";
import VerifyModal from "./VerifyModal";
import AdminDashboard from "./AdminDashboard";

function getOtpSuccessMessage(response) {
  const message = response?.data?.message || "";
  if (/OTP generated for development|email is not configured|no email was sent/i.test(message)) {
    return "otp sent succesfully (check server console; no email was sent)";
  }
  return message || "otp sent succesfully";
}

// ============================================================
// HEADER (sabse upar ka bar)
// ============================================================
function Header() {
  const { user, cartCount, wishlistCount, setUser, address } = useShop();
  const [q, setQ] = useState("");
  const navigate = useNavigate();

  function logout() {
    api.post("/auth/logout").then(() => {
      setUser(null);
      navigate("/");
    });
  }

  function handleSearch(e) {
    e.preventDefault();
    navigate("/products?q=" + encodeURIComponent(q));
  }

  // "Deliver to" mein kya dikhana hai:
  // login nahi hai -> India, address nahi hai -> Add address, address hai -> City + Pincode
  let deliverText = "India";
  if (user && address) {
    deliverText = address.city + " " + address.pincode;
  } else if (user) {
    deliverText = "Add address";
  }

  return (
    <>
      <header className="top">
        <Link className="logo" to="/">
          <span className="brand-name">Bandhani</span>
          <span className="brand-accent">Point</span>
        </Link>

        <Link className="deliver" to={user ? "/account" : "/login"}>
          Deliver to
          <br />
          <b>{deliverText}</b>
        </Link>

        <form className="search" onSubmit={handleSearch}>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search sarees, suits & poshak"
          />
          <button>Search</button>
        </form>

        <Link className="headlink" to={user ? "/account" : "/login"}>
          Hello, {user ? user.name.split(" ")[0] : "sign in"}
          <b>Account & Lists</b>
        </Link>

        <Link className="headlink" to="/orders">
          Returns
          <br />
          <b>& Orders</b>
        </Link>

        <Link className="headlink" to="/wishlist">
          ♡ Wishlist <b>{wishlistCount}</b>
        </Link>

        {user?.role === "admin" && (
          <Link className="headlink" to="/admin">
            Admin <b>Dashboard</b>
          </Link>
        )}

        <Link className="cart" to="/cart">
          🛒 Cart <b>{cartCount}</b>
        </Link>

        {user && (
          <button className="logout" onClick={logout}>
            Logout
          </button>
        )}
      </header>

      <nav className="nav">
        <Link to="/products">☰ All</Link>
        <Link to="/products?sort=newest">New Releases</Link>
        <Link to="/products?sort=rating">Best Sellers</Link>
        <Link to="/products?category=fashion&sub=womens-sarees">Sarees</Link>
        <Link to="/products?category=fashion&sub=womens-suits">Suit Sets</Link>
        <Link to="/products?category=fashion&sub=womens-poshak">Rajputi Poshak</Link>
      </nav>
    </>
  );
}

// ============================================================
// FOOTER (sabse neeche ka hissa)
// ============================================================
function Footer() {
  function goToTop() {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <footer>
      <div className="backtop" onClick={goToTop}>
        Back to top
      </div>

      <div className="footgrid">
        <div>
          <b>Get to Know Us</b>
          <p>About Bandhani Point</p>
          <p>Our story</p>
          <p>Ethnic wear journal</p>
        </div>
        <div>
          <b>Connect With Us</b>
          <p>Instagram</p>
          <p>Facebook</p>
          <p>Contact</p>
        </div>
        <div>
          <b>Let Us Help You</b>
          <p>Your account</p>
          <p>Returns Centre</p>
          <p>Help</p>
        </div>
        <div className="footer-craft">
          <b>Hand crafted peace of Art</b>
          <p>All our items are handcrafted. Please dry clean only; each piece is a work of art.</p>
        </div>
      </div>

      <div className="footbottom">
        Bandhani Point <span>India</span>
        <p>Conditions of Use · Privacy Notice · © 2026 Bandhani Point</p>
      </div>
    </footer>
  );
}

// ============================================================
// PRODUCT CARD (ek product ka box)
// Use hota hai: Home, Products, Wishlist
//
// Props:
//   product       = product ka data
//   onAddedToCart = (optional) cart mein add hone ke BAAD chalne wala function
//                   Wishlist page isme "wishlist se hatao" wala function bhejta hai
// ============================================================
function ProductCard({ product, onAddedToCart, hideWishlistHeart = false }) {
  const { user, refreshCounts } = useShop();
  const navigate = useNavigate();

  function addToCart() {
    // login nahi hai to login page par bhejo
    if (!user) {
      navigate("/login");
      return;
    }

    api
      .post("/cart", { productId: product._id })
      .then(() => {
        refreshCounts();

        // agar parent ne function diya hai to ab chalao
        // (Wishlist page mein ye item ko wishlist se hata dega)
        if (onAddedToCart) {
          onAddedToCart(product._id);
          toastSuccess("Added to cart and removed from wishlist");
        } else {
          toastSuccess("Added to cart");
        }
      })
      .catch((e) => {
        toastError(e.response?.data?.message || "Could not add");
      });
  }

  function toggleWishlist() {
    if (!user) {
      navigate("/login");
      return;
    }

    api
      .post("/wishlist/" + product._id)
      .then((r) => {
        refreshCounts();
        if (r.data.added) {
          toastSuccess("Added to wishlist");
        } else {
          toastInfo("Removed from wishlist");
        }
      })
      .catch((e) => {
        toastError(e.response?.data?.message || "Could not update wishlist");
      });
  }

  return (
    <article className="product">
      {!hideWishlistHeart && (
        <button className="heart" onClick={toggleWishlist} aria-label="Toggle wishlist">
          ♡
        </button>
      )}

      <Link to={"/product/" + product._id}>
        <div className="productimg">
          {product.subcategory && (
            <span className="productbadge">
              {product.subcategory === "womens-sarees"
                ? "Saree"
                : product.subcategory === "womens-suits"
                  ? "Suit"
                  : "Poshak"}
            </span>
          )}
          <img src={resolveImageUrl(product.image)} alt={product.title} />
        </div>
        <h3>{product.title}</h3>
      </Link>

      <div className="rating">
        {"★".repeat(Math.max(1, Math.round(product.rating || 0)))}{"☆".repeat(Math.max(0, 5 - Math.round(product.rating || 0)))}{" "}
        <small>
          {product.rating} ({product.reviewCount})
        </small>
      </div>

      <div className="price">
        <b>₹{product.price?.toLocaleString("en-IN")}</b>{" "}
        <del>₹{product.mrp?.toLocaleString("en-IN")}</del>
      </div>

      <small className="delivery">FREE delivery on eligible orders</small>

      <button className="yellow" onClick={addToCart}>
        Add to Cart
      </button>
    </article>
  );
}

// ============================================================
// STATIC HOME HERO
// ============================================================
function HomeHero() {
  return (
    <section className="homehero">
      <div className="homeherocopy">
        <span>Rajasthani Elegance</span>
        <h1>Traditional looks,<br />made for today</h1>
        <p>Explore handpicked sarees, suit sets and royal Rajputi poshak.</p>
        <Link className="yellow" to="/products?category=fashion">
          Shop the collection
        </Link>
      </div>
      <div className="homeheroactions">
        <Link to="/products?category=fashion&sub=womens-sarees">
          <b>Sarees</b>
          <small>Timeless elegance</small>
        </Link>
        <Link to="/products?category=fashion&sub=womens-suits">
          <b>Suit Sets</b>
          <small>Festive favourites</small>
        </Link>
        <Link to="/products?category=fashion&sub=womens-poshak">
          <b>Rajputi Poshak</b>
          <small>Royal tradition</small>
        </Link>
      </div>
    </section>
  );
}

// ============================================================
// HOME PAGE  (route: /)
// ============================================================
function Home() {
  const [products, setProducts] = useState([]);

  useEffect(() => {
    api
      .get("/products", { params: { sort: "newest" } })
      .then((r) => setProducts(r.data.products))
      .catch(() => {});
  }, []);

  return (
    <>
      <HomeHero />

      <main className="page">
        <div className="sectionhead">
          <h2>Popular picks for you</h2>
          <Link to="/products">Explore all products</Link>
        </div>

        <div className="products">
          {products.slice(0, 12).map((p) => (
            <ProductCard key={p._id} product={p} />
          ))}
        </div>
      </main>
    </>
  );
}

// ============================================================
// PRODUCTS PAGE  (route: /products) - search, filter, sort
// ============================================================
function Products() {
  const [params] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [count, setCount] = useState(0);
  const [sort, setSort] = useState(params.get("sort") || "relevance");
  const [min, setMin] = useState(params.get("min") || "");
  const [max, setMax] = useState(params.get("max") || "");
  const [rating, setRating] = useState("");
  const [page, setPage] = useState(1); // abhi kaun sa page khula hai
  const [pages, setPages] = useState(1); // kul kitne pages hain
  const [subs, setSubs] = useState([]); // category ki sub-categories (Mobiles, Headphones...)
  const [categoryName, setCategoryName] = useState("");

  const category = params.get("category"); // URL se: ?category=electronics
  const sub = params.get("sub"); // URL se: &sub=mobiles

  // Category badle to uski sub-categories server se lao (left filter mein dikhti hain)
  useEffect(() => {
    if (!category) {
      setSubs([]);
      setCategoryName("");
      return;
    }
    api
      .get("/subcategories", { params: { category: category } })
      .then((r) => {
        setSubs(r.data.subs);
        setCategoryName(r.data.category ? r.data.category.name : "");
      })
      .catch(() => {});
  }, [category]);

  // URL badle (link se) to sort aur price bhi URL ke hisaab se set karo
  useEffect(() => {
    setSort(params.get("sort") || "relevance");
    setMin(params.get("min") || "");
    setMax(params.get("max") || "");
  }, [params]);

  // Search, filter ya sort badle to wapas page 1 par jao
  useEffect(() => {
    setPage(1);
  }, [params, sort, min, max, rating]);

  useEffect(() => {
    let cancelled = false; // purani request ka jawab baad mein aaye to use ignore karo

    api
      .get("/products", {
        params: {
          q: params.get("q"),
          category: params.get("category"),
          sub: params.get("sub"),
          sort: sort,
          min: min,
          max: max,
          rating: rating,
          page: page,
        },
      })
      .then((r) => {
        if (cancelled) return;
        setProducts(r.data.products);
        setCount(r.data.count);
        setPages(r.data.pages || 1);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [params, sort, min, max, rating, page]);

  // Next / Previous dabane par page badlo aur upar scroll karo
  function goToPage(number) {
    setPage(number);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function clearFilters() {
    setMin("");
    setMax("");
    setRating("");
  }

  let heading = "All Products";
  if (params.get("q")) {
    heading = 'Results for "' + params.get("q") + '"';
  } else if (sub && subs.length > 0) {
    const found = subs.find((s) => s.slug === sub);
    heading = (categoryName ? categoryName + " › " : "") + (found ? found.name : sub);
  } else if (category) {
    heading = categoryName || category;
  }

  return (
    <main className="listing">
      <aside className="filters">
        {/* Category ki sub-categories: Electronics par click karo to Mobiles, Headphones... dikhte hain */}
        {category && subs.length > 0 && (
          <div className="subcats">
            <h3>{categoryName || "Category"}</h3>
            <Link to={"/products?category=" + category} className={!sub ? "active" : ""}>
              All {categoryName}
            </Link>
            {subs.map((s) => (
              <Link
                key={s.slug}
                to={"/products?category=" + category + "&sub=" + s.slug}
                className={sub === s.slug ? "active" : ""}
              >
                {s.name} <small>({s.count})</small>
              </Link>
            ))}
          </div>
        )}

        <h3>Filter by</h3>

        <b>Price</b>
        <input
          placeholder="Min ₹"
          value={min}
          onChange={(e) => setMin(e.target.value)}
        />
        <input
          placeholder="Max ₹"
          value={max}
          onChange={(e) => setMax(e.target.value)}
        />

        <b>Customer rating</b>
        <select value={rating} onChange={(e) => setRating(e.target.value)}>
          <option value="">Any rating</option>
          <option value="4">4★ & above</option>
          <option value="3">3★ & above</option>
        </select>

        <button className="outline" onClick={clearFilters}>
          Clear filters
        </button>
      </aside>

      <section className="listcontent">
        <div className="listbar">
          <div>
            <h2>{heading}</h2>
            <small>{count} products</small>
          </div>

          <label>
            Sort by{" "}
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="relevance">Featured</option>
              <option value="price-low">Price: Low to High</option>
              <option value="price-high">Price: High to Low</option>
              <option value="rating">Customer Rating</option>
              <option value="newest">Newest Arrivals</option>
            </select>
          </label>
        </div>

        <div className="products">
          {products.map((p) => (
            <ProductCard key={p._id} product={p} />
          ))}
        </div>

        {products.length === 0 && (
          <p className="empty">No products found. Try another search or filter.</p>
        )}

        {pages > 1 && (
          <div className="pagination">
            <button
              className="outline"
              disabled={page <= 1}
              onClick={() => goToPage(page - 1)}
            >
              Previous
            </button>
            <span>
              Page {page} of {pages}
            </span>
            <button
              className="outline"
              disabled={page >= pages}
              onClick={() => goToPage(page + 1)}
            >
              Next
            </button>
          </div>
        )}
      </section>
    </main>
  );
}

// ============================================================
// PRODUCT DETAIL PAGE  (route: /product/:id)
// ============================================================
function ProductDetail() {
  const { id } = useParams();
  const [product, setProduct] = useState(null); // null = loading, false = not found
  const { user, refreshCounts } = useShop();
  const navigate = useNavigate();

  useEffect(() => {
    const endpoint = /^[a-f\d]{24}$/i.test(id) ? "/products/" : "/catalog/";
    api
      .get(endpoint + id)
      .then((r) => setProduct(r.data))
      .catch(() => setProduct(false));
  }, [id]);

  if (product === null) {
    return <p className="loading">Loading product…</p>;
  }
  if (product === false) {
    return <p className="empty">Product not found.</p>;
  }

  function addToCart() {
    if (!user) {
      navigate("/login");
      return;
    }
    api
      .post("/cart", { productId: id })
      .then(() => {
        refreshCounts();
        toastSuccess("Added to cart");
      })
      .catch((e) => {
        toastError(e.response?.data?.message || "Could not add");
      });
  }

  function addToWishlist() {
    if (!user) {
      navigate("/login");
      return;
    }
    api
      .post("/wishlist/" + id)
      .then((r) => {
        refreshCounts();
        if (r.data.added) {
          toastSuccess("Added to wishlist");
        } else {
          toastInfo("Removed from wishlist");
        }
      })
      .catch((e) => {
        toastError(e.response?.data?.message || "Could not update wishlist");
      });
  }

  const discount = product.mrp > product.price
    ? Math.round((1 - product.price / product.mrp) * 100)
    : 0;

  return (
    <main className="detail">
      <div className="detailimage">
        <img src={resolveImageUrl(product.image)} alt={product.title} />
      </div>

      <div className="detailinfo">
        <small>
          {product.brand} · {product.category}
        </small>
        <h1>{product.title}</h1>

        <div className="rating">
          ★★★★☆ {product.rating} ({product.reviewCount} ratings)
        </div>
        <hr />

        <div className="deal">Deal price</div>
        <div className="bigprice">
          ₹{product.price.toLocaleString("en-IN")}{" "}
          {product.mrp > 0 && <del>₹{product.mrp.toLocaleString("en-IN")}</del>}
        </div>
        {discount > 0 && <p className="green">{discount}% off</p>}

        <p>{product.description}</p>
        <p>✓ In stock: {product.stock} units</p>
        <p>FREE delivery on eligible orders</p>

        <button className="yellow wide" onClick={addToCart}>
          Add to Cart
        </button>
        <button className="outline wide" onClick={addToWishlist}>
          Add to Wishlist ♡
        </button>

        <h3>About this item</h3>
        <p>{product.description}</p>
      </div>
    </main>
  );
}

// ============================================================
// AUTH PAGE (Login + Register ek hi component)
// register={true} ho to Register, warna Login
// ============================================================
function AuthPage({ register = false }) {
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    phone: "",
    otp: "",
  });
  const [otpMessage, setOtpMessage] = useState("");
  const [otpError, setOtpError] = useState("");
  const { setUser } = useShop();
  const navigate = useNavigate();

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  // Register ke time: email par OTP bhejne wala button
  async function sendOtp() {
    setOtpMessage("");
    setOtpError("");
    if (!form.email) {
      setOtpError("Please enter your email first");
      return;
    }
    try {
      const response = await api.post("/auth/send-otp", { email: form.email });
      setOtpMessage(getOtpSuccessMessage(response));
    } catch (error) {
      setOtpError(error.response?.data?.message || "Could not send OTP. Is the server running?");
    }
  }

  function handleSubmit(e) {
    e.preventDefault();

    let url = "/auth/login";
    if (register) {
      url = "/auth/register";
    }

    api
      .post(url, form)
      .then((r) => {
        setUser(r.data.user);
        navigate("/");

        // Naya account banne par Thank you message (email par bhi welcome mail jata hai)
        if (register) {
          toastSuccess(
            "Account created! Welcome to Bandhani Point. A welcome email has been sent.",
            5
          );
        }
      })
      .catch((e) => {
        toastError(e.response?.data?.message || "Something went wrong. Please try again.");
      });
  }

  return (
    <main className="auth">
      <div className="authlogo">
        <Link to="/">
          <span className="brand-name">Bandhani</span>
          <span className="brand-accent">Point</span>
        </Link>
      </div>

      <form className="authbox" onSubmit={handleSubmit}>
        <h1>{register ? "Create account" : "Sign in"}</h1>

        {register && (
          <>
            <label>
              Your name
              <input
                name="name"
                value={form.name}
                onChange={handleChange}
                required
              />
            </label>
            <label>
              Mobile number
              <input name="phone" value={form.phone} onChange={handleChange} />
            </label>
          </>
        )}

        <label>
          Email
          <input
            type="email"
            name="email"
            value={form.email}
            onChange={handleChange}
            required
          />
        </label>

        <label>
          Password
          <input
            type="password"
            name="password"
            value={form.password}
            onChange={handleChange}
            minLength="6"
            required
          />
        </label>

        {register && (
          <>
            <button type="button" className="outline wide" onClick={sendOtp}>
              Send OTP to email
            </button>
            {otpMessage && <p className="otp-message">{otpMessage}</p>}
            {otpError && <p className="otp-message error">{otpError}</p>}
            <label>
              Email OTP
              <input
                name="otp"
                value={form.otp}
                onChange={handleChange}
                maxLength="6"
                required
              />
            </label>
          </>
        )}

        <button className="yellow wide">
          {register ? "Create your account" : "Continue"}
        </button>

        <p className="terms">
          By continuing, you agree to Bandhani Point's Terms of Use and Privacy
          Notice.
        </p>
        <hr />

        {register ? (
          <p>
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        ) : (
          <p>
            New to Bandhani Point? <Link to="/register">Create your account</Link>
          </p>
        )}
      </form>
    </main>
  );
}

// ============================================================
// CART PAGE  (route: /cart)
// ============================================================
function Cart() {
  const [data, setData] = useState(null); // null = loading, false = login nahi hai
  const { refreshCounts } = useShop();
  const navigate = useNavigate();

  function loadCart() {
    api
      .get("/cart")
      .then((r) => setData(r.data))
      .catch(() => setData(false));
  }

  useEffect(() => {
    loadCart();
  }, []);

  function updateQuantity(productId, quantity) {
    api.patch("/cart/" + productId, { quantity: quantity }).then(() => {
      loadCart();
      refreshCounts();
    });
  }

  function removeItem(productId) {
    api.delete("/cart/" + productId).then(() => {
      loadCart();
      refreshCounts();
    });
  }

  if (data === null) {
    return <p className="loading">Loading cart…</p>;
  }

  // cart ke andar kya dikhana hai, pehle decide kar lete hain
  let cartContent;
  if (data === false) {
    cartContent = (
      <p>
        Please <Link to="/login">sign in</Link> to view your cart.
      </p>
    );
  } else if (data.items.length === 0) {
    cartContent = <p>Your Bandhani Point shopping bag is empty.</p>;
  } else {
    cartContent = data.items.map((item) => (
      <div className="cartrow" key={item.product._id}>
        <img src={resolveImageUrl(item.product.image)} alt={item.product.title} />

        <div className="cartdesc">
          <Link to={"/product/" + item.product._id}>
            <b>{item.product.title}</b>
          </Link>
          <p className="green">In stock</p>

          <label>
            Qty{" "}
            <select
              value={item.quantity}
              onChange={(e) =>
                updateQuantity(item.product._id, Number(e.target.value))
              }
            >
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>{" "}
          <button className="linkbtn" onClick={() => removeItem(item.product._id)}>
            Delete
          </button>
        </div>

        <b>₹{(item.product.price * item.quantity).toLocaleString("en-IN")}</b>
      </div>
    ));
  }

  const itemCount = data?.items?.length || 0;
  const total = data?.total?.toLocaleString("en-IN") || 0;
  const delivery = data?.delivery || 0;

  return (
    <main className="cartpage">
      <section className="cartitems">
        <h1>Shopping Cart</h1>
        {cartContent}
      </section>

      <aside className="summary">
        <h3>Subtotal ({itemCount} items)</h3>
        <h2>₹{total}</h2>
        <small>Delivery: ₹{delivery}</small>
        <button
          className="yellow wide"
          disabled={itemCount === 0}
          onClick={() => navigate("/checkout")}
        >
          Proceed to Buy
        </button>
      </aside>
    </main>
  );
}

// ============================================================
// WISHLIST PAGE  (route: /wishlist)
// NAYA: Add to Cart karte hi item wishlist se hat jata hai
// ============================================================
function Wishlist() {
  const [items, setItems] = useState(null); // null = loading, false = login nahi hai
  const { refreshCounts } = useShop();

  function loadWishlist() {
    api
      .get("/wishlist")
      .then((r) => setItems(r.data))
      .catch(() => setItems(false));
  }

  useEffect(() => {
    loadWishlist();
  }, []);

  // Backend ka /wishlist/:id toggle hai.
  // Item wishlist mein hai to ye call use hata deta hai.
  // silent = true ho to alert nahi dikhata (jab Add to Cart se apne aap hat raha ho)
  function removeFromWishlist(productId, silent) {
    api
      .delete("/wishlist/" + productId)
      .then(() => {
        setItems((current) =>
          Array.isArray(current)
            ? current.filter((product) => product._id !== productId)
            : current
        );
        refreshCounts();
        if (!silent) {
          toastInfo("Removed from wishlist");
        }
      })
      .catch((e) => {
        toastError(e.response?.data?.message || "Could not remove from wishlist");
      });
  }

  // wishlist ke andar kya dikhana hai
  let content;
  if (items === null) {
    content = (
      <div className="wishlist-state wishlist-loading" role="status">
        <span className="wishlist-spinner" />
        <p>Loading your favourites...</p>
      </div>
    );
  } else if (items === false) {
    content = (
      <div className="wishlist-state">
        <div className="wishlist-state-icon">♡</div>
        <h2>Sign in to see your wishlist</h2>
        <p>Save your favourite styles and find them here whenever you return.</p>
        <Link className="wishlist-primary-button" to="/login">Sign in</Link>
      </div>
    );
  } else if (items.length === 0) {
    content = (
      <div className="wishlist-state">
        <div className="wishlist-state-icon">♡</div>
        <h2>Your wishlist is ready for something special</h2>
        <p>Explore our collection and tap the heart on any piece you love.</p>
        <Link className="wishlist-primary-button" to="/products">Explore products</Link>
      </div>
    );
  } else {
    content = (
      <div className="products wishlist-grid">
        {items.map((p) => (
          <div className="wishlist-item" key={p._id}>
            {/* onAddedToCart: cart mein add hote hi removeFromWishlist chalega */}
            <ProductCard
              product={p}
              onAddedToCart={(id) => removeFromWishlist(id, true)}
              hideWishlistHeart
            />
            <button
              className="wishlist-remove"
              onClick={() => removeFromWishlist(p._id)}
              aria-label={"Remove " + p.title + " from wishlist"}
            >
              <span aria-hidden="true">×</span> Remove
            </button>
          </div>
        ))}
      </div>
    );
  }

  return (
    <main className="page wishlist-page">
      <header className="wishlist-header">
        <div>
          <span className="wishlist-eyebrow">Your collection</span>
          <h1>Saved for later</h1>
        </div>
        {Array.isArray(items) && items.length > 0 && (
          <div className="wishlist-count">
            <strong>{items.length}</strong>
            <span>{items.length === 1 ? "piece" : "pieces"} saved</span>
          </div>
        )}
      </header>
      {content}
    </main>
  );
}

// ============================================================
// CHECKOUT PAGE  (route: /checkout)
// ============================================================
function Checkout() {
  const [addresses, setAddresses] = useState([]);
  const [form, setForm] = useState({
    name: "",
    phone: "",
    line1: "",
    line2: "",
    city: "",
    state: "",
    pincode: "",
  });
  const [method, setMethod] = useState("COD");
  const [cart, setCart] = useState(null);
  const [showOtp, setShowOtp] = useState(false); // true = OTP popup khula hai
  const [otpMessage, setOtpMessage] = useState("");
  const [otpError, setOtpError] = useState("");
  const navigate = useNavigate();
  const { refreshCounts, user, refreshAddress } = useShop();

  useEffect(() => {
    api
      .get("/addresses")
      .then((r) => setAddresses(r.data))
      .catch(() => {});

    api
      .get("/cart")
      .then((r) => setCart(r.data))
      .catch(() => {});
  }, []);

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  function saveAddress() {
    api
      .post("/addresses", form)
      .then((r) => {
        setAddresses([...addresses, r.data]);
        refreshAddress(); // navbar ka "Deliver to" update karo
        toastSuccess("Address saved");
      })
      .catch((e) => toastError(e.response?.data?.message || "Could not save address"));
  }

  // Cash on Delivery order
  function placeCodOrder() {
    api
      .post("/orders/cod", { addressId: addresses[0]._id })
      .then(() => {
        refreshCounts();
        toastSuccess(
          "Order placed successfully! Thank you for shopping with us. A confirmation email has been sent.",
          5
        );
        navigate("/orders");
      })
      .catch((e) => toastError(e.response?.data?.message || "Order failed"));
  }

  // Razorpay online payment
  // Step 1: email par OTP bhejo aur OTP popup kholo
  async function placeOnlineOrder() {
    setOtpMessage("");
    setOtpError("");
    try {
      const r = await api.post("/payments/send-otp");
      setOtpMessage(getOtpSuccessMessage(r));
      setShowOtp(true);
    } catch (e) {
      setOtpError(e.response?.data?.message || "Could not send OTP");
    }
  }

  // Step 2: OTP popup mein OTP daalne par ye chalta hai
  // OTP galat ho to error throw hota hai aur popup mein dikhta hai
  async function confirmOtpAndPay(otp) {
    const r = await api.post("/payments/create-order", { otp: otp });
    setShowOtp(false);
    openRazorpay(r.data);
  }

  // Popup ka "Resend OTP" button
  function resendOtp() {
    return api.post("/payments/send-otp");
  }

  // Step 3: OTP sahi hone par Razorpay payment window kholo
  function openRazorpay(data) {
    const options = {
      key: data.key,
      amount: data.razorpayOrder.amount,
      currency: "INR",
      name: "Bandhani Point",
      description: "Marketplace purchase",
      order_id: data.razorpayOrder.id,

      // payment hone ke baad ye function chalta hai
      handler: function (response) {
        api
          .post("/payments/verify", { ...response, orderId: data.orderId })
          .then(() => {
            refreshCounts();
            toastSuccess(
              "Payment successful! Your order is confirmed. Thank you for shopping with us.",
              5
            );
            navigate("/orders");
          })
          .catch((e) =>
            toastError(e.response?.data?.message || "Could not verify the payment")
          );
      },

      // user ne Razorpay popup band kar diya
      modal: {
        ondismiss: function () {
          toastInfo("Payment cancelled");
        },
      },

      prefill: {
        name: addresses[0].name,
        contact: addresses[0].phone,
      },
      theme: { color: "#ffd814" },
    };

    try {
      // window.Razorpay index.html ki script se aata hai
      const checkout = new window.Razorpay(options);
      checkout.open();
    } catch (e) {
      toastError("Could not open the payment window");
    }
  }

  function handlePay() {
    if (!user) {
      navigate("/login");
      return;
    }
    if (addresses.length === 0) {
      toastError("Please add a delivery address first");
      return;
    }
    if (method === "COD") {
      placeCodOrder();
    } else {
      placeOnlineOrder();
    }
  }

  return (
    <main className="checkout">
      <section>
        <h1>Checkout</h1>

        <h2>1. Delivery address</h2>
        {addresses.map((a) => (
          <label className="address" key={a._id}>
            <input
              type="radio"
              name="address"
              defaultChecked={a === addresses[0]}
            />
            <span>
              <b>{a.name}</b> · {a.line1}, {a.city}, {a.state} - {a.pincode}
              <br />
              {a.phone}
            </span>
          </label>
        ))}

        <h3>Add a delivery address</h3>
        <div className="addressform">
          {Object.keys(form).map((key) => (
            <input
              key={key}
              name={key}
              placeholder={
                key === "line1" ? "Address line" : key[0].toUpperCase() + key.slice(1)
              }
              value={form[key]}
              onChange={handleChange}
            />
          ))}
        </div>
        <button className="outline" onClick={saveAddress}>
          Save address
        </button>

        <hr />

        <h2>2. Payment method</h2>
        <label className="address">
          <input
            type="radio"
            checked={method === "COD"}
            onChange={() => setMethod("COD")}
          />{" "}
          Cash on Delivery
        </label>
        <label className="address">
          <input
            type="radio"
            checked={method === "RAZORPAY"}
            onChange={() => setMethod("RAZORPAY")}
          />{" "}
          Pay online with Razorpay (UPI / Cards / Net Banking)
        </label>
      </section>

      <aside className="summary">
        <h3>Order Summary</h3>
        <p>Items: ₹{cart?.subtotal || 0}</p>
        <p>Delivery: ₹{cart?.delivery || 0}</p>
        <h2>Total: ₹{cart?.total || 0}</h2>
        <button className="yellow wide" onClick={handlePay}>
          Place your order
        </button>
        {otpError && <p className="otp-message error">{otpError}</p>}
        <small>Online payments are confirmed only after server verification.</small>
      </aside>

      {showOtp && (
        <VerifyModal
          title="Confirm payment"
          email={user?.email}
          confirmText="Verify & pay"
          initialInfo={otpMessage}
          getSuccessMessage={getOtpSuccessMessage}
          onConfirm={confirmOtpAndPay}
          onResend={resendOtp}
          onCancel={() => {
            setShowOtp(false);
            toastInfo("Payment cancelled");
          }}
        />
      )}
    </main>
  );
}

// ============================================================
// ORDERS PAGE  (route: /orders)
// ============================================================
function Orders() {
  const [orders, setOrders] = useState(null); // null = loading, false = login nahi hai

  useEffect(() => {
    api
      .get("/orders")
      .then((r) => setOrders(r.data))
      .catch(() => setOrders(false));
  }, []);

  let content;
  if (orders === null) {
    content = <p>Loading…</p>;
  } else if (orders === false) {
    content = (
      <p>
        Please <Link to="/login">sign in</Link> to see orders.
      </p>
    );
  } else if (orders.length === 0) {
    content = <p>No orders yet.</p>;
  } else {
    content = orders.map((o) => (
      <div className="order" key={o._id}>
        <b>Order #{o._id}</b>
        <span>
          {o.status} · Payment: {o.paymentStatus}
        </span>
        <h3>₹{o.total}</h3>
        {o.items.map((i) => (
          <p key={i._id}>
            {i.title} × {i.quantity}
          </p>
        ))}
      </div>
    ));
  }

  return (
    <main className="page">
      <h1>Your Orders</h1>
      {content}
    </main>
  );
}

// ============================================================
// ACCOUNT / PROFILE PAGE  (route: /account)
// 3 hisse: 1) Personal details  2) Address  3) Password change (email OTP ke saath)
// ============================================================

// Address form ke fields: [key, label]
const ADDRESS_FIELDS = [
  ["name", "Full name"],
  ["phone", "Phone number"],
  ["line1", "Address line 1"],
  ["line2", "Address line 2 (optional)"],
  ["city", "City"],
  ["state", "State"],
  ["pincode", "Pincode"],
];

function Account() {
  const { user, setUser, address, refreshAddress } = useShop();

  const [profile, setProfile] = useState({ name: "", phone: "" });
  const [addr, setAddr] = useState({
    name: "",
    phone: "",
    line1: "",
    line2: "",
    city: "",
    state: "",
    pincode: "",
  });
  const [pw, setPw] = useState({ newPassword: "", confirmPassword: "" });
  const [showOtp, setShowOtp] = useState(false); // true = password OTP popup khula hai
  const [passwordOtpMessage, setPasswordOtpMessage] = useState("");
  const [otpError, setOtpError] = useState("");

  // User milte hi personal details form bharo
  // (address abhi tak save nahi hai to naam aur phone address form mein bhi daal do)
  useEffect(() => {
    if (user) {
      setProfile({ name: user.name || "", phone: user.phone || "" });
      setAddr((old) => ({
        ...old,
        name: old.name || user.name || "",
        phone: old.phone || user.phone || "",
      }));
    }
  }, [user]);

  // Saved address milte hi address form bharo
  useEffect(() => {
    if (address) {
      setAddr({
        name: address.name || "",
        phone: address.phone || "",
        line1: address.line1 || "",
        line2: address.line2 || "",
        city: address.city || "",
        state: address.state || "",
        pincode: address.pincode || "",
      });
    }
  }, [address]);

  // ---------- 1) Personal details ----------
  function saveProfile(e) {
    e.preventDefault();
    api
      .put("/profile", profile)
      .then((r) => {
        setUser(r.data);
        toastSuccess("Profile updated");
      })
      .catch((e) => toastError(e.response?.data?.message || "Could not update profile"));
  }

  // ---------- 2) Address ----------
  function handleAddressChange(e) {
    setAddr({ ...addr, [e.target.name]: e.target.value });
  }

  function saveAddress(e) {
    e.preventDefault();
    api
      .put("/profile/address", addr)
      .then(() => {
        refreshAddress(); // navbar ka "Deliver to" bhi badal jayega
        toastSuccess("Address updated");
      })
      .catch((e) => toastError(e.response?.data?.message || "Could not update address"));
  }

  // ---------- 3) Password ----------
  // Step 1: password check karo aur email par OTP bhejo
  function startPasswordChange(e) {
    e.preventDefault();
    setOtpError("");

    if (pw.newPassword.length < 6) {
      setOtpError("Password must be at least 6 characters");
      return;
    }
    if (pw.newPassword !== pw.confirmPassword) {
      setOtpError("Passwords do not match");
      return;
    }

    api
      .post("/profile/password/send-otp")
      .then((r) => {
        setOtpError("");
        setPasswordOtpMessage(getOtpSuccessMessage(r));
        setShowOtp(true);
      })
      .catch((e) => setOtpError(e.response?.data?.message || "Could not send OTP"));
  }

  // Step 2: OTP daalne par naya password save karo (galat OTP ka error popup mein dikhta hai)
  function confirmPasswordChange(otp) {
    return api
      .post("/profile/password", { otp: otp, newPassword: pw.newPassword })
      .then(() => {
        setShowOtp(false);
        setPw({ newPassword: "", confirmPassword: "" });
        toastSuccess("Password updated successfully");
      });
  }

  function resendPasswordOtp() {
    return api.post("/profile/password/send-otp");
  }

  // Login nahi hai to sign in ka link dikhao
  if (!user) {
    return (
      <main className="page">
        <h1>Your Profile</h1>
        <p>
          Please <Link to="/login">sign in</Link> to view your profile.
        </p>
      </main>
    );
  }

  return (
    <main className="page">
      <h1>Your Profile</h1>

      <div className="profilegrid">
        {/* ---------- 1) Personal details ---------- */}
        <section className="profilecard">
          <h2>Personal details</h2>
          <form onSubmit={saveProfile}>
            <label>
              Full name
              <input
                value={profile.name}
                onChange={(e) => setProfile({ ...profile, name: e.target.value })}
              />
            </label>

            <label>
              Email
              <input value={user.email} disabled />
            </label>
            <small>Email cannot be changed.</small>

            <label>
              Phone number
              <input
                value={profile.phone}
                onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                placeholder="10 digit mobile number"
              />
            </label>

            <button className="yellow">Save details</button>
          </form>
        </section>

        {/* ---------- 2) Address ---------- */}
        <section className="profilecard">
          <h2>Delivery address</h2>
          <form onSubmit={saveAddress}>
            {ADDRESS_FIELDS.map((field) => (
              <label key={field[0]}>
                {field[1]}
                <input
                  name={field[0]}
                  value={addr[field[0]]}
                  onChange={handleAddressChange}
                />
              </label>
            ))}
            <button className="yellow">Save address</button>
          </form>
        </section>

        {/* ---------- 3) Password ---------- */}
        <section className="profilecard">
          <h2>Change password</h2>
          <form onSubmit={startPasswordChange}>
            <label>
              New password
              <input
                type="password"
                value={pw.newPassword}
                onChange={(e) => setPw({ ...pw, newPassword: e.target.value })}
              />
            </label>

            <label>
              Confirm new password
              <input
                type="password"
                value={pw.confirmPassword}
                onChange={(e) => setPw({ ...pw, confirmPassword: e.target.value })}
              />
            </label>

            <small>We will send an OTP to your email to confirm the change.</small>
            <br />
            <button className="yellow">Send OTP & update</button>
            {otpError && <p className="otp-message error">{otpError}</p>}
          </form>
        </section>
      </div>

      <p>
        <Link to="/orders">View your orders</Link>
      </p>

      {showOtp && (
        <VerifyModal
          title="Confirm password change"
          email={user.email}
          confirmText="Update password"
          initialInfo={passwordOtpMessage}
          getSuccessMessage={getOtpSuccessMessage}
          onConfirm={confirmPasswordChange}
          onResend={resendPasswordOtp}
          onCancel={() => setShowOtp(false)}
        />
      )}
    </main>
  );
}

// Root route table for the storefront.
function Storefront() {
  const location = useLocation();
  const adminPage = location.pathname.startsWith("/admin");

  return (
    <>
      {/* Saare notifications (toast) yahin dikhte hain */}
      <ToastContainer position="top-right" autoClose={2500} theme="light" />

      {!adminPage && <Header />}

      <Routes>
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="/" element={<Home />} />
        <Route path="/products" element={<Products />} />
        <Route path="/product/:id" element={<ProductDetail />} />
        <Route path="/login" element={<AuthPage />} />
        <Route path="/register" element={<AuthPage register />} />
        <Route path="/cart" element={<Cart />} />
        <Route path="/wishlist" element={<Wishlist />} />
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/orders" element={<Orders />} />
        <Route path="/account" element={<Account />} />
        <Route
          path="*"
          element={
            <main className="page">
              <h1>Page not found</h1>
              <Link to="/">Go home</Link>
            </main>
          }
        />
      </Routes>

      {!adminPage && <Footer />}
    </>
  );
}

export default Storefront;
