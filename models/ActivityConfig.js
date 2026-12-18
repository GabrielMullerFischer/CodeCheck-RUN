const mongoose = require('mongoose');

const ActivityConfigSchema = new mongoose.Schema({
    activityId: { type: String, required: true, unique: true },
    rawActivityId: { type: String, default: null },
    courseId: { type: String, default: null, index: true },
    listId: { type: mongoose.Schema.Types.ObjectId, ref: 'ExerciseList' },
    isEvaluative: { type: Boolean, default: false },
    maxAttempts: { type: Number, default: 3, min: 1, max: 200 },
    hasTimeLimit: { type: Boolean, default: false },
    timeLimitMinutes: { type: Number, default: 0 },
    aiSyntaxHints: { type: Boolean, default: true },
    aiLogicHints: { type: Boolean, default: true },
    aiLimitHintsEnabled: { type: Boolean, default: false },
    aiMaxHintsPerExercise: { type: Number, default: 5, min: 1, max: 200 },
    aiMaxWarmthLevel: {
        type: Number,
        enum: [1, 2, 3],
        default: 2,
        set: (v) => {
            const n = parseInt(v, 10);
            return (n === 1 || n === 2 || n === 3) ? n : 2;
        }
    },
    enableSyntaxGuide: { type: Boolean, default: true },
    useGradingSystem: { type: Boolean, default: false },
    enableQualityWarnings: { type: Boolean, default: true },
    showQualityWarningHints: { type: Boolean, default: true },
    qualityWarningRules: {
        uninitialized: { type: Boolean, default: true },
        returnType: { type: Boolean, default: true },
        unusedVariable: { type: Boolean, default: true },
        signCompare: { type: Boolean, default: true },
        shadow: { type: Boolean, default: true },
        missingFree: { type: Boolean, default: true }
    },
    ltiAgsContext: { type: mongoose.Schema.Types.Mixed, default: null },
    updatedAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('ActivityConfig', ActivityConfigSchema);