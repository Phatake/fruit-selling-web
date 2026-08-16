#!/usr/bin/env python3
"""
Fruitables Website Server
-------------------------
Serves the static site AND a small JSON REST API. Zero third-party
dependencies (Python standard library only).

API endpoints
  GET    /api/health                  -> {ok: true}
  GET    /api/products                -> {products: [...]}
  POST   /api/stock/adjust            -> {product: {...}}     body {name, delta}
  POST   /api/stock/reset             -> {products: [...]}
  GET    /api/orders                  -> {orders: [...]}
  POST   /api/orders                  -> {order: {...}}       body {customer, items, subtotal, shipping, total, paymentMethod}
  PATCH  /api/orders/<id>/status      -> {order: {...}}       body {status}
  GET    /api/payments                -> {payments: [...]}
  POST   /api/reset                   -> {ok: true}  (clears orders, resets stock)

Data is persisted to data.json next to this file.
"""

import json
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
DATA_FILE = os.path.join(ROOT, "data.json")
HOST = os.environ.get("HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "8000"))

PRODUCTS = [
    {"name": "Grapes", "price": 4.99, "image": "img/fruite-item-5.jpg", "category": "Fruits", "stock": 50},
    {"name": "Raspberries", "price": 4.99, "image": "img/fruite-item-2.jpg", "category": "Fruits", "stock": 35},
    {"name": "Apricots", "price": 4.99, "image": "img/fruite-item-4.jpg", "category": "Fruits", "stock": 28},
    {"name": "Banana", "price": 4.99, "image": "img/fruite-item-3.jpg", "category": "Fruits", "stock": 60},
    {"name": "Oranges", "price": 4.99, "image": "img/fruite-item-1.jpg", "category": "Fruits", "stock": 42},
    {"name": "Apple", "price": 5.99, "image": "img/best-product-1.jpg", "category": "Fruits", "stock": 33},
    {"name": "Broccoli", "price": 3.35, "image": "img/single-item.jpg", "category": "Vegetables", "stock": 25},
    {"name": "Tomato", "price": 4.99, "image": "img/vegetable-item-1.jpg", "category": "Vegetables", "stock": 55},
    {"name": "Parsley", "price": 4.99, "image": "img/vegetable-item-6.jpg", "category": "Vegetables", "stock": 30},
    {"name": "Bell Pepper", "price": 7.99, "image": "img/vegetable-item-4.jpg", "category": "Vegetables", "stock": 20},
    {"name": "Potatoes", "price": 3.99, "image": "img/vegetable-item-5.jpg", "category": "Vegetables", "stock": 70},
]

ALLOWED_STATUS = {"Pending", "Shipped", "Completed", "Cancelled"}

# Password required to access the admin panel (admin-login.html).
# Override with the ADMIN_PASSWORD environment variable.
ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "admin123")

_lock = threading.Lock()


def default_data():
    return {"products": [dict(p) for p in PRODUCTS], "orders": []}


def load_data():
    if os.path.exists(DATA_FILE):
        try:
            with open(DATA_FILE, "r", encoding="utf-8") as fh:
                data = json.load(fh)
            if isinstance(data, dict) and isinstance(data.get("products"), list) and isinstance(data.get("orders"), list):
                return data
        except Exception:
            pass
    return default_data()


def save_data(data):
    tmp = DATA_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(data, fh, indent=2)
    os.replace(tmp, DATA_FILE)


DATA = load_data()


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def log_message(self, fmt, *args):
        pass

    # ---- dispatch ----
    def do_GET(self):
        if self.path.startswith("/api/"):
            self._route("GET")
        else:
            super().do_GET()

    def do_POST(self):
        if self.path.startswith("/api/"):
            self._route("POST")
        else:
            self.send_error(404)

    def do_PATCH(self):
        if self.path.startswith("/api/"):
            self._route("PATCH")
        else:
            self.send_error(404)

    def do_PUT(self):
        self.do_PATCH()

    # ---- helpers ----
    def _send_json(self, obj, status=200):
        payload = json.dumps(obj).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(payload)

    def _body(self):
        try:
            length = int(self.headers.get("Content-Length", 0) or 0)
        except ValueError:
            length = 0
        if length <= 0:
            return {}
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
            return data if isinstance(data, dict) else {}
        except Exception:
            return {}

    # ---- routing ----
    def _route(self, method):
        parsed = self.path.split("?", 1)[0]
        segments = [s for s in parsed.strip("/").split("/") if s]  # ["api", resource, ...]

        if len(segments) < 2 or segments[0] != "api":
            self._send_json({"error": "not found"}, 404)
            return

        resource = segments[1]

        try:
            with _lock:
                if resource == "health" and method == "GET":
                    self._send_json({"ok": True})
                elif resource == "products" and method == "GET":
                    self._send_json({"products": DATA["products"]})
                elif resource == "orders":
                    self._orders_route(method, segments)
                elif resource == "payments" and method == "GET":
                    self._send_json({"payments": self._payments()})
                elif resource == "stock":
                    self._stock_route(method, segments)
                elif resource == "admin" and method == "POST":
                    self._admin_login()
                elif resource == "reset" and method == "POST":
                    self._reset()
                    self._send_json({"ok": True})
                else:
                    self._send_json({"error": "not found"}, 404)
        except Exception as exc:  # pragma: no cover
            self._send_json({"error": str(exc)}, 500)

    # ---- sub-routes ----
    def _orders_route(self, method, segments):
        if method == "GET":
            self._send_json({"orders": DATA["orders"]})
            return
        if method == "POST":
            self._create_order()
            return
        if method == "PATCH" and len(segments) == 4 and segments[3] == "status":
            self._set_order_status(segments[2])
            return
        self._send_json({"error": "not found"}, 404)

    def _stock_route(self, method, segments):
        if method == "POST" and len(segments) == 3 and segments[2] == "adjust":
            self._adjust_stock()
            return
        if method == "POST" and len(segments) == 3 and segments[2] == "reset":
            DATA["products"] = [dict(p) for p in PRODUCTS]
            save_data(DATA)
            self._send_json({"products": DATA["products"]})
            return
        self._send_json({"error": "not found"}, 404)

    # ---- actions ----
    def _create_order(self):
        body = self._body()
        items = body.get("items")
        if not isinstance(items, list) or not items:
            self._send_json({"error": "order must include items"}, 400)
            return

        order_id = "ORD-" + hex(int.from_bytes(os.urandom(6), "big"))[2:].upper()

        order = {
            "id": order_id,
            "date": self._now_iso(),
            "customer": {
                "first": str(body.get("customer", {}).get("first", "")),
                "last": str(body.get("customer", {}).get("last", "")),
                "email": str(body.get("customer", {}).get("email", "")),
                "mobile": str(body.get("customer", {}).get("mobile", "")),
                "address": str(body.get("customer", {}).get("address", "")),
                "city": str(body.get("customer", {}).get("city", "")),
                "country": str(body.get("customer", {}).get("country", "")),
                "zip": str(body.get("customer", {}).get("zip", "")),
                "company": str(body.get("customer", {}).get("company", "")),
            },
            "items": items,
            "subtotal": round(float(body.get("subtotal", 0) or 0), 2),
            "shipping": round(float(body.get("shipping", 0) or 0), 2),
            "total": round(float(body.get("total", 0) or 0), 2),
            "paymentMethod": str(body.get("paymentMethod", "Card / Online Payment")),
            "status": "Pending",
        }

        # Decrement stock
        for item in items:
            name = item.get("name")
            qty = int(item.get("quantity", 1) or 1)
            for p in DATA["products"]:
                if p["name"] == name:
                    p["stock"] = max(0, int(p["stock"]) - qty)

        DATA["orders"].append(order)
        save_data(DATA)
        self._send_json({"order": order}, 201)

    def _set_order_status(self, order_id):
        body = self._body()
        status = body.get("status")
        if status not in ALLOWED_STATUS:
            self._send_json({"error": "invalid status"}, 400)
            return
        for o in DATA["orders"]:
            if o["id"] == order_id:
                o["status"] = status
                save_data(DATA)
                self._send_json({"order": o})
                return
        self._send_json({"error": "order not found"}, 404)

    def _admin_login(self):
        body = self._body()
        password = str(body.get("password", ""))
        if password == ADMIN_PASSWORD:
            self._send_json({"ok": True})
        else:
            self._send_json({"ok": False, "error": "Incorrect password."}, 401)

    def _adjust_stock(self):
        body = self._body()
        name = body.get("name")
        try:
            delta = int(body.get("delta", 0) or 0)
        except (TypeError, ValueError):
            self._send_json({"error": "invalid delta"}, 400)
            return
        for p in DATA["products"]:
            if p["name"] == name:
                p["stock"] = max(0, int(p["stock"]) + delta)
                save_data(DATA)
                self._send_json({"product": p})
                return
        self._send_json({"error": "product not found"}, 404)

    def _reset(self):
        DATA["products"] = [dict(p) for p in PRODUCTS]
        DATA["orders"] = []
        save_data(DATA)

    def _payments(self):
        payments = []
        for o in DATA["orders"]:
            if o["status"] == "Cancelled":
                pay_status = "Refunded"
            elif o["status"] == "Completed":
                pay_status = "Paid"
            else:
                pay_status = "Pending"
            payments.append({
                "id": o["id"],
                "orderId": o["id"],
                "date": o["date"],
                "amount": o["total"],
                "method": o["paymentMethod"],
                "status": pay_status,
            })
        return payments

    @staticmethod
    def _now_iso():
        from datetime import datetime, timezone
        return datetime.now(timezone.utc).isoformat()


def main():
    os.chdir(ROOT)
    httpd = ThreadingHTTPServer((HOST, PORT), Handler)
    url = "http://%s:%d/index.html" % (HOST, PORT)
    print("=" * 50)
    print(" Fruitables Website Server running")
    print(" Site:    %s" % url)
    print(" Admin:   http://%s:%d/admin.html" % (HOST, PORT))
    print(" API:     http://%s:%d/api/health" % (HOST, PORT))
    print(" Press Ctrl+C to stop.")
    print("=" * 50)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
