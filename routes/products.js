const router = require("express").Router();
const { z } = require("zod");
const Product = require("../models/Product");
const { protect, allowRoles } = require("../middleware/auth");
const { validate } = require("../middleware/validate");
const { appEvents } = require("../events");

/* ── Zod schemas ─────────────────────────────────────────── */
const createSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).optional(),
  price: z.number().min(0, "Price must be >= 0"),
  category: z.string().min(1, "Category is required"),
  stock: z.number().int("Stock must be an integer").min(0),
  lowStockThreshold: z.number().int().min(0).optional(),
  sku: z.string().trim().min(1, "SKU is required")
});
const updateSchema = createSchema.partial();
const stockSchema = z.object({
  change: z.number().int("change must be an integer").refine(n => n !== 0, "change must be non-zero")
});

/* ── Public endpoints ────────────────────────────────────── */
router.get("/", async (req, res, next) => {
  try {
    const { search, category, minPrice, maxPrice, sort = "createdAt", order = "desc", page = 1, limit = 10 } = req.query;
    const filter = { isActive: true };
    if (search) filter.$text = { $search: String(search) };
    if (category) filter.category = category;
    if (minPrice !== undefined || maxPrice !== undefined) {
      filter.price = {};
      if (minPrice !== undefined) filter.price.$gte = Number(minPrice);
      if (maxPrice !== undefined) filter.price.$lte = Number(maxPrice);
      if (Object.values(filter.price).some(Number.isNaN))
        return res.status(400).json({ success: false, message: "Price filters must be numeric" });
    }
    const p = Math.max(1, parseInt(page) || 1), l = Math.min(100, Math.max(1, parseInt(limit) || 10));
    const allowed = ["name", "price", "stock", "createdAt"];
    const s = allowed.includes(sort) ? sort : "createdAt";
    const [products, total] = await Promise.all([
      Product.find(filter).populate("category", "name").populate("seller", "name")
        .sort({ [s]: order === "asc" ? 1 : -1 }).skip((p - 1) * l).limit(l),
      Product.countDocuments(filter)
    ]);
    res.json({ success: true, total, page: p, limit: l, totalPages: Math.ceil(total / l), products });
  } catch (e) { next(e); }
});

router.get("/:id", async (req, res, next) => {
  try {
    const product = await Product.findOne({ _id: req.params.id, isActive: true })
      .populate("category", "name").populate("seller", "name");
    if (!product) return res.status(404).json({ success: false, message: "Product not found" });
    res.json({ success: true, product });
  } catch (e) { next(e); }
});

/* ── Protected endpoints (Zod strips unknown fields automatically) ── */
router.post("/", protect, allowRoles("seller", "admin"), validate(createSchema), async (req, res, next) => {
  try {
    req.body.seller = req.user._id;
    const product = await Product.create(req.body);
    appEvents.emit("product-updated", { product });
    res.status(201).json({ success: true, product });
  } catch (e) { next(e); }
});

router.patch("/:id", protect, allowRoles("seller", "admin"), validate(updateSchema), async (req, res, next) => {
  try {
    const filter = { _id: req.params.id };
    if (req.user.role === "seller") filter.seller = req.user._id;
    const product = await Product.findOneAndUpdate(filter, req.body, { new: true, runValidators: true });
    if (!product) return res.status(404).json({ success: false, message: "Product not found or not owned by seller" });
    appEvents.emit("product-updated", { product });
    res.json({ success: true, product });
  } catch (e) { next(e); }
});

router.delete("/:id", protect, allowRoles("seller", "admin"), async (req, res, next) => {
  try {
    const filter = { _id: req.params.id };
    if (req.user.role === "seller") filter.seller = req.user._id;
    const product = await Product.findOneAndUpdate(filter, { isActive: false }, { new: true });
    if (!product) return res.status(404).json({ success: false, message: "Product not found or not owned by seller" });
    appEvents.emit("product-updated", { product });
    res.json({ success: true, message: "Product deactivated" });
  } catch (e) { next(e); }
});

router.patch("/:id/stock", protect, allowRoles("seller", "admin"), validate(stockSchema), async (req, res, next) => {
  try {
    const change = req.body.change;
    const filter = { _id: req.params.id, stock: { $gte: Math.max(0, -change) } };
    if (req.user.role === "seller") filter.seller = req.user._id;
    const product = await Product.findOneAndUpdate(filter, { $inc: { stock: change } }, { new: true, runValidators: true });
    if (!product) return res.status(400).json({ success: false, message: "Product unavailable, not owned by seller, or insufficient stock" });
    if (product.stock <= product.lowStockThreshold) appEvents.emit("stock-low", { product });
    appEvents.emit("product-updated", { product });
    res.json({ success: true, product });
  } catch (e) { next(e); }
});

module.exports = router;
