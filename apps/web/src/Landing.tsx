import { hostedTutor } from "./deviceAssets";
import { Practice } from "./Practice";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  BrainCircuit,
  Layers3,
  Sparkles,
  CirclePlay,
  Menu,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useState } from "react";
import { motion } from "framer-motion";
import { Orbit } from "./Orbit";
import { Button } from "./components/ui/button";
export function Brand() {
  return (
    <Link to="/" className="brand">
      <svg width="36" height="38" viewBox="0 0 36 38" fill="none">
        <defs>
          <linearGradient id="n" x2="1" y2=".4">
            <stop stopColor="#51edff" />
            <stop offset=".55" stopColor="#7964ff" />
            <stop offset="1" stopColor="#c385ff" />
          </linearGradient>
        </defs>
        <path
          d="M4 34V8Q4 2 9 8L27 30Q32 36 32 30V4M4 34L12 22M32 4L24 16"
          stroke="url(#n)"
          strokeWidth="6"
          strokeLinejoin="round"
        />
      </svg>
      NEXUS <span>AI</span>
    </Link>
  );
}
const features = [
  [
    BrainCircuit,
    "AI Tutor",
    "Ask about any topic and choose a direct answer or a step-by-step lesson.",
  ],
  [
    BookOpen,
    "Smart Library",
    "Organize documents by subject and check answers against the source.",
  ],
  [
    Layers3,
    "Practice Quizzes",
    "Choose your difficulty and find out why each answer is right or wrong.",
  ],
  [
    CalendarDays,
    "Study Planner",
    "Turn deadlines into daily tasks and track your progress by subject.",
  ],
] as const;
function Start() {
  return (
    <Button asChild>
      <Link to="/signup">
        Start learning <ArrowRight size={18} />
      </Link>
    </Button>
  );
}
export default function Landing() {
  const [open, set] = useState(false);
  return (
    <div className="landing">
      <header>
        <div className="wrap flex items-center justify-between">
          <Brand />
          <nav className={open ? "open" : ""} onClick={() => set(false)}>
            <a href="#practice">Try a quiz</a>
            <a href="#features">Features</a>
            <a href="#how">How it works</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="flex gap-5 items-center">
            <Link to="/login">Log in</Link>
            <Button asChild className="max-sm:hidden">
              <Link to="/signup">
                Get started <ArrowRight size={16} />
              </Link>
            </Button>
            <button
              className="md:hidden"
              aria-label="Menu"
              onClick={() => set(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <section className="hero">
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
          >
            <div className="tag">
              <Sparkles size={16} /> AI-powered learning platform
            </div>
            <h1>
              Learn Smarter.
              <br />
              <span>Master Everything.</span>
            </h1>
            <p>
              Your personal AI tutor, study planner, and knowledge library in
              one place. Turn your course materials into a study plan built
              around you.
            </p>
            <div className="flex gap-3 flex-wrap">
              <Start />
              <Button asChild secondary>
                <a href="#how">
                  <CirclePlay size={19} />
                  How it works
                </a>
              </Button>
            </div>
          </motion.div>
          <div className="art">
            <Orbit />
            {features.map(([Icon, title]) => (
              <div key={title}>
                <Icon size={21} />
                {title}
              </div>
            ))}
          </div>
        </section>
        <section id="practice" className="try-panel">
          <div>
            <small>TRY IT NOW</small>
            <h2>What can you recall?</h2>
            <p>
              Try three short questions. Get an explanation after every answer,
              without creating an account.
            </p>
          </div>
          <Practice home />
        </section>
        <section id="features">
          <small>THE TOOLKIT</small>
          <h2>Everything you need to learn.</h2>
          <div className="cards">
            {features.map(([Icon, title, desc]) => (
              <article key={title}>
                <Icon />
                <h3>{title}</h3>
                <p>{desc}</p>
              </article>
            ))}
          </div>
        </section>
        <section id="how">
          <small>HOW IT WORKS</small>
          <h2>From notes to know-how.</h2>
          <div className="cards">
            {[
              "Set up your profile",
              "Ask a question or attach a document",
              "Test yourself and plan your review",
            ].map((s, i) => (
              <article key={s}>
                <small>0{i + 1}</small>
                <h3>{s}</h3>
              </article>
            ))}
          </div>
        </section>
        <section id="faq">
          <small>FAQ</small>
          <h2>Before you start</h2>
          {[
            [
              "Which files can I upload?",
              "Text PDFs up to 10 MB, or DOCX, PPTX, XLSX, OpenDocument, Markdown, CSV and text files up to 4 MB. For image text recognition, upload PNG or JPEG files up to 4 MB.",
            ],
            [
              "What does the tutor see?",
              hostedTutor
                ? "Ask directly on the site, with no model download. Cloudflare processes the question and any context you choose. Chats save to your account. Search your notes even when the daily AI allowance runs out."
                : "The tutor runs in your browser using your question, recent chat and selected notes. A 491 MB model download or matching local file is needed for AI. Search works without it. Chats save to your account.",
            ],
            [
              "Can I check an answer?",
              "Document answers include page or section references. AI can make mistakes, so compare the answer with the original text.",
            ],
          ].map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
          <div className="mt-12">
            <Start />
          </div>
        </section>
      </main>
      <footer className="wrap flex flex-wrap items-center gap-5 justify-between">
        <Brand />
        <a href="/privacy.html">Privacy Policy</a>
        <a href="/terms.html">Terms of Service</a>
        <a href="#">Back to top ↑</a>
      </footer>
    </div>
  );
}
