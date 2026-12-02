const router = require("express").Router();
const Notification = require("../models/Notification");
const { protect } = require("../middleware/auth");

router.use(protect);

/* ── List notifications with optional read filter & pagination ── */
router.get("/", async (req, res, next) => {
  try {
    const { read, page = 1, limit = 20 } = req.query;
    const filter = { user: req.user._id };
    if (read !== undefined) filter.read = read === "true";
    const p = Math.max(1, parseInt(page) || 1);
    const l = Math.min(100, Math.max(1, parseInt(limit) || 20));
    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).skip((p - 1) * l).limit(l),
      Notification.countDocuments(filter),
      Notification.countDocuments({ user: req.user._id, read: false })
    ]);
    res.json({ success: true, total, unreadCount, page: p, limit: l, notifications });
  } catch (e) { next(e); }
});

/* ── Mark single notification as read ── */
router.patch("/:id/read", async (req, res, next) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { read: true },
      { new: true }
    );
    if (!notification) return res.status(404).json({ success: false, message: "Notification not found" });
    res.json({ success: true, notification });
  } catch (e) { next(e); }
});

/* ── Mark all notifications as read ── */
router.patch("/read-all", async (req, res, next) => {
  try {
    const result = await Notification.updateMany(
      { user: req.user._id, read: false },
      { read: true }
    );
    res.json({ success: true, marked: result.modifiedCount });
  } catch (e) { next(e); }
});

module.exports = router;
