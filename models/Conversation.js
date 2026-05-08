const mongoose = require("mongoose");
const Schema = mongoose.Schema;

const ConversationSchema = new Schema(
  {
    users: [{
      type: String
    }],
    lastMessage: {
      type: Schema.Types.ObjectId,
      refPath: "message",
    },
    lastMessageDate: {type: Date},
    isBlocked: { type: Boolean, default: false },
    blockedBy: { type: String },
    deletedBy: [{
      type: String
    }]
  },
  { timestamps: true }
);

module.exports = mongoose.model("conversation", ConversationSchema);