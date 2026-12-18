import { NextResponse } from 'next/server';
import { curatePhotoBatchWithAI } from '@/lib/post-assistant/ai-service';
import { getErrorMessage, requirePostAssistantAuth } from '@/lib/post-assistant/api-helpers';

export async function POST(request: Request) {
  const auth = await requirePostAssistantAuth();
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const rawImages: unknown[] = Array.isArray(body?.imagesBase64) ? body.imagesBase64.slice(0, 25) : [];
    const imagesBase64 = rawImages.filter(
      (s): s is string => typeof s === 'string' && s.length > 0 && s.length <= 250_000
    );
    const totalChars = imagesBase64.reduce((sum, s) => sum + s.length, 0);
    if (totalChars > 4_500_000) {
      return NextResponse.json({ error: 'Combined image payload too large' }, { status: 413 });
    }
    const activityName = typeof body?.activityName === 'string' ? body.activityName.trim().slice(0, 300) : undefined;

    if (imagesBase64.length === 0) {
      return NextResponse.json({ error: 'At least 1 image is required' }, { status: 400 });
    }

    const result = await curatePhotoBatchWithAI({
      imagesBase64,
      activityName,
    });

    return NextResponse.json({ success: true, data: result });
  } catch (err: unknown) {
    console.error('[PostAssistant AI Curate Batch]', err);
    return NextResponse.json({ error: getErrorMessage(err, 'Photo batch curation failed') }, { status: 500 });
  }
}
