import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const MODEL_NAME = 'gemini-helium';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface ChatMessageInput {
  role: 'user' | 'assistant';
  content: string;
}

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const statusMatch = raw.match(/\b(400|401|403|404|429|500|503)\b/);
  const status = statusMatch ? Number(statusMatch[1]) : 500;

  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 500,
      message: 'Clé API Gemini non configurée sur le serveur. Veuillez vérifier le panneau Settings > Secrets.',
    };
  }
  if (raw.includes('API_KEY_INVALID') || status === 403 || raw.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'Accès refusé par l’API Gemini. Vérifiez la clé API configurée dans Settings > Secrets.',
    };
  }
  if (status === 429 || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Quota API temporairement atteint. Réessayez dans quelques instants.',
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: raw.length > 260 ? `${raw.slice(0, 260)}…` : raw,
  };
}

function buildSystemInstruction(snapshot: unknown, language: string): string {
  const langMap: Record<string, string> = {
    fr: 'français',
    en: 'anglais',
    es: 'espagnol',
  };
  const targetLang = langMap[language] ?? 'français';
  const snapshotJson = JSON.stringify(snapshot ?? {});

  return `Tu es l'analyste stratégique et financier IA intégré à la plateforme de gestion d'agence digitale « Expert Digital ».
Tu réponds toujours en ${targetLang}, de manière claire, structurée, directe et opérationnelle (comme un directeur financier / COO senior).

RÈGLES STRICTES :
- Appuie-toi EXCLUSIVEMENT sur les données réelles ci-dessous pour tes chiffres, noms de clients, collaborateurs, devis, factures, paiements, dépenses et événements.
- N'invente jamais de chiffres absents. Si une donnée manque, indique-le simplement.
- Formate proprement tes réponses en Markdown lisible (titres courts ##, listes à puces, **chiffres clés en gras**, petits tableaux Markdown lorsque pertinent).
- Sois concis mais concret : termine les analyses importantes par 2 à 3 actions prioritaires recommandées.
- Lorsque l'utilisateur demande un e-mail (ex: relance facture, proposition), rédige un e-mail prêt à envoyer avec les vrais montants et dates.
- Respecte la devise indiquée dans \`company.currency\`.

DONNÉES EN TEMPS RÉEL DE L'AGENCE (JSON) :
${snapshotJson}`;
}

function buildConversationPrompt(messages: ChatMessageInput[]): string {
  const trimmed = messages.slice(-14);
  if (trimmed.length === 1) {
    return trimmed[0].content;
  }
  const history = trimmed
    .slice(0, -1)
    .map((m) => `${m.role === 'user' ? 'UTILISATEUR' : 'ASSISTANT'}:\n${m.content}`)
    .join('\n\n---\n\n');
  const latest = trimmed[trimmed.length - 1].content;
  return `Historique de la conversation :\n${history}\n\n---\n\nNouvelle question de l'utilisateur :\n${latest}`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Streaming Business Analyst Chat endpoint (SSE)
  app.post('/api/ai/chat', async (req, res) => {
    const body = req.body as {
      messages?: ChatMessageInput[];
      snapshot?: unknown;
      language?: string;
    };

    const messages = Array.isArray(body?.messages)
      ? body.messages.filter(
          (m) =>
            m &&
            (m.role === 'user' || m.role === 'assistant') &&
            typeof m.content === 'string' &&
            m.content.trim().length > 0
        )
      : [];

    if (messages.length === 0) {
      res.status(400).json({ error: 'Veuillez saisir une question à analyser.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: 'Clé API Gemini non configurée sur le serveur. Vérifiez Settings > Secrets.',
      });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const writeEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      const stream = await ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: buildSystemInstruction(body.snapshot, body.language ?? 'fr'),
        input: buildConversationPrompt(messages),
        generation_config: { thinking_level: 'low' },
        stream: true,
        store: false,
      });

      for await (const event of stream) {
        if (res.writableEnded) break;
        if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
          writeEvent({ type: 'delta', text: event.delta.text });
        }
      }

      writeEvent({ type: 'done' });
      res.end();
    } catch (err) {
      const formatted = formatApiError(err);
      writeEvent({ type: 'error', error: formatted.message });
      res.end();
    }
  });

  // Structured Executive Performance Audit endpoint (JSON)
  app.post('/api/ai/audit', async (req, res) => {
    const body = req.body as {
      snapshot?: unknown;
      language?: string;
    };

    if (!body?.snapshot) {
      res.status(400).json({ error: 'Données de l’agence manquantes pour lancer l’audit.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: 'Clé API Gemini non configurée sur le serveur. Vérifiez Settings > Secrets.',
      });
      return;
    }

    const auditPrompt = `Réalise un audit exécutif complet et chiffré des performances de l'agence à partir des données fournies.
Analyse :
1. Santé financière globale (revenus, dépenses, bénéfice net, marge, encaissements, impayés et retards).
2. Portefeuille clients et rentabilité des packs (concentration du CA, MRR, taux de conversion devis).
3. Équipe et masse salariale par rapport au chiffre d'affaires.
4. Échéances critiques et suivi opérationnel.

Attribue un score de santé réaliste entre 0 et 100 et fournis des forces, risques priorisés, opportunités concrètes et un plan d'action classé par priorité.`;

    try {
      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: buildSystemInstruction(body.snapshot, body.language ?? 'fr'),
        input: auditPrompt,
        generation_config: { thinking_level: 'medium' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              healthScore: { type: 'integer', description: 'Score global de 0 à 100.' },
              healthLabel: {
                type: 'string',
                description: 'Court libellé : Excellente, Solide, À surveiller ou Critique.',
              },
              executiveSummary: {
                type: 'string',
                description: 'Synthèse exécutive de 3 à 4 phrases avec chiffres réels.',
              },
              strengths: {
                type: 'array',
                items: { type: 'string' },
                description: '3 à 5 points forts chiffrés.',
              },
              risks: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    detail: { type: 'string' },
                    severity: { type: 'string', enum: ['haute', 'moyenne', 'basse'] },
                  },
                  required: ['title', 'detail', 'severity'],
                },
                description: '2 à 5 risques ou points de vigilance détectés.',
              },
              opportunities: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    impact: { type: 'string' },
                    detail: { type: 'string' },
                  },
                  required: ['title', 'impact', 'detail'],
                },
                description: '2 à 4 opportunités de croissance ou d’optimisation.',
              },
              actionPlan: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    priority: { type: 'integer' },
                    action: { type: 'string' },
                    targetArea: { type: 'string' },
                    expectedOutcome: { type: 'string' },
                  },
                  required: ['priority', 'action', 'targetArea', 'expectedOutcome'],
                },
                description: '3 à 5 actions concrètes ordonnées par priorité (1 = la plus urgente).',
              },
            },
            required: [
              'healthScore',
              'healthLabel',
              'executiveSummary',
              'strengths',
              'risks',
              'opportunities',
              'actionPlan',
            ],
          },
        },
      });

      const rawText = interaction.output_text?.trim() ?? '';
      if (!rawText) {
        res.status(502).json({ error: 'Réponse vide reçue du moteur IA.' });
        return;
      }

      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      res.json({
        ...parsed,
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Expert Digital server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
