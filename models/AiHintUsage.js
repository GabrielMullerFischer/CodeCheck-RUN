const mongoose = require('mongoose');

const AiHintUsageSchema = new mongoose.Schema({
    userId: { type: String, required: true, index: true },
    activityId: { type: String, required: true, index: true },
    exerciseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Exercise', required: true, index: true },
    count: { type: Number, default: 0, min: 0 },
    updatedAt: { type: Date, default: Date.now }
});

AiHintUsageSchema.index({ userId: 1, activityId: 1, exerciseId: 1 }, { unique: true });

module.exports = mongoose.model('AiHintUsage', AiHintUsageSchema);
