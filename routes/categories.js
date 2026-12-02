const router = require("express").Router();
const { z } = require("zod");
const Category = require("../models/Category");
const Product = require("../models/Product");
const { protect, allowRoles } = require("../middleware/auth");
const { validate } = require("../middleware/validate");

/* ── Zod schemas ─────────────────────────────────────────── */
const createCategorySchema = z.object({
  name: z.string().trim().min(1, "Category name is required"),
  description: z.string().trim().max(300).optional()
});
const updateCategorySchema = createCategorySchema.partial();

router.get("/", async (req, res, next) => {
  try { res.json({ success: true, categories: await Category.find().sort({ name: 1 }) }); } catch (e) { next(e); }
});

router.post("/", protect, allowRoles("admin"), validate(createCategorySchema), async (req, res, next) => {
  try { const category = await Category.create(req.body); res.status(201).json({ success: true, category }); } catch (e) { next(e); }
});

router.patch("/:id", protect, allowRoles("admin"), validate(updateCategorySchema), async (req, res, next) => {
  try {
    const category = await Category.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!category) return res.status(404).json({ success: false, message: "Category not found" });
    res.json({ success: true, category });
  } catch (e) { next(e); }
});

router.delete("/:id", protect, allowRoles("admin"), async (req, res, next) => {
  try {
    const productCount = await Product.countDocuments({ category: req.params.id, isActive: true });
    if (productCount > 0) return res.status(409).json({ success: false, message: `Cannot delete category: ${productCount} active product(s) still reference it` });
    const category = await Category.findByIdAndDelete(req.params.id);
    if (!category) return res.status(404).json({ success: false, message: "Category not found" });
    res.json({ success: true, message: "Category deleted" });
  } catch (e) { next(e); }
});

module.exports = router;
