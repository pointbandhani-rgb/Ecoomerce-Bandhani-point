import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api, { resolveImageUrl } from "./client";
import { useShop } from "./shop";

function AdminDashboard() {
  const { user, setUser } = useShop();
  const navigate = useNavigate();
  const [authReady, setAuthReady] = useState(Boolean(user));
  const [authError, setAuthError] = useState("");
  const [section, setSection] = useState("overview");
  const [summary, setSummary] = useState(null);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [productPage, setProductPage] = useState(1);
  const [productPages, setProductPages] = useState(1);
  const [productSearch, setProductSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [productForm, setProductForm] = useState(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [loadingSection, setLoadingSection] = useState(false);
  const [notice, setNotice] = useState("");
  const [pageError, setPageError] = useState("");
  const [categories, setCategories] = useState([]);
  const [subcategories, setSubcategories] = useState([]);

  useEffect(() => {
    let active = true;
    if (user) {
      setAuthReady(true);
      return () => {
        active = false;
      };
    }

    api
      .get("/auth/me")
      .then((response) => {
        if (active) {
          setUser(response.data);
          setAuthReady(true);
        }
      })
      .catch(() => {
        if (active) {
          setAuthError("Sign in with an administrator account to continue.");
          setAuthReady(true);
        }
      });

    return () => {
      active = false;
    };
  }, [user, setUser]);

  useEffect(() => {
    if (user?.role !== "admin") return;
    api
      .get("/admin/summary")
      .then((response) => setSummary(response.data))
      .catch((error) =>
        setPageError(error.response?.data?.message || "Could not load dashboard summary.")
      );
  }, [user]);

  useEffect(() => {
    if (user?.role !== "admin") return;
    api
      .get("/categories")
      .then((response) => setCategories(response.data))
      .catch(() => setCategories([]));
  }, [user]);

  useEffect(() => {
    if (!productForm?.category) {
      setSubcategories([]);
      return;
    }

    let active = true;
    api
      .get("/subcategories", { params: { category: productForm.category } })
      .then((response) => {
        if (active) setSubcategories(response.data.subs || []);
      })
      .catch(() => {
        if (active) setSubcategories([]);
      });

    return () => {
      active = false;
    };
  }, [productForm?.category]);

  useEffect(() => {
    if (user?.role !== "admin") return;
    if (section !== "products" && section !== "orders") return;

    let active = true;
    setLoadingSection(true);
    setPageError("");
    const request =
      section === "products"
        ? api.get("/admin/products", {
            params: { page: productPage, q: productSearch },
          })
        : api.get("/admin/orders");

    request
      .then((response) => {
        if (!active) return;
        if (section === "products") {
          setProducts(response.data.products);
          setProductPages(response.data.pages);
        } else {
          setOrders(response.data);
        }
      })
      .catch((error) => {
        if (active) {
          setPageError(error.response?.data?.message || "Could not load this section.");
        }
      })
      .finally(() => {
        if (active) setLoadingSection(false);
      });

    return () => {
      active = false;
    };
  }, [user, section, productPage, productSearch]);

  async function refreshSummary() {
    const response = await api.get("/admin/summary");
    setSummary(response.data);
  }

  async function logout() {
    try {
      await api.post("/auth/logout");
      setUser(null);
      navigate("/");
    } catch (error) {
      setPageError(error.response?.data?.message || "Could not sign out.");
    }
  }

  function startProductForm(product) {
    setProductForm(
      product
        ? {
            _id: product._id,
            title: product.title || "",
            brand: product.brand || "",
            category: product.category || "fashion",
            subcategory: product.subcategory || "",
            price: product.price ?? "",
            mrp: product.mrp ?? "",
            stock: product.stock ?? 0,
            image: product.image || "",
            description: product.description || "",
            featured: Boolean(product.featured),
            active: product.active !== false,
          }
        : {
            title: "",
            brand: "",
            category: "fashion",
            subcategory: "womens-sarees",
            price: "",
            mrp: "",
            stock: 0,
            image: "",
            description: "",
            featured: false,
            active: true,
          }
    );
    setPageError("");
  }

  function handleProductChange(event) {
    const { name, value, type, checked } = event.target;
    if (name === "category") {
      setProductForm((current) => ({
        ...current,
        category: value,
        subcategory: "",
      }));
      return;
    }
    setProductForm((current) => ({
      ...current,
      [name]: type === "checkbox" ? checked : value,
    }));
  }

  async function uploadProductImage(event) {
    const input = event.currentTarget;
    const file = input.files && input.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append("image", file);
    setUploadingImage(true);
    setPageError("");
    try {
      const response = await api.post("/admin/upload", formData);
      const apiBase = new URL(api.defaults.baseURL, window.location.origin);
      const imageUrl = new URL(response.data.url, apiBase).toString();
      setProductForm((current) => ({ ...current, image: imageUrl }));
      setNotice("Image uploaded. Save the product to keep it.");
    } catch (error) {
      setPageError(error.response?.data?.message || "Could not upload image.");
    } finally {
      setUploadingImage(false);
      input.value = "";
    }
  }

  async function saveProduct(event) {
    event.preventDefault();
    setSavingProduct(true);
    setPageError("");
    try {
      const { _id, ...data } = productForm;
      if (_id) {
        await api.patch("/admin/products/" + _id, data);
        setNotice("Product changes saved.");
      } else {
        await api.post("/admin/products", data);
        setNotice("Product added to the catalog.");
        setProductPage(1);
        setProductSearch("");
        setSearchInput("");
      }
      setProductForm(null);
      const response = await api.get("/admin/products", {
        params: {
          page: _id ? productPage : 1,
          q: _id ? productSearch : "",
        },
      });
      setProducts(response.data.products);
      setProductPages(response.data.pages);
      await refreshSummary();
    } catch (error) {
      setPageError(error.response?.data?.message || "Could not save product.");
    } finally {
      setSavingProduct(false);
    }
  }

  async function toggleProduct(product) {
    setPageError("");
    try {
      const response = await api.patch("/admin/products/" + product._id, {
        active: !product.active,
      });
      setProducts((current) =>
        current.map((item) => (item._id === product._id ? response.data : item))
      );
      setNotice(response.data.active ? "Product is now visible in the store." : "Product hidden from the store.");
      await refreshSummary();
    } catch (error) {
      setPageError(error.response?.data?.message || "Could not update product visibility.");
    }
  }

  async function updateOrderStatus(orderId, status) {
    setPageError("");
    try {
      const response = await api.patch("/admin/orders/" + orderId, { status });
      setOrders((current) =>
        current.map((order) => (order._id === orderId ? response.data : order))
      );
    } catch (error) {
      setPageError(error.response?.data?.message || "Could not update order status.");
    }
  }

  if (!authReady) {
    return <main className="admin-loading">Checking administrator access...</main>;
  }
  if (!user) {
    return (
      <main className="admin-gate">
        <h1>Administrator sign in required</h1>
        <p>{authError || "Please sign in to manage Bandhani Point."}</p>
        <Link className="yellow" to="/login">Sign in</Link>
      </main>
    );
  }
  if (user.role !== "admin") {
    return (
      <main className="admin-gate">
        <h1>Access restricted</h1>
        <p>This account does not have administrator access.</p>
        <Link className="outline" to="/">Return to the store</Link>
      </main>
    );
  }

  return (
    <main className="admin-shell">
      <aside className="admin-sidebar">
        <Link className="admin-brand" to="/">
          <span>Bandhani</span> Point
          <small>STORE ADMIN</small>
        </Link>
        <div className="admin-menu-label">WORKSPACE</div>
        {[
          ["overview", "Overview"],
          ["products", "Products"],
          ["orders", "Orders"],
        ].map(([value, label]) => (
          <button
            key={value}
            className={section === value ? "admin-nav active" : "admin-nav"}
            onClick={() => {
              setSection(value);
              setPageError("");
              setNotice("");
            }}
          >
            <span className="admin-nav-dot">{value === "overview" ? "◫" : value === "products" ? "◇" : "▤"}</span>
            {label}
          </button>
        ))}
        <div className="admin-sidebar-bottom">
          <span className="admin-avatar">{user.name?.slice(0, 1).toUpperCase() || "A"}</span>
          <div className="admin-user-label"><b>{user.name}</b><small>Administrator</small></div>
          <button className="admin-signout" onClick={logout}>Sign out</button>
        </div>
      </aside>

      <section className="admin-main">
        <header className="admin-topbar">
          <div>
            <span className="admin-eyebrow">BANDHANI POINT / ADMIN</span>
            <h1>{section === "overview" ? "Store overview" : section === "products" ? "Products" : "Orders"}</h1>
          </div>
          <Link className="admin-store-link" to="/">View storefront <span>↗</span></Link>
        </header>

        {notice && <div className="admin-notice">{notice}<button onClick={() => setNotice("")}>×</button></div>}
        {pageError && <div className="admin-error">{pageError}</div>}

        {section === "overview" && (
          <div className="admin-content">
            <div className="admin-welcome">
              <div>
                <span>YOUR STORE, AT A GLANCE</span>
                <h2>Welcome back, {user.name?.split(" ")[0] || "Admin"}</h2>
                <p>Manage your catalog and keep customer orders moving.</p>
              </div>
              <div className="admin-welcome-mark">BP</div>
            </div>
            <div className="admin-stat-grid">
              {[
                ["Catalog products", summary?.products, "Active listings " + (summary?.activeProducts ?? "—"), "◇"],
                ["Customer orders", summary?.orders, "Across all order statuses", "▤"],
                ["Customers", summary?.customers, "Registered accounts", "♙"],
                ["Paid sales", summary ? "₹" + Number(summary.sales).toLocaleString("en-IN") : "—", "Successfully paid orders", "↗"],
              ].map(([label, value, helper, icon]) => (
                <article className="admin-stat" key={label}>
                  <div className="admin-stat-icon">{icon}</div>
                  <span>{label}</span>
                  <strong>{value ?? "—"}</strong>
                  <small>{helper}</small>
                </article>
              ))}
            </div>
            <section className="admin-panel admin-low-stock">
              <div>
                <span className="admin-eyebrow">INVENTORY HEALTH</span>
                <h2>Keep your best pieces available</h2>
                <p>{summary?.lowStock ?? "—"} active products have 5 or fewer units in stock.</p>
              </div>
              <button className="admin-primary" onClick={() => setSection("products")}>Manage products <span>→</span></button>
            </section>
          </div>
        )}

        {section === "products" && (
          <div className="admin-content">
            <div className="admin-section-heading">
              <div><span className="admin-eyebrow">CATALOG MANAGEMENT</span><h2>Product catalog</h2></div>
              <button className="admin-primary" onClick={() => startProductForm(null)}>+ Add product</button>
            </div>

            {productForm && (
              <form className="admin-product-form admin-panel" onSubmit={saveProduct}>
                <div className="admin-form-heading">
                  <div><span className="admin-eyebrow">{productForm._id ? "EDIT LISTING" : "NEW LISTING"}</span><h3>{productForm._id ? "Update product" : "Add a product"}</h3></div>
                  <button type="button" className="admin-close" onClick={() => setProductForm(null)}>×</button>
                </div>
                <label className="admin-field admin-field-full">Product name<input name="title" value={productForm.title} onChange={handleProductChange} required maxLength={180} /></label>
                <label className="admin-field">Brand<input name="brand" value={productForm.brand} onChange={handleProductChange} /></label>
                <label className="admin-field">Category
                  <select name="category" value={productForm.category} onChange={handleProductChange} required>
                    <option value="">Select category</option>
                    {categories.map((category) => (
                      <option key={category.slug} value={category.slug}>{category.name}</option>
                    ))}
                  </select>
                </label>
                <label className="admin-field">Sub-category
                  <select name="subcategory" value={productForm.subcategory} onChange={handleProductChange} disabled={!productForm.category} required>
                    <option value="">Select sub-category</option>
                    {subcategories.map((subcategory) => (
                      <option key={subcategory.slug} value={subcategory.slug}>{subcategory.name}</option>
                    ))}
                  </select>
                </label>
                <label className="admin-field">Selling price (₹)<input type="number" name="price" value={productForm.price} onChange={handleProductChange} min="1" required /></label>
                <label className="admin-field">MRP (₹)<input type="number" name="mrp" value={productForm.mrp} onChange={handleProductChange} min="0" /></label>
                <label className="admin-field">Stock<input type="number" name="stock" value={productForm.stock} onChange={handleProductChange} min="0" step="1" /></label>
                <label className="admin-field admin-field-full">Image URL<input name="image" value={productForm.image} onChange={handleProductChange} type="url" /></label>
                <label className="admin-image-upload admin-field-full">
                  Upload image (JPG, PNG, WebP; max 5 MB)
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadProductImage} disabled={uploadingImage} />
                </label>
                {productForm.image && <img className="admin-image-preview" src={resolveImageUrl(productForm.image)} alt="Product preview" />}
                <label className="admin-field admin-field-full">Description<textarea name="description" value={productForm.description} onChange={handleProductChange} rows="3" /></label>
                <div className="admin-checks">
                  <label><input type="checkbox" name="active" checked={productForm.active} onChange={handleProductChange} /> Visible in store</label>
                  <label><input type="checkbox" name="featured" checked={productForm.featured} onChange={handleProductChange} /> Featured product</label>
                </div>
                <div className="admin-form-actions">
                  <button type="button" className="outline" onClick={() => setProductForm(null)}>Cancel</button>
                  <button className="admin-primary" disabled={savingProduct || uploadingImage}>{savingProduct ? "Saving..." : "Save product"}</button>
                </div>
              </form>
            )}

            <section className="admin-panel admin-table-panel">
              <form
                className="admin-toolbar"
                onSubmit={(event) => {
                  event.preventDefault();
                  setProductPage(1);
                  setProductSearch(searchInput.trim());
                }}
              >
                <div><h3>All products</h3><span>{products.length} shown</span></div>
                <div className="admin-search"><input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search product names" /><button>Search</button></div>
              </form>
              {loadingSection ? <div className="admin-empty">Loading products...</div> : (
                <>
                  <div className="admin-table-scroll">
                    <table className="admin-table">
                      <thead><tr><th>PRODUCT</th><th>CATEGORY</th><th>SUB-CATEGORY</th><th>PRICE</th><th>STOCK</th><th>STATUS</th><th>ACTIONS</th></tr></thead>
                      <tbody>
                        {products.map((product) => (
                          <tr key={product._id}>
                            <td><div className="admin-product-cell">{product.image ? <img src={resolveImageUrl(product.image)} alt="" /> : <span className="admin-image-placeholder">BP</span>}<div><b>{product.title}</b><small>{product.brand || "Bandhani Point"}</small></div></div></td>
                            <td>{categories.find((category) => category.slug === product.category)?.name || product.category || "—"}</td>
                            <td>{subcategories.find((subcategory) => subcategory.slug === product.subcategory)?.name || product.subcategory || "—"}</td>
                            <td>₹{Number(product.price || 0).toLocaleString("en-IN")}</td>
                            <td className={product.stock <= 5 ? "admin-stock-low" : ""}>{product.stock ?? 0}</td>
                            <td><span className={product.active ? "admin-status active" : "admin-status inactive"}>{product.active ? "Active" : "Hidden"}</span></td>
                            <td><div className="admin-actions"><button onClick={() => startProductForm(product)}>Edit</button><button onClick={() => toggleProduct(product)}>{product.active ? "Hide" : "Publish"}</button></div></td>
                          </tr>
                        ))}
                        {!products.length && <tr><td colSpan="7" className="admin-empty">No products match your search.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                  <div className="admin-pagination"><span>Page {productPage} of {productPages}</span><div><button disabled={productPage <= 1} onClick={() => setProductPage((page) => page - 1)}>Previous</button><button disabled={productPage >= productPages} onClick={() => setProductPage((page) => page + 1)}>Next</button></div></div>
                </>
              )}
            </section>
          </div>
        )}

        {section === "orders" && (
          <div className="admin-content">
            <div className="admin-section-heading"><div><span className="admin-eyebrow">CUSTOMER FULFILLMENT</span><h2>Recent orders</h2></div><span className="admin-order-count">Latest {orders.length} orders</span></div>
            <section className="admin-panel admin-table-panel">
              {loadingSection ? <div className="admin-empty">Loading orders...</div> : (
                <div className="admin-table-scroll">
                  <table className="admin-table">
                    <thead><tr><th>ORDER</th><th>CUSTOMER</th><th>DATE</th><th>TOTAL</th><th>PAYMENT</th><th>FULFILLMENT</th></tr></thead>
                    <tbody>
                      {orders.map((order) => (
                        <tr key={order._id}>
                          <td><b>#{String(order._id).slice(-7).toUpperCase()}</b><small className="admin-order-items">{order.items?.length || 0} items</small></td>
                          <td>{order.user?.name || "Customer"}<small className="admin-order-items">{order.user?.email || ""}</small></td>
                          <td>{new Date(order.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</td>
                          <td><b>₹{Number(order.total || 0).toLocaleString("en-IN")}</b></td>
                          <td><span className="admin-payment">{order.paymentMethod || "—"}<small>{order.paymentStatus || "pending"}</small></span></td>
                          <td>
                            <select className="admin-order-select" aria-label={"Status for order " + order._id} value={order.status || "placed"} onChange={(event) => updateOrderStatus(order._id, event.target.value)}>
                              {["placed", "confirmed", "shipped", "delivered", "cancelled"].map((status) => <option key={status} value={status}>{status}</option>)}
                            </select>
                          </td>
                        </tr>
                      ))}
                      {!orders.length && <tr><td colSpan="6" className="admin-empty">No customer orders yet.</td></tr>}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </section>
    </main>
  );
}

export default AdminDashboard;
