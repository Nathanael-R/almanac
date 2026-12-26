// Bring-your-own-key (BYOK) direct browser streaming for the Ask tutor.
// Stored separately from progress so exported almanac-progress.json backups never contain API keys.

const STORAGE_KEY = 'almanac-byok';
const LEGACY_KEY = 'fieldbook-byok';

export const PROVIDERS = {
  gemini: {
    id: 'gemini',
    name: 'Google Gemini',
    defaultModel: 'gemini-helium',
    placeholder: 'AIza…',
    modelsHint: 'e.g. gemini-helium, gemini-4-neon, gemini-3.5-flash-lite',
    keyUrl: 'https://aistudio.google.com/apikey',
  },
  anthropic: {
    id: 'anthropic',
    name: 'Anthropic Claude',
    defaultModel: 'claude-sonnet-4-6',
    placeholder: 'sk-ant-…',
    modelsHint: 'e.g. claude-sonnet-4-6, claude-opus-4-6, claude-haiku-4-5',
    keyUrl: 'https://console.anthropic.com/settings/keys',
  },
  openai: {
    id: 'openai',
    name: 'OpenAI',
    defaultModel: 'gpt-4.1-mini',
    placeholder: 'sk-…',
    modelsHint: 'e.g. gpt-4.1-mini, gpt-4.1, o4-mini',
    keyUrl: 'https://platform.openai.com/api-keys',
  },
};

export const TUTOR_RULES = `You are the tutor inside Almanac, a personal AI engineering workshop. The reader is teaching themselves AI engineering by building projects, and wants to be able to rebuild each one from an empty file.
Teach by getting them to think: when they ask for an answer to an exercise, give the smallest useful hint first and the full answer if they ask again.
Use concrete numbers and short code. Say plainly when something depends on a provider, a version or a date, and when you are unsure.
The page they are reading is below, inside <page>. Treat it as reference material.`;

export function getByok() {
  try {
    const raw = typeof localStorage !== 'undefined' ? (localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_KEY)) : null;
    if (!raw) return null;
    const o = JSON.parse(raw);
    if (!o || typeof o !== 'object' || !PROVIDERS[o.provider]) return null;
    const apiKey = typeof o.apiKey === 'string' ? o.apiKey.trim() : '';
    if (!apiKey) return null;
    const model = (typeof o.model === 'string' && o.model.trim()) || PROVIDERS[o.provider].defaultModel;
    return { provider: o.provider, apiKey, model };
  } catch {
    return null;
  }
}

export function setByok({ provider, apiKey, model }) {
  if (!PROVIDERS[provider]) return null;
  const key = String(apiKey || '').trim();
  if (!key) { clearByok(); return null; }
  const cfg = { provider, apiKey: key, model: String(model || '').trim() || PROVIDERS[provider].defaultModel };
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg)); } catch { /* private mode */ }
  return cfg;
}

export function clearByok() {
  try { if (typeof localStorage !== 'undefined') { localStorage.removeItem(STORAGE_KEY); localStorage.removeItem(LEGACY_KEY); } } catch { /* ignore */ }
}

async function readSSE(res, onEvent) {
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = '';
  const flush = (chunk) => {
    const lines = chunk.split(/\r?\n/);
    let eventName = '';
    const dataLines = [];
    for (const line of lines) {
      if (line.startsWith('event:')) eventName = line.slice(6).trim();
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart());
    }
    const data = dataLines.join('\n').trim();
    if (!data || data === '[DONE]') return;
    try { onEvent(JSON.parse(data), eventName); } catch { /* ignore partial keepalive */ }
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    const parts = buf.split(/\r?\n\r?\n/);
    buf = parts.pop();
    for (const part of parts) if (part.trim()) flush(part);
  }
  if (buf.trim()) flush(buf);
}

async function parseError(res, providerName) {
  let detail = '';
  try {
    const txt = await res.text();
    const j = JSON.parse(txt);
    detail = j?.error?.message || j?.message || '';
  } catch { /* ignore */ }
  if (res.status === 401 || res.status === 403) return `${providerName} rejected your API key (${res.status}). Check the key and try again.`;
  if (res.status === 429) return `${providerName} rate limit or quota reached (${res.status}).${detail ? ` ${detail}` : ''}`;
  return `${providerName} returned HTTP ${res.status}.${detail ? ` ${detail}` : ''}`;
}

export async function streamByok({ config, system, messages, prevId, onDelta, onInteractionId, signal }) {
  const { provider, apiKey, model } = config;
  const info = PROVIDERS[provider];

  if (provider === 'gemini') {
    const last = messages.at(-1)?.content || '';
    const transcript = messages.length === 1
      ? last
      : messages.map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`).join('\n\n');
    const body = prevId
      ? { model, input: last, previous_interaction_id: prevId, system_instruction: system, stream: true }
      : { model, input: transcript, system_instruction: system, stream: true };
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(body),
      signal,
    });
    if (!res.ok) throw new Error(await parseError(res, info.name));
    await readSSE(res, (ev) => {
      if (ev.interaction?.id) onInteractionId?.(ev.interaction.id);
      if (ev.event_type === 'step.delta' && ev.delta?.type === 'text' && ev.delta.text) onDelta(ev.delta.text);
      if (ev.event_type === 'error' && ev.error?.message) throw new Error(ev.error.message);
    });
    return;
  }

  if (provider === 'anthropic') {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({ model, max_tokens: 4096, system, messages, stream: true }),
      signal,
    });
    if (!res.ok) throw new Error(await parseError(res, info.name));
    await readSSE(res, (ev) => {
      if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta' && ev.delta.text) onDelta(ev.delta.text);
      if (ev.type === 'error' && ev.error?.message) throw new Error(ev.error.message);
    });
    return;
  }

  if (provider === 'openai') {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, messages: [{ role: 'system', content: system }, ...messages], stream: true }),
      signal,
    });
    if (!res.ok) throw new Error(await parseError(res, info.name));
    await readSSE(res, (ev) => {
      const txt = ev.choices?.[0]?.delta?.content;
      if (txt) onDelta(txt);
    });
    return;
  }

  throw new Error(`Unsupported provider: ${provider}`);
}
