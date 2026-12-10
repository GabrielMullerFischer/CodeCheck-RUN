const mongoose = require('mongoose');

const ExerciseListSchema = new mongoose.Schema({
    title: { type: String, required: true },
    description: { type: String, default: '', trim: true },
    authorId: { type: String, default: 'sistema' },
    authorName: { type: String, default: 'Professor' },
    courseId: { type: String, default: null, index: true },
    isPublic: { type: Boolean, default: true },
    exercises: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Exercise' }],
    exerciseWeights: { type: mongoose.Schema.Types.Mixed, default: {} },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now }
});

ExerciseListSchema.index({ authorId: 1, courseId: 1 });
ExerciseListSchema.index({ isPublic: 1 });

module.exports = mongoose.model('ExerciseList', ExerciseListSchema);