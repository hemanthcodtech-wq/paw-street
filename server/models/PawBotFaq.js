const mongoose = require('mongoose');

const faqQuestionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    question: { type: String, required: true },
    answer: { type: String, required: true },
  },
  { _id: false }
);

const faqCategorySchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    questions: { type: [faqQuestionSchema], default: [] },
  },
  { _id: false }
);

const pawBotFaqSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'default', unique: true },
    categories: { type: [faqCategorySchema], default: [] },
  },
  { timestamps: true }
);

module.exports = mongoose.model('PawBotFaq', pawBotFaqSchema);
