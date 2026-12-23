'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Download,
  Share2,
  Send,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck,
  Star,
  Globe,
  RefreshCw,
  ExternalLink,
  Plus,
  Eye,
  FileCheck2,
} from 'lucide-react';

function FacebookBadgeIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
    </svg>
  );
}

function InstagramBadgeIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

function toErrMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}
import { toast } from 'sonner';
import {
  BRAND_PROFILES,
  assembleFacebookCaption,
  assembleInstagramCaption,
} from '@/lib/post-assistant/brand-glossary';
import { safeReadJson } from '@/lib/post-assistant/client-fetch';
import {
  renderCleanOgCoverJpeg,
  renderCleanWebsiteWebP,
  renderFacebookPhotoByIndex,
  renderFacebookPostPhotos,
  renderInstagramPhotoByIndex,
  yieldFrame,
} from '@/lib/post-assistant/canvas-renderer';
import {
  exportPostAssetsZip,
  shareImageFile,
  triggerBlobDownload,
} from '@/lib/post-assistant/zip-exporter';
import {
  ActivityBrief,
  BrandId,
  CoverDesignConfig,
  CoverHeadline,
  MediaMode,
  StructuredCaptions,
  TargetChannelsConfig,
  WebsitePublishPayload,
} from '@/lib/post-assistant/types';
import { StudioPhotoItem } from './MediaDropzoneGrid';
import type { DraftPublishedInfo } from './PostAssistantStudio';

interface PublishDrawerModalProps {
  isOpen: boolean;
  onClose: () => void;
  draftId: string | null;
  publishedInfo: DraftPublishedInfo | null;
  onEnsureDraftId: () => Promise<string>;
  onCreateFreshDraftId: () => Promise<string>;
  onStartNewPost: () => void;
  brand: BrandId;
  mediaMode: MediaMode;
  brief: ActivityBrief;
  photos: StudioPhotoItem[];
  videoFile: File | null;
  headline: CoverHeadline;
  coverDesign?: CoverDesignConfig;
  customGraphicFile?: File | null;
  fbPreviewUrl?: string | null;
  igPreviewUrl?: string | null;
  captions: StructuredCaptions;
  channels: TargetChannelsConfig;
  onChangeChannels: (next: TargetChannelsConfig) => void;
  isGoldExample: boolean;
  onToggleGoldExample: (next: boolean) => Promise<void>;
  onPublishedSuccess: (summary: {
    draftId: string;
    allSelectedSucceeded: boolean;
    fbPostId?: string;
    fbPermalink?: string;
    igMediaId?: string;
    igPermalink?: string;
    webNewsId?: string;
    webSlug?: string;
  }) => void;
  isThai: boolean;
}

type StepStatus = 'idle' | 'running' | 'done' | 'error';

async function uploadBlobViaSignedUrl(params: {
  draftId: string;
  bucket: 'website-content' | 'post-media';
  variant: 'fb' | 'ig' | 'gallery' | 'cover' | 'og' | 'video';
  blob: Blob;
  contentType: string;
}): Promise<{ storagePath: string; publicUrl: string }> {
  const mintRes = await fetch('/api/post-assistant/media/upload-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      draftId: params.draftId,
      bucket: params.bucket,
      variant: params.variant,
      contentType: params.contentType,
      fileSizeBytes: params.blob.size,
    }),
  });
  const mintParsed = await safeReadJson<{
    data?: { signedUrl?: string; storagePath?: string; publicUrl?: string };
  }>(mintRes);
  if (!mintParsed.ok || !mintParsed.data?.data?.signedUrl) {
    throw new Error(mintParsed.errorMessage || 'Failed to get signed upload URL');
  }

  const signedData = mintParsed.data.data;
  const cacheControl =
    params.bucket === 'website-content' ? 'max-age=31536000' : 'max-age=3600';
  const putRes = await fetch(signedData.signedUrl as string, {
    method: 'PUT',
    headers: {
      'Content-Type': params.contentType,
      'x-upsert': 'false',
      'cache-control': cacheControl,
    },
    body: params.blob,
  });

  if (!putRes.ok) {
    throw new Error(`Storage upload failed (HTTP ${putRes.status})`);
  }

  return {
    storagePath: signedData.storagePath || '',
    publicUrl: signedData.publicUrl || '',
  };
}

async function pollInstagramContainer(params: {
  containerId: string;
  draftId: string;
  maxPolls: number;
  intervalMs: number;
  mediaLabel: string;
  onProgress: (text: string) => void;
}): Promise<{ permalink?: string }> {
  const { containerId, draftId, maxPolls, intervalMs, mediaLabel, onProgress } = params;
  for (let poll = 0; poll < maxPolls; poll++) {
    onProgress(`รอ Instagram ประมวลผล${mediaLabel} (${poll + 1}/${maxPolls})...`);
    await new Promise((r) => setTimeout(r, intervalMs));
    const stRes = await fetch(
      `/api/post-assistant/publish/instagram/status?containerId=${encodeURIComponent(
        containerId
      )}&draftId=${encodeURIComponent(draftId)}`
    );
    const stParsed = await safeReadJson<{
      statusCode?: string;
      permalink?: string;
      error?: string;
    }>(stRes);
    if (!stParsed.ok && !stParsed.data) {
      throw new Error(stParsed.errorMessage || 'Failed to check Instagram status');
    }
    const stJson = stParsed.data;
    if (stJson?.statusCode === 'PUBLISHED') {
      return { permalink: stJson.permalink };
    }
    if (stJson?.statusCode === 'ERROR' || stJson?.statusCode === 'EXPIRED') {
      throw new Error(stJson.error || `Instagram failed to process ${mediaLabel}`);
    }
  }
  const timeoutSec = Math.round((maxPolls * intervalMs) / 1000);
  throw new Error(
    `Instagram ประมวลผล${mediaLabel}นานเกินกำหนด (${timeoutSec} วินาที) กรุณาลองกดเผยแพร่เฉพาะ Instagram อีกครั้ง`
  );
}

export function PublishDrawerModal({
  isOpen,
  onClose,
  draftId,
  publishedInfo,
  onEnsureDraftId,
  onCreateFreshDraftId,
  onStartNewPost,
  brand,
  mediaMode,
  brief,
  photos,
  videoFile,
  headline,
  coverDesign,
  customGraphicFile,
  fbPreviewUrl,
  igPreviewUrl,
  captions,
  channels,
  onChangeChannels,
  isGoldExample,
  onToggleGoldExample,
  onPublishedSuccess,
  isThai,
}: PublishDrawerModalProps) {
  const profile = BRAND_PROFILES[brand];
  const [pdpaAttested, setPdpaAttested] = useState(false);
  const [finalCheckTab, setFinalCheckTab] = useState<'facebook' | 'instagram' | 'website'>('facebook');
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [isSharingCover, setIsSharingCover] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [isPublishing, setIsPublishing] = useState(false);

  const [fbState, setFbState] = useState<StepStatus>('idle');
  const [igState, setIgState] = useState<StepStatus>('idle');
  const [webState, setWebState] = useState<StepStatus>('idle');
  const [channelError, setChannelError] = useState<Record<string, string>>({});
  const [resultLinks, setResultLinks] = useState<{ fb?: string; ig?: string; webSlug?: string }>({});
  const [skippedExisting, setSkippedExisting] = useState<{ fb?: boolean; ig?: boolean }>({});
  const uploadedVideoCacheRef = useRef<{ key: string; storagePath: string } | null>(null);
  const isPublishingRef = useRef(false);
  const justAdoptedDraftIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (isPublishingRef.current) return;
    if (draftId && draftId === justAdoptedDraftIdRef.current) {
      justAdoptedDraftIdRef.current = null;
      return;
    }
    setFbState('idle');
    setIgState('idle');
    setWebState('idle');
    setChannelError({});
    setResultLinks({});
    setSkippedExisting({});
    setProgressText('');
    setPdpaAttested(false);
    uploadedVideoCacheRef.current = null;
  }, [draftId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !isPublishing) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isPublishing, onClose]);

  if (!isOpen) return null;

  const activePhotos = photos.filter((p) => !p.aiRejected && !p.excluded);
  const fbCaption = assembleFacebookCaption(brand, captions.social);
  const igCaption = assembleInstagramCaption(brand, captions.social);

  const handleDownloadZip = async () => {
    if (!activePhotos.length) return;
    setIsExportingZip(true);
    try {
      const zipBlob = await exportPostAssetsZip({
        brand,
        items: activePhotos.map((p) => ({
          file: p.file,
          focalPoint: p.focalPoint,
          rotationDeg: p.rotationDeg,
        })),
        headline: profile.supportsCoverHeadline ? headline : null,
        fbCaption,
        igCaption,
        design: coverDesign,
        customGraphicFile,
        includeWebsiteCleanWebp: brand === 'main',
        onProgress: (ev) => setProgressText(ev.message),
      });
      triggerBlobDownload(zipBlob, `SomkidPost_${Date.now()}.zip`);
      toast.success(isThai ? 'ดาวน์โหลดไฟล์ .zip สำเร็จ!' : 'ZIP exported successfully!');
    } catch (err: unknown) {
      toast.error(toErrMessage(err, 'ZIP export failed'));
    } finally {
      setIsExportingZip(false);
      setProgressText('');
    }
  };

  const handleShareCover = async () => {
    if (!activePhotos.length) return;
    setIsSharingCover(true);
    try {
      const blob = await renderFacebookPhotoByIndex({
        brand,
        index: 0,
        file: activePhotos[0].file,
        headline: profile.supportsCoverHeadline ? headline : null,
        focalPoint: activePhotos[0].focalPoint,
        rotationDeg: activePhotos[0].rotationDeg,
        design: coverDesign,
        customGraphicFile,
      });
      await shareImageFile(blob, `Somkid_Cover_${Date.now()}.jpg`, brief.activityName);
    } catch (err: unknown) {
      toast.error(toErrMessage(err, 'Share failed'));
    } finally {
      setIsSharingCover(false);
    }
  };

  const needsSocialMedia = Boolean(
    channels.facebook || (profile.supportsInstagram && channels.instagram)
  );
  const hasRequiredMedia =
    mediaMode === 'photo' ? activePhotos.length > 0 : Boolean(videoFile);
  const missingMediaForSocial = needsSocialMedia && !hasRequiredMedia;

  const runPublishFlow = async (onlyFailed?: boolean) => {
    if (!pdpaAttested) {
      toast.error(isThai ? 'กรุณาติ๊กยืนยัน PDPA ก่อนโพสต์' : 'Please attest PDPA compliance first');
      return;
    }
    if (missingMediaForSocial) {
      toast.error(
        isThai
          ? 'กรุณาเลือกรูปภาพหรือไฟล์วิดีโอก่อนเผยแพร่ขึ้น Facebook / Instagram'
          : 'Please attach photo or video media before publishing to Facebook / Instagram'
      );
      return;
    }

    isPublishingRef.current = true;
    setIsPublishing(true);
    setChannelError({});
    if (!onlyFailed) {
      setFbState('idle');
      setIgState('idle');
      setWebState('idle');
      setResultLinks({});
      setSkippedExisting({});
    }

    let localFbId: string | undefined;
    let localFbUrl = onlyFailed ? resultLinks.fb : undefined;
    let localIgId: string | undefined;
    let localIgUrl = onlyFailed ? resultLinks.ig : undefined;
    let localWebNewsId: string | undefined;
    let localWebSlug = onlyFailed ? resultLinks.webSlug : undefined;
    let hadError = false;
    let hadSuccess = false;

    try {
      const fbAlreadyOnDraft = Boolean(publishedInfo?.fbPostId);
      const igAlreadyOnDraft = Boolean(publishedInfo?.igMediaId);
      const webAlreadyOnDraft = Boolean(publishedInfo?.websiteNewsId);
      const selectedFb = Boolean(channels.facebook);
      const selectedIg = Boolean(profile.supportsInstagram && channels.instagram);
      const selectedWeb = Boolean(channels.website);
      const anySelectedChannelAlreadyOnDraft =
        (selectedFb && fbAlreadyOnDraft) ||
        (selectedIg && igAlreadyOnDraft) ||
        (selectedWeb && webAlreadyOnDraft);
      const forceFreshPublish = !onlyFailed && anySelectedChannelAlreadyOnDraft;
      const passForceRepublish = !onlyFailed;

      const resolvedDraftId = forceFreshPublish
        ? await onCreateFreshDraftId()
        : draftId || (await onEnsureDraftId());
      justAdoptedDraftIdRef.current = resolvedDraftId;

      if (mediaMode === 'photo') {
        const fbTargetPhotos = activePhotos.slice(0, 20);
        const igTargetPhotos = profile.supportsInstagram ? activePhotos.slice(0, 10) : [];

        // 1. Render & direct-upload required variants with concurrency pool
        const fbPaths: string[] = [];
        const igPaths: string[] = [];
        const webGallery: WebsitePublishPayload['gallery'] = [];
        let webCover: WebsitePublishPayload['cover'] = null;

        if (channels.facebook && (!onlyFailed || fbState !== 'done')) {
          setFbState('running');
          try {
            const fbRendered = await renderFacebookPostPhotos({
              brand,
              items: fbTargetPhotos.map((p) => ({
                file: p.file,
                focalPoint: p.focalPoint,
                rotationDeg: p.rotationDeg,
              })),
              headline: profile.supportsCoverHeadline ? headline : null,
              design: coverDesign,
              customGraphicFile,
              maxImages: 20,
              onProgress: (current, total) =>
                setProgressText(`เตรียมภาพ Facebook ${current}/${total}...`),
            });

            for (let i = 0; i < fbRendered.length; i++) {
              setProgressText(`อัปโหลดภาพ Facebook ${i + 1}/${fbRendered.length}...`);
              const uploaded = await uploadBlobViaSignedUrl({
                draftId: resolvedDraftId,
                bucket: 'post-media',
                variant: 'fb',
                blob: fbRendered[i].blob,
                contentType: 'image/jpeg',
              });
              fbPaths.push(uploaded.storagePath);
              await yieldFrame();
            }

            setProgressText('กำลังเผยแพร่โพสต์บน Facebook...');
            const fbRes = await fetch('/api/post-assistant/publish/facebook', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                draftId: resolvedDraftId,
                brand,
                caption: fbCaption,
                storagePaths: fbPaths,
                pdpaAttested: true,
                forceRepublish: passForceRepublish,
              }),
            });
            const fbParsed = await safeReadJson<{ alreadyPublished?: boolean; postId?: string; permalink?: string }>(fbRes);
            if (!fbParsed.ok) throw new Error(fbParsed.errorMessage || 'Facebook publish failed');
            if (fbParsed.data?.alreadyPublished) {
              setSkippedExisting((prev) => ({ ...prev, fb: true }));
            }
            localFbId = fbParsed.data?.postId || fbParsed.data?.permalink;
            localFbUrl = fbParsed.data?.permalink;
            hadSuccess = true;
            setFbState('done');
            setResultLinks((prev) => ({ ...prev, fb: fbParsed.data?.permalink }));
          } catch (err: unknown) {
            hadError = true;
            setFbState('error');
            setChannelError((prev) => ({ ...prev, facebook: toErrMessage(err, 'FB error') }));
          }
        }

        if (profile.supportsInstagram && channels.instagram && (!onlyFailed || igState !== 'done')) {
          setIgState('running');
          try {
            for (let i = 0; i < igTargetPhotos.length; i++) {
              setProgressText(`เตรียมและอัปโหลดภาพ Instagram ${i + 1}/${igTargetPhotos.length}...`);
              const blob = await renderInstagramPhotoByIndex({
                brand,
                index: i,
                file: igTargetPhotos[i].file,
                headline: profile.supportsCoverHeadline ? headline : null,
                focalPoint: igTargetPhotos[i].focalPoint,
                rotationDeg: igTargetPhotos[i].rotationDeg,
                design: coverDesign,
                customGraphicFile,
              });
              if (!blob) continue;
              const uploaded = await uploadBlobViaSignedUrl({
                draftId: resolvedDraftId,
                bucket: 'post-media',
                variant: 'ig',
                blob,
                contentType: 'image/jpeg',
              });
              igPaths.push(uploaded.storagePath);
              await yieldFrame();
            }

            setProgressText('กำลังสร้าง Instagram Container...');
            const igRes = await fetch('/api/post-assistant/publish/instagram', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                draftId: resolvedDraftId,
                brand,
                caption: igCaption,
                storagePaths: igPaths,
                pdpaAttested: true,
                forceRepublish: passForceRepublish,
              }),
            });
            const igParsed = await safeReadJson<{
              alreadyPublished?: boolean;
              mediaId?: string;
              permalink?: string;
              containerId?: string;
            }>(igRes);
            if (!igParsed.ok) throw new Error(igParsed.errorMessage || 'Instagram create failed');
            const igJson = igParsed.data;

            if (igJson?.alreadyPublished) {
              setSkippedExisting((prev) => ({ ...prev, ig: true }));
              localIgId = igJson.mediaId || igJson.permalink;
              localIgUrl = igJson.permalink;
              hadSuccess = true;
              setIgState('done');
              setResultLinks((prev) => ({ ...prev, ig: igJson.permalink }));
            } else if (igJson?.containerId) {
              const igPub = await pollInstagramContainer({
                containerId: igJson.containerId,
                draftId: resolvedDraftId,
                maxPolls: 20,
                intervalMs: 2000,
                mediaLabel: 'ภาพ',
                onProgress: setProgressText,
              });
              localIgId = igJson.containerId;
              localIgUrl = igPub.permalink;
              hadSuccess = true;
              setResultLinks((prev) => ({ ...prev, ig: igPub.permalink }));
              setIgState('done');
            } else {
              throw new Error('Missing Instagram container ID');
            }
          } catch (err: unknown) {
            hadError = true;
            setIgState('error');
            setChannelError((prev) => ({ ...prev, instagram: toErrMessage(err, 'IG error') }));
          }
        }

        if (channels.website && (!onlyFailed || webState !== 'done')) {
          setWebState('running');
          try {
            for (let i = 0; i < activePhotos.length; i++) {
              setProgressText(`ปรับภาพ WebP สะอาดสำหรับเว็บไซต์ ${i + 1}/${activePhotos.length}...`);
              const cleanWebp = await renderCleanWebsiteWebP(activePhotos[i].file, activePhotos[i].rotationDeg || 0);
              const uploaded = await uploadBlobViaSignedUrl({
                draftId: resolvedDraftId,
                bucket: 'website-content',
                variant: i === 0 ? 'cover' : 'gallery',
                blob: cleanWebp.blob,
                contentType: cleanWebp.mimeType,
              });
              webGallery.push({
                storage_path: uploaded.storagePath,
                width: cleanWebp.width,
                height: cleanWebp.height,
                sort_order: i,
              });
              if (i === 0) {
                const ogJpeg = await renderCleanOgCoverJpeg(
                  activePhotos[0].file,
                  activePhotos[0].focalPoint,
                  activePhotos[0].rotationDeg || 0
                );
                const ogUploaded = await uploadBlobViaSignedUrl({
                  draftId: resolvedDraftId,
                  bucket: 'website-content',
                  variant: 'og',
                  blob: ogJpeg.blob,
                  contentType: 'image/jpeg',
                });
                webCover = {
                  storage_path: uploaded.storagePath,
                  og_jpeg_storage_path: ogUploaded.storagePath,
                };
              }
              await yieldFrame();
            }

            setProgressText('กำลังซิงก์ขึ้นเว็บไซต์ somkidvittaya.ac.th...');
            const payload: WebsitePublishPayload = {
              mode: channels.websiteMode || 'publish',
              scheduled_at: channels.scheduledAt || null,
              brand,
              site_targets: profile.defaultSiteTargets,
              category: captions.website.category,
              tags: captions.website.tags,
              event_date: brief.eventDate || new Date().toISOString().split('T')[0],
              slug_en: captions.website.slug_en,
              titles: {
                th: captions.website.title.th || brief.activityName,
                en: captions.website.title.en || captions.website.title.th || brief.activityName,
                zh: captions.website.title.zh || '',
              },
              excerpts: captions.website.excerpt,
              contents: captions.website.body,
              cover: webCover,
              gallery: webGallery,
              show_in_parent_portal: true,
              trigger_static_rebuild: Boolean(channels.triggerRebuild),
            };

            const webRes = await fetch('/api/post-assistant/publish/website', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                draftId: resolvedDraftId,
                payload,
                pdpaAttested: true,
              }),
            });
            const webParsed = await safeReadJson<{ data?: { newsId?: string; slug?: string } }>(webRes);
            if (!webParsed.ok) throw new Error(webParsed.errorMessage || 'Website sync failed');
            localWebNewsId = webParsed.data?.data?.newsId || webParsed.data?.data?.slug;
            localWebSlug = webParsed.data?.data?.slug;
            hadSuccess = true;
            setWebState('done');
            setResultLinks((prev) => ({ ...prev, webSlug: webParsed.data?.data?.slug }));
          } catch (err: unknown) {
            hadError = true;
            setWebState('error');
            setChannelError((prev) => ({ ...prev, website: toErrMessage(err, 'Website error') }));
          }
        }
      } else {
        // Video Mode
        if (!videoFile) throw new Error('กรุณาเลือกไฟล์วิดีโอก่อนเผยแพร่');
        const videoKey = `${resolvedDraftId}:${videoFile.name}:${videoFile.size}:${videoFile.lastModified}`;
        let uploadedVideoStoragePath =
          uploadedVideoCacheRef.current?.key === videoKey
            ? uploadedVideoCacheRef.current.storagePath
            : '';
        if (!uploadedVideoStoragePath) {
          setProgressText('กำลังอัปโหลดวิดีโอตรงสู่ Supabase Storage...');
          const uploaded = await uploadBlobViaSignedUrl({
            draftId: resolvedDraftId,
            bucket: 'post-media',
            variant: 'video',
            blob: videoFile,
            contentType: videoFile.type || 'video/mp4',
          });
          uploadedVideoStoragePath = uploaded.storagePath;
          uploadedVideoCacheRef.current = {
            key: videoKey,
            storagePath: uploadedVideoStoragePath,
          };
        }
        const uploadedVideo = { storagePath: uploadedVideoStoragePath };

        if (channels.facebook && (!onlyFailed || fbState !== 'done')) {
          setFbState('running');
          setProgressText('กำลังเผยแพร่วิดีโอสู่ Facebook...');
          try {
            const res = await fetch('/api/post-assistant/publish/video', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                draftId: resolvedDraftId,
                brand,
                channel: 'facebook',
                storagePath: uploadedVideo.storagePath,
                caption: fbCaption,
                title: brief.activityName,
                pdpaAttested: true,
                forceRepublish: passForceRepublish,
              }),
            });
            const parsed = await safeReadJson<{ alreadyPublished?: boolean; permalink?: string }>(res);
            if (!parsed.ok) throw new Error(parsed.errorMessage || 'FB Video failed');
            if (parsed.data?.alreadyPublished) {
              setSkippedExisting((prev) => ({ ...prev, fb: true }));
            }
            localFbUrl = parsed.data?.permalink;
            hadSuccess = true;
            setFbState('done');
            setResultLinks((prev) => ({ ...prev, fb: parsed.data?.permalink }));
          } catch (err: unknown) {
            hadError = true;
            setFbState('error');
            setChannelError((prev) => ({ ...prev, facebook: toErrMessage(err, 'FB video error') }));
          }
        }

        if (profile.supportsInstagram && channels.instagram && (!onlyFailed || igState !== 'done')) {
          setIgState('running');
          setProgressText('กำลังสร้าง Instagram Reels Container...');
          try {
            const res = await fetch('/api/post-assistant/publish/video', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                draftId: resolvedDraftId,
                brand,
                channel: 'instagram',
                storagePath: uploadedVideo.storagePath,
                caption: igCaption,
                pdpaAttested: true,
                forceRepublish: passForceRepublish,
              }),
            });
            const parsed = await safeReadJson<{
              alreadyPublished?: boolean;
              permalink?: string;
              containerId?: string;
            }>(res);
            if (!parsed.ok) throw new Error(parsed.errorMessage || 'IG Reels failed');
            const igJson = parsed.data;
            if (igJson?.alreadyPublished) {
              setSkippedExisting((prev) => ({ ...prev, ig: true }));
              localIgUrl = igJson.permalink;
              hadSuccess = true;
              setResultLinks((prev) => ({ ...prev, ig: igJson.permalink }));
              setIgState('done');
            } else if (igJson?.containerId) {
              const igPub = await pollInstagramContainer({
                containerId: igJson.containerId,
                draftId: resolvedDraftId,
                maxPolls: 40,
                intervalMs: 3000,
                mediaLabel: 'วิดีโอ Reels',
                onProgress: setProgressText,
              });
              localIgUrl = igPub.permalink;
              hadSuccess = true;
              setResultLinks((prev) => ({ ...prev, ig: igPub.permalink }));
              setIgState('done');
            } else {
              throw new Error('Missing Instagram Reels container ID');
            }
          } catch (err: unknown) {
            hadError = true;
            setIgState('error');
            setChannelError((prev) => ({ ...prev, instagram: toErrMessage(err, 'IG Reels error') }));
          }
        }

        if (channels.website && (!onlyFailed || webState !== 'done')) {
          setWebState('running');
          setProgressText('กำลังซิงก์วิดีโอขึ้นเว็บไซต์ somkidvittaya.ac.th...');
          try {
            const payload: WebsitePublishPayload = {
              mode: channels.websiteMode || 'publish',
              scheduled_at: channels.scheduledAt || null,
              brand,
              site_targets: profile.defaultSiteTargets,
              category: captions.website.category,
              tags: captions.website.tags,
              event_date: brief.eventDate || new Date().toISOString().split('T')[0],
              slug_en: captions.website.slug_en,
              titles: {
                th: captions.website.title.th || brief.activityName,
                en: captions.website.title.en || captions.website.title.th || brief.activityName,
                zh: captions.website.title.zh || '',
              },
              excerpts: captions.website.excerpt,
              contents: captions.website.body,
              cover: null,
              gallery: [],
              video: { storage_path: uploadedVideo.storagePath },
              show_in_parent_portal: true,
              trigger_static_rebuild: Boolean(channels.triggerRebuild),
            };
            const webRes = await fetch('/api/post-assistant/publish/website', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                draftId: resolvedDraftId,
                payload,
                pdpaAttested: true,
              }),
            });
            const webParsed = await safeReadJson<{ data?: { slug?: string } }>(webRes);
            if (!webParsed.ok) throw new Error(webParsed.errorMessage || 'Website video sync failed');
            localWebSlug = webParsed.data?.data?.slug;
            hadSuccess = true;
            setWebState('done');
            setResultLinks((prev) => ({ ...prev, webSlug: webParsed.data?.data?.slug }));
          } catch (err: unknown) {
            hadError = true;
            setWebState('error');
            setChannelError((prev) => ({ ...prev, website: toErrMessage(err, 'Website error') }));
          }
        }
      }

      if (hadError && !hadSuccess) {
        toast.error(isThai ? 'การเผยแพร่ไม่สำเร็จ กรุณาตรวจสอบข้อความแจ้งเตือน' : 'Publish failed');
      } else if (hadError && hadSuccess) {
        toast.warning(
          isThai
            ? 'เผยแพร่สำเร็จบางช่องทาง กรุณาตรวจสอบช่องทางที่ขึ้นสีแดง'
            : 'Partially published; please check failed channels'
        );
        onPublishedSuccess({
          draftId: resolvedDraftId,
          allSelectedSucceeded: false,
          fbPostId: localFbId,
          fbPermalink: localFbUrl,
          igMediaId: localIgId,
          igPermalink: localIgUrl,
          webNewsId: localWebNewsId,
          webSlug: localWebSlug,
        });
      } else if (hadSuccess) {
        // Best-effort cleanup of temporary post-media staging files once social publish finishes.
        // Skip cleanup in video mode if website channel also references the staged video path.
        if (mediaMode === 'photo' || !channels.website) {
          fetch('/api/post-assistant/media/cleanup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ draftId: resolvedDraftId }),
          }).catch(() => {});
        }
        onPublishedSuccess({
          draftId: resolvedDraftId,
          allSelectedSucceeded: true,
          fbPostId: localFbId,
          fbPermalink: localFbUrl,
          igMediaId: localIgId,
          igPermalink: localIgUrl,
          webNewsId: localWebNewsId,
          webSlug: localWebSlug,
        });
      }
    } catch (err: unknown) {
      toast.error(toErrMessage(err, 'Publish failed'));
    } finally {
      isPublishingRef.current = false;
      setIsPublishing(false);
      setProgressText('');
    }
  };

  const hasChannelErrors = Object.keys(channelError).length > 0;
  const allSelectedFinishedSuccessfully =
    !isPublishing &&
    !hasChannelErrors &&
    Boolean(channels.facebook || (profile.supportsInstagram && channels.instagram) || channels.website) &&
    (!channels.facebook || fbState === 'done') &&
    (!profile.supportsInstagram || !channels.instagram || igState === 'done') &&
    (!channels.website || webState === 'done');

  const preflightChecks = [
    {
      ok: hasRequiredMedia || !needsSocialMedia,
      label:
        mediaMode === 'photo'
          ? isThai
            ? `รูปภาพพร้อม (${activePhotos.length} ภาพ)`
            : `Photos ready (${activePhotos.length})`
          : isThai
            ? videoFile
              ? 'วิดีโอพร้อม'
              : 'ยังไม่ได้เลือกวิดีโอ'
            : videoFile
              ? 'Video ready'
              : 'Video missing',
    },
    {
      ok: !channels.facebook || Boolean(fbCaption.trim()),
      label: isThai ? 'แคปชัน Facebook' : 'FB Caption',
    },
    ...(profile.supportsInstagram && channels.instagram
      ? [
          {
            ok: Boolean(igCaption.trim()),
            label: isThai ? 'แคปชัน Instagram' : 'IG Caption',
          },
        ]
      : []),
    ...(channels.website
      ? [
          {
            ok: Boolean((captions.website.title.th || brief.activityName).trim()),
            label: isThai ? 'หัวข้อข่าวเว็บไซต์' : 'Website Title',
          },
        ]
      : []),
    {
      ok: pdpaAttested,
      label: 'PDPA',
    },
  ];

  const subPreviewUrls = activePhotos.slice(1, 5).map((p) => p.previewUrl);
  const activeLayout = coverDesign?.collageLayout || 'classic_square';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-5"
      onClick={() => !isPublishing && onClose()}
    >
      <div
        className="bg-white rounded-2xl max-w-5xl w-full max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/80">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#173D66] text-[#E6E6D7] flex items-center justify-center shrink-0">
              <FileCheck2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm sm:text-base leading-tight">
                {isThai ? 'ตรวจสอบฉบับร่างก่อนเผยแพร่ (Final Check)' : 'Final Check & Publish'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {profile.labelEn} · {mediaMode === 'photo' ? `${activePhotos.length} photos` : 'Video'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isPublishing}
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-200/70 text-slate-500 disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 2-Column Body: Left = Admin Final Check Preview, Right = Channels + Checklist + Actions */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
          {/* LEFT: Multi-Platform Final Preview */}
          <div className="lg:col-span-7 p-4 sm:p-5 bg-slate-50/50 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <Eye className="w-3.5 h-3.5 text-[#173D66]" />
                <span>{isThai ? 'พรีวิวเนื้อหาจริงก่อนโพสต์' : 'Live Final Preview'}</span>
              </div>
              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setFinalCheckTab('facebook')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-all ${
                    finalCheckTab === 'facebook'
                      ? 'bg-[#173D66] text-[#E6E6D7]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FacebookBadgeIcon className="w-3.5 h-3.5" />
                  <span>FB</span>
                </button>
                {profile.supportsInstagram && (
                  <button
                    type="button"
                    onClick={() => setFinalCheckTab('instagram')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-all ${
                      finalCheckTab === 'instagram'
                        ? 'bg-[#6E0D22] text-[#E6E6D7]'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <InstagramBadgeIcon className="w-3.5 h-3.5" />
                    <span>IG</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setFinalCheckTab('website')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-all ${
                    finalCheckTab === 'website'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>{isThai ? 'เว็บ' : 'Web'}</span>
                </button>
              </div>
            </div>

            {/* Tab 1: Facebook Final Check */}
            {finalCheckTab === 'facebook' && (
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <img
                      src={profile.avatarPath}
                      alt={profile.fbPageName}
                      className="w-8 h-8 rounded-full object-cover border border-slate-200"
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-900 leading-tight">{profile.fbPageName}</div>
                      <div className="text-[10px] text-slate-400">
                        {mediaMode === 'photo'
                          ? `${activePhotos.length} ${isThai ? 'ภาพ' : 'photos'} · ${activeLayout}`
                          : 'Video'}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400">{fbCaption.length} chars</span>
                </div>

                {/* Full Assembled Facebook Caption */}
                <div className="px-3.5 py-2.5 max-h-44 overflow-y-auto text-xs text-slate-800 whitespace-pre-wrap leading-relaxed border-b border-slate-100">
                  {fbCaption || (
                    <span className="text-slate-400 italic">
                      {isThai ? 'ยังไม่มีแคปชัน Facebook' : 'No Facebook caption yet'}
                    </span>
                  )}
                </div>

                {/* Facebook Media Preview */}
                {mediaMode === 'photo' && fbPreviewUrl ? (
                  <div className="bg-slate-100 p-[2px]">
                    {activeLayout === 'split_panorama_top' ? (
                      <div className="space-y-[2px]">
                        <div className="relative aspect-[2/1] overflow-hidden bg-slate-900">
                          <img src={fbPreviewUrl} alt="FB Cover" className="w-full h-full object-cover" />
                          <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[2px] bg-white/95" />
                        </div>
                        {subPreviewUrls.length > 0 && (
                          <div className="grid grid-cols-3 gap-[2px]">
                            {[0, 1, 2].map((i) => (
                              <div key={i} className="aspect-square bg-slate-200 overflow-hidden">
                                {subPreviewUrls[i] && (
                                  <img src={subPreviewUrls[i]} alt="" className="w-full h-full object-cover" />
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="max-h-72 overflow-hidden flex items-center justify-center bg-slate-900/5">
                        <img src={fbPreviewUrl} alt="FB Cover" className="max-h-72 w-auto object-contain" />
                      </div>
                    )}
                  </div>
                ) : mediaMode === 'video' && videoFile ? (
                  <div className="px-3.5 py-3 text-xs text-slate-600 bg-slate-50">
                    🎬 {videoFile.name} ({(videoFile.size / (1024 * 1024)).toFixed(1)} MB)
                  </div>
                ) : null}
              </div>
            )}

            {/* Tab 2: Instagram Final Check */}
            {finalCheckTab === 'instagram' && profile.supportsInstagram && (
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <img
                      src={profile.avatarPath}
                      alt={profile.igHandle || 'IG'}
                      className="w-7 h-7 rounded-full object-cover border border-slate-200"
                    />
                    <span className="text-xs font-bold text-slate-900">@{profile.igHandle}</span>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400">
                    {mediaMode === 'photo' ? `${Math.min(activePhotos.length, 10)} slides · 4:5` : 'Reels'}
                  </span>
                </div>

                {mediaMode === 'photo' && igPreviewUrl && (
                  <div className="bg-slate-100 flex justify-center py-2">
                    <img
                      src={igPreviewUrl}
                      alt="IG Cover"
                      className="max-h-64 w-auto rounded-lg object-contain shadow-xs"
                    />
                  </div>
                )}

                <div className="px-3.5 py-2.5 max-h-48 overflow-y-auto text-xs text-slate-800 whitespace-pre-wrap leading-relaxed border-t border-slate-100">
                  {igCaption || (
                    <span className="text-slate-400 italic">
                      {isThai ? 'ยังไม่มีแคปชัน Instagram' : 'No Instagram caption yet'}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Tab 3: Website Final Check */}
            {finalCheckTab === 'website' && (
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 border-b border-slate-100 pb-2">
                  <span className="font-mono truncate">
                    somkidvittaya.ac.th/news/{captions.website.slug_en || 'auto-slug'}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold uppercase text-[10px]">
                    {captions.website.category}
                  </span>
                </div>
                <div className="space-y-1">
                  <div className="text-sm font-bold text-slate-900">
                    {captions.website.title.th || brief.activityName || '—'}
                  </div>
                  {captions.website.title.en && (
                    <div className="text-xs font-medium text-slate-600">{captions.website.title.en}</div>
                  )}
                </div>
                <div className="max-h-40 overflow-y-auto text-xs text-slate-700 whitespace-pre-wrap leading-relaxed bg-slate-50 rounded-lg p-2.5">
                  {captions.website.body.th || captions.website.excerpt.th || (
                    <span className="text-slate-400 italic">
                      {isThai ? 'ยังไม่มีเนื้อหาข่าวเว็บไซต์' : 'No website body yet'}
                    </span>
                  )}
                </div>
                {mediaMode === 'photo' && activePhotos.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10px] font-semibold text-slate-500">
                      {isThai
                        ? `อัลบั้มภาพสะอาด WebP (${activePhotos.length} ภาพ)`
                        : `Clean WebP Album (${activePhotos.length} photos)`}
                    </div>
                    <div className="grid grid-cols-6 gap-1">
                      {activePhotos.slice(0, 6).map((p) => (
                        <img
                          key={p.id}
                          src={p.previewUrl}
                          alt=""
                          className="aspect-square w-full rounded object-cover border border-slate-200"
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* RIGHT: Pre-Flight Checklist + Channels + PDPA */}
          <div className="lg:col-span-5 p-4 sm:p-5 space-y-4">
            {/* Compact Pre-Flight Status Strip */}
            <div className="flex flex-wrap gap-1.5">
              {preflightChecks.map((item) => (
                <span
                  key={item.label}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border ${
                    item.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-amber-50 border-amber-200 text-amber-800'
                  }`}
                >
                  {item.ok ? (
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  ) : (
                    <AlertCircle className="w-3 h-3 text-amber-600" />
                  )}
                  <span>{item.label}</span>
                </span>
              ))}
            </div>

            {/* Quick Export Actions (ZIP + iOS Share Sheet) */}
            {mediaMode === 'photo' && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={isExportingZip || activePhotos.length === 0}
                  onClick={handleDownloadZip}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl font-semibold text-xs bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-45 transition-colors"
                >
                  {isExportingZip ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  <span>{isThai ? 'ดาวน์โหลด .zip' : 'Export .zip'}</span>
                </button>
                <button
                  type="button"
                  disabled={isSharingCover || activePhotos.length === 0}
                  onClick={handleShareCover}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl font-semibold text-xs bg-slate-100 hover:bg-slate-200 text-slate-800 disabled:opacity-45 transition-colors"
                >
                  {isSharingCover ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Share2 className="w-3.5 h-3.5" />}
                  <span>{isThai ? 'แชร์ภาพปก' : 'Share Cover'}</span>
                </button>
              </div>
            )}

            {/* Target Channel Selection */}
            <div className="space-y-2">
              <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-500">
                {isThai ? 'ช่องทางเผยแพร่' : 'Publishing Channels'}
              </label>

            <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50">
              <div className="flex items-center gap-2.5">
                <FacebookBadgeIcon className="w-4 h-4 text-[#1877F2]" />
                <div>
                  <div className="text-sm font-semibold text-slate-800">Facebook ({profile.fbPageName})</div>
                  <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5">
                    {fbState === 'done' && (
                      <>
                        <span>{skippedExisting.fb ? 'เคยเผยแพร่แล้วในร่างนี้' : 'เผยแพร่แล้ว'}</span>
                        {resultLinks.fb && (
                          <a
                            href={resultLinks.fb}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-0.5 text-blue-600 hover:underline font-medium"
                          >
                            เปิดดูโพสต์จริง <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </>
                    )}
                    {fbState === 'error' && <span className="text-rose-600">{channelError.facebook}</span>}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {fbState === 'running' && <Loader2 className="w-4 h-4 animate-spin text-[#1B3A6B]" />}
                {fbState === 'done' && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                {fbState === 'error' && <AlertCircle className="w-4 h-4 text-rose-600" />}
                <input
                  type="checkbox"
                  checked={channels.facebook}
                  onChange={(e) => onChangeChannels({ ...channels, facebook: e.target.checked })}
                  className="h-4 w-4 accent-[#1B3A6B]"
                />
              </div>
            </label>

            {profile.supportsInstagram && (
              <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-50">
                <div className="flex items-center gap-2.5">
                  <InstagramBadgeIcon className="w-4 h-4 text-[#E4405F]" />
                  <div>
                    <div className="text-sm font-semibold text-slate-800">
                      Instagram (@{profile.igHandle})
                    </div>
                    <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5">
                      {igState === 'done' && (
                        <>
                          <span>{skippedExisting.ig ? 'เคยเผยแพร่แล้วในร่างนี้' : 'เผยแพร่แล้ว'}</span>
                          {resultLinks.ig && (
                            <a
                              href={resultLinks.ig}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-0.5 text-pink-600 hover:underline font-medium"
                            >
                              เปิดดูโพสต์จริง <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </>
                      )}
                      {igState === 'error' && <span className="text-rose-600">{channelError.instagram}</span>}
                      {igState === 'idle' && (mediaMode === 'photo' ? 'สูงสุด 10 รูป (4:5 JPEG)' : 'Reels MP4')}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {igState === 'running' && <Loader2 className="w-4 h-4 animate-spin text-[#7B1C3E]" />}
                  {igState === 'done' && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                  {igState === 'error' && <AlertCircle className="w-4 h-4 text-rose-600" />}
                  <input
                    type="checkbox"
                    checked={channels.instagram}
                    onChange={(e) => onChangeChannels({ ...channels, instagram: e.target.checked })}
                    className="h-4 w-4 accent-[#7B1C3E]"
                  />
                </div>
              </label>
            )}

            <div className="p-3 rounded-xl border border-slate-200 space-y-2.5">
              <label className="flex items-center justify-between cursor-pointer">
                <div className="flex items-center gap-2.5">
                  <Globe className="w-4 h-4 text-[#8b1d32]" />
                  <div>
                    <div className="text-sm font-semibold text-slate-800">
                      เว็บไซต์ somkidvittaya.ac.th (ภาพสะอาด WebP)
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {webState === 'done' && `ซิงก์สำเร็จ (${resultLinks.webSlug || 'saved'})`}
                      {webState === 'error' && <span className="text-rose-600">{channelError.website}</span>}
                      {webState === 'idle' && 'ซิงก์ข่าว 3 ภาษา + อัลบั้มภาพสะอาดแบบ Real-time (ไม่เปลืองโควต้า Netlify)'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {webState === 'running' && <Loader2 className="w-4 h-4 animate-spin text-[#8b1d32]" />}
                  {webState === 'done' && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                  {webState === 'error' && <AlertCircle className="w-4 h-4 text-rose-600" />}
                  <input
                    type="checkbox"
                    checked={channels.website}
                    onChange={(e) => onChangeChannels({ ...channels, website: e.target.checked })}
                    className="h-4 w-4 accent-[#8b1d32]"
                  />
                </div>
              </label>

              {channels.website && (
                <div className="pl-6 flex flex-wrap items-center gap-3 pt-1 text-xs">
                  <select
                    value={channels.websiteMode}
                    onChange={(e) =>
                      onChangeChannels({
                        ...channels,
                        websiteMode: e.target.value as TargetChannelsConfig['websiteMode'],
                      })
                    }
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-800"
                  >
                    <option value="publish">{isThai ? 'เผยแพร่บนเว็บทันที' : 'Publish Immediately'}</option>
                    <option value="draft">{isThai ? 'บันทึกเป็นฉบับร่างใน CMS' : 'Save as CMS Draft'}</option>
                    <option value="schedule">{isThai ? 'ตั้งเวลาเผยแพร่' : 'Schedule Publish'}</option>
                  </select>
                  {channels.websiteMode === 'schedule' && (
                    <input
                      type="datetime-local"
                      value={channels.scheduledAt || ''}
                      onChange={(e) => onChangeChannels({ ...channels, scheduledAt: e.target.value })}
                      className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-800"
                    />
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Gold Example Toggle */}
          {draftId && (
            <button
              type="button"
              onClick={() => onToggleGoldExample(!isGoldExample)}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-colors ${
                isGoldExample
                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Star className={`w-4 h-4 ${isGoldExample ? 'fill-amber-500 text-amber-500' : 'text-slate-400'}`} />
                <span>
                  {isThai
                    ? '⭐ บันทึกโพสต์นี้เป็นสไตล์ต้นแบบ (Gold Example) ให้ AI เรียนรู้'
                    : '⭐ Mark as Gold Example for AI Style Learning'}
                </span>
              </span>
              <span>{isGoldExample ? 'Active' : 'Off'}</span>
            </button>
          )}

          {/* Mandatory PDPA Attestation */}
          <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 cursor-pointer text-xs text-emerald-950">
            <input
              type="checkbox"
              checked={pdpaAttested}
              onChange={(e) => setPdpaAttested(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-emerald-700 rounded"
            />
            <div className="space-y-0.5">
              <div className="font-bold inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                <span>{isThai ? 'ยืนยันความถูกต้อง PDPA ก่อนเผยแพร่ (จำเป็น)' : 'PDPA Consent Attestation (Required)'}</span>
              </div>
              <p className="text-emerald-800">
                {isThai
                  ? 'ข้าพเจ้ายืนยันว่าได้ตรวจสอบภาพและข้อความแล้ว ไม่มีนักเรียนที่ผู้ปกครองปฏิเสธ PHOTO_PUBLIC_PR หรือข้อมูลส่วนบุคคลต้องห้ามปรากฏในโพสต์นี้'
                  : 'I attest that all media and copy comply with school PDPA student photo consent rules.'}
              </p>
            </div>
          </label>

          {missingMediaForSocial && (
            <div className="text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                {isThai
                  ? 'กรุณาเลือกรูปภาพหรือไฟล์วิดีโอก่อนเผยแพร่ขึ้น Facebook / Instagram'
                  : 'Please attach at least 1 photo or video file before publishing to Facebook / Instagram'}
              </span>
            </div>
          )}

          {progressText && (
            <div className="text-xs font-medium text-[#173D66] bg-blue-50 border border-blue-200 rounded-xl px-3 py-2 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span>{progressText}</span>
            </div>
          )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={isPublishing}
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 hover:bg-slate-200/70 disabled:opacity-40"
          >
            {isThai ? 'ปิดหน้าต่าง' : 'Close'}
          </button>

          {allSelectedFinishedSuccessfully && (
            <button
              type="button"
              onClick={onStartNewPost}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Plus className="w-4 h-4" />
              <span>{isThai ? 'เริ่มสร้างโพสต์ใหม่' : 'Start New Post'}</span>
            </button>
          )}

          {hasChannelErrors && (
            <button
              type="button"
              disabled={isPublishing || !pdpaAttested}
              onClick={() => runPublishFlow(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-amber-600 hover:bg-amber-700 text-white disabled:opacity-45"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{isThai ? 'ลองส่งเฉพาะช่องทางที่ค้าง' : 'Retry Failed Channels'}</span>
            </button>
          )}

          <button
            type="button"
            disabled={
              isPublishing ||
              !pdpaAttested ||
              missingMediaForSocial ||
              (!channels.facebook && !channels.instagram && !channels.website)
            }
            onClick={() => runPublishFlow(false)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs sm:text-sm font-semibold text-white bg-[#1B3A6B] hover:bg-[#142d54] disabled:opacity-45 shadow-xs transition-colors"
          >
            {isPublishing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{isThai ? 'ยืนยันเผยแพร่ตอนนี้' : 'Publish Now'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
