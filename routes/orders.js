const router = require("express").Router();
const mongoose = require("mongoose");
const { z } = require("zod");
const Order = require("../models/Order");
const Cart = require("../models/Cart");
const Product = require("../models/Product");
const { protect, allowRoles } = require("../middleware/auth");
const { validate } = require("../middleware/validate");
const { appEvents } = require("../events");

/* ── Zod schemas ─────────────────────────────────────────── */
const checkoutSchema = z.object({
  deliveryAddress: z.string().trim().min(1, "deliveryAddress is required")
});
const statusSchema = z.object({
  status: z.enum(["processing", "shipped", "delivered", "cancelled"], {
    errorMap: () => ({ message: "status must be processing, shipped, delivered, or cancelled" })
  })
});

router.use(protect);

/* ── Checkout (transactional) ────────────────────────────── */
router.post("/", allowRoles("customer"), validate(checkoutSchema), async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    let createdOrder;
    let lowStockProducts = [];
    await session.withTransaction(async () => {
      lowStockProducts = [];
      const cart = await Cart.findOne({ customer: req.user._id }).session(session);
      if (!cart || !cart.items.length) throw Object.assign(new Error("Cart is empty"), { statusCode: 400 });
      const orderItems = []; let total = 0;
      for (const item of cart.items) {
        const product = await Product.findOneAndUpdate(
          { _id: item.product, isActive: true, stock: { $gte: item.quantity } },
          { $inc: { stock: -item.quantity } },
          { new: true, session }
        );
        if (!product) throw Object.assign(new Error("A product is unavailable or has insufficient stock"), { statusCode: 409 });
        orderItems.push({ product: product._id, seller: product.seller, name: product.name, unitPrice: product.price, quantity: item.quantity });
        total += product.price * item.quantity;
        if (product.stock <= product.lowStockThreshold) lowStockProducts.push(product);
      }
      const docs = await Order.create([{
        customer: req.user._id, items: orderItems, totalAmount: total,
        deliveryAddress: req.body.deliveryAddress, payment: "simulated_pending"
      }], { session });
      createdOrder = docs[0];
      cart.items = []; await cart.save({ session });
    });
    appEvents.emit("order-placed", { order: createdOrder });
    for (const p of lowStockProducts) appEvents.emit("stock-low", { product: p });
    res.status(201).json({ success: true, order: createdOrder });
  } catch (e) { if (e.statusCode) res.status(e.statusCode); next(e); } finally { await session.endSession(); }
});

/* ── Simulate payment ────────────────────────────────────── */
router.post("/:id/pay", allowRoles("customer"), async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ success: false, message: "Order not found" });
    if (String(order.customer) !== String(req.user._id))
      return res.status(403).json({ success: false, message: "Not your order" });
    if (order.payment !== "simulated_pending")
      return res.status(400).json({ success: false, message: `Payment already ${order.payment}` });
    if (order.status === "cancelled")
      return res.status(400).json({ success: false, message: "Cannot pay for a cancelled order" });
    order.payment = "simulated_paid";
    await order.save();
    res.json({ success: true, order });
  } catch (e) { next(e); }
});

/* ── Customer cancels own placed order ───────────────────── */
router.post("/:id/cancel", allowRoles("customer"), async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    const order = await Order.findById(req.params.id);
    if (!order) { await session.endSession(); return res.status(404).json({ success: false, message: "Order not found" }); }
    if (String(order.customer) !== String(req.user._id)) { await session.endSession(); return res.status(403).json({ success: false, message: "Not your order" }); }
    if (order.status !== "placed") { await session.endSession(); return res.status(400).json({ success: false, message: "Only placed orders can be cancelled by customer" }); }
    await session.withTransaction(async () => {
      for (const item of order.items)
        await Product.updateOne({ _id: item.product }, { $inc: { stock: item.quantity } }, { session });
      order.status = "cancelled";
      order.payment = "simulated_refunded";
      await order.save({ session });
    });
    await session.endSession();
    appEvents.emit("order-status-changed", { order });
    res.json({ success: true, order });
  } catch (e) { await session.endSession(); next(e); }
});

/* ── Customer order history ──────────────────────────────── */
router.get("/my", allowRoles("customer"), async (req, res, next) => {
  try {
    const orders = await Order.find({ customer: req.user._id }).sort({ createdAt: -1 });
    res.json({ success: true, orders });
  } catch (e) { next(e); }
});

/* ── Seller / Admin order list ───────────────────────────── */
router.get("/seller", allowRoles("seller", "admin"), async (req, res, next) => {
  try {
    const filter = req.user.role === "seller" ? { "items.seller": req.user._id } : {};
    const orders = await Order.find(filter).sort({ createdAt: -1 });
    res.json({ success: true, orders });
  } catch (e) { next(e); }
});

/* ── Update order status (seller/admin state machine) ────── */
router.patch("/:id/status", allowRoles("seller", "admin"), validate(statusSchema), async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ success: false, message: "Order not found" });
    if (req.user.role === "seller" && !order.items.some(i => String(i.seller) === String(req.user._id)))
      return res.status(403).json({ success: false, message: "Order does not belong to this seller" });
    const transitions = { placed: ["processing", "cancelled"], processing: ["shipped", "cancelled"], shipped: ["delivered"], delivered: [], cancelled: [] };
    if (!transitions[order.status].includes(req.body.status))
      return res.status(400).json({ success: false, message: "Invalid order status transition" });
    if (req.body.status === "cancelled") {
      const session = await mongoose.startSession();
      await session.withTransaction(async () => {
        for (const item of order.items) await Product.updateOne({ _id: item.product }, { $inc: { stock: item.quantity } }, { session });
        order.payment = "simulated_refunded"; order.status = "cancelled"; await order.save({ session });
      });
      await session.endSession();
    } else { order.status = req.body.status; await order.save(); }
    appEvents.emit("order-status-changed", { order });
    res.json({ success: true, order });
  } catch (e) { next(e); }
});

/* ── Single order detail ─────────────────────────────────── */
router.get("/:id", async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ success: false, message: "Order not found" });
    const ok = req.user.role === "admin"
      || String(order.customer) === String(req.user._id)
      || (req.user.role === "seller" && order.items.some(i => String(i.seller) === String(req.user._id)));
    if (!ok) return res.status(403).json({ success: false, message: "Forbidden" });
    res.json({ success: true, order });
  } catch (e) { next(e); }
});

module.exports = router;
