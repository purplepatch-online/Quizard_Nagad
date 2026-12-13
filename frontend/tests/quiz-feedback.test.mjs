import test from 'node:test';
import assert from 'node:assert/strict';
import { getQuizPerformanceLevel } from '../src/lib/quizFeedback.js';

test('Level 0: score 0 shows retry/encouraging message, not darun khelechen', () => {
  const result = getQuizPerformanceLevel({
    score: 0,
    passingScore: 30,
    totalQuestions: 60,
  });

  assert.equal(result.levelKey, 'zero');
  assert.equal(result.title, 'আবার চেষ্টা করুন!');
  assert.notEqual(result.title, 'দারুণ খেলেছেন!');
  assert.equal(result.subtitle, 'পরের রাউন্ডে আরও মনোযোগ দিয়ে খেলে ঘুরে দাঁড়ান!');
  assert.equal(result.isTrophy, false);
  assert.equal(result.shouldCelebrate, false);
  assert.equal(result.badgeText, 'কুইজ সম্পন্ন • পুনরায় চেষ্টা করুন');
  assert.equal(result.iconEmoji, '🎯');
});

test('Level 1: score below passing shows good effort with points needed', () => {
  const result = getQuizPerformanceLevel({
    score: 12,
    passingScore: 30,
    totalQuestions: 60,
  });

  assert.equal(result.levelKey, 'needs_work');
  assert.equal(result.title, 'ভালো চেষ্টা!');
  assert.notEqual(result.title, 'দারুণ খেলেছেন!');
  assert.match(result.subtitle, /পাসিং স্কোরে পৌঁছাতে আর মাত্র/);
  assert.equal(result.isTrophy, false);
  assert.equal(result.shouldCelebrate, false);
});

test('Level 2: score meeting passing score shows passed/good play', () => {
  const result = getQuizPerformanceLevel({
    score: 30,
    passingScore: 30,
    totalQuestions: 60,
  });

  assert.equal(result.levelKey, 'good');
  assert.equal(result.title, 'ভালো খেলেছেন!');
  assert.equal(result.isTrophy, true);
  assert.equal(result.shouldCelebrate, true);
  assert.equal(result.badgeText, '✓ কুইজ সম্পন্ন • উত্তীর্ণ');
});

test('Level 3: high score (70%+) shows darun khelechen appropriately', () => {
  const result = getQuizPerformanceLevel({
    score: 45,
    passingScore: 30,
    totalQuestions: 60,
  });

  assert.equal(result.levelKey, 'great');
  assert.equal(result.title, 'দারুণ খেলেছেন!');
  assert.equal(result.isTrophy, true);
  assert.equal(result.shouldCelebrate, true);
  assert.equal(result.badgeText, '✓ কুইজ সম্পন্ন • দারুণ স্কোর');
});

test('Level 4: outstanding score (85%+) shows ashadharan khelechen', () => {
  const result = getQuizPerformanceLevel({
    score: 55,
    passingScore: 30,
    totalQuestions: 60,
  });

  assert.equal(result.levelKey, 'outstanding');
  assert.equal(result.title, 'অসাধারণ খেলেছেন!');
  assert.equal(result.isTrophy, true);
  assert.equal(result.shouldCelebrate, true);
  assert.equal(result.badgeText, '✓ কুইজ সম্পন্ন • শীর্ষ পারফরম্যান্স');
});

test('Level 5: perfect score (100%) shows onobodyo perfect score with crown', () => {
  const result = getQuizPerformanceLevel({
    score: 60,
    passingScore: 30,
    totalQuestions: 60,
  });

  assert.equal(result.levelKey, 'perfect');
  assert.equal(result.title, 'অনবদ্য নিখুঁত স্কোর!');
  assert.equal(result.isTrophy, true);
  assert.equal(result.hasCrown, true);
  assert.equal(result.shouldCelebrate, true);
  assert.match(result.badgeText, /নিখুঁত পারফেকশন/);
});
