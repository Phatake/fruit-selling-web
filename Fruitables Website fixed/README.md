# 🥬 Fruitables — Fresh Produce E-Commerce Storefront

A complete online grocery store demo for **fruits & vegetables** with an
Amazon-style shopping experience and a small **Python backend API**.

![Stack](https://img.shields.io/badge/stack-Python%20%2B%20HTML%20%2B%20CSS%20%2B%20JS-green)
![Python](https://img.shields.io/badge/python-3.8%2B-blue)
![Dependencies](https://img.shields.io/badge/dependencies-none-orange)

---

## ✨ Features

- 🏠 **Homepage** with hero slider, categories, today's deals & best sellers
- 🛒 **Shop page** with live search, category / price filters and sorting
- 🔍 **Instant search** suggestions in the header
- 📦 **Product detail** pages with stock levels, ratings and customer reviews
- 🛍️ **Cart**, **Wishlist** and **Checkout** (billing details + shipping + payment method)
- 📬 **Track your order** by order ID
- 🔐 **Admin panel** — dashboard, orders, stock management and payments
- 💾 **Persistent data** — orders & stock saved to `data.json`
- 🖥️ **Works without the server too** — falls back to `localStorage` when opened directly from disk
- 📡 **Fully offline** — Bootstrap & Font Awesome are bundled in `vendor/`, no CDN or internet needed
- ✅ **Zero third-party runtime dependencies** (Python standard library only)

## 📁 Project structure

```
├── server.py           # Python HTTP server + JSON REST API (stdlib only)
├── start.bat           # Windows one-click launcher
├── index.html          # Home (Amazon-style)
├── shop.html           # Shop / search / filters
├── shop-detail.html    # Product detail + reviews
├── cart.html           # Cart page
├── checkout.html       # Checkout / place order
├── vegetables.html     # Vegetable showcase page
├── login.html          # Sign in / create account
├── admin-login.html    # Admin password login
├── admin.html          # Admin dashboard (orders, stock, payments)
├── track-order.html    # Track an order by ID
├── wishlist.html       # Saved items
├── 404.html            # 404 page
├── testimonial.html    # Customer testimonials
├── contact.html        # Contact page
├── css/amazon.css      # Amazon-style theme
├── js/store.js         # Data layer (API first, localStorage fallback)
├── js/amazon.js        # Page rendering engine + cart/wishlist logic
├── js/search.js        # Legacy search modal wiring
└── vendor/             # Bootstrap 5 & Font Awesome (local, offline-ready)
```

## 🚀 Getting started

### Option 1 — Windows (double-click)

Double-click **`start.bat`**. It will:

1. Find a Python interpreter (`python`, `py -3` or `python3`).
2. Pick a free port (8000, 8001, …).
3. Start the server and open the site in your browser.

> If Python is missing, install it from <https://www.python.org/downloads/>
> and tick **"Add Python to PATH"** during installation.

### Option 2 — Any OS (terminal)

```bash
# from the project folder
python server.py          # Linux/macOS: python3 server.py
```

Then open <http://127.0.0.1:8000/index.html>

You can override the port and admin password:

```bash
PORT=9000 python server.py                 # Windows: set PORT=9000 && python server.py
ADMIN_PASSWORD=secret python server.py     # Windows: set ADMIN_PASSWORD=secret && python server.py
```

## 🔑 Demo credentials

| Area | Credential |
| ---- | ---------- |
| Admin panel | password `admin123` |

## 🔌 REST API

| Method | Endpoint | Description |
| ------ | -------- | ----------- |
| `GET`    | `/api/health`             | Health check |
| `GET`    | `/api/products`           | List products + stock |
| `POST`   | `/api/stock/adjust`       | `{ "name": "...", "delta": -1 }` |
| `POST`   | `/api/stock/reset`        | Reset stock to defaults |
| `GET`    | `/api/orders`             | List orders |
| `POST`   | `/api/orders`             | Create an order |
| `PATCH`  | `/api/orders/<id>/status` | `{ "status": "Shipped" }` |
| `GET`    | `/api/payments`           | Payments derived from orders |
| `POST`   | `/api/admin/login`        | `{ "password": "admin123" }` |
| `POST`   | `/api/reset`              | Clear orders + reset stock |

Data is persisted to `data.json` next to `server.py`. If the file is missing it
is recreated from the built-in product defaults (it is git-ignored).

## 🖥️ How the data layer works

`js/store.js` always tries the backend API first (`/api/health`). If the API is
unreachable (e.g. the HTML files are opened directly from disk), it transparently
falls back to `localStorage`, so the whole site still works as a static demo.

## 🧰 Tech notes

- Backend: Python 3 standard library (`http.server`) — no `pip install` needed.
- Frontend: vanilla HTML/CSS/JS + Bootstrap 5 + Font Awesome (bundled locally in `vendor/`, no internet required).
- Checkout order flow writes orders to the API and decrements stock automatically.

## 🙏 Credits

Storefront template by **HTML Codex** (fruitables template), distributed by
**ThemeWagon**. The Amazon-style UI, cart/wishlist engine, admin panel and the
Python backend were custom-built for this project.
