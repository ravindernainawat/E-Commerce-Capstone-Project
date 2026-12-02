const mongoose = require("mongoose");
const schema = new mongoose.Schema({
  customer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  items: [{
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    quantity: { type: Number, required: true, min: 1, validate: Number.isInteger }
  }]
}, { timestamps: true });
schema.index({ customer: 1 }, { unique: true });
module.exports = mongoose.model("Cart", schema);