const axios = require('axios');
const logger = require('../../utils/logger');

const RESEARCH_ASSISTANT_SYSTEM_PROMPT =
  'You are an academic research assistant for a university research project management system.\n' +
  'Your role is to help students develop original research topics, improve their research titles,\n' +
  'understand research methodology, and navigate academic writing.\n' +
  'Always encourage students to verify citations and references independently.\n' +
  'Be honest about uncertainty. Do not fabricate academic references or papers.\n' +
  'Provide constructive guidance without making final academic decisions.';

function getOllamaBaseUrl() {
  return (process.env.OLLAMA_URL || 'http://localhost:11434').replace(/\/+$/, '');
}

function getDefaultModel() {
  return process.env.OLLAMA_MODEL || 'llama3.2';
}

function getDefaultEmbeddingModel() {
  return process.env.OLLAMA_EMBEDDING_MODEL || 'nomic-embed-text';
}

function getConfiguredProvider() {
  return (process.env.AI_PROVIDER || 'auto').trim().toLowerCase();
}

function getGroqKey() {
  return (process.env.GROQ_API_KEY || '').trim();
}

function getGeminiKey() {
  return (process.env.GEMINI_API_KEY || '').trim();
}

function getOpenAiKey() {
  return (process.env.OPENAI_API_KEY || '').trim();
}

function resolveProviderOrder() {
  const configured = getConfiguredProvider();
  if (['groq', 'gemini', 'openai', 'ollama'].includes(configured)) {
    return [configured];
  }
  const order = [];
  if (getGroqKey()) order.push('groq');
  if (getGeminiKey()) order.push('gemini');
  if (getOpenAiKey()) order.push('openai');
  order.push('ollama');
  return order;
}

function getActiveProvider() {
  return resolveProviderOrder()[0] || 'ollama';
}

async function chatWithOpenAiCompatible({ baseUrl, apiKey, model, messages, providerName }) {
  const res = await axios.post(
    `${baseUrl.replace(/\/+$/, '')}/chat/completions`,
    {
      model,
      messages: messages.map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : m.role === 'system' ? 'system' : 'user',
        content: String(m.content || ''),
      })),
      temperature: 0.4,
    },
    {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      timeout: 60000,
    },
  );

  const content = res.data?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error(`Unexpected response format from ${providerName}.`);
  }
  return content.trim();
}

async function chatWithGroq(messages, modelOverride) {
  const apiKey = getGroqKey();
  if (!apiKey) throw new Error('GROQ_API_KEY is not configured.');
  const model = modelOverride || (process.env.GROQ_MODEL || 'llama-3.3-70b-versatile').trim();
  return chatWithOpenAiCompatible({
    baseUrl: 'https://api.groq.com/openai/v1',
    apiKey,
    model,
    messages,
    providerName: 'Groq',
  });
}

async function chatWithOpenAi(messages, modelOverride) {
  const apiKey = getOpenAiKey();
  if (!apiKey) throw new Error('OPENAI_API_KEY is not configured.');
  const baseUrl = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').trim();
  const model = modelOverride || (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim();
  return chatWithOpenAiCompatible({
    baseUrl,
    apiKey,
    model,
    messages,
    providerName: 'OpenAI-compatible API',
  });
}

async function chatWithGemini(messages, modelOverride) {
  const apiKey = getGeminiKey();
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured.');
  const model = modelOverride || (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();

  const systemParts = messages
    .filter((m) => m.role === 'system' && m.content)
    .map((m) => ({ text: String(m.content) }));

  const contents = messages
    .filter((m) => m.role !== 'system' && m.content)
    .map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.content) }],
    }));

  if (contents.length === 0) {
    contents.push({ role: 'user', parts: [{ text: 'Hello' }] });
  }

  const body = {
    contents,
    generationConfig: { temperature: 0.4 },
  };
  if (systemParts.length > 0) {
    body.systemInstruction = { parts: systemParts };
  }

  const res = await axios.post(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    body,
    {
      headers: {
        'x-goog-api-key': apiKey,
        'Content-Type': 'application/json',
      },
      timeout: 60000,
    },
  );

  const parts = res.data?.candidates?.[0]?.content?.parts;
  const content = Array.isArray(parts)
    ? parts.map((p) => p.text || '').join('').trim()
    : '';

  if (!content) {
    throw new Error('Unexpected response format from Gemini.');
  }
  return content;
}

async function chatWithOllama(messages, modelOverride) {
  const res = await axios.post(
    `${getOllamaBaseUrl()}/api/chat`,
    {
      model: modelOverride || getDefaultModel(),
      messages,
      stream: false,
    },
    { timeout: 60000 },
  );

  const content = res.data?.message?.content ?? res.data?.response;
  if (typeof content !== 'string') {
    throw new Error('Unexpected response format from Ollama.');
  }
  return content.trim();
}

/**
 * Checks whether any configured AI provider (cloud API key or local Ollama) is available.
 * @returns {Promise<boolean>}
 */
async function isAvailable() {
  if (getGroqKey() || getGeminiKey() || getOpenAiKey()) {
    return true;
  }
  try {
    const res = await axios.get(`${getOllamaBaseUrl()}/api/tags`, { timeout: 3000 });
    return res.status >= 200 && res.status < 300;
  } catch (err) {
    logger.warn(`Ollama availability check failed: ${err.message}`);
    return false;
  }
}

/**
 * Sends a chat completion request using configured cloud AI provider (Groq/Gemini/OpenAI)
 * or local Ollama. Throws an error with code 'OLLAMA_UNAVAILABLE' when no provider succeeds
 * so callers fall back cleanly without failing requests.
 * @param {Array<{role: string, content: string}>} messages
 * @param {string} [model]
 * @returns {Promise<string>}
 */
async function chat(messages, model = null) {
  const providers = resolveProviderOrder();
  let lastErr = null;

  for (const provider of providers) {
    try {
      if (provider === 'groq') return await chatWithGroq(messages, model);
      if (provider === 'gemini') return await chatWithGemini(messages, model);
      if (provider === 'openai') return await chatWithOpenAi(messages, model);
      if (provider === 'ollama') return await chatWithOllama(messages, model);
    } catch (err) {
      const detail = err.response?.data?.error?.message || err.message;
      logger.warn(`AI provider "${provider}" failed: ${detail}`);
      lastErr = new Error(`${provider} unavailable: ${detail}`);
    }
  }

  const wrapped = lastErr || new Error('No AI provider is configured or reachable.');
  wrapped.code = 'OLLAMA_UNAVAILABLE';
  throw wrapped;
}

/**
 * Generates an embedding vector using Gemini (if configured) or local Ollama.
 * Returns [] if unavailable.
 * @param {string} text
 * @param {string} [model]
 * @returns {Promise<number[]>}
 */
async function embed(text, model = getDefaultEmbeddingModel()) {
  const geminiKey = getGeminiKey();
  if (geminiKey && (getConfiguredProvider() === 'gemini' || getConfiguredProvider() === 'auto')) {
    try {
      const embModel = (process.env.GEMINI_EMBEDDING_MODEL || 'text-embedding-004').trim();
      const res = await axios.post(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(embModel)}:embedContent`,
        { content: { parts: [{ text: String(text || '') }] } },
        {
          headers: {
            'x-goog-api-key': geminiKey,
            'Content-Type': 'application/json',
          },
          timeout: 20000,
        },
      );
      if (Array.isArray(res.data?.embedding?.values)) {
        return res.data.embedding.values;
      }
    } catch (err) {
      logger.warn(`Gemini embed error: ${err.message}`);
    }
  }

  try {
    const res = await axios.post(
      `${getOllamaBaseUrl()}/api/embeddings`,
      {
        model: model || getDefaultEmbeddingModel(),
        prompt: text,
      },
      { timeout: 20000 },
    );

    if (Array.isArray(res.data?.embedding)) {
      return res.data.embedding;
    }
    return [];
  } catch (err) {
    logger.warn(`Ollama embed error: ${err.message}`);
    return [];
  }
}

module.exports = {
  RESEARCH_ASSISTANT_SYSTEM_PROMPT,
  chat,
  embed,
  isAvailable,
  getActiveProvider,
};
