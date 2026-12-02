const mongoose = require("mongoose");
const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  type: {
    type: String, required: true,
    enum: ["order:placed", "seller:new-order", "inventory:low-stock", "order:status"]
  },
  data: { type: mongoose.Schema.Types.Mixed, required: true },
  read: { type: Boolean, default: false }
}, { timestamps: true });
schema.index({ user: 1, read: 1, createdAt: -1 });
module.exports = mongoose.model("Notification", schema);
