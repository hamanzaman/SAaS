import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Database,
  Download,
  Lightbulb,
  Loader2,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { SafeMarkdown } from '../components/assistant/SafeMarkdown';
import { useApp } from '../context/AppContext';
import { useTranslations } from '../data/i18n';
import type { AiAuditReport, AiChatMessage } from '../types';
import { exportAiAuditToPdf } from '../utils/aiAuditPdf';
import { buildAgencyDataSnapshot } from '../utils/aiSnapshot';
import { formatDate, generateId } from '../utils/format';

type TabMode = 'chat' | 'audit';

const CHAT_STORAGE_KEY = 'expert_digital_ai_chat_v1';
const AUDIT_STORAGE_KEY = 'expert_digital_ai_audit_v1';

const QUICK_PROMPTS = [
  {
    label: 'Rentabilité globale',
    prompt: 'Analyse la rentabilité globale de l’agence (revenus, dépenses, marge nette et évolution mensuelle) et propose 3 leviers d’amélioration.',
  },
  {
    label: 'Factures en retard',
    prompt: 'Identifie toutes les factures en retard ou impayées, classe-les par urgence et rédige un e-mail de relance professionnel pour le client le plus critique.',
  },
  {
    label: 'Performance des packs',
    prompt: 'Compare la performance et la contribution au MRR de mes 4 packs. Quel pack devrais-je pousser en priorité ?',
  },
  {
    label: 'Masse salariale & équipe',
    prompt: 'Évalue le poids de la masse salariale par rapport au MRR et au chiffre d’affaires encaissé, et donne ton avis sur la capacité à recruter.',
  },
  {
    label: 'Prévision 90 jours',
    prompt: 'Établis une projection réaliste de ma trésorerie sur les 90 prochains jours en tenant compte du MRR, des devis en attente, des impayés et des dépenses.',
  },
  {
    label: 'Risques clients',
    prompt: 'Analyse la concentration de mon chiffre d’affaires client et les clients en pause. Y a-t-il un risque de dépendance ou de churn ?',
  },
];

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function AiAssistantPage() {
  const {
    companyProfile,
    preferences,
    clients,
    staff,
    packs,
    quotes,
    invoices,
    payments,
    financeEntries,
    events,
    documents,
    addToast,
  } = useApp();
  const t = useTranslations(preferences.language);

  const [tab, setTab] = useState<TabMode>('chat');
  const [messages, setMessages] = useState<AiChatMessage[]>(() =>
    readJson<AiChatMessage[]>(CHAT_STORAGE_KEY, [])
  );
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [auditReport, setAuditReport] = useState<AiAuditReport | null>(() =>
    readJson<AiAuditReport | null>(AUDIT_STORAGE_KEY, null)
  );
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-40)));
    } catch {
      // Ignore quota errors
    }
  }, [messages]);

  useEffect(() => {
    try {
      if (auditReport) {
        window.localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(auditReport));
      } else {
        window.localStorage.removeItem(AUDIT_STORAGE_KEY);
      }
    } catch {
      // Ignore quota errors
    }
  }, [auditReport]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, streaming]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const snapshot = useMemo(
    () =>
      buildAgencyDataSnapshot({
        companyProfile,
        currency: preferences.currency,
        clients,
        staff,
        packs,
        quotes,
        invoices,
        payments,
        financeEntries,
        events,
        documents,
      }),
    [
      clients,
      companyProfile,
      documents,
      events,
      financeEntries,
      invoices,
      packs,
      payments,
      preferences.currency,
      quotes,
      staff,
    ]
  );

  const stopStreaming = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  const sendMessage = async (rawPrompt: string) => {
    const text = rawPrompt.trim();
    if (!text || streaming) return;

    setTab('chat');
    setInput('');

    const userMsg: AiChatMessage = {
      id: generateId('aiu'),
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    };
    const assistantMsgId = generateId('aia');
    const placeholderMsg: AiChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      timestamp: new Date().toISOString(),
    };

    const historyForRequest = [...messages, userMsg]
      .filter((m) => !m.error && m.content.trim().length > 0)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg, placeholderMsg]);
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: historyForRequest,
          snapshot,
          language: preferences.language,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errPayload = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(errPayload.error || `Erreur serveur (${response.status})`);
      }

      if (!response.body) {
        throw new Error('Flux de réponse indisponible.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accumulated = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const jsonStr = trimmed.slice(5).trim();
          if (!jsonStr) continue;

          try {
            const event = JSON.parse(jsonStr) as {
              type?: string;
              text?: string;
              error?: string;
            };
            if (event.type === 'delta' && event.text) {
              accumulated += event.text;
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantMsgId ? { ...m, content: accumulated } : m))
              );
            } else if (event.type === 'error') {
              throw new Error(event.error || 'Erreur lors de la génération IA.');
            }
          } catch (parseErr) {
            if (parseErr instanceof Error && !parseErr.message.includes('JSON')) {
              throw parseErr;
            }
          }
        }
      }

      if (!accumulated.trim()) {
        throw new Error('Aucune réponse reçue de l’assistant IA.');
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId && !m.content.trim()
              ? { ...m, content: 'Génération interrompue.', error: true }
              : m
          )
        );
      } else {
        const msg = err instanceof Error ? err.message : 'Erreur inattendue lors de l’analyse.';
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId ? { ...m, content: msg, error: true } : m
          )
        );
        addToast(msg, 'error');
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  };

  const runAudit = async () => {
    if (auditLoading) return;
    setAuditLoading(true);
    setAuditError(null);
    setTab('audit');

    try {
      const response = await fetch('/api/ai/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          snapshot,
          language: preferences.language,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as AiAuditReport & { error?: string };
      if (!response.ok) {
        throw new Error(data.error || `Erreur serveur (${response.status})`);
      }

      setAuditReport(data);
      addToast('Audit de performance IA généré avec succès.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Impossible de générer l’audit IA.';
      setAuditError(msg);
      addToast(msg, 'error');
    } finally {
      setAuditLoading(false);
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopiedId(id);
        addToast('Réponse copiée dans le presse-papiers.', 'success');
        setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 2000);
      })
      .catch(() => addToast('Impossible de copier le texte.', 'error'));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  };

  const scoreTone =
    !auditReport
      ? 'text-indigo-600'
      : auditReport.healthScore >= 75
        ? 'text-emerald-600 dark:text-emerald-400'
        : auditReport.healthScore >= 55
          ? 'text-indigo-600 dark:text-indigo-400'
          : auditReport.healthScore >= 35
            ? 'text-amber-600 dark:text-amber-400'
            : 'text-rose-600 dark:text-rose-400';

  const scoreStroke =
    !auditReport
      ? '#4f46e5'
      : auditReport.healthScore >= 75
        ? '#10b981'
        : auditReport.healthScore >= 55
          ? '#4f46e5'
          : auditReport.healthScore >= 35
            ? '#f59e0b'
            : '#e11d48';

  const gaugeCircumference = 2 * Math.PI * 44;
  const gaugeOffset = auditReport
    ? gaugeCircumference - (Math.min(100, Math.max(0, auditReport.healthScore)) / 100) * gaugeCircumference
    : gaugeCircumference;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2.5 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-[28px]">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm">
              <Sparkles className="h-5 w-5" />
            </span>
            <span>{t.assistantTitle}</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t.assistantSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setTab('chat')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === 'chat'
                  ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>Discussion</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('audit')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === 'audit'
                  ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5" />
              <span>Audit IA</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => void runAudit()}
            disabled={auditLoading}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:opacity-60 whitespace-nowrap"
          >
            {auditLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>{auditReport ? 'Relancer l’audit' : 'Lancer un audit IA'}</span>
          </button>
        </div>
      </div>

      {/* Live Connected Data Strip */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-xs text-slate-600 shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-700 dark:text-indigo-400">
          <Database className="h-3.5 w-3.5" />
          Données connectées en temps réel :
        </span>
        <span className="tabular-nums">{clients.length} clients</span>
        <span className="tabular-nums">{staff.length} collaborateurs</span>
        <span className="tabular-nums">{quotes.length} devis</span>
        <span className="tabular-nums">{invoices.length} factures</span>
        <span className="tabular-nums">{payments.length} paiements</span>
        <span className="tabular-nums">{financeEntries.length} écritures financières</span>
        <span className="tabular-nums">{events.length} événements</span>
      </div>

      <AnimatePresence mode="wait">
        {tab === 'chat' ? (
          <motion.div
            key="chat-tab"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
            className="flex h-[calc(100vh-290px)] min-h-[500px] flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
          >
            {/* Chat Toolbar */}
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                  <Bot className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Analyste stratégique {companyProfile.name}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Interrogez vos chiffres, clients, factures, dépenses et prévisions.
                  </p>
                </div>
              </div>

              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    stopStreaming();
                    setMessages([]);
                    addToast('Conversation réinitialisée.', 'info');
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Effacer</span>
                </button>
              )}
            </div>

            {/* Messages Feed */}
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
              {messages.length === 0 ? (
                <div className="mx-auto flex max-w-2xl flex-col items-center py-6 text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md">
                    <Sparkles className="h-7 w-7" />
                  </div>
                  <h2 className="mt-4 font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                    Comment puis-je analyser votre activité aujourd’hui ?
                  </h2>
                  <p className="mt-1 max-w-lg text-sm text-slate-500 dark:text-slate-400">
                    Posez n’importe quelle question sur vos revenus, marges, impayés, packs ou collaborateurs — toutes les réponses s’appuient sur vos données réelles.
                  </p>

                  <div className="mt-6 grid w-full grid-cols-1 gap-2.5 text-left sm:grid-cols-2">
                    {QUICK_PROMPTS.map((qp) => (
                      <button
                        key={qp.label}
                        type="button"
                        onClick={() => void sendMessage(qp.prompt)}
                        className="group flex items-start justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 transition-all hover:border-indigo-300 hover:bg-indigo-50/50 dark:border-slate-700/80 dark:bg-slate-800/50 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/40"
                      >
                        <div>
                          <p className="text-xs font-semibold text-slate-900 group-hover:text-indigo-700 dark:text-slate-100 dark:group-hover:text-indigo-300">
                            {qp.label}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                            {qp.prompt}
                          </p>
                        </div>
                        <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-600" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg, idx) => {
                  const isUser = msg.role === 'user';
                  const isLastStreaming =
                    streaming && idx === messages.length - 1 && msg.role === 'assistant';
                  return (
                    <div
                      key={msg.id}
                      className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                    >
                      {!isUser && (
                        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                          <Bot className="h-4 w-4" />
                        </div>
                      )}

                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-3 sm:max-w-[78%] ${
                          isUser
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : msg.error
                              ? 'border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300'
                              : 'border border-slate-200/80 bg-slate-50/70 text-slate-800 dark:border-slate-700/80 dark:bg-slate-800/60 dark:text-slate-100'
                        }`}
                      >
                        {isUser ? (
                          <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                        ) : msg.error ? (
                          <div className="flex items-start gap-2 text-sm">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>{msg.content}</span>
                          </div>
                        ) : msg.content ? (
                          <SafeMarkdown content={msg.content} />
                        ) : (
                          <div className="flex items-center gap-2 py-1 text-xs text-slate-500 dark:text-slate-400">
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-500" />
                            <span>Analyse de vos données en cours…</span>
                          </div>
                        )}

                        {!isUser && !msg.error && msg.content && !isLastStreaming && (
                          <div className="mt-2 flex items-center justify-end border-t border-slate-200/60 pt-1.5 dark:border-slate-700/60">
                            <button
                              type="button"
                              onClick={() => handleCopy(msg.id, msg.content)}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-200/60 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                            >
                              {copiedId === msg.id ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-500" />
                                  <span>Copié</span>
                                </>
                              ) : (
                                <>
                                  <ClipboardCopy className="h-3 w-3" />
                                  <span>Copier</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Quick follow-ups bar when conversation started */}
            {messages.length > 0 && !streaming && (
              <div className="flex gap-2 overflow-x-auto border-t border-slate-100 bg-slate-50/40 px-4 py-2 dark:border-slate-800 dark:bg-slate-900/50">
                {QUICK_PROMPTS.slice(0, 4).map((qp) => (
                  <button
                    key={qp.label}
                    type="button"
                    onClick={() => void sendMessage(qp.prompt)}
                    className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-indigo-600"
                  >
                    {qp.label}
                  </button>
                ))}
              </div>
            )}

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(input);
              }}
              className="border-t border-slate-100 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-end gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 focus-within:border-indigo-500 focus-within:bg-white dark:border-slate-700 dark:bg-slate-800/80 dark:focus-within:border-indigo-500">
                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Posez une question sur votre chiffre d’affaires, vos clients, vos factures…"
                  className="max-h-32 flex-1 resize-none bg-transparent py-1 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
                />
                {streaming ? (
                  <button
                    type="button"
                    onClick={stopStreaming}
                    aria-label="Arrêter"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-600 text-white transition-colors hover:bg-rose-700"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!input.trim()}
                    aria-label="Envoyer"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white transition-colors hover:bg-indigo-700 disabled:opacity-40"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                )}
              </div>
              <p className="mt-1.5 text-center text-[11px] text-slate-400">
                Entrée pour envoyer · Maj + Entrée pour un retour à la ligne
              </p>
            </form>
          </motion.div>
        ) : (
          <motion.div
            key="audit-tab"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
            className="space-y-5"
          >
            {auditError && (
              <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="font-semibold">Impossible de générer l’audit IA</p>
                  <p className="mt-0.5 text-xs">{auditError}</p>
                </div>
              </div>
            )}

            {auditLoading ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-white px-6 py-20 text-center dark:border-slate-800 dark:bg-slate-900">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                  <Loader2 className="h-7 w-7 animate-spin" />
                </div>
                <h2 className="mt-4 font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  Audit stratégique en cours…
                </h2>
                <p className="mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
                  Analyse de votre trésorerie, des retards de paiement, de la rentabilité des packs et de la masse salariale.
                </p>
              </div>
            ) : !auditReport ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                  <TrendingUp className="h-7 w-7" />
                </div>
                <h2 className="mt-4 font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  Aucun audit généré pour le moment
                </h2>
                <p className="mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
                  Obtenez un score de santé global (0–100), vos forces, vos risques prioritaires, des opportunités chiffrées et un plan d’action exportable en PDF.
                </p>
                <button
                  type="button"
                  onClick={() => void runAudit()}
                  className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-medium text-white shadow-sm hover:bg-indigo-700"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Générer mon audit IA</span>
                </button>
              </div>
            ) : (
              <>
                {/* Score & Executive Summary Card */}
                <div className="flex flex-col gap-6 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 lg:flex-row lg:items-center">
                  <div className="relative flex h-28 w-28 shrink-0 items-center justify-center self-center lg:self-auto">
                    <svg className="h-28 w-28 -rotate-90" viewBox="0 0 100 100">
                      <circle
                        cx="50"
                        cy="50"
                        r="44"
                        stroke="currentColor"
                        strokeWidth="8"
                        fill="none"
                        className="text-slate-100 dark:text-slate-800"
                      />
                      <motion.circle
                        cx="50"
                        cy="50"
                        r="44"
                        stroke={scoreStroke}
                        strokeWidth="8"
                        strokeLinecap="round"
                        fill="none"
                        strokeDasharray={gaugeCircumference}
                        initial={{ strokeDashoffset: gaugeCircumference }}
                        animate={{ strokeDashoffset: gaugeOffset }}
                        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className={`font-display text-2xl font-bold tabular-nums ${scoreTone}`}>
                        {auditReport.healthScore}
                      </span>
                      <span className="text-[10px] font-medium text-slate-400">/ 100</span>
                    </div>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                          Santé globale : {auditReport.healthLabel}
                        </h2>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-500 tabular-nums dark:bg-slate-800 dark:text-slate-400">
                          Généré le {formatDate(auditReport.generatedAt.slice(0, 10), 'fr')}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void runAudit()}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Actualiser</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            exportAiAuditToPdf(auditReport, companyProfile);
                            addToast('Rapport d’audit IA exporté en PDF.', 'success');
                          }}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Exporter PDF</span>
                        </button>
                      </div>
                    </div>

                    <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {auditReport.executiveSummary}
                    </p>
                  </div>
                </div>

                {/* Strengths & Risks Grid */}
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                  {/* Strengths */}
                  <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      Points forts identifiés
                    </h3>
                    <ul className="mt-4 space-y-2.5">
                      {auditReport.strengths.map((s, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2.5 rounded-xl bg-emerald-50/70 p-3 text-xs leading-relaxed text-slate-700 dark:bg-emerald-950/25 dark:text-slate-200"
                        >
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          <span>{s}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Risks */}
                  <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                    <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                      <ShieldAlert className="h-4 w-4 text-rose-500" />
                      Risques & points de vigilance
                    </h3>
                    <div className="mt-4 space-y-2.5">
                      {auditReport.risks.map((r, idx) => {
                        const badgeCls =
                          r.severity === 'haute'
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                            : r.severity === 'moyenne'
                              ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
                        return (
                          <div
                            key={idx}
                            className="rounded-xl border border-slate-200/70 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-800/40"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                                {r.title}
                              </p>
                              <span
                                className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase ${badgeCls}`}
                              >
                                {r.severity}
                              </span>
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                              {r.detail}
                            </p>
                            <button
                              type="button"
                              onClick={() =>
                                void sendMessage(
                                  `Approfondis ce risque détecté dans l'audit : « ${r.title} » (${r.detail}). Donne-moi un plan précis pour le corriger rapidement.`
                                )
                              }
                              className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                            >
                              <span>Approfondir dans le chat</span>
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Opportunities */}
                <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                    <Lightbulb className="h-4 w-4 text-amber-500" />
                    Opportunités de croissance
                  </h3>
                  <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                    {auditReport.opportunities.map((o, idx) => (
                      <div
                        key={idx}
                        className="flex flex-col justify-between rounded-xl border border-indigo-100 bg-indigo-50/40 p-4 dark:border-indigo-900/50 dark:bg-indigo-950/20"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {o.title}
                            </p>
                            <span className="shrink-0 rounded-md bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-900/70 dark:text-indigo-300">
                              {o.impact}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                            {o.detail}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void sendMessage(
                              `Comment mettre en place cette opportunité : « ${o.title} » (${o.detail}) avec un plan concret étape par étape ?`
                            )
                          }
                          className="mt-3 inline-flex items-center gap-1 self-start text-[11px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          <span>Construire le plan d’exécution</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Action Plan */}
                <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                  <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Plan d’action priorisé
                    </h3>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {auditReport.actionPlan.map((a, idx) => (
                      <div
                        key={idx}
                        className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex items-start gap-3.5">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-600 font-mono text-xs font-bold text-white tabular-nums">
                            P{a.priority}
                          </span>
                          <div>
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {a.action}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              Domaine : <span className="font-medium text-slate-700 dark:text-slate-300">{a.targetArea}</span>
                              {' · '}
                              Résultat attendu : {a.expectedOutcome}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
