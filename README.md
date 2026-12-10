# College FAQ Chatbot

A small chat page that answers common college questions (admissions,
fees, exams, campus, placements) by finding the closest question in a
list of FAQs. The matching is TF-IDF + cosine similarity that I wrote by
hand in JavaScript — no AI API and no backend, it all runs in the browser.

Live demo: https://akshatgade28.github.io/college-faq-chatbot/ (once GitHub Pages is enabled)

## What it does

- You type a question; it shows the answer of the best-matching FAQ
- Under every bot reply there is a match-confidence figure (the cosine similarity)
- If the best match is below 30% it says "I'm not sure" instead of guessing,
  and offers three questions as clickable chips (the closest ones first)
- Suggested-question chips to start with, a typing indicator, and a Clear chat button
- The conversation is kept in `sessionStorage`, so it survives a refresh
  but is gone when you close the tab

## Run it

There is no build step, but the page loads `faqs.json` with `fetch`, so
it needs a local server (opening `index.html` by double-click will not work):

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000/ . React is loaded from the esm.sh CDN,
so you need to be online.

To check the matcher without a browser:

```bash
node test.mjs
```

which prints (similarity score, question, FAQ it matched):

```
ok   0.74  "when are the exams?" -> exam-timetable
ok   0.79  "how much are the fees" -> fees-amount
ok   0.79  "can I pay fees online" -> fees-payment
ok   0.61  "is there any scholarship for students" -> scholarship
ok   0.64  "which documents do i need for admission" -> admission-documents
ok   0.74  "how to check my result" -> exam-results
ok   0.69  "i failed in one subject what now" -> exam-backlog
ok   0.56  "minimum attendance needed" -> attendance
ok   0.71  "library timings" -> library
ok   0.73  "do you have a hostel" -> hostel
ok   0.77  "tell me about placements" -> placements
ok   0.63  "how to get an internship" -> internships
ok   0.86  "i lost my id card" -> id-card
ok   0.76  "need a bonafide certificate" -> certificates
ok   0.70  "wifi password" -> wifi
ok   0.00  "what is the weather on mars" -> fallback
ok   0.00  "asdf qwerty" -> fallback

17/17 passed
```

These 17 questions are ones I wrote myself, and I tuned the stop-word
and synonym lists while looking at them, so this is a sanity check and
not a real accuracy figure.

## How it works

Everything that does the matching is in `matcher.js` (pure functions, no imports):

1. **Tokenise** — lower-case, strip punctuation, drop stop-words like "the" and "how"
2. **Light stemming + synonyms** — "exams" becomes "exam", "cost" becomes "fee",
   so different wordings land on the same token
3. **TF-IDF** — each FAQ (its question plus a few keyword phrases) becomes a
   vector where rare words weigh more than common ones
4. **Cosine similarity** — the user's question becomes a vector the same way
   and is compared with every FAQ; the highest score wins
5. **Threshold** — below 0.30 the bot admits it is not sure

`app.js` is the React UI (written with `htm` instead of JSX so it needs
no compiler), `style.css` is plain CSS.

It only matches words. It does not understand meaning, so a question
phrased with words that are not in the FAQ list will miss.

## The data

`faqs.json` holds 28 FAQs and is **sample data**. I wrote the questions
and the answers myself, and the answers are deliberately generic
placeholders ("check the official notice board") — they are not official
information from SAKEC or any other college. To use it for real, replace
the answers with your college's actual information; the format is:

```json
{ "id": "exam-timetable", "category": "Exams", "question": "When are the exams?",
  "keywords": ["exam dates", "exam schedule"], "answer": "..." }
```

## Plugging in an LLM later

This is an idea for later; none of it is built. The current matcher
could become the "retrieval" step of a retrieval-augmented chatbot:

1. Keep the TF-IDF search as it is and take the top 3 matched FAQs
2. Send the user's question plus those 3 FAQs to a small backend
   (for example a serverless function)
3. The backend calls an LLM API with a prompt like "answer using only
   these FAQs; if they do not cover it, say you do not know" and returns the reply
4. The page shows the reply along with which FAQs it was based on

The API key has to live on the backend as an environment variable. It
must never go in `app.js` or anywhere else in front-end code, because
anyone can read it there with View Source. GitHub Pages only serves
static files, so the backend would need to be hosted somewhere else, and
it should have some rate limiting so the key cannot be abused.

## Try next

- Replace the sample answers with real, checked information
- A proper stemmer and spelling-mistake tolerance ("scholership")
- Handle follow-up questions that depend on the previous message
- Collect questions that hit the fallback, to see which FAQs are missing

## Learning

Built while learning JavaScript, React and the basics of text similarity (TF-IDF) — AI student at
Shah & Anchor Kutchhi Engineering College (SAKEC), Mumbai.
