const router = require("express").Router();
const { z } = require("zod");
const User = require("../models/User");
const { protect, allowRoles } = require("../middleware/auth");
const { validate } = require("../middleware/validate");

/* ── Zod schemas ─────────────────────────────────────────── */
const roleSchema = z.object({
  role: z.enum(["customer", "seller", "admin"], {
    errorMap: () => ({ message: "Invalid role; must be customer, seller, or admin" })
  })
});
const statusSchema = z.object({
  isActive: z.boolean({ required_error: "isActive is required", invalid_type_error: "isActive must be a boolean" })
});

router.use(protect, allowRoles("admin"));

/* ── List users with optional filters & pagination ───────── */
router.get("/", async (req, res, next) => {
  try {
    const { role, isActive, search, page = 1, limit = 20 } = req.query;
    const filter = {};
    if (role) filter.role = role;
    if (isActive !== undefined) filter.isActive = isActive === "true";
    if (search) {
      const regex = new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ name: regex }, { email: regex }];
    }
    const p = Math.max(1, parseInt(page) || 1);
    const l = Math.min(100, Math.max(1, parseInt(limit) || 20));
    const [users, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip((p - 1) * l).limit(l),
      User.countDocuments(filter)
    ]);
    res.json({ success: true, total, page: p, limit: l, totalPages: Math.ceil(total / l), users });
  } catch (e) { next(e); }
});

/* ── Get single user ─────────────────────────────────────── */
router.get("/:id", async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    res.json({ success: true, user });
  } catch (e) { next(e); }
});

/* ── Change user role ────────────────────────────────────── */
router.patch("/:id/role", validate(roleSchema), async (req, res, next) => {
  try {
    if (String(req.params.id) === String(req.user._id))
      return res.status(400).json({ success: false, message: "Cannot change your own role" });
    const user = await User.findByIdAndUpdate(req.params.id, { role: req.body.role }, { new: true, runValidators: true });
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    res.json({ success: true, user });
  } catch (e) { next(e); }
});

/* ── Activate or deactivate user account ─────────────────── */
router.patch("/:id/status", validate(statusSchema), async (req, res, next) => {
  try {
    if (String(req.params.id) === String(req.user._id))
      return res.status(400).json({ success: false, message: "Cannot change your own active status" });
    const update = req.body.isActive ? { isActive: true } : { isActive: false, $unset: { refreshTokenHash: "" } };
    const user = await User.findByIdAndUpdate(req.params.id, update, { new: true });
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    res.json({ success: true, user });
  } catch (e) { next(e); }
});

module.exports = router;
