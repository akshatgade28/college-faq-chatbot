// matcher.js — the "brain" of the chatbot.
// Pure functions only (no imports, no DOM), so the same file runs in the
// browser and under `node test.mjs`.
//
// Idea: turn every FAQ and the user's question into a TF-IDF vector and
// pick the FAQ whose vector points in the most similar direction
// (cosine similarity).

// Below this similarity the bot says "I'm not sure" instead of guessing.
export const THRESHOLD = 0.3;

// Very common words that carry no meaning for matching.
export const STOP_WORDS = new Set((
  "a an the is are am was were be been being do does did have has had i me my mine we our you your " +
  "he she it its they them their this that these those of in on at to for from by with about as into " +
  "and or but if so than then there here can could will would shall should may might must please " +
  "what when where which who whom how why any some no not also just get got tell know want need " +
  "available offer provide many much there any after before during " +
  "college campus student students"
).split(" "));

// Different words students use for the same thing -> one shared token.
// Keys are already stemmed.
export const SYNONYMS = {
  cost: "fee", price: "fee", charge: "fee", tuition: "fee", payment: "pay", paid: "pay",
  test: "exam", examination: "exam", paper: "exam",
  schedule: "timetable", timing: "timetable", date: "timetable", time: "timetable",
  score: "result", mark: "result", grade: "result",
  job: "placement", recruitment: "placement", hire: "placement", hiring: "placement",
  intern: "internship",
  accommodation: "hostel", room: "hostel",
  food: "canteen", cafeteria: "canteen", mess: "canteen", lunch: "canteen",
  book: "library",
  internet: "wifi", "wi-fi": "wifi",
  fest: "festival", event: "festival",
  admit: "admission", enrol: "admission", enroll: "admission",
  document: "document", certificate: "certificate",
  bursary: "scholarship", aid: "scholarship",
  failed: "fail", backlog: "fail", kt: "fail", atkt: "fail",
  recheck: "revaluation", rechecking: "revaluation",
  vacation: "holiday",
  curriculum: "syllabus",
  identity: "id",
  society: "club", committee: "club",
  complaint: "grievance",
};

// Light stemming: just enough to make "exams" == "exam" and
// "scholarships" == "scholarship". Not a real Porter stemmer.
export function stem(word) {
  if (word.length <= 3) return word;
  if (word.endsWith("ies") && word.length > 4) return word.slice(0, -3) + "y";
  if (word.endsWith("sses")) return word.slice(0, -2);
  if (word.endsWith("s") && !word.endsWith("ss") && !word.endsWith("us")) return word.slice(0, -1);
  return word;
}

// "When are the Exams?" -> ["exam"]
export function tokenize(text) {
  return String(text)
    .toLowerCase()
    .replace(/wi-fi/g, "wifi")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .filter((w) => !STOP_WORDS.has(w))
    .map(stem)
    .map((w) => SYNONYMS[w] || w)
    .filter((w) => !STOP_WORDS.has(w));
}

// Count how often each token appears: ["fee","fee","pay"] -> {fee: 2, pay: 1}
function termFrequency(tokens) {
  const tf = new Map();
  for (const t of tokens) tf.set(t, (tf.get(t) || 0) + 1);
  return tf;
}

// Turn token counts into a TF-IDF vector (a Map of token -> weight).
// Tokens the index has never seen get no weight: we know nothing about them.
function toVector(tokens, idf) {
  const vec = new Map();
  for (const [term, count] of termFrequency(tokens)) {
    if (idf.has(term)) vec.set(term, (1 + Math.log(count)) * idf.get(term));
  }
  return vec;
}

function magnitude(vec) {
  let sum = 0;
  for (const w of vec.values()) sum += w * w;
  return Math.sqrt(sum);
}

// cos(angle) between two sparse vectors: 1 = same direction, 0 = nothing in common.
export function cosineSimilarity(a, b) {
  const magA = magnitude(a);
  const magB = magnitude(b);
  if (magA === 0 || magB === 0) return 0;
  let dot = 0;
  const [small, big] = a.size < b.size ? [a, b] : [b, a];
  for (const [term, w] of small) {
    if (big.has(term)) dot += w * big.get(term);
  }
  return dot / (magA * magB);
}

// Build the index once when the FAQs load.
// Each FAQ "document" is its question plus its keyword phrases.
export function buildIndex(faqs) {
  const docs = faqs.map((faq) =>
    tokenize([faq.question, ...(faq.keywords || [])].join(" "))
  );

  // idf(term) = ln((N + 1) / (df + 1)) + 1  — rare words count for more.
  const df = new Map();
  for (const tokens of docs) {
    for (const term of new Set(tokens)) df.set(term, (df.get(term) || 0) + 1);
  }
  const idf = new Map();
  for (const [term, count] of df) {
    idf.set(term, Math.log((docs.length + 1) / (count + 1)) + 1);
  }

  const vectors = docs.map((tokens) => toVector(tokens, idf));
  return { faqs, idf, vectors };
}

// Score every FAQ against the query and return the best `limit`, highest first.
export function search(index, query, limit = 3) {
  const queryVec = toVector(tokenize(query), index.idf);
  return index.faqs
    .map((faq, i) => ({ faq, score: cosineSimilarity(queryVec, index.vectors[i]) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

// What the chat UI calls: either a confident answer or a fallback with suggestions.
export function answer(index, query, threshold = THRESHOLD) {
  const top = search(index, query, 4);
  const best = top[0];
  if (best && best.score >= threshold) {
    return { matched: true, faq: best.faq, score: best.score, suggestions: [] };
  }
  return {
    matched: false,
    faq: null,
    score: best ? best.score : 0,
    suggestions: top.filter((r) => r.score > 0).slice(0, 3).map((r) => r.faq),
  };
}
