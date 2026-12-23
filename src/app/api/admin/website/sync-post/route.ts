import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { requireAuth } from '@/lib/auth';

const MIME_EXT_MAP: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

function timingSafeMatch(candidate: string, expected: string): boolean {
  const a = Buffer.from(candidate, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function sanitizeTitleInput(raw: string | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed === '[object Object]') {
    return '';
  }
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed?.headline === 'string' && parsed.headline.trim()) {
        return parsed.headline.trim();
      }
    } catch {
      // ignore non-JSON
    }
  }
  return trimmed;
}

export async function POST(request: Request) {
  try {
    const authHeader = (request.headers.get('authorization') || request.headers.get('x-sync-secret') || '').trim();
    const syncSecret = (process.env.SYNC_SECRET || '').trim();
    const isSecretValid = Boolean(
      syncSecret &&
      authHeader &&
      (timingSafeMatch(authHeader, syncSecret) || timingSafeMatch(authHeader, `Bearer ${syncSecret}`))
    );

    if (!isSecretValid) {
      const auth = await requireAuth('admin', ['admin_website', 'post_assistant']);
      if (auth.error) {
        return NextResponse.json({ error: auth.error }, { status: auth.status });
      }
    }

    const formData = await request.formData();
    const hl = sanitizeTitleInput(formData.get('hl') as string | null);
    const fbCaption = ((formData.get('fbCaption') as string) || '').trim();

    if (!hl) {
      return NextResponse.json({ error: 'Valid title (hl) is required' }, { status: 400 });
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceRoleKey) {
      throw new Error('Missing Supabase Service Role configuration');
    }

    const supabase = createClient(url, serviceRoleKey);

    const rawFiles = formData.getAll('files') as File[];
    const MAX_FILE_SIZE = 10 * 1024 * 1024;
    const ALLOWED_MIME = Object.keys(MIME_EXT_MAP);

    for (const file of rawFiles) {
      if (!file || typeof file.size !== 'number') continue;
      if (file.size > MAX_FILE_SIZE) {
        return NextResponse.json({ error: `File ${file.name} exceeds 10MB limit` }, { status: 400 });
      }
      if (!ALLOWED_MIME.includes(file.type.toLowerCase())) {
        return NextResponse.json({ error: `File ${file.name} has unsupported format. Allowed: JPG, PNG, WEBP, GIF` }, { status: 400 });
      }
    }

    const files = rawFiles.filter(file => file && file.size > 0 && ALLOWED_MIME.includes(file.type.toLowerCase()));

    // Concurrent Upload using Promise.all
    const uploadPromises = files.map(async (file) => {
      const fileExt = MIME_EXT_MAP[file.type.toLowerCase()] || 'jpg';
      const fileName = `${crypto.randomUUID()}.${fileExt}`;
      const filePath = `post/${new Date().getFullYear()}/${new Date().getMonth() + 1}/${fileName}`;

      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('website-content')
        .upload(filePath, file, {
          cacheControl: '31536000',
          upsert: false,
        });

      if (uploadError) {
        console.error('Upload error:', uploadError);
        return null;
      }

      const { data: { publicUrl } } = supabase.storage
        .from('website-content')
        .getPublicUrl(uploadData.path);
        
      return publicUrl;
    });

    const results = await Promise.all(uploadPromises);
    const uploadedUrls = results.filter((item): item is string => item !== null);

    let albumId: string | null = null;

    if (uploadedUrls.length > 0) {
      const { data: album, error: albumError } = await supabase.from('albums').insert({
        title_th: hl,
        title_en: hl,
        description_th: fbCaption,
        description_en: '',
        cover_image_url: uploadedUrls[0],
        event_date: new Date().toISOString().split('T')[0],
      }).select().single();
      
      if (albumError) throw albumError;
      albumId = album.id;

      const photos = uploadedUrls.map((url, index) => ({
        album_id: album.id,
        image_url: url,
        sort_order: index,
      }));

      const { error: photosError } = await supabase.from('album_photos').insert(photos);
      if (photosError) throw photosError;
    }

    const { data: newsData, error: newsError } = await supabase.from('news').insert({
      title_th: hl,
      title_en: hl,
      content_th: fbCaption,
      content_en: '',
      cover_image_url: uploadedUrls.length > 0 ? uploadedUrls[0] : null,
      is_published: true,
      published_at: new Date().toISOString(),
      album_id: albumId,
    }).select().single();
    
    if (newsError) throw newsError;

    // Saved to Supabase. Live website reflects news/albums immediately via client-side hydration.

    return NextResponse.json({ success: true, news: newsData, album_id: albumId });
  } catch (error: unknown) {
    console.error('Sync post error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Website sync error' },
      { status: 500 }
    );
  }
}
