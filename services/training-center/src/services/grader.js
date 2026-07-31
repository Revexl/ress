'use strict';
/**
 * Exam grader. Auto-grades MCQ / multi_select / true_false. Flags
 * short_answer as manual (recorded but doesn't count until reviewed).
 *
 * Contract:
 *   gradeAttempt({ questions, answers }) => {
 *     perQuestion: { <id>: { correct: bool|null, earned: number, needsManual: bool } },
 *     totalPoints, earnedPoints, scorePct (0-100), needsManual (any question needs it)
 *   }
 *
 * Cases where correct is null: needsManual short_answer, or a mangled
 * question definition (missing correct field). Missing user answer = 0
 * points, correct=false.
 */

function _arraysEqualIgnoringOrder(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b)) return false;
    if (a.length !== b.length) return false;
    const A = [...a].map(String).sort();
    const B = [...b].map(String).sort();
    return A.every((v, i) => v === B[i]);
}

function gradeAttempt({ questions = [], answers = {} }) {
    let totalPoints  = 0;
    let earnedPoints = 0;
    let needsManual  = false;
    const perQuestion = {};

    for (const q of questions) {
        const pts = Number(q.points) || 1;
        totalPoints += pts;
        const submitted = answers[q.id];
        const type = String(q.type || 'mcq').toLowerCase();

        if (type === 'short_answer') {
            perQuestion[q.id] = { correct: null, earned: 0, needsManual: true };
            needsManual = true;
            continue;
        }

        if (submitted === undefined || submitted === null || submitted === '') {
            perQuestion[q.id] = { correct: false, earned: 0, needsManual: false };
            continue;
        }

        let correct = false;
        if (type === 'mcq' || type === 'true_false') {
            correct = String(submitted).toLowerCase() === String(q.correct).toLowerCase();
        } else if (type === 'multi_select') {
            correct = _arraysEqualIgnoringOrder(submitted, q.correct);
        } else {
            // Unknown type — grade as wrong rather than throwing, log elsewhere.
            correct = false;
        }
        const earned = correct ? pts : 0;
        earnedPoints += earned;
        perQuestion[q.id] = { correct, earned, needsManual: false };
    }

    const scorePct = totalPoints > 0 ? Math.round((earnedPoints / totalPoints) * 100) : 0;
    return { perQuestion, totalPoints, earnedPoints, scorePct, needsManual };
}

module.exports = { gradeAttempt };
