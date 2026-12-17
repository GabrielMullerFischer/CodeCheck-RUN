const mongoose = require('mongoose');

const ExerciseGradeEntrySchema = new mongoose.Schema({
    exerciseId: { type: String, required: true },
    grade: { type: Number, min: 0, max: 10, required: true },
    feedback: { type: String, default: '' },
    gradedSubmissionId: { type: String, default: null },
    gradedCodePath: { type: String, default: null },
    gradedBy: { type: String, default: null },
    gradedAt: { type: Date, default: Date.now }
}, { _id: false });

const StudentListGradeSchema = new mongoose.Schema({
    activityId: { type: String, required: true },
    listId: { type: mongoose.Schema.Types.ObjectId, ref: 'ExerciseList', required: true },
    courseId: { type: String, default: null, index: true },
    userId: { type: String, required: true },
    userName: { type: String, default: 'Aluno' },
    exerciseGrades: [ExerciseGradeEntrySchema],
    consolidatedGrade: { type: Number, default: null, min: 0, max: 10 },
    gradedCount: { type: Number, default: 0 },
    totalExercises: { type: Number, default: 0 },
    moodleSyncStatus: {
        type: String,
        enum: ['none', 'pending', 'synced'],
        default: 'none'
    },
    lastSyncedGrade: { type: Number, default: null },
    lastSyncedAt: { type: Date, default: null },
    lastSyncError: { type: String, default: null },
    ltiContext: { type: mongoose.Schema.Types.Mixed, default: null },
    updatedAt: { type: Date, default: Date.now }
});

StudentListGradeSchema.index({ activityId: 1, listId: 1, userId: 1 }, { unique: true });

module.exports = mongoose.model('StudentListGrade', StudentListGradeSchema);
