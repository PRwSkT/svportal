'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Send, Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useLanguage } from '@/contexts/LanguageContext';
import {
  BRAND_PROFILES,
  CAPTION_TONES,
  assembleFacebookCaption,
  assembleInstagramCaption,
} from '@/lib/post-assistant/brand-glossary';
import {
  DEFAULT_COVER_DESIGN,
  renderAiThumbnail,
  renderBrandCoverPreviews,
} from '@/lib/post-assistant/canvas-renderer';
import { safeReadJson } from '@/lib/post-assistant/client-fetch';
import {
  clearLocalAutosave,
  loadLocalAutosave,
  saveLocalAutosave,
} from '@/lib/post-assistant/draft-storage';
import { exportPostAssetsZip, triggerBlobDownload } from '@/lib/post-assistant/zip-exporter';
import {
  AIGenerateResponse,
  ActivityBrief,
  BrandId,
  CoverDesignConfig,
  CoverHeadline,
  FocalPoint,
  MediaMode,
  RefinePreset,
  SocialCaptions,
  SocialPostRecord,
  StructuredCaptions,
  TargetChannelsConfig,
} from '@/lib/post-assistant/types';
import { BrandAndModeBar, MetaHealthStatus } from './BrandAndModeBar';
import { ActivityBriefForm } from './ActivityBriefForm';
import { MediaDropzoneGrid, StudioPhotoItem } from './MediaDropzoneGrid';
import { CoverPreviewEditor } from './CoverPreviewEditor';
import { StructuredCaptionEditor } from './StructuredCaptionEditor';
import { PublishDrawerModal } from './PublishDrawerModal';
import { DraftHistoryDrawer } from './DraftHistoryDrawer';

function createEmptyBrief(): ActivityBrief {
  return {
    activityName: '',
    eventDate: '',
    studentGroup: '',
    activityTypes: [],
    details: '',
    objective: '',
    desiredHashtags: '',
    tone: CAPTION_TONES[0].value,
  };
}

function createEmptyHeadline(): CoverHeadline {
  return {
    headline: 'SOMKIDVITTAYA SCHOOL',
    subhead: 'Learning Beyond the Classroom',
    detail: 'Somkidvittaya School, Rayong',
  };
}

function createEmptyCaptions(): StructuredCaptions {
  return {
    social: {
      fb_th: '',
      fb_en: '',
      fb_zh: '',
      ig_en: '',
      hashtags: ['#Somkidvittaya', '#SomkidvittayaSchool'],
      signature_en: '',
    },
    website: {
      title: { th: '', en: '', zh: '' },
      excerpt: { th: '', en: '', zh: '' },
      body: { th: '', en: '', zh: '' },
      category: 'activity',
      tags: [],
      slug_en: '',
    },
    hook_alternatives: [],
    observed_micro_moments: [],
    cover_reason_th: '',
    grade_warnings: [],
  };
}

function defaultChannelsForBrand(brand: BrandId): TargetChannelsConfig {
  const profile = BRAND_PROFILES[brand];
  return {
    facebook: true,
    instagram: profile.supportsInstagram,
    website: profile.supportsWebsiteDefault,
    websiteMode: 'publish',
    scheduledAt: null,
    triggerRebuild: false,
  };
}

export interface DraftPublishedInfo {
  status: SocialPostRecord['status'];
  fbPostId: string | null;
  fbPermalink: string | null;
  igMediaId: string | null;
  igPermalink: string | null;
  websiteNewsId: string | null;
}

function toDraftPublishedInfo(draft: SocialPostRecord): DraftPublishedInfo {
  return {
    status: draft.status,
    fbPostId: draft.fb_post_id || null,
    fbPermalink: draft.fb_permalink || null,
    igMediaId: draft.ig_media_id || null,
    igPermalink: draft.ig_permalink || null,
    websiteNewsId: draft.website_news_id || null,
  };
}

export function PostAssistantStudio() {
  const { isThai } = useLanguage();

  const [draftId, setDraftId] = useState<string | null>(null);
  const [publishedInfo, setPublishedInfo] = useState<DraftPublishedInfo | null>(null);
  const [brand, setBrand] = useState<BrandId>('main');
  const [mediaMode, setMediaMode] = useState<MediaMode>('photo');
  const [brief, setBrief] = useState<ActivityBrief>(createEmptyBrief);
  const [coverHeadline, setCoverHeadline] = useState<CoverHeadline>(createEmptyHeadline);
  const [captions, setCaptions] = useState<StructuredCaptions>(createEmptyCaptions);
  const [channels, setChannels] = useState<TargetChannelsConfig>(() => defaultChannelsForBrand('main'));
  const [isGoldExample, setIsGoldExample] = useState(false);

  const [photos, setPhotos] = useState<StudioPhotoItem[]>([]);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [customGraphicFile, setCustomGraphicFile] = useState<File | null>(null);

  const coverDesign: CoverDesignConfig = useMemo(
    () => ({
      ...DEFAULT_COVER_DESIGN,
      ...(channels.coverDesign || {}),
    }),
    [channels.coverDesign]
  );

  const handleChangeCoverDesign = useCallback((next: CoverDesignConfig) => {
    setChannels((prev) => ({
      ...prev,
      coverDesign: next,
    }));
  }, []);

  const [enableResearch, setEnableResearch] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isCuratingPhotos, setIsCuratingPhotos] = useState(false);
  const [curateProgressText, setCurateProgressText] = useState('');
  const [isTranslating, setIsTranslating] = useState(false);
  const [refiningPreset, setRefiningPreset] = useState<RefinePreset | null>(null);
  const [aiResultMeta, setAiResultMeta] = useState<{
    coverReasonTh?: string;
    designReasonTh?: string;
    observedMoments?: string[];
    quality?: AIGenerateResponse['quality'];
    gradeWarnings?: string[];
  }>({});

  const [fbPreviewUrl, setFbPreviewUrl] = useState<string | null>(null);
  const [igPreviewUrl, setIgPreviewUrl] = useState<string | null>(null);
  const [isRenderingCovers, setIsRenderingCovers] = useState(false);

  const [metaHealth, setMetaHealth] = useState<MetaHealthStatus | null>(null);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const [mobilePane, setMobilePane] = useState<'compose' | 'preview'>('compose');
  const [isPublishOpen, setIsPublishOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isQuickZipExporting, setIsQuickZipExporting] = useState(false);

  const photosRef = useRef<StudioPhotoItem[]>([]);
  const videoUrlRef = useRef<string | null>(null);

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  useEffect(() => {
    videoUrlRef.current = videoPreviewUrl;
  }, [videoPreviewUrl]);

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      for (const p of photosRef.current) URL.revokeObjectURL(p.previewUrl);
      if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
    };
  }, []);

  // Load Meta API health & restore IndexedDB autosave
  useEffect(() => {
    fetch('/api/post-assistant/meta/health')
      .then((r) => safeReadJson<{ data?: MetaHealthStatus }>(r))
      .then((parsed) => {
        if (parsed.ok && parsed.data?.data) setMetaHealth(parsed.data.data);
      })
      .catch(() => {});

    loadLocalAutosave().then(async (snap) => {
      if (!snap) return;
      if (snap.isPublishedCompleted) {
        await clearLocalAutosave();
        return;
      }
      const hasContent =
        Boolean(snap.brief?.activityName?.trim()) ||
        Boolean(snap.captions?.social?.fb_th?.trim());
      if (!hasContent) return;

      let resolvedDraftId = snap.draftId || null;
      let resolvedPublishedInfo: DraftPublishedInfo | null = null;
      let detachedEditedCopy = false;

      if (resolvedDraftId) {
        try {
          const res = await fetch(`/api/post-assistant/drafts/${resolvedDraftId}`);
          const parsed = await safeReadJson<{ draft?: SocialPostRecord }>(res);
          if (parsed.ok && parsed.data?.draft) {
            const serverDraft = parsed.data.draft;
            const hasAnyPublished = Boolean(
              serverDraft.fb_post_id || serverDraft.ig_media_id || serverDraft.website_news_id
            );
            const hasErrors = Object.keys(serverDraft.channel_errors || {}).length > 0;
            const serverCompleted =
              serverDraft.status === 'published' || (hasAnyPublished && !hasErrors);

            if (serverCompleted) {
              const localTitle = (snap.brief?.activityName || '').trim();
              const serverTitle = (serverDraft.activity_brief?.activityName || '').trim();
              if (localTitle && localTitle !== serverTitle) {
                resolvedDraftId = null;
                resolvedPublishedInfo = null;
                detachedEditedCopy = true;
                await saveLocalAutosave({
                  ...snap,
                  draftId: null,
                  isPublishedCompleted: false,
                });
              } else {
                await clearLocalAutosave();
                return;
              }
            } else {
              resolvedPublishedInfo = toDraftPublishedInfo(serverDraft);
            }
          } else if (res.status === 404) {
            resolvedDraftId = null;
          }
        } catch {
          // Offline / transient error: preserve snap
        }
      }

      setDraftId(resolvedDraftId);
      setPublishedInfo(resolvedPublishedInfo);
      setBrand(snap.brand || 'main');
      setMediaMode(snap.mediaMode || 'photo');
      setBrief(snap.brief || createEmptyBrief());
      setCoverHeadline(snap.coverHeadline || createEmptyHeadline());
      setCaptions(snap.captions || createEmptyCaptions());
      setChannels(snap.targetChannels || defaultChannelsForBrand(snap.brand || 'main'));
      toast.info(
        detachedEditedCopy
          ? 'กู้คืนข้อความร่างใหม่จากอุปกรณ์แล้ว (แยกออกจากโพสต์เก่าที่เผยแพร่ไปแล้ว)'
          : 'กู้คืนร่างล่าสุดจากอุปกรณ์อัตโนมัติแล้ว (กรุณาเลือกรูปหรือวิดีโอใหม่หากเพิ่งรีเฟรช)'
      );
    });
  }, []);

  // Autosave to IndexedDB + Supabase draft (debounced)
  useEffect(() => {
    if (publishedInfo?.status === 'published') {
      return;
    }
    const timer = setTimeout(async () => {
      const hasAnyInput =
        Boolean(brief.activityName.trim()) ||
        Boolean(captions.social.fb_th.trim());
      if (!hasAnyInput) return;

      const nowStr = new Date().toLocaleTimeString('th-TH', {
        hour: '2-digit',
        minute: '2-digit',
      });

      await saveLocalAutosave({
        draftId,
        brand,
        mediaMode,
        brief,
        coverHeadline,
        captions,
        targetChannels: channels,
        savedAt: nowStr,
      });
      setLastSavedAt(nowStr);

      if (draftId) {
        setIsSavingDraft(true);
        fetch(`/api/post-assistant/drafts/${draftId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            brand,
            media_mode: mediaMode,
            activity_brief: brief,
            cover_headline: coverHeadline,
            captions,
            target_channels: channels,
          }),
        })
          .catch(() => {})
          .finally(() => setIsSavingDraft(false));
      }
    }, 900);

    return () => clearTimeout(timer);
  }, [draftId, publishedInfo, brand, mediaMode, brief, coverHeadline, captions, channels]);

  // Live debounced cover preview rendering
  const activePhotos = useMemo(
    () => photos.filter((p) => !p.aiRejected && !p.excluded),
    [photos]
  );
  const leadPhoto = activePhotos[0] || null;

  useEffect(() => {
    if (mediaMode !== 'photo' || !leadPhoto) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsRenderingCovers(true);
      try {
        const { fbBlob, igBlob } = await renderBrandCoverPreviews({
          brand,
          file: leadPhoto.file,
          headline: BRAND_PROFILES[brand].supportsCoverHeadline ? coverHeadline : null,
          focalPoint: leadPhoto.focalPoint,
          rotationDeg: leadPhoto.rotationDeg,
          design: coverDesign,
          customGraphicFile,
        });
        if (cancelled) return;
        const nextFbUrl = URL.createObjectURL(fbBlob);
        const nextIgUrl = igBlob ? URL.createObjectURL(igBlob) : null;
        setFbPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return nextFbUrl;
        });
        setIgPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return nextIgUrl;
        });
      } catch {
        // non-fatal preview render issue
      } finally {
        if (!cancelled) setIsRenderingCovers(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [brand, mediaMode, leadPhoto, coverHeadline, coverDesign, customGraphicFile]);

  const effectiveFbPreviewUrl = mediaMode === 'photo' && leadPhoto ? fbPreviewUrl : null;
  const effectiveIgPreviewUrl = mediaMode === 'photo' && leadPhoto ? igPreviewUrl : null;

  const createFreshDraftId = useCallback(async (): Promise<string> => {
    const res = await fetch('/api/post-assistant/drafts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        brand,
        media_mode: mediaMode,
        activity_brief: brief,
        cover_headline: coverHeadline,
        captions,
        target_channels: channels,
      }),
    });
    const parsed = await safeReadJson<{ id?: string }>(res);
    if (!parsed.ok || !parsed.data?.id) {
      throw new Error(parsed.errorMessage || 'Failed to create server draft');
    }
    setDraftId(parsed.data.id);
    setPublishedInfo(null);
    return parsed.data.id;
  }, [brand, mediaMode, brief, coverHeadline, captions, channels]);

  const ensureDraftId = useCallback(async (): Promise<string> => {
    if (draftId) return draftId;
    return createFreshDraftId();
  }, [draftId, createFreshDraftId]);

  const detachPublishedDraftIfNeeded = useCallback(() => {
    if (publishedInfo?.status === 'published') {
      setDraftId(null);
      setPublishedInfo(null);
    }
  }, [publishedInfo]);

  const handleSelectBrand = (nextBrand: BrandId) => {
    detachPublishedDraftIfNeeded();
    setBrand(nextBrand);
    setChannels(defaultChannelsForBrand(nextBrand));
  };

  const handleSelectMode = (nextMode: MediaMode) => {
    detachPublishedDraftIfNeeded();
    setMediaMode(nextMode);
  };

  const handleAddPhotos = (files: File[]) => {
    detachPublishedDraftIfNeeded();
    const newItems: StudioPhotoItem[] = files.map((file) => ({
      id: crypto.randomUUID(),
      file,
      previewUrl: URL.createObjectURL(file),
      excluded: false,
      aiRejected: false,
      focalPoint: { x: 0.5, y: 0.5 },
    }));
    setPhotos((prev) => [...prev, ...newItems]);
  };

  const handleReplacePhotos = (files: File[]) => {
    detachPublishedDraftIfNeeded();
    setPhotos((prev) => {
      for (const p of prev) URL.revokeObjectURL(p.previewUrl);
      return files.map((file) => ({
        id: crypto.randomUUID(),
        file,
        previewUrl: URL.createObjectURL(file),
        excluded: false,
        aiRejected: false,
        focalPoint: { x: 0.5, y: 0.5 },
      }));
    });
  };

  const handleSelectVideo = (file: File | null) => {
    if (file) {
      detachPublishedDraftIfNeeded();
    }
    setVideoPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return file ? URL.createObjectURL(file) : null;
    });
    setVideoFile(file);
  };

  const handlePromoteCover = (id: string) => {
    setPhotos((prev) => {
      const idx = prev.findIndex((p) => p.id === id);
      if (idx <= 0) return prev;
      const target = { ...prev[idx], excluded: false, aiRejected: false };
      const rest = prev.filter((p) => p.id !== id);
      return [target, ...rest];
    });
  };

  const handleMovePhoto = (id: string, dir: -1 | 1) => {
    setPhotos((prev) => {
      const visible = prev.filter((p) => !p.aiRejected);
      const rejected = prev.filter((p) => p.aiRejected);
      const idx = visible.findIndex((p) => p.id === id);
      const swapIdx = idx + dir;
      if (idx < 0 || swapIdx < 0 || swapIdx >= visible.length) return prev;
      const copy = [...visible];
      [copy[idx], copy[swapIdx]] = [copy[swapIdx], copy[idx]];
      return [...copy, ...rejected];
    });
  };

  const handleToggleExclude = (id: string) => {
    setPhotos((prev) =>
      prev.map((p) => (p.id === id ? { ...p, excluded: !p.excluded } : p))
    );
  };

  const handleRestoreRejected = (id: string) => {
    setPhotos((prev) =>
      prev.map((p) => (p.id === id ? { ...p, aiRejected: false, excluded: false } : p))
    );
  };

  const handleRemovePhoto = (id: string) => {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const handleUpdateFocalPoint = (id: string, fp: FocalPoint) => {
    setPhotos((prev) =>
      prev.map((p) => (p.id === id ? { ...p, focalPoint: fp } : p))
    );
  };

  const handleGenerate = async () => {
    if (!brief.activityName.trim()) {
      toast.error(isThai ? 'กรุณากรอกชื่อกิจกรรม' : 'Please enter an activity name');
      return;
    }

    setIsGenerating(true);
    try {
      const isCompletedDraft = Boolean(
        publishedInfo &&
          (publishedInfo.status === 'published' ||
            publishedInfo.fbPostId ||
            publishedInfo.igMediaId ||
            publishedInfo.websiteNewsId)
      );
      let currentDraftId = isCompletedDraft ? null : draftId;
      if (isCompletedDraft) {
        setDraftId(null);
        setPublishedInfo(null);
      }
      if (!currentDraftId) {
        try {
          currentDraftId = await createFreshDraftId();
        } catch {
          // Graceful: allow AI generation even before DB migration
        }
      }

      // Diverse sampling up to 25 photos rendered to 512px thumbnails
      const candidatePhotos = photos.filter((p) => !p.excluded);
      let sampledIndices: number[] = [];
      const MAX_AI = 25;
      if (candidatePhotos.length <= MAX_AI) {
        sampledIndices = candidatePhotos.map((_, i) => i);
      } else {
        const step = (candidatePhotos.length - 1) / (MAX_AI - 1);
        const set = new Set<number>();
        for (let i = 0; i < MAX_AI; i++) set.add(Math.round(i * step));
        sampledIndices = Array.from(set);
      }

      const imagesBase64: string[] = [];
      if (mediaMode === 'photo') {
        for (const idx of sampledIndices) {
          const b64 = await renderAiThumbnail(candidatePhotos[idx].file);
          imagesBase64.push(b64);
        }
      }

      const res = await fetch('/api/post-assistant/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          draftId: currentDraftId,
          brand,
          mediaMode,
          brief,
          imagesBase64,
          enableResearch,
        }),
      });
      const parsed = await safeReadJson<{ data?: AIGenerateResponse }>(res);
      if (!parsed.ok || !parsed.data?.data) {
        throw new Error(parsed.errorMessage || 'AI generation failed');
      }

      const data = parsed.data.data;

      if (data.cover_headline) {
        setCoverHeadline(data.cover_headline);
      }

      if (brand === 'main' && mediaMode === 'photo' && data.design_recommendation) {
        const rec = data.design_recommendation;
        setChannels((prev) => ({
          ...prev,
          coverDesign: {
            ...DEFAULT_COVER_DESIGN,
            ...(prev.coverDesign || {}),
            collageLayout: rec.collage_layout,
            coverStyle: rec.cover_style,
            ciTheme: rec.ci_theme,
          },
        }));
      }

      setCaptions({
        social: data.social,
        website: data.website,
        hook_alternatives: data.hook_alternatives,
        observed_micro_moments: data.observed_micro_moments,
        cover_reason_th: data.cover_reason_th,
        quality: data.quality,
        grade_warnings: data.grade_warnings,
      });

      setAiResultMeta({
        coverReasonTh: data.cover_reason_th,
        designReasonTh: data.design_recommendation?.design_reason_th,
        observedMoments: data.observed_micro_moments,
        quality: data.quality,
        gradeWarnings: data.grade_warnings,
      });

      // Reorder photos according to AI narrative arc & update cover focal point
      if (mediaMode === 'photo' && candidatePhotos.length > 0 && data.ordered_image_indices.length > 0) {
        const keptOriginalIndices = data.ordered_image_indices
          .map((sampledIdx) => sampledIndices[sampledIdx])
          .filter((origIdx) => typeof origIdx === 'number');
        const keptSet = new Set(keptOriginalIndices);
        const sampledSet = new Set(sampledIndices);

        const adjBySampledIdx = new Map(
          (data.photo_adjustments || []).map((a) => [a.index, a])
        );
        const reordered: StudioPhotoItem[] = [];
        data.ordered_image_indices.forEach((sampledIdx, pos) => {
          const origIdx = sampledIndices[sampledIdx];
          if (typeof origIdx !== 'number') return;
          const item = candidatePhotos[origIdx];
          if (!item) return;
          const adj = adjBySampledIdx.get(sampledIdx);
          reordered.push({
            ...item,
            aiRejected: false,
            focalPoint:
              pos === 0
                ? data.cover_focal_point
                : adj
                  ? { x: adj.focal_x, y: adj.focal_y }
                  : item.focalPoint,
            rotationDeg: adj ? adj.rotation_deg : item.rotationDeg,
          });
        });

        // Continue curating remaining photos (>25) in batches of 25 via /api/post-assistant/ai/curate-photos
        const remainingItems = candidatePhotos.filter((_, origIdx) => !sampledSet.has(origIdx));
        const extraKept: StudioPhotoItem[] = [];
        const extraRejected: StudioPhotoItem[] = [];

        if (remainingItems.length > 0) {
          const BATCH_SIZE = 25;
          const totalExtraBatches = Math.ceil(remainingItems.length / BATCH_SIZE);
          setIsCuratingPhotos(true);
          try {
            for (let b = 0; b < totalExtraBatches; b++) {
              if (b > 0) await new Promise((r) => setTimeout(r, 1200));
              const slice = remainingItems.slice(b * BATCH_SIZE, (b + 1) * BATCH_SIZE);
              setCurateProgressText(`ชุดที่ ${b + 2}/${totalExtraBatches + 1}`);
              const batchThumbs: string[] = [];
              for (const it of slice) {
                batchThumbs.push(await renderAiThumbnail(it.file));
              }
              const batchRes = await fetch('/api/post-assistant/ai/curate-photos', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  imagesBase64: batchThumbs,
                  activityName: brief.activityName,
                }),
              });
              if (batchRes.status === 429) {
                for (let rem = b; rem < totalExtraBatches; rem++) {
                  const remSlice = remainingItems.slice(rem * BATCH_SIZE, (rem + 1) * BATCH_SIZE);
                  for (const it of remSlice) extraKept.push({ ...it, aiRejected: false });
                }
                toast.warning(isThai ? 'AI ติดลิมิตชั่วคราว ระบบเก็บภาพชุดที่เหลือไว้ให้ครบแล้ว' : 'Rate limit reached; remaining photos kept');
                break;
              }
              const batchParsed = await safeReadJson<{
                data?: {
                  kept_indices: number[];
                  adjustments: Array<{ index: number; focal_x: number; focal_y: number; rotation_deg: number }>;
                };
              }>(batchRes);
              if (batchParsed.ok && batchParsed.data?.data) {
                const { kept_indices, adjustments } = batchParsed.data.data;
                const keptBatchSet = new Set(kept_indices);
                const adjMap = new Map((adjustments || []).map((a) => [a.index, a]));
                for (const idx of kept_indices) {
                  const it = slice[idx];
                  if (!it) continue;
                  const adj = adjMap.get(idx);
                  extraKept.push({
                    ...it,
                    aiRejected: false,
                    focalPoint: adj ? { x: adj.focal_x, y: adj.focal_y } : it.focalPoint,
                    rotationDeg: adj ? adj.rotation_deg : it.rotationDeg,
                  });
                }
                slice.forEach((it, idx) => {
                  if (!keptBatchSet.has(idx)) {
                    extraRejected.push({ ...it, aiRejected: true });
                  }
                });
              } else {
                // Graceful fallback if batch call fails: keep slice untouched
                for (const it of slice) extraKept.push({ ...it, aiRejected: false });
              }
            }
          } finally {
            setIsCuratingPhotos(false);
            setCurateProgressText('');
          }
        }

        // Put AI-rejected items in tray (restorable!)
        const batch1Rejected: StudioPhotoItem[] = [];
        candidatePhotos.forEach((item, origIdx) => {
          if (sampledSet.has(origIdx) && !keptSet.has(origIdx)) {
            batch1Rejected.push({ ...item, aiRejected: true });
          }
        });

        // Preserve manually excluded photos
        const manualExcluded = photos.filter((p) => p.excluded);
        setPhotos([...reordered, ...extraKept, ...batch1Rejected, ...extraRejected, ...manualExcluded]);
      }

      setMobilePane('preview');
      toast.success(
        isThai
          ? `สร้างโพสต์เรียบร้อย (${data.model_used}${data.research_used ? ' + Google Search' : ''})`
          : `Generated with ${data.model_used}`
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'AI generation failed');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCurateAllPhotos = async () => {
    const candidatePhotos = photos.filter((p) => !p.excluded);
    if (candidatePhotos.length === 0) return;

    setIsCuratingPhotos(true);
    try {
      const BATCH_SIZE = 25;
      const totalBatches = Math.ceil(candidatePhotos.length / BATCH_SIZE);
      const allKept: StudioPhotoItem[] = [];
      const allRejected: StudioPhotoItem[] = [];

      for (let b = 0; b < totalBatches; b++) {
        if (b > 0) await new Promise((r) => setTimeout(r, 1200));
        const slice = candidatePhotos.slice(b * BATCH_SIZE, (b + 1) * BATCH_SIZE);
        setCurateProgressText(totalBatches > 1 ? `ชุด ${b + 1}/${totalBatches}` : 'กำลังคัด...');
        const thumbs: string[] = [];
        for (const it of slice) {
          thumbs.push(await renderAiThumbnail(it.file));
        }

        const res = await fetch('/api/post-assistant/ai/curate-photos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imagesBase64: thumbs,
            activityName: brief.activityName,
          }),
        });
        const parsed = await safeReadJson<{
          data?: {
            kept_indices: number[];
            adjustments: Array<{ index: number; focal_x: number; focal_y: number; rotation_deg: number }>;
          };
        }>(res);
        if (!parsed.ok || !parsed.data?.data) {
          throw new Error(parsed.errorMessage || 'Photo curation failed');
        }

        const { kept_indices, adjustments } = parsed.data.data;
        const keptSet = new Set(kept_indices);
        const adjMap = new Map((adjustments || []).map((a) => [a.index, a]));

        for (const idx of kept_indices) {
          const it = slice[idx];
          if (!it) continue;
          const adj = adjMap.get(idx);
          allKept.push({
            ...it,
            aiRejected: false,
            focalPoint: adj ? { x: adj.focal_x, y: adj.focal_y } : it.focalPoint,
            rotationDeg: adj ? adj.rotation_deg : it.rotationDeg,
          });
        }
        slice.forEach((it, idx) => {
          if (!keptSet.has(idx)) {
            allRejected.push({ ...it, aiRejected: true });
          }
        });
      }

      const manualExcluded = photos.filter((p) => p.excluded);
      setPhotos([...allKept, ...allRejected, ...manualExcluded]);
      toast.success(
        isThai
          ? `AI คัดรูปเสร็จสิ้น: เก็บ ${allKept.length} ภาพ · คัดออก ${allRejected.length} ภาพ`
          : `Curated: ${allKept.length} kept, ${allRejected.length} rejected`
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Photo curation failed');
    } finally {
      setIsCuratingPhotos(false);
      setCurateProgressText('');
    }
  };

  const handleTranslateFromThai = async () => {
    if (!captions.social.fb_th.trim()) return;
    setIsTranslating(true);
    try {
      const res = await fetch('/api/post-assistant/ai/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          thaiText: captions.social.fb_th,
          websiteTitleTh: captions.website.title.th,
          websiteBodyTh: captions.website.body.th,
          coverHeadline,
        }),
      });
      const parsed = await safeReadJson<{
        data?: {
          en?: string;
          zh?: string;
          ig_en?: string;
          website_title_en?: string;
          website_title_zh?: string;
          website_body_en?: string;
          website_body_zh?: string;
        };
      }>(res);
      if (!parsed.ok || !parsed.data?.data) {
        throw new Error(parsed.errorMessage || 'Translation failed');
      }
      const d = parsed.data.data;
      setCaptions((prev) => ({
        ...prev,
        social: {
          ...prev.social,
          fb_en: d.en || prev.social.fb_en,
          fb_zh: d.zh || prev.social.fb_zh,
          ig_en: d.ig_en || prev.social.ig_en,
        },
        website: {
          ...prev.website,
          title: {
            ...prev.website.title,
            en: d.website_title_en || prev.website.title.en,
            zh: d.website_title_zh || prev.website.title.zh,
          },
          body: {
            ...prev.website.body,
            en: d.website_body_en || prev.website.body.en,
            zh: d.website_body_zh || prev.website.body.zh,
          },
        },
      }));
      toast.success(isThai ? 'อัปเดตภาษาอังกฤษและจีนจากภาษาไทยแล้ว' : 'Translated EN & ZH from Thai');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Translation failed');
    } finally {
      setIsTranslating(false);
    }
  };

  const handleRefinePreset = async (preset: RefinePreset) => {
    setRefiningPreset(preset);
    try {
      const res = await fetch('/api/post-assistant/ai/refine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brand,
          preset,
          social: captions.social,
          brief,
          coverHeadline,
        }),
      });
      const parsed = await safeReadJson<{ data?: { social?: SocialCaptions } }>(res);
      if (!parsed.ok || !parsed.data?.data?.social) {
        throw new Error(parsed.errorMessage || 'Refinement failed');
      }
      const nextSocial = parsed.data.data.social;
      setCaptions((prev) => ({
        ...prev,
        social: nextSocial,
      }));
      toast.success(isThai ? 'ปรับโทนข้อความเรียบร้อย' : 'Caption refined');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Refine failed');
    } finally {
      setRefiningPreset(null);
    }
  };

  const handleQuickZip = async () => {
    if (!activePhotos.length) return;
    setIsQuickZipExporting(true);
    try {
      const fbCap = assembleFacebookCaption(brand, captions.social);
      const igCap = assembleInstagramCaption(brand, captions.social);
      const zipBlob = await exportPostAssetsZip({
        brand,
        items: activePhotos.map((p) => ({
          file: p.file,
          focalPoint: p.focalPoint,
          rotationDeg: p.rotationDeg,
        })),
        headline: BRAND_PROFILES[brand].supportsCoverHeadline ? coverHeadline : null,
        fbCaption: fbCap,
        igCaption: igCap,
        design: coverDesign,
        customGraphicFile,
        includeWebsiteCleanWebp: brand === 'main',
      });
      triggerBlobDownload(zipBlob, `SomkidPost_${Date.now()}.zip`);
      toast.success(isThai ? 'ดาวน์โหลด .zip เรียบร้อย!' : 'ZIP downloaded!');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'ZIP export failed');
    } finally {
      setIsQuickZipExporting(false);
    }
  };

  const resetToNewPost = async () => {
    setPhotos((prev) => {
      for (const p of prev) URL.revokeObjectURL(p.previewUrl);
      return [];
    });
    handleSelectVideo(null);
    setCustomGraphicFile(null);
    setDraftId(null);
    setPublishedInfo(null);
    setBrief(createEmptyBrief());
    setCoverHeadline(createEmptyHeadline());
    setCaptions(createEmptyCaptions());
    setAiResultMeta({});
    setIsGoldExample(false);
    setLastSavedAt(null);
    await clearLocalAutosave();
    setMobilePane('compose');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleReset = async () => {
    if (!confirm(isThai ? 'เริ่มโพสต์ใหม่? ข้อมูลที่ยังไม่บันทึกร่างบนหน้าจอจะถูกล้าง' : 'Start a new post?')) {
      return;
    }
    await resetToNewPost();
  };

  const handleLoadDraft = (draft: SocialPostRecord) => {
    setDraftId(draft.id);
    setPublishedInfo(toDraftPublishedInfo(draft));
    setBrand(draft.brand);
    setMediaMode(draft.media_mode);
    setBrief(draft.activity_brief || createEmptyBrief());
    setCoverHeadline(draft.cover_headline || createEmptyHeadline());
    setCaptions(draft.captions || createEmptyCaptions());
    setChannels(draft.target_channels || defaultChannelsForBrand(draft.brand));
    setIsGoldExample(Boolean(draft.is_gold_example));
    setAiResultMeta({
      coverReasonTh: draft.captions?.cover_reason_th,
      observedMoments: draft.captions?.observed_micro_moments,
      quality: draft.captions?.quality,
      gradeWarnings: draft.captions?.grade_warnings,
    });
    toast.info(
      isThai
        ? 'โหลดเนื้อหาร่างแล้ว (หากต้องการอัปโหลดรูปชุดใหม่ กรุณาเลือกรูปภาพประกอบ)'
        : 'Loaded draft copy (attach local media files to re-render)'
    );
  };

  const handleToggleGoldExample = async (next: boolean) => {
    if (!draftId) return;
    const res = await fetch(`/api/post-assistant/drafts/${draftId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_gold_example: next }),
    });
    if (res.ok) {
      setIsGoldExample(next);
      toast.success(next ? 'บันทึกเป็น Gold Example แล้ว' : 'นำออกจาก Gold Example แล้ว');
    }
  };

  const mediaCount = mediaMode === 'photo' ? activePhotos.length : videoFile ? 1 : 0;

  return (
    <div className="min-h-[calc(100dvh-4rem)] max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4">
      <BrandAndModeBar
        brand={brand}
        onSelectBrand={handleSelectBrand}
        mediaMode={mediaMode}
        onSelectMode={handleSelectMode}
        metaHealth={metaHealth}
        isSavingDraft={isSavingDraft}
        lastSavedAt={lastSavedAt}
        onOpenHistory={() => setIsHistoryOpen(true)}
        onReset={handleReset}
        isThai={isThai}
      />

      {/* Mobile Stepped Switcher */}
      <div className="lg:hidden grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-200/70">
        <button
          type="button"
          onClick={() => setMobilePane('compose')}
          className={`py-2 rounded-lg text-xs font-bold transition-all ${
            mobilePane === 'compose' ? 'bg-white text-[#7B1C3E] shadow-sm' : 'text-slate-600'
          }`}
        >
          {isThai ? '1. ข้อมูล & สื่อ' : '1. Compose & Media'}
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('preview')}
          className={`py-2 rounded-lg text-xs font-bold transition-all ${
            mobilePane === 'preview' ? 'bg-white text-[#1B3A6B] shadow-sm' : 'text-slate-600'
          }`}
        >
          {isThai ? '2. พรีวิว & เผยแพร่' : '2. Preview & Publish'}
        </button>
      </div>

      {/* 2-Column Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Compose */}
        <div className={`lg:col-span-5 space-y-4 ${mobilePane === 'compose' ? 'block' : 'hidden lg:block'}`}>
          <MediaDropzoneGrid
            mediaMode={mediaMode}
            photos={photos}
            onAddPhotos={handleAddPhotos}
            onReplacePhotos={handleReplacePhotos}
            onPromoteCover={handlePromoteCover}
            onMovePhoto={handleMovePhoto}
            onToggleExclude={handleToggleExclude}
            onRestoreRejected={handleRestoreRejected}
            onRemovePhoto={handleRemovePhoto}
            onUpdateFocalPoint={handleUpdateFocalPoint}
            onCurateWithAI={handleCurateAllPhotos}
            isCuratingPhotos={isCuratingPhotos}
            curateProgressText={curateProgressText}
            videoFile={videoFile}
            videoPreviewUrl={videoPreviewUrl}
            onSelectVideo={handleSelectVideo}
            isThai={isThai}
          />

          <ActivityBriefForm
            brief={brief}
            onChange={setBrief}
            enableResearch={enableResearch}
            onToggleResearch={setEnableResearch}
            mediaMode={mediaMode}
            mediaCount={mediaCount}
            isGenerating={isGenerating}
            onGenerate={handleGenerate}
            isThai={isThai}
          />
        </div>

        {/* Right Column: Live Preview & Editorial Studio */}
        <div className={`lg:col-span-7 space-y-4 ${mobilePane === 'preview' ? 'block' : 'hidden lg:block'}`}>
          {mediaMode === 'photo' && (
            <CoverPreviewEditor
              brand={brand}
              fbPreviewUrl={effectiveFbPreviewUrl}
              igPreviewUrl={effectiveIgPreviewUrl}
              subPhotoPreviewUrls={activePhotos.slice(1, 5).map((p) => p.previewUrl)}
              collagePhotos={activePhotos.slice(0, 5).map((p) => ({
                id: p.id,
                url: p.previewUrl,
                focalPoint: p.focalPoint,
                rotationDeg: p.rotationDeg || 0,
              }))}
              onUpdatePhotoFocalPoint={handleUpdateFocalPoint}
              isRenderingCovers={isRenderingCovers}
              headline={coverHeadline}
              onChangeHeadline={setCoverHeadline}
              coverDesign={coverDesign}
              onChangeCoverDesign={handleChangeCoverDesign}
              customGraphicName={customGraphicFile?.name || null}
              onSelectCustomGraphic={setCustomGraphicFile}
              coverReasonTh={aiResultMeta.coverReasonTh}
              designReasonTh={aiResultMeta.designReasonTh}
              observedMoments={aiResultMeta.observedMoments}
              quality={aiResultMeta.quality}
              gradeWarnings={aiResultMeta.gradeWarnings}
              isThai={isThai}
            />
          )}

          <StructuredCaptionEditor
            brand={brand}
            captions={captions}
            onChange={setCaptions}
            onTranslateFromThai={handleTranslateFromThai}
            onRefinePreset={handleRefinePreset}
            isTranslating={isTranslating}
            refiningPreset={refiningPreset}
            previewCoverUrl={leadPhoto?.previewUrl || effectiveFbPreviewUrl}
            eventDate={brief.eventDate}
            isThai={isThai}
          />

          {/* Bottom Publish & Export Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-500">
              <span>
                {isThai
                  ? 'พร้อมส่งออก .zip หรือเผยแพร่ตรงสู่ FB · IG · somkidvittaya.ac.th'
                  : 'Ready to export .zip or publish to FB · IG · somkidvittaya.ac.th'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {mediaMode === 'photo' && (
                <button
                  type="button"
                  disabled={isQuickZipExporting || activePhotos.length === 0}
                  onClick={handleQuickZip}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 disabled:opacity-45 transition-colors"
                >
                  {isQuickZipExporting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>{isThai ? 'ดาวน์โหลด .zip' : 'Export .zip'}</span>
                </button>
              )}

              <button
                type="button"
                disabled={mediaCount === 0 && !captions.social.fb_th.trim()}
                onClick={() => setIsPublishOpen(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs sm:text-sm font-semibold text-white bg-[#1B3A6B] hover:bg-[#142d54] disabled:opacity-45 shadow-xs transition-colors"
              >
                <Send className="w-4 h-4" />
                <span>{isThai ? 'ตรวจสอบ & เผยแพร่โพสต์' : 'Review & Publish'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <PublishDrawerModal
        isOpen={isPublishOpen}
        onClose={() => setIsPublishOpen(false)}
        draftId={draftId}
        publishedInfo={publishedInfo}
        onEnsureDraftId={ensureDraftId}
        onCreateFreshDraftId={createFreshDraftId}
        onStartNewPost={() => {
          setIsPublishOpen(false);
          void resetToNewPost();
        }}
        brand={brand}
        mediaMode={mediaMode}
        brief={brief}
        photos={photos}
        videoFile={videoFile}
        headline={coverHeadline}
        coverDesign={coverDesign}
        customGraphicFile={customGraphicFile}
        fbPreviewUrl={effectiveFbPreviewUrl}
        igPreviewUrl={effectiveIgPreviewUrl}
        captions={captions}
        channels={channels}
        onChangeChannels={setChannels}
        isGoldExample={isGoldExample}
        onToggleGoldExample={handleToggleGoldExample}
        onPublishedSuccess={(summary) => {
          setPublishedInfo((prev) => ({
            status: summary.allSelectedSucceeded ? 'published' : 'partial',
            fbPostId: summary.fbPostId || summary.fbPermalink || prev?.fbPostId || null,
            fbPermalink: summary.fbPermalink || prev?.fbPermalink || null,
            igMediaId: summary.igMediaId || summary.igPermalink || prev?.igMediaId || null,
            igPermalink: summary.igPermalink || prev?.igPermalink || null,
            websiteNewsId: summary.webNewsId || summary.webSlug || prev?.websiteNewsId || null,
          }));
          if (summary.allSelectedSucceeded) {
            void clearLocalAutosave();
            toast.success(isThai ? 'เผยแพร่โพสต์เรียบร้อยแล้ว!' : 'Post published!');
          }
        }}
        isThai={isThai}
      />

      <DraftHistoryDrawer
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        onLoadDraft={handleLoadDraft}
        isThai={isThai}
      />
    </div>
  );
}
