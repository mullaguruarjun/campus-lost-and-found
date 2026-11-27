/**
 * findMatches.js — the custom feature of this project.
 *
 * A pure, database-free scoring function: give it one listing and a list of
 * candidate listings of the opposite type and it returns the plausible matches,
 * best first. Being pure means it is unit-testable and has no side effects.
 *
 * Score budget (max 100):
 *   +45  keyword overlap between titles (weighted double)
 *   +20  keyword overlap in descriptions
 *   +15  same category
 *   +10  same campus location
 *   +10  event dates within 3 days of each other
 */

const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'black', 'blue', 'but', 'by', 'card',
  'colour', 'color', 'for', 'found', 'from', 'has', 'have', 'i', 'in', 'is', 'it',
  'its', 'lost', 'my', 'near', 'of', 'on', 'or', 'our', 'please', 'the', 'this',
  'to', 'was', 'with', 'white', 'item', 'something', 'someone', 'help',
]);

function tokenize(text = '') {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 2 && !STOPWORDS.has(word));
}

function overlapScore(aTokens, bTokens, weight) {
  if (!aTokens.length || !bTokens.length) return 0;
  const bSet = new Set(bTokens);
  const shared = new Set(aTokens.filter((token) => bSet.has(token)));
  if (!shared.size) return 0;
  const ratio = shared.size / Math.min(new Set(aTokens).size, bSet.size);
  return Math.round(weight * Math.min(1, ratio));
}

function daysApart(a, b) {
  const first = new Date(a).getTime();
  const second = new Date(b).getTime();
  if (Number.isNaN(first) || Number.isNaN(second)) return Infinity;
  return Math.abs(first - second) / 86400000;
}

function scoreMatch(subject, candidate) {
  const subjectTitle = tokenize(subject.title);
  const candidateTitle = tokenize(candidate.title);
  const subjectBody = tokenize(subject.description);
  const candidateBody = tokenize(candidate.description);

  let score = 0;
  score += overlapScore(subjectTitle, candidateTitle, 45);
  score += overlapScore(subjectBody, candidateBody, 20);
  if (subject.category && subject.category === candidate.category) score += 15;
  if (subject.location && subject.location === candidate.location) score += 10;
  if (daysApart(subject.eventDate, candidate.eventDate) <= 3) score += 10;

  const shared = [...new Set(subjectTitle)].filter((token) => candidateTitle.includes(token));
  return { score: Math.min(100, score), sharedKeywords: shared.slice(0, 6) };
}

/**
 * @param {object} subject  the listing being created / viewed
 * @param {Array}  candidates opposite-type listings to compare against
 * @param {object} options  { limit = 5, threshold = 25 }
 */
function findMatches(subject, candidates = [], { limit = 5, threshold = 25 } = {}) {
  return candidates
    .filter((candidate) => String(candidate._id) !== String(subject._id))
    .map((candidate) => {
      const { score, sharedKeywords } = scoreMatch(subject, candidate);
      return { item: candidate, score, sharedKeywords };
    })
    .filter((entry) => entry.score >= threshold)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

module.exports = { findMatches, scoreMatch, tokenize };
