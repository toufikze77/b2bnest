import { useEffect, useRef, useState } from 'react';
import { HelpCircle, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import ChatInput from './assistant/ChatInput';
import ChatMessage from './assistant/ChatMessage';
import LeadForm from './assistant/LeadForm';
import { answerQuestion, HELP_LINK, CONTACT_LINK, HELP_TOPICS, UNKNOWN_ANSWER, type HelpLink } from '@/lib/helpAssistant';
import {
  AI_ANSWER_LINKS, AI_LIMITED_LINKS, AI_PRIVACY_NOTE, askPublicAi, publicAiAvailable, THINKING_TEXT, type PublicAiResult,
} from '@/lib/publicHelpAi';
import {
  forgetDetailsGiven, hasGivenDetails, LEAD_FAILED_TEXT, rememberDetailsGiven, submitLead, type LeadErrors, type LeadInput,
} from '@/lib/leads';

interface Message {
  id: string;
  type: 'user' | 'assistant';
  content: string;
  links?: HelpLink[];
  quickActions?: string[];
  timestamp: Date;
  ai?: boolean;
  pending?: boolean;
}

interface AIDocumentAssistantProps {
  /** Kept for the homepage's existing prop; this assistant does not suggest templates. */
  onTemplateSelect?: (template: unknown) => void;
}

const WELCOME: Message = {
  id: 'welcome',
  type: 'assistant',
  content:
    "Hello. I'm the B2BNEST help assistant. I answer common questions about what B2BNEST does, plans and prices, " +
    "getting started and where to get help. I'm not an AI: if I don't know something, I'll say so and point you to the Help page.",
  links: [HELP_LINK, CONTACT_LINK],
  quickActions: HELP_TOPICS.map((t) => t.question),
  timestamp: new Date(),
};

const unknownMessage = (id: string): Message => ({
  id, type: 'assistant', content: UNKNOWN_ANSWER.text, links: UNKNOWN_ANSWER.links, quickActions: UNKNOWN_ANSWER.suggestions, timestamp: new Date(),
});

/** What the widget shows for an AI result (docs/public-ai-help). Off or failed: the usual "I don't know" answer. */
function aiMessage(id: string, r: PublicAiResult): Message {
  switch (r.kind) {
    case 'answer': return { id, type: 'assistant', content: r.text, links: AI_ANSWER_LINKS, ai: true, timestamp: new Date() };
    case 'limited': return { id, type: 'assistant', content: r.text, links: AI_LIMITED_LINKS, timestamp: new Date() };
    case 'wait': case 'too_long': return { id, type: 'assistant', content: r.text, timestamp: new Date() };
    default: return unknownMessage(id);
  }
}

/**
 * Homepage help assistant. Fixed answers first (src/lib/helpAssistant.ts: no AI call, no cost). docs/public-ai-help:
 * when the public-help-ai function says AI mode is on and nobody is signed in, questions the fixed answers don't
 * recognise go to the AI, labelled "AI answer. May be wrong.". Until that answer arrives (or when it is off), the
 * assistant behaves exactly as before. docs/leads-ai-spend: before the first AI answer the visitor gives name + email
 * (the marketing tick is separate and optional); "Not now" gives the usual "I don't know" answer.
 */
const AIDocumentAssistant = (_props: AIDocumentAssistantProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([WELCOME]);
  const [inputValue, setInputValue] = useState('');
  const [aiOn, setAiOn] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  // The question waiting for name + email, and the form's state.
  const [leadFor, setLeadFor] = useState<string | null>(null);
  const [leadBusy, setLeadBusy] = useState(false);
  const [leadMessage, setLeadMessage] = useState<string | null>(null);
  const [leadError, setLeadError] = useState<LeadErrors | undefined>(undefined);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages]);

  // Ask once per opening whether AI mode is on (read-only, no cost). Anything unclear keeps it off.
  useEffect(() => {
    if (!isOpen) return;
    let live = true;
    void publicAiAvailable().then((on) => { if (live) setAiOn(on); });
    return () => { live = false; };
  }, [isOpen]);

  const openLeadForm = (question: string) => {
    setLeadMessage(null); setLeadError(undefined); setLeadFor(question);
  };

  // "Thinking…" in the same bubble the answer replaces (no layout jump).
  const runAi = (text: string) => {
    const id = `${Date.now()}_assistant`;
    setMessages((prev) => [...prev, { id, type: 'assistant', content: THINKING_TEXT, pending: true, ai: true, timestamp: new Date() }]);
    setWaiting(true);
    void askPublicAi(text, honeypot).then((r) => {
      if (r.kind === 'off') setAiOn(false);
      if (r.kind === 'lead_required') {
        // The server doesn't know this browser (details deleted, or a new browser id): ask again.
        forgetDetailsGiven();
        setMessages((prev) => prev.filter((m) => m.id !== id));
        openLeadForm(text);
        return;
      }
      setMessages((prev) => prev.map((m) => (m.id === id ? aiMessage(id, r) : m)));
    }).finally(() => setWaiting(false));
  };

  const onLeadSubmit = (v: LeadInput) => {
    const question = leadFor;
    if (!question) return;
    setLeadBusy(true); setLeadMessage(null); setLeadError(undefined);
    void submitLead(v, honeypot).then((r) => {
      switch (r.kind) {
        case 'saved': rememberDetailsGiven(); setLeadFor(null); runAi(question); break;
        case 'invalid': setLeadError(r.field === 'name' ? { name: 'Check your name.' } : { email: 'Enter a valid email address, like name@example.com.' }); break;
        case 'limited':
          setLeadFor(null);
          setMessages((prev) => [...prev, { id: `${Date.now()}_assistant`, type: 'assistant', content: r.text, links: AI_LIMITED_LINKS, timestamp: new Date() }]);
          break;
        case 'off': setAiOn(false); setLeadFor(null); setMessages((prev) => [...prev, unknownMessage(`${Date.now()}_assistant`)]); break;
        default: setLeadMessage(LEAD_FAILED_TEXT);
      }
    }).finally(() => setLeadBusy(false));
  };

  const onLeadCancel = () => {
    setLeadFor(null);
    setMessages((prev) => [...prev, unknownMessage(`${Date.now()}_assistant`)]);
  };

  const ask = (messageText?: string) => {
    const text = (messageText ?? inputValue).trim();
    if (!text || waiting || leadFor !== null) return;
    const answer = answerQuestion(text);
    const now = Date.now();
    const user: Message = { id: `${now}_user`, type: 'user', content: text, timestamp: new Date() };
    setInputValue('');
    if (answer !== UNKNOWN_ANSWER || !aiOn) {
      setMessages((prev) => [
        ...prev,
        user,
        { id: `${now}_assistant`, type: 'assistant', content: answer.text, links: answer.links, quickActions: answer.suggestions, timestamp: new Date() },
      ]);
      return;
    }
    // Not a fixed answer, and AI mode is on: name + email first (once per browser), then the AI.
    setMessages((prev) => [...prev, user]);
    if (!hasGivenDetails()) { openLeadForm(text); return; }
    runAi(text);
  };

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label="Open the help assistant"
        className="fixed bottom-4 right-4 z-50 rounded-full bg-gradient-to-r from-blue-600 to-purple-600 p-4 text-white shadow-lg transition-all duration-300 hover:scale-110 hover:shadow-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring sm:bottom-6 sm:right-6"
      >
        <HelpCircle className="h-6 w-6" />
      </button>
    );
  }

  return (
    <div
      role="dialog"
      aria-label="Help assistant"
      className="fixed bottom-4 right-4 z-50 flex h-[min(650px,calc(100dvh-2rem))] w-[calc(100vw-2rem)] max-w-96 flex-col sm:bottom-6 sm:right-6"
    >
      <div className="flex flex-1 flex-col overflow-hidden rounded-lg border border-border bg-background shadow-2xl">
        <div className="flex-shrink-0 rounded-t-lg bg-gradient-to-r from-blue-600 via-purple-600 to-indigo-600 p-4 text-white">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="rounded-lg bg-white/20 p-2">
                <HelpCircle className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-semibold">Help assistant</h2>
                <p className="text-sm text-blue-100">{aiOn ? 'Fixed answers to common questions, AI answers for the rest.' : 'Answers to common questions. Not an AI.'}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close the help assistant"
              className="inline-flex h-11 w-11 items-center justify-center rounded text-white hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
          {messages.map((message) => (
            <ChatMessage key={message.id} message={message} onQuickActionClick={ask} />
          ))}
          {leadFor !== null && (
            <LeadForm onSubmit={onLeadSubmit} onCancel={onLeadCancel} busy={leadBusy} message={leadMessage} serverError={leadError} />
          )}
          <div ref={messagesEndRef} />
        </div>

        <div className="flex-shrink-0 border-t border-border">
          {/* Honeypot: people never see or fill this; a bot that fills every field gets no AI answer. */}
          <input
            type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)} className="absolute -left-[9999px] h-px w-px opacity-0" data-testid="assistant-hp"
          />
          <ChatInput value={inputValue} onChange={setInputValue} onSend={() => ask()} busy={waiting || leadFor !== null} {...(aiOn ? {
            footer: <>{AI_PRIVACY_NOTE} <Link to="/privacy#help-assistant-ai" className="underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Privacy</Link></>,
          } : {})} />
        </div>
      </div>
    </div>
  );
};

export default AIDocumentAssistant;
