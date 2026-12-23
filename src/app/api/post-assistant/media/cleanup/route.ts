import { NextResponse } from 'next/server';
import { getSupabaseStorageAdmin } from '@/lib/supabase/storage-admin';
import { getErrorMessage, isValidUuid, requirePostAssistantAuth } from '@/lib/post-assistant/api-helpers';

/**
 * Cleans up temporary staging objects in `post-media` under `staging/{draftId}/`
 * after social channels (Facebook / Instagram) have successfully ingested them.
 */
export async function POST(request: Request) {
  const auth = await requirePostAssistantAuth();
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json().catch(() => ({}));
    const draftId = body?.draftId;

    if (!isValidUuid(draftId)) {
      return NextResponse.json({ error: 'Valid draftId (UUID) is required' }, { status: 400 });
    }

    const storage = getSupabaseStorageAdmin();
    const { data: folders } = await storage.storage
      .from('post-media')
      .list(`staging/${draftId}`, { limit: 100 });

    const pathsToRemove: string[] = [];
    for (const item of folders || []) {
      if (item.id) {
        pathsToRemove.push(`staging/${draftId}/${item.name}`);
      } else if (item.name) {
        const { data: nested } = await storage.storage
          .from('post-media')
          .list(`staging/${draftId}/${item.name}`, { limit: 100 });
        for (const file of nested || []) {
          if (file.name) {
            pathsToRemove.push(`staging/${draftId}/${item.name}/${file.name}`);
          }
        }
      }
    }

    if (pathsToRemove.length > 0) {
      await storage.storage.from('post-media').remove(pathsToRemove);
    }

    return NextResponse.json({
      success: true,
      removed: pathsToRemove.length,
    });
  } catch (err: unknown) {
    console.error('[PostAssistant Staging Cleanup]', err);
    return NextResponse.json(
      { error: getErrorMessage(err, 'Failed to clean up staging media') },
      { status: 500 }
    );
  }
}
