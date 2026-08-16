/* ============================================================
   Fruitables — Amazon-style engine
   Renders the Amazon header/footer on every page and powers the
   Amazon-style homepage, shop, product detail, cart, reviews,
   search and account pages. Uses js/store.js for data (API first,
   localStorage fallback).
   ============================================================ */
window.Amazon = (function () {
  "use strict";

  var SUGGEST_DELAY = null;

  /* Base ratings (seed data) keyed by product name */
  var RATINGS = {
    Grapes: { rating: 4.4, count: 187 },
    Raspberries: { rating: 4.8, count: 184 },
    Apricots: { rating: 4.1, count: 96 },
    Banana: { rating: 4.6, count: 512 },
    Oranges: { rating: 4.5, count: 289 },
    Apple: { rating: 4.7, count: 643 },
    Broccoli: { rating: 4.3, count: 152 },
    Tomato: { rating: 4.2, count: 301 },
    Parsley: { rating: 4.0, count: 74 },
    "Bell Pepper": { rating: 4.5, count: 210 },
    Potatoes: { rating: 4.4, count: 388 }
  };

  var DESCS = {
    Grapes: ["Seedless sweet grapes, hand-picked for freshness.", "Great for snacking, juicing and fruit salads.", "Sourced from trusted local organic farms."],
    Raspberries: ["Plump, juicy raspberries bursting with flavor.", "Perfect for desserts, jams and smoothies.", "Packed and delivered chilled to stay fresh."],
    Apricots: ["Sun-ripened apricots with a sweet-tart taste.", "Rich in vitamin A and dietary fiber.", "Ideal for baking, preserves and healthy snacks."],
    Banana: ["Fresh ripe bananas, naturally sweet.", "A great source of potassium and energy.", "Perfect for breakfast, shakes and baking."],
    Oranges: ["Juicy oranges with a perfect balance of sweet and tang.", "High in vitamin C for daily immunity.", "Great for fresh juice and fruit platters."],
    Apple: ["Crisp, crunchy apples picked at peak ripeness.", "Naturally sweet with a refreshing bite.", "Great for snacking, salads and pies."],
    Broccoli: ["Fresh green broccoli florets.", "A superfood packed with vitamins and fiber.", "Perfect steamed, roasted or stir-fried."],
    Tomato: ["Ripe, vine-grown tomatoes full of flavor.", "Ideal for salads, curries and sauces.", "Farm-fresh and delivered the same day."],
    Parsley: ["Fresh aromatic parsley leaves.", "Great for garnishing, salads and cooking.", "Grown organically and cut to order."],
    "Bell Pepper": ["Vibrant, crunchy bell peppers.", "Sweet flavor, great for stir-fry and grilling.", "Loaded with vitamin C and antioxidants."],
    Potatoes: ["High-quality fresh potatoes.", "Versatile for roasting, boiling and mashing.", "Stored and delivered in ideal conditions."]
  };

  var CATS = ["Fruits", "Vegetables"];

  /* ---------------- cart ---------------- */
  var CART_KEY = "checkoutCart";
  function loadCart() {
    try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch (e) { return []; }
  }
  function saveCart(cart) {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    window.dispatchEvent(new CustomEvent("amazon:cart"));
  }
  function cartCount() {
    return loadCart().reduce(function (a, i) { return a + (i.quantity || 1); }, 0);
  }
  function addToCart(name, price, image) {
    var cart = loadCart();
    var it = cart.find(function (i) { return i.name === name; });
    if (it) it.quantity = (it.quantity || 1) + 1;
    else cart.push({ name: name, price: price || 0, image: image || "img/default.png", quantity: 1 });
    saveCart(cart);
    return cart;
  }
  function setQty(name, qty) {
    var cart = loadCart();
    cart = cart.map(function (i) {
      if (i.name === name) i.quantity = Math.max(0, qty);
      return i;
    }).filter(function (i) { return i.quantity > 0; });
    saveCart(cart);
  }
  function cartSubtotal() {
    return loadCart().reduce(function (a, i) { return a + (i.price || 0) * (i.quantity || 1); }, 0);
  }

  /* ---------------- wishlist ---------------- */
  var WISH_KEY = "fruitablesWishlist";
  function loadWish() {
    try { return JSON.parse(localStorage.getItem(WISH_KEY)) || []; } catch (e) { return []; }
  }
  function saveWish(list) {
    localStorage.setItem(WISH_KEY, JSON.stringify(list));
    window.dispatchEvent(new CustomEvent("amazon:wish"));
  }
  function wishCount() { return loadWish().length; }
  function isWished(name) {
    return loadWish().some(function (i) { return i.name === name; });
  }
  function toggleWish(name, price, image) {
    var list = loadWish();
    var idx = list.findIndex(function (i) { return i.name === name; });
    if (idx >= 0) list.splice(idx, 1);
    else list.push({ name: name, price: Number(price) || 0, image: imageOf(image) || "img/default.png" });
    saveWish(list);
    return isWished(name);
  }
  function wishlist() {
    var root = document.getElementById("wishlist-root");
    if (!root) return;
    getProducts().then(function (products) {
      var items = loadWish().map(function (w) {
        return products.find(function (x) { return x.name === w.name; }) || w;
      });
      var html =
        '<div class="amz-breadcrumb"><a href="index.html">Home</a> › <span class="amz-crumb-last">Your Wishlist</span></div>' +
        '<div class="azm-section-title"><h2>Your Wishlist <span style="color:var(--amz-gray);font-size:14px;font-weight:400">(' + items.length + " item" + (items.length === 1 ? "" : "s") + ")</span></h2></div>";
      if (!items.length) {
        html += '<div class="amz-wish-empty"><i class="fa-regular fa-heart"></i><h3>Your wishlist is empty</h3>' +
          "<p>Save your favourite fruits &amp; veggies and come back anytime.</p>" +
          '<a class="amz-btn amz-btn-yellow" href="shop.html">Browse Products</a></div>';
      } else {
        html += '<div class="row g-3">' + items.map(function (p) {
          return '<div class="col-6 col-md-4 col-xl-3">' + card(p, { deal: true }) + "</div>";
        }).join("") + "</div>";
      }
      root.innerHTML = html;
    });
  }

  /* ---------------- recently viewed ---------------- */
  var RV_KEY = "fruitablesRecent";
  function loadRecent() {
    try { return JSON.parse(localStorage.getItem(RV_KEY)) || []; } catch (e) { return []; }
  }
  function recordView(name) {
    var list = loadRecent().filter(function (n) { return n !== name; });
    list.unshift(name);
    localStorage.setItem(RV_KEY, JSON.stringify(list.slice(0, 8)));
  }
  function recentItems(products) {
    return loadRecent().map(function (n) {
      return products.find(function (p) { return p.name === n; });
    }).filter(Boolean);
  }
  function renderRecent(root, products) {
    if (!root) return;
    var items = recentItems(products);
    if (!items.length) return;
    root.innerHTML =
      '<div class="azm-section-title"><h2>Recently viewed</h2><a href="shop.html">See more</a></div>' +
      '<div class="row g-3">' + items.map(function (p) {
        return '<div class="col-6 col-md-4 col-xl-3">' + card(p) + "</div>";
      }).join("") + "</div>";
  }

  /* ---------------- auth ---------------- */
  var USER_KEY = "fruitablesUser";
  var USERS_KEY = "fruitablesUsers";
  function getUser() {
    try { return JSON.parse(localStorage.getItem(USER_KEY)) || null; } catch (e) { return null; }
  }
  function getUsers() {
    try { return JSON.parse(localStorage.getItem(USERS_KEY)) || []; } catch (e) { return []; }
  }
  function saveUsers(u) { localStorage.setItem(USERS_KEY, JSON.stringify(u)); }
  function signUp(name, email, pass) {
    email = (email || "").trim().toLowerCase();
    if (!name || !email || !pass) return { ok: false, error: "Please fill in all the fields." };
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: "Enter a valid email address." };
    if (pass.length < 6) return { ok: false, error: "Password must be at least 6 characters." };
    var users = getUsers();
    if (users.some(function (u) { return u.email === email; })) {
      return { ok: false, error: "An account with this email already exists. Try signing in." };
    }
    users.push({ name: name.trim(), email: email, pass: pass });
    saveUsers(users);
    login({ name: name.trim(), email: email });
    return { ok: true };
  }
  function signIn(email, pass) {
    email = (email || "").trim().toLowerCase();
    var u = getUsers().find(function (x) { return x.email === email && x.pass === pass; });
    if (!u) return { ok: false, error: "We cannot find an account matching this email and password." };
    login({ name: u.name, email: u.email });
    return { ok: true };
  }
  function login(user) { localStorage.setItem(USER_KEY, JSON.stringify(user)); }
  function logout() { localStorage.removeItem(USER_KEY); }
  function currentUser() { return getUser(); }

  /* ---------------- reviews ---------------- */
  var REV_KEY = "fruitablesReviews";
  function getReviewsMap() {
    try { return JSON.parse(localStorage.getItem(REV_KEY)) || {}; } catch (e) { return {}; }
  }
  function saveReviewsMap(m) { localStorage.setItem(REV_KEY, JSON.stringify(m)); }
  function getReviews(name) { return (getReviewsMap()[name] || []).slice().reverse(); }
  function addReview(name, review) {
    var m = getReviewsMap();
    (m[name] = m[name] || []).push(review);
    saveReviewsMap(m);
  }
  function ratingFor(name) {
    var base = RATINGS[name] || { rating: 4.0, count: 1 };
    var revs = getReviews(name);
    if (!revs.length) return { rating: base.rating, count: base.count };
    var extra = revs.reduce(function (a, r) { return a + Number(r.rating || 0); }, 0) / revs.length;
    var total = (base.rating * base.count) + (extra * revs.length);
    var count = base.count + revs.length;
    return { rating: Math.round((total / count) * 10) / 10, count: count };
  }

  /* ---------------- formatting ---------------- */
  function esc(str) {
    return String(str == null ? "" : str).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmtDate(iso) {
    try { return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }); }
    catch (e) { return iso; }
  }
  function money(n) {
    return "₹" + Number(n || 0).toFixed(2);
  }
  function priceHtml(price, listPrice) {
    var p = Number(price || 0).toFixed(2).split(".");
    var html = "<span class='amz-price'>₹" + p[0] + "<sup class='amz-cents'>" + p[1] + "</sup></span>";
    if (listPrice && Number(listPrice) > Number(price)) {
      html += "<span class='amz-list-price'>" + money(listPrice) + "</span>";
    }
    return html;
  }
  function starsHtml(rating, size) {
    var r = Number(rating || 0);
    var full = Math.floor(r);
    var half = (r - full) >= 0.25 && (r - full) < 0.75;
    var out = "<span class='amz-stars' style='font-size:" + (size || 14) + "px'>";
    for (var i = 1; i <= 5; i++) {
      if (i <= full) out += "<i class='fa-solid fa-star'></i>";
      else if (i === full + 1 && half) out += "<i class='fa-solid fa-star-half-stroke'></i>";
      else out += "<i class='fa-regular fa-star'></i>";
    }
    out += "</span>";
    return out;
  }

  /* ---------------- data ---------------- */
  function store() { return window.FruitablesStore; }
  function getProducts() {
    return store().getStock();
  }
  function listPriceOf(p) {
    return Math.round((Number(p.price) || 0) * 1.25 * 100) / 100;
  }
  function dealOf(p) {
    return Math.round(((listPriceOf(p) - Number(p.price)) / listPriceOf(p)) * 100);
  }
  function imageOf(src) {
    if (!src) return "img/default.png";
    var m = String(src).match(/(?:^|\/)(img\/[^?#]+\.(?:png|jpe?g|webp|gif|svg|avif))(?:\?.*)?$/i);
    return m ? m[1] : src;
  }
  function productLink(name) {
    return "shop-detail.html?p=" + encodeURIComponent(name);
  }

  /* ---------------- product card ---------------- */
  function card(p, opts) {
    opts = opts || {};
    var rating = ratingFor(p.name);
    var stock = Number(p.stock) || 0;
    var wished = isWished(p.name);
    var badge = "";
    if (opts.deal && Number(p.price) < listPriceOf(p)) {
      badge = "<span class='azm-deal-badge'>-" + dealOf(p) + "%</span>";
    }
    var stockNote = "";
    if (stock <= 0) stockNote = "<div class='azm-stock-note azm-out-stock'>Currently unavailable</div>";
    else if (stock <= 5) stockNote = "<div class='azm-stock-note azm-low-stock'><i class='fa-solid fa-fire'></i> Hurry, only " + stock + " left</div>";
    var addBtn = stock <= 0
      ? "<button class='amz-btn amz-btn-light amz-btn-block' disabled style='opacity:.6'>Out of stock</button>"
      : "<button class='amz-btn amz-btn-yellow amz-btn-block' data-add-cart='" + esc(p.name) + "' data-price='" + (Number(p.price) || 0) + "' data-image='" + esc(imageOf(p.image)) + "'>Add to Cart</button>";
    return "<div class='azm-card-outer'>" + badge +
      "<button class='azm-wish" + (wished ? " active" : "") + "' data-wish='" + esc(p.name) + "' data-price='" + (Number(p.price) || 0) + "' data-image='" + esc(imageOf(p.image)) + "' title='" + (wished ? "Remove from wishlist" : "Add to wishlist") + "' aria-label='Toggle wishlist'><i class='fa-" + (wished ? "solid" : "regular") + " fa-heart'></i></button>" +
      "<div class='azm-card" + (stock <= 0 ? " is-out" : "") + "'>" +
      "<a href='" + productLink(p.name) + "'><img class='azm-card-img' src='" + esc(imageOf(p.image)) + "' alt='" + esc(p.name) + "' loading='lazy'></a>" +
      "<a class='azm-card-title' href='" + productLink(p.name) + "'>" + esc(p.name) + "</a>" +
      "<div>" + starsHtml(rating.rating) + "<a class='amz-ratings' href='" + productLink(p.name) + "'>" + rating.count + "</a></div>" +
      "<div class='azm-price'>" + priceHtml(p.price, listPriceOf(p)) + "</div>" +
      stockNote +
      "<div class='azm-delivery-note'>FREE delivery <strong>Monday</strong> on orders over ₹35</div>" +
      "<div class='azm-add-cart'>" + addBtn + "</div>" +
      "</div></div>";
  }

  /* ---------------- chrome: header / footer ---------------- */
  function renderCartPanel() {
    var cart = loadCart();
    var el = document.getElementById("amz-cart-panel");
    if (!el) return;
    var html = "<h6>Shopping Cart</h6>";
    if (!cart.length) {
      html += "<p class='text-muted'>Your cart is empty.</p><div class='amz-cart-actions'>" +
        "<a class='amz-btn amz-btn-light amz-btn-block' href='shop.html'>Shop products</a></div>";
    } else {
      html += "<div class='amz-cart-list'>" + cart.map(function (i) {
        return "<div class='amz-cart-item'>" +
          "<img src='" + esc(imageOf(i.image)) + "' alt=''>" +
          "<a class='amz-cart-name' href='" + productLink(i.name) + "'>" + esc(i.name) + "</a>" +
          "<span class='amz-cart-qty'>Qty: " + (i.quantity || 1) + "</span>" +
          "<strong>" + money((i.price || 0) * (i.quantity || 1)) + "</strong>" +
          "</div>";
      }).join("") + "</div>";
      html += "<div class='amz-cart-subtotal'><span>Subtotal (" + cartCount() + " items):</span>" +
        "<span class='amz-money-lg'>" + money(cartSubtotal()) + "</span></div>";
      html += "<div class='amz-cart-actions'>" +
        "<a class='amz-btn amz-btn-light' style='flex:1' href='cart.html'>Go to Cart</a>" +
        "<a class='amz-btn amz-btn-yellow' style='flex:1' href='checkout.html'>Checkout</a>" +
        "</div>";
    }
    el.innerHTML = html;
  }

  function updateBadge() {
    var el = document.getElementById("amz-cart-count");
    if (el) el.textContent = cartCount();
    var w = document.getElementById("amz-wish-count");
    if (w) w.textContent = wishCount();
    renderCartPanel();
  }

  function renderAccount() {
    var u = getUser();
    var hello = document.getElementById("amz-acc-hello");
    var nameEl = document.getElementById("amz-acc-name");
    var dd = document.getElementById("amz-account-dropdown");
    if (!hello) return;
    if (u) {
      hello.textContent = "Hello, " + u.name.split(" ")[0];
      nameEl.textContent = "Account & Lists";
      if (dd) dd.innerHTML =
        "<div class='amz-acc-title'>Signed in as<br>" + esc(u.email) + "</div>" +
        "<a href='admin-login.html'>Manage Store (Admin)</a>" +
        "<a href='cart.html'>Your Cart</a>" +
        "<a href='wishlist.html'>Your Wishlist</a>" +
        "<a href='track-order.html'>Track Your Order</a>" +
        "<a href='checkout.html'>Your Orders</a>" +
        "<a href='#' id='amz-signout'>Sign Out</a>";
    } else {
      hello.textContent = "Hello, sign in";
      nameEl.textContent = "Account & Lists";
      if (dd) dd.innerHTML =
        "<div class='amz-acc-title'><a class='amz-btn amz-btn-yellow amz-btn-block' style='color:var(--amz-text)' href='login.html'>Sign in</a></div>" +
        "<a href='login.html'>Start here to create an account</a>" +
        "<a href='wishlist.html'>Your Wishlist</a>" +
        "<a href='track-order.html'>Track Your Order</a>" +
        "<a href='admin-login.html'>Store Admin</a>";
    }
  }

  function buildHeader() {
    if (document.getElementById("amazon-header")) return;
    var header = document.createElement("header");
    header.className = "amazon-header";
    header.id = "amazon-header";
    header.innerHTML =
      '<div class="amz-nav"><div class="amz-nav-inner">' +
      '<a class="amz-logo" href="index.html">fruitables<span class="amz-logo-dot">.</span></a>' +
      '<div class="amz-location"><i class="fa-solid fa-location-dot"></i><div><span>Deliver to India</span><strong>Select your address</strong></div></div>' +
      '<div class="amz-search-wrap">' +
      '<form class="amz-search" id="amz-search-form">' +
      '<select class="amz-search-cat" id="amz-search-cat" aria-label="Category"><option value="">All</option><option>Fruits</option><option>Vegetables</option></select>' +
      '<input type="text" id="amz-search-input" placeholder="Search fruitables" autocomplete="off" aria-label="Search">' +
      '<button type="submit" aria-label="Search"><i class="fa-solid fa-magnifying-glass"></i></button>' +
      "</form>" +
      '<div class="amz-suggest" id="amz-suggest"></div></div>' +
      '<div class="amz-account" id="amz-account"><a class="amz-acc-link" href="login.html">' +
      '<span id="amz-acc-hello">Hello, sign in</span><strong id="amz-acc-name">Account &amp; Lists</strong></a>' +
      '<div class="amz-account-dropdown" id="amz-account-dropdown"></div></div>' +
      '<a class="amz-orders" href="admin-login.html"><span>Manage</span><strong>Store (Admin)</strong></a>' +
      '<a class="amz-wish-link" href="wishlist.html" title="Wishlist">' +
      '<span class="amz-wish-count" id="amz-wish-count">0</span><i class="fa-regular fa-heart"></i>' +
      '<span class="amz-cart-label">Wishlist</span></a>' +
      '<div class="amz-cart-wrap">' +
      '<a class="amz-cart" id="amz-cart-link" href="cart.html" title="Cart">' +
      '<span class="amz-cart-count" id="amz-cart-count">0</span><i class="fa-solid fa-cart-shopping"></i>' +
      '<span class="amz-cart-label">Cart</span></a>' +
      '<div class="amz-cart-panel" id="amz-cart-panel"></div></div>' +
      "</div>" +
      '<div class="amz-subnav">' +
      '<a href="shop.html" class="amz-all" id="amz-all"><i class="fa-solid fa-bars"></i> All</a>' +
      '<a href="shop.html">Today\'s Deals</a>' +
      '<a href="shop.html?category=Fruits">Fruits</a>' +
      '<a href="shop.html?category=Vegetables">Vegetables</a>' +
      '<a href="contact.html">Customer Service</a>' +
      '<a href="admin-login.html">Store Admin</a>' +
      '<span class="amz-subnav-right"><a href="shop-detail.html">Deals &amp; More</a></span>' +
      "</div></div>";
    document.body.insertBefore(header, document.body.firstChild);
    updateBadge();
    renderAccount();
  }

  function buildFooter() {
    if (document.getElementById("amazon-footer")) return;
    var f = document.createElement("footer");
    f.id = "amazon-footer";
    f.innerHTML =
      '<div class="amz-back-top"><a href="#top">Back to top</a></div>' +
      '<div class="amz-footer"><div class="amz-footer-cols">' +
      "<div><h5>Get to Know Us</h5><a href='vegetables.html'>Vegetable Shop</a><a href='contact.html'>About Fruitables</a><a href='contact.html'>Careers</a><a href='contact.html'>Press Releases</a><a href='contact.html'>Blog</a></div>" +
      "<div><h5>Make Money with Us</h5><a href='admin-login.html'>Sell on Fruitables</a><a href='admin-login.html'>Store Admin</a><a href='admin-login.html'>Supply Products</a><a href='admin-login.html'>Become an Affiliate</a></div>" +
      "<div><h5>Payment Products</h5><a href='checkout.html'>Checkout</a><a href='cart.html'>Cart</a><a href='shop.html'>Deals</a><a href='shop-detail.html'>Product Detail</a></div>" +
      "<div><h5>Let Us Help You</h5><a href='contact.html'>Your Account</a><a href='track-order.html'>Track Your Order</a><a href='wishlist.html'>Your Wishlist</a><a href='contact.html'>Shipping Rates</a><a href='contact.html'>Returns &amp; Replacements</a><a href='contact.html'>Help</a></div>" +
      "</div></div>" +
      '<div class="amz-footer-bottom"><div class="amz-foot-inner">' +
      '<span><a href="index.html">fruitables<span class="amz-logo-dot" style="color:var(--amz-orange)">.</span></a></span>' +
      '<span><a href="shop.html">Shop</a> | <a href="cart.html">Cart</a> | <a href="checkout.html">Checkout</a> | <a href="login.html">Sign In</a></span>' +
      "</div></div>" +
      '<div class="amz-copyright">© ' + new Date().getFullYear() + ", fruitables.in, Inc. or its affiliates. Demo storefront.</div>" +
      '<button class="amz-float-top" id="amz-float-top" title="Back to top"><i class="fa-solid fa-arrow-up"></i></button>';
    document.body.appendChild(f);
    document.getElementById("amz-float-top").addEventListener("click", function () {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  /* ---------------- search ---------------- */
  function searchProducts(products, q, cat) {
    q = (q || "").trim().toLowerCase();
    return products.filter(function (p) {
      var okCat = !cat || String(p.category) === String(cat);
      var okQ = !q || p.name.toLowerCase().indexOf(q) !== -1 ||
        p.category.toLowerCase().indexOf(q) !== -1;
      return okCat && okQ;
    });
  }
  function sortProducts(products, sort) {
    var list = products.slice();
    if (sort === "price-low") list.sort(function (a, b) { return Number(a.price) - Number(b.price); });
    else if (sort === "price-high") list.sort(function (a, b) { return Number(b.price) - Number(a.price); });
    else if (sort === "rating") list.sort(function (a, b) { return ratingFor(b.name).rating - ratingFor(a.name).rating; });
    return list;
  }

  function wireSearch() {
    var form = document.getElementById("amz-search-form");
    var input = document.getElementById("amz-search-input");
    var cat = document.getElementById("amz-search-cat");
    var sug = document.getElementById("amz-suggest");
    if (!form) return;

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      goSearch(input.value, cat.value);
    });
    input.addEventListener("focus", showSuggest);
    input.addEventListener("input", function () {
      if (SUGGEST_DELAY) clearTimeout(SUGGEST_DELAY);
      SUGGEST_DELAY = setTimeout(showSuggest, 180);
    });
    document.addEventListener("click", function (e) {
      if (sug && !sug.contains(e.target) && e.target !== input) sug.classList.remove("open");
    });
  }

  function goSearch(q, category) {
    var qs = [];
    if (q) qs.push("search=" + encodeURIComponent(q));
    if (category) qs.push("category=" + encodeURIComponent(category));
    window.location.href = "shop.html" + (qs.length ? "?" + qs.join("&") : "");
  }

  function showSuggest() {
    var input = document.getElementById("amz-search-input");
    var cat = document.getElementById("amz-search-cat");
    var sug = document.getElementById("amz-suggest");
    if (!input || !sug) return;
    getProducts().then(function (products) {
      var matches = searchProducts(products, input.value, cat.value);
      if (!matches.length) { sug.classList.remove("open"); sug.innerHTML = ""; return; }
      sug.innerHTML = matches.slice(0, 7).map(function (p) {
        return "<a href='" + productLink(p.name) + "'><img src='" + esc(imageOf(p.image)) + "'><span>" + esc(p.name) + "</span><span class='amz-s-price'>" + money(p.price) + "</span></a>";
      }).join("") +
        "<a href='#' class='amz-s-all'><i class='fa-solid fa-magnifying-glass'></i> See all results for \"" + esc(input.value) + "\"</a>";
      sug.classList.add("open");
      var all = sug.querySelector(".amz-s-all");
      if (all) all.addEventListener("click", function (e) {
        e.preventDefault();
        goSearch(input.value, cat.value);
      });
      sug.querySelectorAll("a").forEach(function (a) {
        if (!a.classList.contains("amz-s-all")) {
          a.addEventListener("click", function () { sug.classList.remove("open"); });
        }
      });
    });
  }

  /* ---------------- hero ---------------- */
  var HERO = [
    {
      img: "img/hero-img-1.png", kicker: "Farm Fresh Daily", title: "Fresh Fruits, Every Day",
      sub: "Get free delivery on orders over ₹35. Picked fresh, delivered fast.", cta: "Shop Fruits",
      link: "shop.html?category=Fruits"
    },
    {
      img: "img/hero-img-2.jpg", kicker: "100% Organic", title: "Organic Vegetables Delivered",
      sub: "Straight from the farm to your doorstep in under 24 hours.", cta: "Shop Vegetables",
      link: "shop.html?category=Vegetables"
    },
    {
      img: "img/hero-img.jpg", kicker: "Limited Time Deals", title: "Today's Best Deals",
      sub: "Save up to 25% on customer favourites this week.", cta: "View Deals", link: "shop.html"
    }
  ];
  var heroTimer = null;

  function heroHtml() {
    return '<div class="amz-hero"><div class="azm-container">' +
      '<div class="amz-hero-inner" id="amz-hero-inner"></div>' +
      '<div class="amz-hero-dots" id="amz-hero-dots"></div></div></div>';
  }
  function renderHero() {
    var inner = document.getElementById("amz-hero-inner");
    var dots = document.getElementById("amz-hero-dots");
    if (!inner) return;
    var idx = 0;
    function paint() {
      var h = HERO[idx];
      inner.style.opacity = 0;
      setTimeout(function () {
        inner.innerHTML =
          '<div class="amz-hero-text"><span class="amz-hero-kicker">' + esc(h.kicker) + "</span>" +
          "<h1>" + esc(h.title) + "</h1><p>" + esc(h.sub) + "</p>" +
          "<a class='amz-btn amz-btn-yellow' href='" + h.link + "' style='background:#111;border-color:#111;color:#ffd814'>" + esc(h.cta) + "</a></div>" +
          "<div class='amz-hero-img'><img src='" + h.img + "' alt='" + esc(h.title) + "'></div>";
        inner.style.opacity = 1;
      }, 150);
      dots.innerHTML = HERO.map(function (_, i) {
        return "<span class='amz-hero-dot" + (i === idx ? " active" : "") + "' data-idx='" + i + "'></span>";
      }).join("");
      dots.querySelectorAll(".amz-hero-dot").forEach(function (d) {
        d.addEventListener("click", function () {
          idx = Number(d.getAttribute("data-idx"));
          restart();
          paint();
        });
      });
    }
    function restart() {
      if (heroTimer) clearInterval(heroTimer);
      heroTimer = setInterval(function () {
        idx = (idx + 1) % HERO.length;
        paint();
      }, 5200);
    }
    paint();
    restart();
  }

  /* ---------------- home ---------------- */
  function renderCategories() {
    var cats = [
      { img: "img/fruite-item-3.jpg", name: "Fruits", link: "shop.html?category=Fruits", desc: "Shop now" },
      { img: "img/vegetable-item-4.jpg", name: "Vegetables", link: "shop.html?category=Vegetables", desc: "Shop now" },
      { img: "img/baner-1.png", name: "Today's Deals", link: "shop.html", desc: "Save up to 25%" },
      { img: "img/best-product-4.jpg", name: "Best Sellers", link: "shop.html?sort=rating", desc: "Top rated" }
    ];
    var root = document.getElementById("home-categories");
    if (!root) return;
    root.innerHTML = '<div class="azm-section-title"><h2>Shop by Category</h2><a href="shop.html">See more</a></div>' +
      '<div class="row g-3">' + cats.map(function (c) {
        return '<div class="col-6 col-md-3"><a class="azm-cat-card" href="' + c.link + '">' +
          "<img src='" + c.img + "' alt='" + esc(c.name) + "'><div class='azm-cat-overlay'><div>" +
          "<h4>" + esc(c.name) + "</h4><span>" + esc(c.desc) + "</span></div></div></a></div>";
      }).join("") + "</div>";
  }

  function renderHomeProducts() {
    var root = document.getElementById("home-products");
    if (!root) return;
    getProducts().then(function (products) {
      var deals = sortProducts(products.slice(), "rating").slice(0, 4);
      root.innerHTML =
        '<div class="azm-section-title"><h2>Today\'s Deals</h2><a href="shop.html">See all deals</a></div>' +
        '<div class="row g-3">' + deals.map(function (p) { return '<div class="col-6 col-lg-3">' + card(p, { deal: true }) + "</div>"; }).join("") + "</div>" +
        '<div class="azm-section-title"><h2>Best Sellers in Fruits &amp; Vegetables</h2><a href="shop.html">See more</a></div>' +
        '<div class="row g-3">' + products.map(function (p) { return '<div class="col-6 col-md-4 col-xl-3">' + card(p) + "</div>"; }).join("") + "</div>" +
        '<div class="amz-promo"><div><h3>Get 25% off your first order</h3><p>Sign in and shop today. Free delivery above ₹35.</p></div>' +
        '<a class="amz-btn amz-btn-yellow" href="login.html">Sign in &amp; Save</a></div>';
      var recentWrap = document.createElement("div");
      recentWrap.id = "home-recent";
      root.appendChild(recentWrap);
      renderRecent(recentWrap, products);
    });
  }

  function home() {
    var hero = document.getElementById("home-hero");
    if (hero) { hero.innerHTML = heroHtml(); renderHero(); }
    renderCategories();
    renderHomeProducts();
  }

  /* ---------------- shop ---------------- */
  function shop() {
    var aside = document.getElementById("shop-filters");
    var section = document.getElementById("shop-results");
    if (!aside || !section) return;
    var params = new URLSearchParams(window.location.search);
    var q = params.get("search") || "";
    var cat = params.get("category") || "";
    var sort = params.get("sort") || "featured";
    var pmin = params.get("pmin") || "";
    var pmax = params.get("pmax") || "";

    aside.innerHTML =
      '<h5>Filters</h5>' +
      '<input class="amz-filter-search" id="azm-filter-q" type="text" placeholder="Search within results" value="' + esc(q) + '">' +
      '<div class="amz-filter-group"><span>Category</span>' +
      '<label><input type="radio" name="azm-cat" value="" ' + (cat === "" ? "checked" : "") + '> All</label>' +
      CATS.map(function (c) {
        return '<label><input type="radio" name="azm-cat" value="' + c + '" ' + (cat === c ? "checked" : "") + "> " + c + "</label>";
      }).join("") +
      "</div>" +
      '<div class="amz-filter-group"><span>Price range</span>' +
      '<div class="amz-price-range">' +
      '<input type="number" id="azm-price-min" min="0" step="0.01" placeholder="Min" value="' + esc(pmin) + '" aria-label="Minimum price">' +
      "<span>–</span>" +
      '<input type="number" id="azm-price-max" min="0" step="0.01" placeholder="Max" value="' + esc(pmax) + '" aria-label="Maximum price">' +
      "</div></div>";

    var sortEl = document.createElement("div");
    sortEl.className = "amz-sort";
    sortEl.innerHTML = '<span class="amz-results-count" id="azm-count"></span>' +
      '<span>Sort by:</span><select id="azm-sort">' +
      "<option value='featured'" + (sort === "featured" ? " selected" : "") + ">Featured</option>" +
      "<option value='price-low'" + (sort === "price-low" ? " selected" : "") + ">Price: Low to High</option>" +
      "<option value='price-high'" + (sort === "price-high" ? " selected" : "") + ">Price: High to Low</option>" +
      "<option value='rating'" + (sort === "rating" ? " selected" : "") + ">Avg. Customer Review</option>" +
      "</select>";

    section.innerHTML = '<div class="amz-breadcrumb"><a href="index.html">Home</a> › <a href="shop.html">Shop</a> › <span class="amz-crumb-last">' +
      (cat || "All Products") + "</span></div>";
    section.appendChild(sortEl);
    var grid = document.createElement("div");
    grid.className = "row g-3";
    section.appendChild(grid);

    function render() {
      getProducts().then(function (products) {
        var list = searchProducts(products, q, cat);
        var min = pmin === "" ? NaN : parseFloat(pmin);
        var max = pmax === "" ? NaN : parseFloat(pmax);
        if (!isNaN(min) || !isNaN(max)) {
          list = list.filter(function (p) {
            var pr = Number(p.price) || 0;
            return (isNaN(min) || pr >= min) && (isNaN(max) || pr <= max);
          });
        }
        list = sortProducts(list, sort);
        document.getElementById("azm-count").textContent = list.length + " results";
        if (!list.length) {
          grid.innerHTML = '<div class="col-12 text-center text-muted py-5"><h4>No results found</h4>' +
            '<p>Try different keywords, adjust your price range or clear your filters.</p>' +
            '<a class="amz-btn amz-btn-yellow" href="shop.html">Clear filters</a></div>';
          return;
        }
        grid.innerHTML = list.map(function (p) { return '<div class="col-6 col-md-4 col-xl-3">' + card(p, { deal: true }) + "</div>"; }).join("");
      });
    }

    function applyAndPush() {
      var qs = [];
      if (q) qs.push("search=" + encodeURIComponent(q));
      if (cat) qs.push("category=" + encodeURIComponent(cat));
      if (sort !== "featured") qs.push("sort=" + encodeURIComponent(sort));
      if (pmin !== "") qs.push("pmin=" + encodeURIComponent(pmin));
      if (pmax !== "") qs.push("pmax=" + encodeURIComponent(pmax));
      var url = "shop.html" + (qs.length ? "?" + qs.join("&") : "");
      if (window.history.replaceState) window.history.replaceState(null, "", url);
      render();
    }

    aside.addEventListener("change", function (e) {
      if (e.target.name === "azm-cat") { cat = e.target.value; applyAndPush(); }
    });
    aside.querySelector("#azm-filter-q").addEventListener("input", function () {
      q = this.value; applyAndPush();
    });
    aside.querySelector("#azm-price-min").addEventListener("input", function () {
      pmin = this.value.trim(); applyAndPush();
    });
    aside.querySelector("#azm-price-max").addEventListener("input", function () {
      pmax = this.value.trim(); applyAndPush();
    });
    sortEl.querySelector("#azm-sort").addEventListener("change", function () {
      sort = this.value; applyAndPush();
    });
    render();
  }

  /* ---------------- product detail ---------------- */
  function productDetail() {
    var root = document.getElementById("detail-root");
    if (!root) return;
    var params = new URLSearchParams(window.location.search);
    var name = params.get("p") || "";
    getProducts().then(function (products) {
      var p = products.find(function (x) { return x.name.toLowerCase() === String(name).toLowerCase(); }) || products[0];
      if (!p) { root.innerHTML = "<p>Product not found.</p>"; return; }
      recordView(p.name);
      renderDetail(root, p);
    });
  }

  function renderDetail(root, p) {
    var rating = ratingFor(p.name);
    var listP = listPriceOf(p);
    var stock = Number(p.stock) || 0;
    var wished = isWished(p.name);
    var stockHtml = stock <= 0
      ? '<div class="amz-detail-stock"><span class="amz-stock-low">Currently unavailable</span></div>'
      : stock <= 5
        ? '<div class="amz-detail-stock"><span class="amz-stock-low">Only ' + stock + ' left in stock</span></div>'
        : '<div class="amz-detail-stock"><span class="amz-stock-in">In Stock</span></div>';

    var maxStock = 50;
    var stockPct = stock > 0 ? Math.min(100, Math.round((stock / maxStock) * 100)) : 0;
    var barColor = stockPct <= 10 ? "#b12704" : stockPct <= 30 ? "#e47911" : "#0f7f38";
    var stockBarHtml = stock > 0
      ? '<div class="amz-stock-bar"><div class="amz-stock-bar-fill" style="width:' + stockPct + "%;background:" + barColor + '"></div></div>' +
        '<div class="amz-stock-bar-label"><span>Stock left: <strong>' + stock + ' of ' + maxStock + "</strong></span><span>" + stockPct + "%</span></div>"
      : "";

    var qtyOptions = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
      .filter(function (n) { return stock <= 0 ? n === 1 : n <= Math.min(10, stock); })
      .map(function (n) { return "<option>" + n + "</option>"; }).join("");
    var disabled = stock <= 0 ? " disabled style='opacity:.6'" : "";
    var wishBtn = "<button class='amz-btn amz-btn-light amz-btn-block amz-wish-detail' id='amz-wish-detail' data-wish='" + esc(p.name) + "' data-price='" + (Number(p.price) || 0) + "' data-image='" + esc(imageOf(p.image)) + "'><i class='fa-" + (wished ? "solid" : "regular") + " fa-heart'></i> " + (wished ? "Saved to Wishlist" : "Add to Wishlist") + "</button>";

    root.innerHTML =
      '<div class="amz-breadcrumb"><a href="index.html">Home</a> › <a href="shop.html">Shop</a> › <a href="shop.html?category=' + esc(p.category) + '">' + esc(p.category) + "</a> › <span class='amz-crumb-last'>" + esc(p.name) + "</span></div>" +
      '<div class="amz-detail">' +
      '<div class="amz-detail-img"><img id="amz-main-img" src="' + esc(imageOf(p.image)) + '" alt="' + esc(p.name) + '"></div>' +
      '<div class="amz-detail-info">' +
      '<a class="amz-detail-cat" href="shop.html?category=' + esc(p.category) + '">' + esc(p.category) + "</a>" +
      "<h1>" + esc(p.name) + "</h1>" +
      "<div>" + starsHtml(rating.rating, 16) + "<a class='amz-ratings' href='#amz-reviews' style='font-size:14px'>" + rating.count + " ratings</a></div>" +
      '<div class="amz-detail-divider"></div>' +
      '<div class="amz-detail-price-box">' +
      "<div class='amz-list-price'>List Price: <span>" + money(listP) + "</span></div>" +
      priceHtml(p.price) +
      "<div class='amz-deal-text'>You Save: " + money(Math.round((listP - Number(p.price)) * 100) / 100) + " (" + dealOf(p) + "%)</div>" +
      "</div>" +
      stockHtml +
      stockBarHtml +
      '<div class="amz-detail-divider"></div>' +
      '<div class="amz-delivery-note"><i class="fa-solid fa-truck-fast"></i> <strong>FREE delivery</strong> Monday, 3 days from now. Order within 12 hrs.<br>' +
      "Fastest delivery Tomorrow, order within 4 hrs.</div>" +
      '<div class="amz-detail-divider"></div>' +
      '<div class="amz-about"><h2>About this item</h2><ul>' +
      (DESCS[p.name] || [esc(p.name) + " — farm fresh produce."]).map(function (b) { return "<li>" + esc(b) + "</li>"; }).join("") +
      "</ul></div>" +
      "</div>" +
      '<div class="amz-buy-box">' +
      '<div class="amz-price" style="font-size:26px">' + priceHtml(p.price) + "</div>" +
      '<div class="amz-delivery-note"><strong>FREE delivery</strong> on orders over ₹35</div>' +
      '<div class="amz-detail-divider"></div>' +
      '<div class="amz-qty-row"><span>Quantity:</span><select id="amz-qty">' + qtyOptions +
      "</select></div>" +
      '<button class="amz-btn amz-btn-yellow amz-btn-block" id="amz-buy-now"' + disabled + '>Buy Now</button>' +
      '<button class="amz-btn amz-btn-orange amz-btn-block" id="amz-add-detail"' + disabled + '>Add to Cart</button>' +
      wishBtn +
      '<div class="amz-detail-divider"></div>' +
      '<div class="amz-delivery-note"><i class="fa-solid fa-location-dot"></i> Deliver to India 100001<br>Update location</div>' +
      '<div class="amz-detail-divider"></div>' +
      '<div class="amz-delivery-note"><strong>Return policy:</strong> 30-day easy returns.</div>' +
      "</div></div>" +
      '<div class="amz-reviews" id="amz-reviews"><h2>Customer reviews</h2></div>' +
      '<div id="amz-recent"></div>';

    document.getElementById("amz-buy-now").addEventListener("click", function () {
      var qty = parseInt(document.getElementById("amz-qty").value, 10) || 1;
      var cart = loadCart();
      var it = cart.find(function (i) { return i.name === p.name; });
      if (it) it.quantity = (it.quantity || 1) + qty;
      else cart.push({ name: p.name, price: Number(p.price), image: imageOf(p.image), quantity: qty });
      saveCart(cart);
      window.location.href = "checkout.html";
    });
    document.getElementById("amz-add-detail").addEventListener("click", function () {
      var qty = parseInt(document.getElementById("amz-qty").value, 10) || 1;
      var cart = loadCart();
      var it = cart.find(function (i) { return i.name === p.name; });
      if (it) it.quantity = (it.quantity || 1) + qty;
      else cart.push({ name: p.name, price: Number(p.price), image: imageOf(p.image), quantity: qty });
      saveCart(cart);
      var btn = this;
      btn.textContent = "Added ✓";
      setTimeout(function () { btn.textContent = "Add to Cart"; }, 1200);
    });

    renderReviews(p);
    getProducts().then(function (products) {
      var rec = document.getElementById("amz-recent");
      if (rec) renderRecent(rec, products);
    });
  }

  function renderReviews(p) {
    var wrap = document.getElementById("amz-reviews");
    var rating = ratingFor(p.name);
    var revs = getReviews(p.name);
    var u = getUser();
    var html =
      '<div class="amz-review-summary"><div class="amz-review-big">' +
      '<div class="amz-big-num">' + rating.rating + "</div>" + starsHtml(rating.rating, 18) +
      '<div style="color:var(--amz-gray);font-size:13px">' + rating.count + " global ratings</div></div>" +
      '<div><p class="mb-1">' + rating.count + " customer reviews for " + esc(p.name) + ".</p>" +
      '<a class="amz-btn amz-btn-light" href="#amz-review-form">Write a customer review</a></div></div>' +
      '<div id="amz-review-list">' + (revs.length ? revs.map(function (r) {
        return '<div class="amz-review-item"><div class="amz-review-head">' +
          '<span class="amz-review-user">' + esc(r.user) + "</span>" +
          '<span class="amz-review-verified"><i class="fa-solid fa-circle-check"></i> Verified Purchase</span>' +
          '<span class="amz-review-date">Reviewed ' + fmtDate(r.date) + "</span></div>" +
          "<div>" + starsHtml(r.rating) + "</div>" +
          '<div class="amz-review-body">' + esc(r.comment) + "</div></div>";
      }).join("") : '<p class="text-muted">There are no customer reviews yet. Be the first!</p>') + "</div>" +
      '<form class="amz-review-form" id="amz-review-form">' +
      "<h6 style='font-weight:700'>Write a customer review</h6>" +
      '<div class="amz-rating-input"><span>Your rating</span><div class="amz-stars" id="amz-star-pick">' +
      [1, 2, 3, 4, 5].map(function (n) { return "<i data-v='" + n + "' class='fa-regular fa-star'></i>"; }).join("") +
      "</div></div>" +
      '<label>Name</label><input type="text" id="amz-rev-name" placeholder="Your name" value="' + (u ? esc(u.name) : "") + '">' +
      '<label>Review</label><textarea id="amz-rev-text" rows="3" placeholder="Share your experience with this product..."></textarea>' +
      '<button class="amz-btn amz-btn-yellow" type="submit" style="margin-top:12px">Submit Review</button>' +
      '<div class="amz-form-msg" id="amz-rev-msg"></div></form>';

    wrap.innerHTML = html;

    var pick = document.getElementById("amz-star-pick");
    var chosen = 0;
    var icons = pick.querySelectorAll("i");
    function paintStars() {
      icons.forEach(function (ic) {
        var v = Number(ic.getAttribute("data-v"));
        ic.className = v <= chosen ? "fa-solid fa-star selected" : "fa-regular fa-star";
      });
    }
    icons.forEach(function (ic) {
      ic.addEventListener("mouseenter", function () {
        chosen = Number(ic.getAttribute("data-v"));
        paintStars();
      });
      ic.addEventListener("click", function () {
        chosen = Number(ic.getAttribute("data-v"));
        paintStars();
      });
    });
    pick.addEventListener("mouseleave", function () { if (!chosen) paintStars(); });

    document.getElementById("amz-review-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var name = document.getElementById("amz-rev-name").value.trim() || "Anonymous";
      var comment = document.getElementById("amz-rev-text").value.trim();
      if (!comment) { document.getElementById("amz-rev-msg").className = "amz-form-msg show"; document.getElementById("amz-rev-msg").textContent = "Please write a review."; return; }
      var ratingN = chosen || 5;
      addReview(p.name, { user: name, rating: ratingN, comment: comment, date: new Date().toISOString() });
      document.getElementById("amz-rev-msg").className = "amz-form-msg show";
      document.getElementById("amz-rev-msg").textContent = "Thank you! Your review has been posted.";
      renderReviews(p);
    });
  }

  /* ---------------- order tracking ---------------- */
  function trackOrder() {
    var root = document.getElementById("track-root");
    if (!root) return;
    var form = document.getElementById("track-form");
    if (!form) return;
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var input = document.getElementById("track-id");
      var id = (input ? input.value : "").trim();
      if (!id) {
        root.innerHTML = '<div class="amz-track-empty"><i class="fa-solid fa-magnifying-glass"></i><p>Please enter your order ID.</p></div>';
        return;
      }
      store().getOrders().then(function (orders) {
        var o = orders.find(function (x) { return String(x.id).toLowerCase() === id.toLowerCase(); });
        if (!o) {
          root.innerHTML = '<div class="amz-track-empty"><i class="fa-solid fa-box-open"></i><h3>Order not found</h3>' +
            "<p>We couldn't find an order with ID <strong>" + esc(id) + "</strong>. Please check and try again.</p></div>";
          return;
        }
        renderTrackOrder(root, o);
      });
    });
  }

  function renderTrackOrder(root, o) {
    var statuses = ["Pending", "Shipped", "Completed"];
    var idx = statuses.indexOf(o.status);
    if (o.status === "Cancelled") idx = -2;
    var steps = statuses.map(function (s, i) {
      var done = idx >= 0 && i <= idx;
      return "<div class='amz-track-step" + (done ? " done" : "") + "'>" +
        "<span class='amz-track-dot'><i class='fa-solid fa-" + (done ? "check" : "circle") + "'></i></span>" +
        "<span class='amz-track-label'>" + s + "</span></div>";
    }).join("");
    var items = (o.items || []).map(function (i) {
      return "<div class='amz-track-item'>" +
        "<img src='" + esc(imageOf(i.image)) + "' alt='" + esc(i.name) + "'>" +
        "<div><strong>" + esc(i.name) + "</strong><span>Qty: " + (i.quantity || 1) + "</span></div>" +
        "<span class='amz-track-price'>" + money((i.price || 0) * (i.quantity || 1)) + "</span></div>";
    }).join("");
    root.innerHTML =
      '<div class="amz-track-card">' +
      '<div class="amz-track-head"><h2>Order ' + esc(o.id) + "</h2>" +
      '<span class="amz-track-status">' + (o.status === "Cancelled" ? "Cancelled" : o.status) + "</span></div>" +
      '<div class="amz-track-meta">Placed on ' + fmtDate(o.date) + " · " + (o.items || []).length + " item(s) · " + esc(o.paymentMethod) + "</div>" +
      (o.status === "Cancelled" ? "" : '<div class="amz-track-steps">' + steps + "</div>") +
      '<div class="amz-track-divider"></div>' +
      '<div class="amz-track-items">' + (items || "<p class='text-muted'>No items.</p>") + "</div>" +
      '<div class="amz-track-divider"></div>' +
      '<div class="amz-track-totals"><span>Subtotal: ' + money(o.subtotal) + "</span>" +
      "<span>Shipping: " + money(o.shipping) + "</span>" +
      "<strong>Total: " + money(o.total) + "</strong></div>" +
      "</div>";
  }

  /* ---------------- auth page helper ---------------- */
  function redirectIfSignedIn() {
    if (getUser()) window.location.href = "index.html";
  }

  /* ---------------- admin auth ---------------- */
  function adminLogin(password) {
    return store().apiEnabled().then(function (on) {
      if (on) {
        return fetch("/api/admin/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: password })
        }).then(function (r) {
          return r.ok ? { ok: true } : { ok: false, error: "Incorrect password." };
        }).catch(function () {
          return { ok: false, error: "Server error. Please try again." };
        });
      }
      var def = localStorage.getItem("fruitablesAdminPass") || "admin123";
      return password === def ? { ok: true } : { ok: false, error: "Incorrect password." };
    });
  }
  function isAdmin() { return sessionStorage.getItem("fruitablesAdmin") === "1"; }
  function adminLoginSuccess() { sessionStorage.setItem("fruitablesAdmin", "1"); }
  function adminLogout() { sessionStorage.removeItem("fruitablesAdmin"); }

  /* ---------------- event delegation: add-to-cart + wishlist ---------------- */
  function wireAddToCart() {
    document.addEventListener("click", function (e) {
      var wishBtn = e.target.closest("[data-wish]");
      if (wishBtn) {
        var wName = wishBtn.getAttribute("data-wish");
        var wPrice = parseFloat(wishBtn.getAttribute("data-price")) || 0;
        var wImage = wishBtn.getAttribute("data-image") || "img/default.png";
        var nowWished = toggleWish(wName, wPrice, wImage);
        wishBtn.classList.toggle("active", nowWished);
        wishBtn.setAttribute("title", nowWished ? "Remove from wishlist" : "Add to wishlist");
        var ic = wishBtn.querySelector("i");
        if (ic) ic.className = "fa-" + (nowWished ? "solid" : "regular") + " fa-heart";
        if (wishBtn.classList.contains("amz-wish-detail")) {
          wishBtn.innerHTML = "<i class='fa-" + (nowWished ? "solid" : "regular") + " fa-heart'></i> " + (nowWished ? "Saved to Wishlist" : "Add to Wishlist");
        }
        updateBadge();
        var page = (window.location.pathname.split("/").pop() || "index.html").toLowerCase();
        if (page === "wishlist.html") {
          var wroot = document.getElementById("wishlist-root");
          if (wroot) wishlist();
        }
        return;
      }
      var btn = e.target.closest("[data-add-cart]");
      if (!btn) return;
      var name = btn.getAttribute("data-add-cart");
      var price = parseFloat(btn.getAttribute("data-price")) || 0;
      var image = btn.getAttribute("data-image") || "img/default.png";
      addToCart(name, price, image);
      var old = btn.textContent;
      btn.textContent = "Added ✓";
      setTimeout(function () { btn.textContent = old; }, 1200);
    });
  }

  /* ---------------- init ---------------- */
  function init() {
    var noChrome = document.body && document.body.classList.contains("amz-no-chrome");
    if (!noChrome) {
      if (document.body) document.body.classList.add("amazon-skin");
      else document.documentElement.classList.add("amazon-skin");
      buildHeader();
      buildFooter();
    }
    wireAddToCart();
    wireSearch();
    document.addEventListener("click", function (e) {
      var t = e.target;
      if (t && t.id === "amz-signout") {
        e.preventDefault();
        logout();
        renderAccount();
      }
    });
    window.addEventListener("storage", function (e) {
      if (e.key === CART_KEY) updateBadge();
    });
    window.addEventListener("amazon:cart", updateBadge);
    window.addEventListener("amazon:wish", function () {
      var w = document.getElementById("amz-wish-count");
      if (w) w.textContent = wishCount();
    });
  }

  function boot() { init(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

  return {
    loadCart: loadCart,
    saveCart: saveCart,
    cartCount: cartCount,
    addToCart: addToCart,
    setQty: setQty,
    cartSubtotal: cartSubtotal,
    money: money,
    starsHtml: starsHtml,
    ratingFor: ratingFor,
    getReviews: getReviews,
    addReview: addReview,
    currentUser: currentUser,
    login: login,
    logout: logout,
    signUp: signUp,
    signIn: signIn,
    getUser: getUser,
    redirectIfSignedIn: redirectIfSignedIn,
    adminLogin: adminLogin,
    isAdmin: isAdmin,
    adminLoginSuccess: adminLoginSuccess,
    adminLogout: adminLogout,
    card: card,
    priceHtml: priceHtml,
    imageOf: imageOf,
    home: home,
    shop: shop,
    productDetail: productDetail,
    goSearch: goSearch,
    loadWish: loadWish,
    saveWish: saveWish,
    wishCount: wishCount,
    isWished: isWished,
    toggleWish: toggleWish,
    wishlist: wishlist,
    recordView: recordView,
    trackOrder: trackOrder
  };
})();
