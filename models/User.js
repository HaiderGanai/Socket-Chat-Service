const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  mainId: {
    type: String,
    required: false,
  },
  socketId: { type: String },
  fcmToken: { type: String },
  isOnline: { type: Boolean, default: false },
}, { timestamps: true });

module.exports = mongoose.model("User", userSchema);