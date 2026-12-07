const mongoose = require('mongoose');

const pawBotMessageSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    sender: { type: String, enum: ['user', 'bot'], required: true },
    text: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const pawBotChatSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    messages: {
      type: [pawBotMessageSchema],
      default: [],
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('PawBotChat', pawBotChatSchema);
