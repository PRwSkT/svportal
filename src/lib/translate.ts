/**
 * Translation service for Somkidvittaya School forms and content
 * Translates Thai or English text to English and Chinese (Simplified)
 */

function cleanTranslationResult(text: string, targetLang: 'en' | 'zh'): string {
  let result = (text || '').trim();
  if (targetLang === 'zh') {
    result = result
      .replace(/Somkidvittaya学校/g, 'somkidvittaya学校')
      .replace(/松吉威提雅学校/g, 'somkidvittaya学校')
      .replace(/松吉学校/g, 'somkidvittaya学校')
      .replace(/森吉威提雅学校/g, 'somkidvittaya学校')
      .replace(/森吉学校/g, 'somkidvittaya学校');
  }
  return result;
}

const TRANSLATE_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash-lite',
] as const;

const modelCooldownUntil = new Map<string, number>();
const translationCache = new Map<string, { en: string; zh: string }>();

async function translateEnZhViaGemini(trimmed: string): Promise<{ en: string; zh: string } | null> {
  const geminiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  if (!geminiKey) return null;

  const now = Date.now();
  const prompt = `You are a professional educational translator for Somkidvittaya School.
Translate the following text into British English ("en") and Simplified Chinese ("zh").
Keep tone formal, friendly, clear, and suitable for school forms and announcements.
IMPORTANT: When translating or mentioning "โรงเรียนสมคิดวิทยา" into Chinese, ALWAYS use "somkidvittaya学校" (lowercase s) exactly.
Return strictly valid JSON: {"en":"...","zh":"..."}

Text:
${trimmed}`;

  for (const model of TRANSLATE_GEMINI_MODELS) {
    if ((modelCooldownUntil.get(model) || 0) > now) continue;
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': geminiKey,
          },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.2,
              responseMimeType: 'application/json',
            },
          }),
          signal: AbortSignal.timeout(7000),
        }
      );

      if (res.status === 429) {
        modelCooldownUntil.set(model, Date.now() + 65 * 1000);
        continue;
      }
      if (res.status === 404) {
        modelCooldownUntil.set(model, Date.now() + 24 * 60 * 60 * 1000);
        continue;
      }
      if (!res.ok) continue;

      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ thought?: boolean; text?: string }> } }>;
      };
      const parts = data?.candidates?.[0]?.content?.parts || [];
      const answerPart =
        parts.find((p) => !p.thought && typeof p.text === 'string' && p.text.trim()) ||
        parts[parts.length - 1];
      const rawText = answerPart?.text?.trim();
      if (!rawText) continue;

      const parsed = JSON.parse(rawText) as { en?: string; zh?: string };
      if (parsed?.en || parsed?.zh) {
        return {
          en: cleanTranslationResult(parsed.en || trimmed, 'en'),
          zh: cleanTranslationResult(parsed.zh || trimmed, 'zh'),
        };
      }
    } catch {
      // Try next available model
    }
  }
  return null;
}

async function translateSingleFallback(text: string, targetLang: 'en' | 'zh'): Promise<string> {
  const trimmed = text?.trim();
  if (!trimmed) return '';

  const targetCode = targetLang === 'zh' ? 'zh-CN' : 'en';
  const isThai = /[\u0E00-\u0E7F]/.test(trimmed);
  const sourceLang = isThai ? 'th' : 'en';

  if (!isThai && targetLang === 'en') {
    return trimmed;
  }

  // 1. High-reliability MyMemory Translation API
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(trimmed)}&langpair=${sourceLang}|${targetCode}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (res.ok) {
      const data = await res.json();
      const translated = data?.responseData?.translatedText;
      if (translated && !translated.startsWith('MYMEMORY WARNING')) {
        return cleanTranslationResult(translated, targetLang);
      }
    }
  } catch (err) {
    console.warn(`[Translate MyMemory] Error translating to ${targetLang}:`, err);
  }

  // 2. Fallback to Google Neural Machine Translation Endpoint
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sourceLang}&tl=${targetCode}&dt=t&q=${encodeURIComponent(
      trimmed
    )}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko)',
      },
      signal: AbortSignal.timeout(5000),
    });

    if (res.ok) {
      const bodyText = await res.text();
      if (bodyText.startsWith('[') || bodyText.startsWith('{')) {
        const data = JSON.parse(bodyText);
        if (Array.isArray(data) && Array.isArray(data[0])) {
          const translatedParts = data[0].map((part: unknown) => (Array.isArray(part) ? part[0] : null)).filter(Boolean);
          if (translatedParts.length > 0) {
            return cleanTranslationResult(translatedParts.join(''), targetLang);
          }
        }
      }
    }
  } catch (err) {
    console.warn(`[Translate Google] Error translating to ${targetLang}:`, err);
  }

  return cleanTranslationResult(trimmed, targetLang);
}

/**
 * Translates text to both English and Chinese in 1 Gemini Flash Lite call (with cache + 429 cooldown + fallback)
 */
export async function translateThaiToEnZh(text: string): Promise<{ en: string; zh: string }> {
  const trimmed = text?.trim();
  if (!trimmed) {
    return { en: '', zh: '' };
  }

  const cached = translationCache.get(trimmed);
  if (cached) return cached;

  const geminiResult = await translateEnZhViaGemini(trimmed);
  if (geminiResult) {
    if (translationCache.size > 500) translationCache.clear();
    translationCache.set(trimmed, geminiResult);
    return geminiResult;
  }

  const [en, zh] = await Promise.all([
    translateSingleFallback(trimmed, 'en'),
    translateSingleFallback(trimmed, 'zh'),
  ]);

  const result = { en, zh };
  if (translationCache.size > 500) translationCache.clear();
  translationCache.set(trimmed, result);
  return result;
}
