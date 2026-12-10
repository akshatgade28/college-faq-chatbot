import React, { useState, useEffect, useMemo, useRef } from "https://esm.sh/react@18.3.1";
import { createRoot } from "https://esm.sh/react-dom@18.3.1/client";
import htm from "https://esm.sh/htm@3.1.1";
import { buildIndex, answer, THRESHOLD } from "./matcher.js";

const html = htm.bind(React.createElement);

const STORAGE_KEY = "college-faq-chat-v1"; // sessionStorage: cleared when the tab closes
const STARTER_IDS = ["exam-timetable", "fees-amount", "scholarship", "attendance", "placements", "library"];

const WELCOME = {
  id: "welcome",
  role: "bot",
  kind: "welcome",
  text: "Hi! I can answer common college questions about admissions, fees, exams, campus and placements. Type a question or pick one below.",
};

function loadHistory() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY));
    if (Array.isArray(saved) && saved.length > 0) return saved;
  } catch (e) {
    // corrupt or blocked storage: just start fresh
  }
  return [WELCOME];
}

// Small inline icons (no emoji, no icon font).
const SendIcon = () => html`
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <path fill="currentColor" d="M3.4 20.4 21 12 3.4 3.6l-.1 6.5L15 12 3.3 13.9z" />
  </svg>`;

const BotIcon = () => html`
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <path fill="currentColor" d="M12 2a1.5 1.5 0 0 1 1 2.6V6h4a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3h4V4.6A1.5 1.5 0 0 1 12 2zM9 11a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm6 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm-6 5v1.5h6V16z" />
  </svg>`;

function Confidence({ score, matched }) {
  const percent = Math.round(score * 100);
  return html`
    <div class="confidence" title="Cosine similarity between your question and the closest FAQ">
      <span class="meter"><span class=${matched ? "fill" : "fill low"} style=${{ width: percent + "%" }}></span></span>
      <span>Match confidence ${percent}%${matched ? "" : " (below " + Math.round(THRESHOLD * 100) + "% cut-off)"}</span>
    </div>`;
}

function Message({ msg, onAsk, disabled }) {
  if (msg.role === "user") {
    return html`<div class="row user"><div class="bubble">${msg.text}</div></div>`;
  }
  return html`
    <div class="row bot">
      <div class="avatar"><${BotIcon} /></div>
      <div class="stack">
        <div class=${"bubble" + (msg.kind === "fallback" ? " unsure" : "")}>
          ${msg.matchedQuestion && html`<div class="matched">${msg.category} · ${msg.matchedQuestion}</div>`}
          ${msg.text}
          ${msg.suggestions && msg.suggestions.length > 0 && html`
            <div class="chips in-bubble">
              ${msg.suggestions.map((s) => html`
                <button key=${s.id} class="chip" disabled=${disabled} onClick=${() => onAsk(s.question)}>
                  ${s.question}
                </button>`)}
            </div>`}
        </div>
        ${typeof msg.score === "number" && html`<${Confidence} score=${msg.score} matched=${msg.kind === "answer"} />`}
      </div>
    </div>`;
}

function App() {
  const [data, setData] = useState(null); // { note, faqs }
  const [error, setError] = useState("");
  const [messages, setMessages] = useState(loadHistory);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const endRef = useRef(null);
  const inputRef = useRef(null);
  const timerRef = useRef(null);

  // Load the FAQs once. Relative path so it also works on GitHub Pages.
  useEffect(() => {
    fetch("./faqs.json")
      .then((res) => {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then((json) => {
        if (!Array.isArray(json.faqs) || json.faqs.length === 0) throw new Error("faqs.json has no entries");
        setData(json);
      })
      .catch((err) => setError("Could not load faqs.json (" + err.message + "). If you opened index.html directly, start a local server instead."));
    return () => clearTimeout(timerRef.current);
  }, []);

  // Building the TF-IDF index is the expensive bit, so do it only when the data changes.
  const index = useMemo(() => (data ? buildIndex(data.faqs) : null), [data]);

  const starters = useMemo(() => {
    if (!data) return [];
    const picked = STARTER_IDS.map((id) => data.faqs.find((f) => f.id === id)).filter(Boolean);
    return picked.length > 0 ? picked : data.faqs.slice(0, 6);
  }, [data]);

  // Keep the conversation for this browser session and scroll to the newest message.
  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    } catch (e) {
      // storage full or blocked: the chat still works, it just won't survive a refresh
    }
    if (endRef.current) endRef.current.scrollIntoView({ block: "end" });
  }, [messages, typing]);

  function ask(text) {
    const question = text.trim();
    if (!question || !index || typing) return;
    setMessages((prev) => [...prev, { id: "u" + Date.now(), role: "user", text: question }]);
    setInput("");
    setTyping(true);

    // The matching itself is instant; the short delay just makes the chat feel natural.
    timerRef.current = setTimeout(() => {
      const result = answer(index, question);
      // Always offer three chips on a miss: the closest FAQs first, then
      // starter questions to fill up if fewer than three had any overlap.
      const close = result.suggestions;
      const padded = [...close, ...starters.filter((s) => !close.some((c) => c.id === s.id))].slice(0, 3);
      const reply = result.matched
        ? {
            role: "bot",
            kind: "answer",
            text: result.faq.answer,
            matchedQuestion: result.faq.question,
            category: result.faq.category,
            score: result.score,
          }
        : {
            role: "bot",
            kind: "fallback",
            text: close.length > 0
              ? "I'm not sure I have an answer for that. These are the closest questions I know:"
              : "I'm not sure about that one — nothing in my FAQ list matches it. Try rephrasing, or pick one of these:",
            suggestions: padded.map((f) => ({ id: f.id, question: f.question })),
            score: result.score,
          };
      setMessages((prev) => [...prev, { id: "b" + Date.now(), ...reply }]);
      setTyping(false);
      if (inputRef.current) inputRef.current.focus();
    }, 650);
  }

  function clearChat() {
    clearTimeout(timerRef.current);
    setTyping(false);
    setMessages([WELCOME]);
  }

  const onlyWelcome = messages.length === 1 && messages[0].kind === "welcome";

  return html`
    <div class="app">
      <header class="top">
        <div class="brand">
          <div class="logo"><${BotIcon} /></div>
          <div>
            <h1>College FAQ Chatbot</h1>
            <p>TF-IDF + cosine similarity, written by hand in JavaScript</p>
          </div>
        </div>
        <button class="ghost" onClick=${clearChat} disabled=${onlyWelcome && !typing}>Clear chat</button>
      </header>

      <div class="notice" role="note">
        <strong>Sample data</strong>
        <span>The answers are generic placeholders, not official information from any college.</span>
      </div>

      <main class="chat" aria-live="polite">
        ${messages.map((m) => html`<${Message} key=${m.id} msg=${m} onAsk=${ask} disabled=${typing || !index} />`)}

        ${onlyWelcome && !error && html`
          <div class="chips starters">
            ${!data && html`<span class="muted">Loading questions…</span>`}
            ${starters.map((f) => html`
              <button key=${f.id} class="chip" disabled=${typing} onClick=${() => ask(f.question)}>${f.question}</button>`)}
          </div>`}

        ${typing && html`
          <div class="row bot">
            <div class="avatar"><${BotIcon} /></div>
            <div class="bubble typing" aria-label="Bot is typing"><span></span><span></span><span></span></div>
          </div>`}

        ${error && html`<div class="error" role="alert">${error}</div>`}
        <div ref=${endRef}></div>
      </main>

      <div class="composer">
        <input
          ref=${inputRef}
          type="text"
          value=${input}
          maxlength="200"
          placeholder=${index ? "Ask a question, e.g. when are the exams?" : error ? "FAQs unavailable" : "Loading FAQs…"}
          aria-label="Your question"
          disabled=${!index}
          onInput=${(e) => setInput(e.target.value)}
          onKeyDown=${(e) => { if (e.key === "Enter") ask(input); }}
        />
        <button class="send" onClick=${() => ask(input)} disabled=${!index || typing || !input.trim()} aria-label="Send">
          <${SendIcon} />
        </button>
      </div>

      <footer class="foot">
        ${data ? data.faqs.length + " FAQs indexed · " : ""}Answers below ${Math.round(THRESHOLD * 100)}% similarity are not shown · Runs fully in your browser
      </footer>
    </div>`;
}

createRoot(document.getElementById("root")).render(html`<${App} />`);
