const mongoose = require("mongoose");
const Schema = mongoose.Schema;

const MessageModel = new Schema(
  {
    sentBy: {
      type: String
    },
    sentTo: {
      type: String
    },
    conversation: {
      type: Schema.Types.ObjectId,
      refPath: "conversation",
    },
    message: {
      type: String,
    },
    date: {
      type: Date,
    },
    files: {
      type: [String],
    },
    fileType: {
      type: String,
    },
    status: {
      type: String,
      enum: ["sent", "delivered", "seen"],
      default: "sent"
    },
    deletedBy: [{
        type: String
    }]
  },
  { timestamps: true }
);

module.exports = mongoose.model("message", MessageModel);
