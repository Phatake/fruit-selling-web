// Fruitables data layer.
// Primary: the site's backend REST API (see server.py).
// Fallback: localStorage (used only when the API is unreachable, e.g. when the
// page is opened directly from disk). All methods return Promises.

window.FruitablesStore = (function () {
  "use strict";

  var STOCK_KEY = "fruitablesStock";
  var ORDERS_KEY = "fruitablesOrders";

  var PRODUCTS = [
    { name: "Grapes", price: 4.99, image: "img/fruite-item-5.jpg", category: "Fruits", stock: 50 },
    { name: "Raspberries", price: 4.99, image: "img/fruite-item-2.jpg", category: "Fruits", stock: 35 },
    { name: "Apricots", price: 4.99, image: "img/fruite-item-4.jpg", category: "Fruits", stock: 28 },
    { name: "Banana", price: 4.99, image: "img/fruite-item-3.jpg", category: "Fruits", stock: 60 },
    { name: "Oranges", price: 4.99, image: "img/fruite-item-1.jpg", category: "Fruits", stock: 42 },
    { name: "Apple", price: 5.99, image: "img/best-product-1.jpg", category: "Fruits", stock: 33 },
    { name: "Broccoli", price: 3.35, image: "img/single-item.jpg", category: "Vegetables", stock: 25 },
    { name: "Tomato", price: 4.99, image: "img/vegetable-item-1.jpg", category: "Vegetables", stock: 55 },
    { name: "Parsley", price: 4.99, image: "img/vegetable-item-6.jpg", category: "Vegetables", stock: 30 },
    { name: "Bell Pepper", price: 7.99, image: "img/vegetable-item-4.jpg", category: "Vegetables", stock: 20 },
    { name: "Potatoes", price: 3.99, image: "img/vegetable-item-5.jpg", category: "Vegetables", stock: 70 }
  ];

  // ---------- localStorage fallback helpers ----------
  function lsRead(key, fallback) {
    try {
      var val = JSON.parse(localStorage.getItem(key));
      return val === null || val === undefined ? fallback : val;
    } catch (e) {
      return fallback;
    }
  }
  function lsWrite(key, val) {
    localStorage.setItem(key, JSON.stringify(val));
  }
  function lsInitStock() {
    if (!localStorage.getItem(STOCK_KEY)) lsWrite(STOCK_KEY, PRODUCTS);
    return lsRead(STOCK_KEY, PRODUCTS);
  }
  function lsFind(list, name) {
    for (var i = 0; i < list.length; i++) if (list[i].name === name) return list[i];
    return null;
  }

  // ---------- API helpers ----------
  var API_KNOWN = null; // null = unknown, true/false = resolved

  function apiEnabled() {
    if (API_KNOWN !== null) return Promise.resolve(API_KNOWN);
    return fetch("/api/health", { method: "GET" })
      .then(function (r) { API_KNOWN = r.ok; return r.ok; })
      .catch(function () { API_KNOWN = false; return false; });
  }

  function api(path, opts) {
    return fetch("/api" + path, opts).then(function (r) {
      if (!r.ok) throw new Error("API error " + r.status);
      return r.json();
    });
  }

  function post(body) {
    return { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  }
  function patch(body) {
    return { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  }

  // ---------- Products / Stock ----------
  function getStock() {
    return apiEnabled().then(function (on) {
      if (on) return api("/products").then(function (d) { return d.products; });
      return lsInitStock().slice();
    });
  }

  function adjustStock(name, delta) {
    return apiEnabled().then(function (on) {
      if (on) return api("/stock/adjust", post({ name: name, delta: delta })).then(function (d) { return d.product; });
      var list = lsInitStock();
      var p = lsFind(list, name);
      if (!p) return null;
      p.stock = Math.max(0, (p.stock || 0) + delta);
      lsWrite(STOCK_KEY, list);
      return p;
    });
  }

  function resetStock() {
    return apiEnabled().then(function (on) {
      if (on) return api("/stock/reset", post({})).then(function (d) { return d.products; });
      lsWrite(STOCK_KEY, PRODUCTS);
      return PRODUCTS.slice();
    });
  }

  // ---------- Orders ----------
  function getOrders() {
    return apiEnabled().then(function (on) {
      if (on) return api("/orders").then(function (d) { return d.orders; });
      return lsRead(ORDERS_KEY, []);
    });
  }

  function placeOrder(details) {
    return apiEnabled().then(function (on) {
      if (on) return api("/orders", post(details)).then(function (d) { return d.order; });

      // localStorage fallback
      var orders = lsRead(ORDERS_KEY, []);
      var order = {
        id: "ORD-" + Date.now().toString(36).toUpperCase(),
        date: new Date().toISOString(),
        customer: details.customer,
        items: details.items,
        subtotal: details.subtotal,
        shipping: details.shipping,
        total: details.total,
        paymentMethod: details.paymentMethod,
        status: "Pending"
      };
      orders.push(order);
      lsWrite(ORDERS_KEY, orders);

      var stock = lsInitStock();
      details.items.forEach(function (item) {
        var p = lsFind(stock, item.name);
        if (p) p.stock = Math.max(0, (p.stock || 0) - item.quantity);
      });
      lsWrite(STOCK_KEY, stock);
      return order;
    });
  }

  function setOrderStatus(orderId, status) {
    return apiEnabled().then(function (on) {
      if (on) return api("/orders/" + encodeURIComponent(orderId) + "/status", patch({ status: status })).then(function (d) { return d.order; });
      var orders = lsRead(ORDERS_KEY, []);
      var found = null;
      orders.forEach(function (o) { if (o.id === orderId) { o.status = status; found = o; } });
      if (found) lsWrite(ORDERS_KEY, orders);
      return found;
    });
  }

  // ---------- Payments ----------
  function getPayments() {
    return apiEnabled().then(function (on) {
      if (on) return api("/payments").then(function (d) { return d.payments; });
      return lsRead(ORDERS_KEY, []).map(function (o) {
        return {
          id: o.id,
          orderId: o.id,
          date: o.date,
          amount: o.total,
          method: o.paymentMethod,
          status: o.status === "Cancelled" ? "Refunded" : (o.status === "Completed" ? "Paid" : "Pending")
        };
      });
    });
  }

  // ---------- Reset ----------
  function resetAll() {
    return apiEnabled().then(function (on) {
      if (on) return api("/reset", post({})).then(function () { return true; });
      lsWrite(ORDERS_KEY, []);
      lsWrite(STOCK_KEY, PRODUCTS);
      return true;
    });
  }

  // ---------- Formatting ----------
  function fmtDate(iso) {
    try {
      return new Date(iso).toLocaleString();
    } catch (e) {
      return iso;
    }
  }

  return {
    STOCK_KEY: STOCK_KEY,
    ORDERS_KEY: ORDERS_KEY,
    getStock: getStock,
    adjustStock: adjustStock,
    resetStock: resetStock,
    getOrders: getOrders,
    placeOrder: placeOrder,
    setOrderStatus: setOrderStatus,
    getPayments: getPayments,
    resetAll: resetAll,
    fmtDate: fmtDate,
    apiEnabled: apiEnabled
  };
})();
