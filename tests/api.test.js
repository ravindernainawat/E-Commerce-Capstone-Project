/**
 * Integration tests – Auth, Users, Products, Cart, Orders, Categories, Reports,
 *                     Concurrency, Payment, Customer Cancel, Notifications, Zod Validation
 *
 * Uses mongodb-memory-server (MongoMemoryReplSet) — zero external dependencies.
 */
const request = require("supertest");
const mongoose = require("mongoose");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const jwt = require("jsonwebtoken");

process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || "test_access_secret_for_jest_suite";
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || "test_refresh_secret_for_jest_suite";

const app = require("../app");
const User = require("../models/User");
const Category = require("../models/Category");
const Product = require("../models/Product");
const Cart = require("../models/Cart");
const Order = require("../models/Order");
const Notification = require("../models/Notification");
const { startEventListeners } = require("../events");

const accessToken = (id) =>
  jwt.sign({ sub: id }, process.env.JWT_ACCESS_SECRET, { expiresIn: "15m" });

let replSet;
let admin, seller, customer;
let adminToken, sellerToken, customerToken;
let category, product;

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replSet.getUri());

  // Register event listeners without Socket.IO so notifications are persisted
  startEventListeners(null);

  admin = await User.create({ name: "TA", email: "testadmin@test.com", password: "TestPass123!", role: "admin" });
  seller = await User.create({ name: "TS", email: "testseller@test.com", password: "TestPass123!", role: "seller" });
  customer = await User.create({ name: "TC", email: "testcust@test.com", password: "TestPass123!", role: "customer" });

  adminToken = accessToken(admin._id);
  sellerToken = accessToken(seller._id);
  customerToken = accessToken(customer._id);

  category = await Category.create({ name: "TestCat" });
  product = await Product.create({
    name: "Test Widget", description: "A widget", price: 500,
    category: category._id, seller: seller._id, stock: 10,
    lowStockThreshold: 3, sku: "TEST-SKU-001"
  });
});

afterAll(async () => {
  await mongoose.disconnect();
  if (replSet) await replSet.stop();
});

/* ================================================================
   ZOD VALIDATION
   ================================================================ */
describe("Zod Validation", () => {
  test("POST /api/auth/register — missing fields returns 400", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ email: "not-an-email" });
    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test("POST /api/products — invalid price type returns 400", async () => {
    const res = await request(app)
      .post("/api/products")
      .set("Authorization", `Bearer ${sellerToken}`)
      .send({ name: "Bad", price: "not-a-number", category: String(category._id), stock: 1, sku: "BAD-001" });
    expect(res.statusCode).toBe(400);
  });

  test("PATCH /api/orders/:id/status — invalid status rejected by Zod", async () => {
    const res = await request(app)
      .patch("/api/orders/000000000000000000000000/status")
      .set("Authorization", `Bearer ${sellerToken}`)
      .send({ status: "bogus" });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toMatch(/processing|shipped|delivered|cancelled/i);
  });

  test("POST /api/cart/items — string quantity rejected", async () => {
    const res = await request(app)
      .post("/api/cart/items")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productId: String(product._id), quantity: "two" });
    expect(res.statusCode).toBe(400);
  });
});

/* ================================================================
   AUTH
   ================================================================ */
describe("Auth", () => {
  test("POST /api/auth/register — creates a customer", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ name: "New User", email: "newcust@test.com", password: "TestPass123!" });
    expect(res.statusCode).toBe(201);
    expect(res.body.user.role).toBe("customer");
  });

  test("POST /api/auth/login — returns tokens", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "testseller@test.com", password: "TestPass123!" });
    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body).toHaveProperty("accessToken");
    expect(res.body).toHaveProperty("refreshToken");
    expect(res.body.user.role).toBe("seller");
  });

  test("POST /api/auth/login — wrong password returns 401", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "testseller@test.com", password: "WrongPassword" });
    expect(res.statusCode).toBe(401);
  });

  test("GET /api/auth/me — without token returns 401", async () => {
    const res = await request(app).get("/api/auth/me");
    expect(res.statusCode).toBe(401);
  });

  test("GET /api/auth/me — with valid token returns profile", async () => {
    const res = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${sellerToken}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.user.email).toBe("testseller@test.com");
  });
});

/* ================================================================
   ADMIN USER MANAGEMENT
   ================================================================ */
describe("Admin Users (/api/users)", () => {
  test("GET /api/users — customer is forbidden (403)", async () => {
    const res = await request(app)
      .get("/api/users")
      .set("Authorization", `Bearer ${customerToken}`);
    expect(res.statusCode).toBe(403);
  });

  test("GET /api/users — admin lists users with pagination", async () => {
    const res = await request(app)
      .get("/api/users?page=1&limit=10")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.users)).toBe(true);
    expect(res.body.total).toBeGreaterThanOrEqual(3);
  });

  test("PATCH /api/users/:id/role — admin promotes customer to seller and back", async () => {
    const target = await User.findOne({ email: "newcust@test.com" });
    const res1 = await request(app)
      .patch(`/api/users/${target._id}/role`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "seller" });
    expect(res1.statusCode).toBe(200);
    expect(res1.body.user.role).toBe("seller");

    const res2 = await request(app)
      .patch(`/api/users/${target._id}/role`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "customer" });
    expect(res2.statusCode).toBe(200);
    expect(res2.body.user.role).toBe("customer");
  });

  test("PATCH /api/users/:id/role — admin cannot change own role", async () => {
    const res = await request(app)
      .patch(`/api/users/${admin._id}/role`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "customer" });
    expect(res.statusCode).toBe(400);
  });

  test("PATCH /api/users/:id/status — admin deactivates & reactivates user", async () => {
    const target = await User.findOne({ email: "newcust@test.com" });
    const res1 = await request(app)
      .patch(`/api/users/${target._id}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(res1.statusCode).toBe(200);
    expect(res1.body.user.isActive).toBe(false);

    const res2 = await request(app)
      .patch(`/api/users/${target._id}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isActive: true });
    expect(res2.statusCode).toBe(200);
    expect(res2.body.user.isActive).toBe(true);
  });
});

/* ================================================================
   PRODUCTS
   ================================================================ */
describe("Products", () => {
  test("GET /api/products — public listing", async () => {
    const res = await request(app).get("/api/products");
    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.products)).toBe(true);
  });

  test("POST /api/products — seller can create", async () => {
    const res = await request(app)
      .post("/api/products")
      .set("Authorization", `Bearer ${sellerToken}`)
      .send({
        name: "Second Widget", description: "Another one", price: 300,
        category: String(category._id), stock: 5, lowStockThreshold: 2, sku: "TEST-SKU-002"
      });
    expect(res.statusCode).toBe(201);
  });

  test("POST /api/products — customer is forbidden (403)", async () => {
    const res = await request(app)
      .post("/api/products")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ name: "X", price: 1, category: String(category._id), stock: 1, sku: "NOPE" });
    expect(res.statusCode).toBe(403);
  });

  test("POST /api/products — mass-assignment of seller is blocked by Zod", async () => {
    const res = await request(app)
      .post("/api/products")
      .set("Authorization", `Bearer ${sellerToken}`)
      .send({
        name: "Hacked Widget", price: 100,
        category: String(category._id), stock: 1, sku: "TEST-HACK-999",
        seller: String(admin._id)
      });
    expect(res.statusCode).toBe(201);
    const created = await Product.findById(res.body.product._id);
    expect(String(created.seller)).toBe(String(seller._id));
    await Product.deleteOne({ _id: created._id });
  });

  test("GET /api/products — search + pagination", async () => {
    const res = await request(app).get("/api/products?search=Widget&page=1&limit=5");
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("totalPages");
  });
});

/* ================================================================
   CATEGORIES
   ================================================================ */
describe("Categories", () => {
  test("GET /api/categories — public", async () => {
    const res = await request(app).get("/api/categories");
    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
  });

  test("DELETE /api/categories/:id — blocked when products exist (409)", async () => {
    const res = await request(app)
      .delete(`/api/categories/${category._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.statusCode).toBe(409);
    expect(res.body.message).toMatch(/active product/i);
  });

  test("DELETE /api/categories/:id — allowed when empty", async () => {
    const empty = await Category.create({ name: "EmptyCat" });
    const res = await request(app)
      .delete(`/api/categories/${empty._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.statusCode).toBe(200);
  });
});

/* ================================================================
   CART & ORDERS
   ================================================================ */
describe("Cart & Orders", () => {
  test("POST /api/cart/items — customer adds item", async () => {
    const res = await request(app)
      .post("/api/cart/items")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productId: String(product._id), quantity: 2 });
    expect(res.statusCode).toBe(201);
    expect(res.body.cart.items.length).toBeGreaterThanOrEqual(1);
  });

  test("GET /api/cart — customer sees cart", async () => {
    const res = await request(app)
      .get("/api/cart")
      .set("Authorization", `Bearer ${customerToken}`);
    expect(res.statusCode).toBe(200);
  });

  test("POST /api/orders — checkout creates order", async () => {
    const res = await request(app)
      .post("/api/orders")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ deliveryAddress: "123 Test Street" });
    expect(res.statusCode).toBe(201);
    expect(res.body.order).toHaveProperty("totalAmount");
    expect(res.body.order.status).toBe("placed");
    expect(res.body.order.payment).toBe("simulated_pending");

    const updated = await Product.findById(product._id);
    expect(updated.stock).toBe(8);
  });

  test("POST /api/orders — empty cart returns 400", async () => {
    const res = await request(app)
      .post("/api/orders")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ deliveryAddress: "123 Test Street" });
    expect(res.statusCode).toBe(400);
  });

  test("PATCH /api/orders/:id/status — invalid transition rejected", async () => {
    const order = await Order.findOne({ customer: customer._id });
    const res = await request(app)
      .patch(`/api/orders/${order._id}/status`)
      .set("Authorization", `Bearer ${sellerToken}`)
      .send({ status: "delivered" });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toMatch(/invalid.*transition/i);
  });

  test("PATCH /api/orders/:id/status — valid transition accepted", async () => {
    const order = await Order.findOne({ customer: customer._id });
    const res = await request(app)
      .patch(`/api/orders/${order._id}/status`)
      .set("Authorization", `Bearer ${sellerToken}`)
      .send({ status: "processing" });
    expect(res.statusCode).toBe(200);
    expect(res.body.order.status).toBe("processing");
  });
});

/* ================================================================
   PAYMENT & CUSTOMER CANCELLATION
   ================================================================ */
describe("Payment & Customer Cancellation", () => {
  let payableOrderId, cancellableOrderId;

  test("Setup + POST /api/orders/:id/pay — customer pays", async () => {
    // Add item and checkout for a payable order
    await request(app).post("/api/cart/items")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productId: String(product._id), quantity: 1 });
    const checkout = await request(app).post("/api/orders")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ deliveryAddress: "Payment Lane" });
    expect(checkout.statusCode).toBe(201);
    payableOrderId = checkout.body.order._id;

    const res = await request(app)
      .post(`/api/orders/${payableOrderId}/pay`)
      .set("Authorization", `Bearer ${customerToken}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.order.payment).toBe("simulated_paid");
  });

  test("POST /api/orders/:id/pay — double-pay rejected", async () => {
    const res = await request(app)
      .post(`/api/orders/${payableOrderId}/pay`)
      .set("Authorization", `Bearer ${customerToken}`);
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toMatch(/already/i);
  });

  test("Setup + POST /api/orders/:id/cancel — customer cancels own placed order", async () => {
    await request(app).post("/api/cart/items")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productId: String(product._id), quantity: 1 });
    const checkout = await request(app).post("/api/orders")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ deliveryAddress: "Cancel Avenue" });
    expect(checkout.statusCode).toBe(201);
    cancellableOrderId = checkout.body.order._id;

    const before = await Product.findById(product._id);
    const res = await request(app)
      .post(`/api/orders/${cancellableOrderId}/cancel`)
      .set("Authorization", `Bearer ${customerToken}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.order.status).toBe("cancelled");
    expect(res.body.order.payment).toBe("simulated_refunded");

    const after = await Product.findById(product._id);
    expect(after.stock).toBe(before.stock + 1);
  });

  test("POST /api/orders/:id/cancel — cannot cancel non-placed order", async () => {
    // The first order from Cart & Orders is in 'processing' state
    const processingOrder = await Order.findOne({ customer: customer._id, status: "processing" });
    const res = await request(app)
      .post(`/api/orders/${processingOrder._id}/cancel`)
      .set("Authorization", `Bearer ${customerToken}`);
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toMatch(/placed/i);
  });
});

/* ================================================================
   NOTIFICATIONS
   ================================================================ */
describe("Notifications", () => {
  test("GET /api/notifications — customer sees persisted notifications", async () => {
    // Wait briefly for async event handlers to persist
    await new Promise(r => setTimeout(r, 500));
    const res = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${customerToken}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.notifications)).toBe(true);
    expect(res.body.total).toBeGreaterThanOrEqual(1);
    expect(res.body).toHaveProperty("unreadCount");
  });

  test("PATCH /api/notifications/:id/read — mark single as read", async () => {
    const list = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${customerToken}`);
    const notif = list.body.notifications[0];
    const res = await request(app)
      .patch(`/api/notifications/${notif._id}/read`)
      .set("Authorization", `Bearer ${customerToken}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.notification.read).toBe(true);
  });

  test("PATCH /api/notifications/read-all — mark all as read", async () => {
    const res = await request(app)
      .patch("/api/notifications/read-all")
      .set("Authorization", `Bearer ${customerToken}`);
    expect(res.statusCode).toBe(200);
    expect(typeof res.body.marked).toBe("number");
  });

  test("GET /api/notifications — seller receives new-order notifications", async () => {
    await new Promise(r => setTimeout(r, 300));
    const res = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${sellerToken}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.total).toBeGreaterThanOrEqual(1);
    const types = res.body.notifications.map(n => n.type);
    expect(types).toContain("seller:new-order");
  });
});

/* ================================================================
   CONCURRENCY
   ================================================================ */
describe("Checkout Concurrency", () => {
  test("10 parallel checkouts for stock=3 produce exactly 3 successes and no negative stock", async () => {
    const limitedProduct = await Product.create({
      name: "Limited Drop", description: "Only 3 available", price: 999,
      category: category._id, seller: seller._id, stock: 3,
      lowStockThreshold: 1, sku: "TEST-DROP-003"
    });

    const tokens = [];
    for (let i = 0; i < 10; i++) {
      const buyer = await User.create({
        name: `Buyer ${i}`, email: `buyer${i}@test.com`, password: "TestPass123!", role: "customer"
      });
      await Cart.create({
        customer: buyer._id,
        items: [{ product: limitedProduct._id, quantity: 1 }]
      });
      tokens.push(accessToken(buyer._id));
    }

    const responses = await Promise.all(
      tokens.map((token) =>
        request(app)
          .post("/api/orders")
          .set("Authorization", `Bearer ${token}`)
          .send({ deliveryAddress: "Concurrency Ave" })
      )
    );

    const successes = responses.filter((r) => r.statusCode === 201);
    const failures = responses.filter((r) => r.statusCode !== 201);

    expect(successes.length).toBe(3);
    expect(failures.length).toBe(7);

    const finalProduct = await Product.findById(limitedProduct._id);
    expect(finalProduct.stock).toBe(0);
  });
});

/* ================================================================
   REPORTS
   ================================================================ */
describe("Reports", () => {
  test("GET /api/reports/low-stock", async () => {
    const res = await request(app)
      .get("/api/reports/low-stock")
      .set("Authorization", `Bearer ${sellerToken}`);
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("count");
  });

  test("GET /api/reports/inventory-by-category", async () => {
    const res = await request(app)
      .get("/api/reports/inventory-by-category")
      .set("Authorization", `Bearer ${sellerToken}`);
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body.summary)).toBe(true);
  });

  test("GET /api/reports/sales", async () => {
    const res = await request(app)
      .get("/api/reports/sales")
      .set("Authorization", `Bearer ${sellerToken}`);
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body.report)).toBe(true);
  });

  test("GET /api/reports/best-sellers", async () => {
    const res = await request(app)
      .get("/api/reports/best-sellers")
      .set("Authorization", `Bearer ${sellerToken}`);
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body.bestSellers)).toBe(true);
  });

  test("Reports — customer is forbidden (403)", async () => {
    const res = await request(app)
      .get("/api/reports/low-stock")
      .set("Authorization", `Bearer ${customerToken}`);
    expect(res.statusCode).toBe(403);
  });
});
