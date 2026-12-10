// Quick check of the matcher without a browser:  node test.mjs
import { readFileSync } from "node:fs";
import { buildIndex, answer } from "./matcher.js";

const { faqs } = JSON.parse(readFileSync(new URL("./faqs.json", import.meta.url), "utf8"));
const index = buildIndex(faqs);

// [what a student might type, id of the FAQ it should hit (null = fallback)]
const cases = [
  ["when are the exams?", "exam-timetable"],
  ["how much are the fees", "fees-amount"],
  ["can I pay fees online", "fees-payment"],
  ["is there any scholarship for students", "scholarship"],
  ["which documents do i need for admission", "admission-documents"],
  ["how to check my result", "exam-results"],
  ["i failed in one subject what now", "exam-backlog"],
  ["minimum attendance needed", "attendance"],
  ["library timings", "library"],
  ["do you have a hostel", "hostel"],
  ["tell me about placements", "placements"],
  ["how to get an internship", "internships"],
  ["i lost my id card", "id-card"],
  ["need a bonafide certificate", "certificates"],
  ["wifi password", "wifi"],
  ["what is the weather on mars", null],
  ["asdf qwerty", null],
];

let passed = 0;
for (const [question, expected] of cases) {
  const result = answer(index, question);
  const got = result.matched ? result.faq.id : null;
  const ok = got === expected;
  if (ok) passed++;
  console.log(
    `${ok ? "ok  " : "FAIL"} ${result.score.toFixed(2)}  "${question}" -> ${got ?? "fallback"}` +
      (ok ? "" : `  (expected ${expected ?? "fallback"})`)
  );
}
console.log(`\n${passed}/${cases.length} passed`);
process.exit(passed === cases.length ? 0 : 1);
