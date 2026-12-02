const EventEmitter = require("events");
const Notification = require("../models/Notification");
const appEvents = new EventEmitter();

/** Fire-and-forget notification persistence (non-critical). */
async function persistNotification(user, type, data) {
  try { await Notification.create({ user, type, data }); } catch (_) { /* log in production */ }
}

function startEventListeners(io) {
  appEvents.on("order-placed", async ({ order }) => {
    const customerData = { orderId: String(order._id), status: order.status, totalAmount: order.totalAmount };
    if (io) io.to(`user:${order.customer}`).emit("order:placed", customerData);
    await persistNotification(order.customer, "order:placed", customerData);

    for (const sellerId of new Set(order.items.map(i => String(i.seller)))) {
      const sellerData = { orderId: String(order._id), totalAmount: order.totalAmount, items: order.items };
      if (io) io.to(`user:${sellerId}`).emit("seller:new-order", sellerData);
      await persistNotification(sellerId, "seller:new-order", sellerData);
    }

    // Broadcast live stock decrement to all connected clients
    if (io && order.items) {
      io.emit("stock:updated", {
        orderId: String(order._id),
        items: order.items.map(i => ({ productId: String(i.product), quantity: i.quantity }))
      });
    }
  });

  appEvents.on("stock-low", async ({ product }) => {
    const data = { productId: String(product._id), name: product.name, stock: product.stock };
    if (io) io.to(`user:${product.seller}`).emit("inventory:low-stock", data);
    await persistNotification(product.seller, "inventory:low-stock", data);
  });

  appEvents.on("order-status-changed", async ({ order }) => {
    const data = { orderId: String(order._id), status: order.status };
    if (io) io.to(`user:${order.customer}`).emit("order:status", data);
    if (io) io.emit("order:status-updated", data);
    await persistNotification(order.customer, "order:status", data);
  });

  appEvents.on("product-updated", async ({ product }) => {
    if (io) io.emit("product:updated", { product });
  });
}

module.exports = { appEvents, startEventListeners };
