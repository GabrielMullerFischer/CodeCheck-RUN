const mongoose = require('mongoose');

const SubmissionSchema = new mongoose.Schema({
    userId: { type: String, required: true },
    userName: { type: String, default: 'Aluno' },
    activityId: { type: String, required: true },
    courseId: { type: String, default: null, index: true },
    exerciseId: { type: String, required: true },
    codePath: { type: String, required: true },
    logPath: { type: String, default: null },
    status: { 
        type: String, 
        enum: ['Accepted', 'Accepted with Warnings', 'Wrong Answer', 'Compilation Error', 'Runtime Error', 'Time Limit', 'Output Limit Exceeded', 'Pending'],
        default: 'Pending'
    },
    isAccepted: { type: Boolean, default: false },
    executionTime: { type: Number, default: null },
    percentage: { type: Number, default: 0 },
    compilationDetails: { type: String },
    qualityWarnings: [{
        rule: { type: String, required: true },
        line: { type: Number, default: null },
        rawMessage: { type: String, default: '' },
        didacticHint: { type: String, default: '' }
    }],
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Submission', SubmissionSchema);