'use strict';
/**
 * BYOK AI-add proxy.
 * The user's own Gemini/OpenAI key arrives over HTTPS for this single request,
 * is forwarded to the provider, and is never stored or logged by this code.
 * There is no owner/server API key anywhere in this project.
 */
const { sendJson, readJsonBody, methodGuard, cleanString } = require('./_lib/http');

const CATEGORIES = ['regular', 'wudu-prayer', 'morning-evening', 'protection', 'forgiveness',
  'after-namaz', 'before-sleep', 'baby-children', 'parents-family', 'rizq-success',
  'sickness-difficulty', 'travel', 'after-fajr', 'ramadan'];

const SYSTEM = `You help add ONE authentic Islamic dua to a Bangla-first dua app.
Rules:
- Only return a dua you can attribute to the Qur'an or a named hadith collection with a reference number (e.g. "সহীহ বুখারী 6312" or "কুরআন 2:201").
- If you cannot verify an authentic source, or the request is ambiguous, return status "need_more_detail" with questions. Never invent a dua or a reference.
- Arabic must include diacritics (harakat). pronunciationBn is the Arabic pronunciation written in Bangla script. meaningBn is the meaning in Bangla. Use plain English digits (1, 2, 3) in source and repeatNote.
- category must be one of: ${CATEGORIES.join(', ')}.
Reply with ONLY a JSON object, no markdown, in exactly this shape:
{"status":"ok"|"need_more_detail"|"duplicate","message":"short explanation","questions":["..."],"dua":{"titleBn":"","titleEn":"","category":"regular","arabic":"","pronunciationBn":"","meaningBn":"","source":"","repeatNote":""}}`;

function sanitizeDua(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const dua = {
    titleBn: cleanString(raw.titleBn, 160),
    titleEn: cleanString(raw.titleEn, 160),
    category: CATEGORIES.includes(raw.category) ? raw.category : 'regular',
    arabic: cleanString(raw.arabic, 4000),
    pronunciationBn: cleanString(raw.pronunciationBn, 4000),
    meaningBn: cleanString(raw.meaningBn, 4000),
    source: cleanString(raw.source, 300),
    repeatNote: cleanString(raw.repeatNote, 200)
  };
  const hasArabic = /[\u0600-\u06FF]/.test(dua.arabic);
  if (!dua.titleBn || !dua.arabic || !hasArabic || !dua.pronunciationBn || !dua.meaningBn || !dua.source) return null;
  return dua;
}

function parseModelJson(text) {
  if (!text) return null;
  const cleaned = String(text).replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try { return JSON.parse(cleaned); } catch { return null; }
}

async function callGemini(apiKey, prompt) {
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }, signal: AbortSignal.timeout(25000),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 2048, responseMimeType: 'application/json' }
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(providerError(data, res.status)), { status: res.status === 400 || res.status === 403 ? 401 : 502 });
  const parts = data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
  return (parts || []).map((p) => p.text || '').join('');
}

async function callOpenAI(apiKey, prompt) {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(25000),
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      temperature: 0.2,
      max_tokens: 2048,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: prompt }
      ]
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(providerError(data, res.status)), { status: res.status === 401 ? 401 : 502 });
  return data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
}

function providerError(data, status) {
  const msg = (data && data.error && (data.error.message || data.error.status)) || '';
  if (status === 400 || status === 401 || status === 403) return 'The API key was rejected. Please check the key and try again.';
  if (status === 429) return 'Provider rate limit or quota reached for this key. Please try later.';
  return `AI provider error (${status})${msg ? ': ' + String(msg).slice(0, 200) : ''}`;
}

async function testKey(provider, apiKey) {
  const url = provider === 'openai'
    ? 'https://api.openai.com/v1/models'
    : 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1';
  const headers = provider === 'openai'
    ? { Authorization: `Bearer ${apiKey}` }
    : { 'x-goog-api-key': apiKey };
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw Object.assign(new Error(providerError(await res.json().catch(() => ({})), res.status)), { status: 401 });
  return true;
}

module.exports = async function handler(req, res) {
  if (!methodGuard(req, res, ['POST'])) return;
  try {
    const body = await readJsonBody(req, 16384);
    const provider = body.provider === 'openai' ? 'openai' : 'gemini';
    const apiKey = cleanString(body.apiKey, 300);
    if (!apiKey || apiKey.length < 10) {
      return sendJson(res, 400, { ok: false, error: 'Add your own API key in Settings first. This app has no built-in key.' });
    }
    if (body.action === 'test') {
      await testKey(provider, apiKey);
      return sendJson(res, 200, { ok: true, message: 'API key works.' });
    }
    const query = cleanString(body.query, 300);
    if (!query) return sendJson(res, 400, { ok: false, error: 'Write the dua name or topic first.' });
    const existing = Array.isArray(body.existingTitles)
      ? body.existingTitles.slice(0, 200).map((t) => cleanString(t, 120)).filter(Boolean)
      : [];
    const prompt = `User request (Bangla or English): ${query}\n\nDuas already in the app (if the request matches one of these, return status "duplicate" and name it in message):\n${existing.join('\n')}`;
    const text = provider === 'openai' ? await callOpenAI(apiKey, prompt) : await callGemini(apiKey, prompt);
    const parsed = parseModelJson(text);
    if (!parsed || !['ok', 'need_more_detail', 'duplicate'].includes(parsed.status)) {
      return sendJson(res, 502, { ok: false, error: 'AI returned an unreadable answer. Please try again with more detail.' });
    }
    if (parsed.status !== 'ok') {
      return sendJson(res, 200, {
        ok: true,
        status: parsed.status,
        message: cleanString(parsed.message, 500) || 'More detail is needed to verify an authentic source.',
        questions: Array.isArray(parsed.questions) ? parsed.questions.slice(0, 5).map((q) => cleanString(q, 300)).filter(Boolean) : []
      });
    }
    const dua = sanitizeDua(parsed.dua);
    if (!dua) {
      return sendJson(res, 200, {
        ok: true, status: 'need_more_detail',
        message: 'The AI answer was incomplete or missing a verifiable source, so nothing was added. Please give the exact dua name or reference.',
        questions: []
      });
    }
    return sendJson(res, 200, { ok: true, status: 'ok', message: cleanString(parsed.message, 500), dua });
  } catch (err) {
    return sendJson(res, err.status || 500, { ok: false, error: err.message || 'AI request failed.' });
  }
};
