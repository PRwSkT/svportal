'use client';

import React, { useState } from 'react';
import {
  Image as ImageIcon,
  Info,
  ChevronDown,
  ChevronUp,
  Loader2,
  Upload,
  X,
  Type,
  Sparkles,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Crosshair,
} from 'lucide-react';
import { BRAND_PROFILES } from '@/lib/post-assistant/brand-glossary';
import {
  BrandId,
  CoverCiTheme,
  CoverDesignConfig,
  CoverGraphicStyle,
  CoverHeadline,
  FbCollageLayout,
  FocalPoint,
  PostQualityAssessment,
} from '@/lib/post-assistant/types';

export interface CollagePreviewPhoto {
  id: string;
  url: string;
  focalPoint: FocalPoint;
  rotationDeg: number;
}

interface CoverPreviewEditorProps {
  brand: BrandId;
  fbPreviewUrl: string | null;
  igPreviewUrl: string | null;
  subPhotoPreviewUrls?: string[];
  collagePhotos?: CollagePreviewPhoto[];
  onUpdatePhotoFocalPoint?: (photoId: string, fp: FocalPoint) => void;
  isRenderingCovers: boolean;
  headline: CoverHeadline;
  onChangeHeadline: (hl: CoverHeadline) => void;
  coverDesign: CoverDesignConfig;
  onChangeCoverDesign: (next: CoverDesignConfig) => void;
  customGraphicName?: string | null;
  onSelectCustomGraphic: (file: File | null) => void;
  coverReasonTh?: string;
  designReasonTh?: string;
  observedMoments?: string[];
  quality?: PostQualityAssessment;
  gradeWarnings?: string[];
  isThai: boolean;
}

const COLLAGE_LAYOUT_OPTIONS: Array<{
  id: FbCollageLayout;
  labelTh: string;
  labelEn: string;
}> = [
  { id: 'split_panorama_top', labelTh: 'พาโนรามา 2+3', labelEn: 'Split 2+3' },
  { id: 'editorial_2_3', labelTh: 'คอลลาจ 2+3', labelEn: '2+3 Grid' },
  { id: 'hero_wide_top', labelTh: 'แนวนอน 1+3', labelEn: 'Wide 1+3' },
  { id: 'tall_editorial_left', labelTh: 'แนวตั้ง 1+3', labelEn: 'Tall 1+3' },
  { id: 'classic_square', labelTh: 'มาตรฐาน 5 ภาพ', labelEn: '5×1:1' },
];

const COVER_STYLE_OPTIONS: Array<{
  id: Exclude<CoverGraphicStyle, 'classic_overlay'>;
  labelTh: string;
  labelEn: string;
}> = [
  { id: 'bottom_editorial', labelTh: 'ล่าง', labelEn: 'Bottom' },
  { id: 'left_gradient', labelTh: 'ซ้ายไล่สี', labelEn: 'Left Fade' },
  { id: 'left_panel', labelTh: 'แถบซ้าย', labelEn: 'Left Panel' },
];

const CI_THEME_OPTIONS: Array<{
  id: CoverCiTheme;
  labelTh: string;
  hex: string;
  rgb: string;
  isLight: boolean;
}> = [
  { id: 'navy', labelTh: 'กรมท่า #173D66', hex: '#173D66', rgb: '23, 61, 102', isLight: false },
  { id: 'maroon', labelTh: 'แดงเลือดหมู #6E0D22', hex: '#6E0D22', rgb: '110, 13, 34', isLight: false },
  { id: 'black', labelTh: 'ดำ #000000', hex: '#000000', rgb: '0, 0, 0', isLight: false },
  { id: 'cream', labelTh: 'ครีม #E6E6D7 (ฟอนต์น้ำเงิน)', hex: '#E6E6D7', rgb: '230, 230, 215', isLight: true },
  { id: 'white', labelTh: 'ขาว #FFFFFF (ฟอนต์น้ำเงิน)', hex: '#FFFFFF', rgb: '255, 255, 255', isLight: true },
];

function LayoutIcon({ id, active }: { id: FbCollageLayout; active: boolean }) {
  const accent = active ? '#173D66' : '#64748b';
  const sub = active ? '#94a3b8' : '#cbd5e1';
  if (id === 'split_panorama_top') {
    return (
      <svg viewBox="0 0 28 28" className="w-6 h-6 shrink-0" aria-hidden="true">
        <rect x="2" y="2" width="11.5" height="12" rx="1.5" fill={accent} />
        <rect x="14.5" y="2" width="11.5" height="12" rx="1.5" fill={accent} fillOpacity="0.65" />
        <rect x="2" y="16" width="7" height="10" rx="1.5" fill={sub} />
        <rect x="10.5" y="16" width="7" height="10" rx="1.5" fill={sub} />
        <rect x="19" y="16" width="7" height="10" rx="1.5" fill={sub} />
      </svg>
    );
  }
  if (id === 'editorial_2_3') {
    return (
      <svg viewBox="0 0 28 28" className="w-6 h-6 shrink-0" aria-hidden="true">
        <rect x="2" y="2" width="11" height="11" rx="1.5" fill={accent} />
        <rect x="2" y="15" width="11" height="11" rx="1.5" fill={sub} />
        <rect x="15" y="2" width="11" height="6.8" rx="1.5" fill={sub} />
        <rect x="15" y="10.6" width="11" height="6.8" rx="1.5" fill={sub} />
        <rect x="15" y="19.2" width="11" height="6.8" rx="1.5" fill={sub} />
      </svg>
    );
  }
  if (id === 'hero_wide_top') {
    return (
      <svg viewBox="0 0 28 28" className="w-6 h-6 shrink-0" aria-hidden="true">
        <rect x="2" y="2" width="24" height="13" rx="1.5" fill={accent} />
        <rect x="2" y="17" width="7" height="9" rx="1.5" fill={sub} />
        <rect x="10.5" y="17" width="7" height="9" rx="1.5" fill={sub} />
        <rect x="19" y="17" width="7" height="9" rx="1.5" fill={sub} />
      </svg>
    );
  }
  if (id === 'tall_editorial_left') {
    return (
      <svg viewBox="0 0 28 28" className="w-6 h-6 shrink-0" aria-hidden="true">
        <rect x="2" y="2" width="15" height="24" rx="1.5" fill={accent} />
        <rect x="19" y="2" width="7" height="6.8" rx="1.5" fill={sub} />
        <rect x="19" y="10.6" width="7" height="6.8" rx="1.5" fill={sub} />
        <rect x="19" y="19.2" width="7" height="6.8" rx="1.5" fill={sub} />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 28 28" className="w-6 h-6 shrink-0" aria-hidden="true">
      <rect x="2" y="2" width="11" height="12" rx="1.5" fill={accent} />
      <rect x="15" y="2" width="11" height="12" rx="1.5" fill={sub} />
      <rect x="2" y="16" width="7" height="10" rx="1.5" fill={sub} />
      <rect x="10.5" y="16" width="7" height="10" rx="1.5" fill={sub} />
      <rect x="19" y="16" width="7" height="10" rx="1.5" fill={sub} />
    </svg>
  );
}

function CoverStyleIcon({
  id,
  active,
}: {
  id: Exclude<CoverGraphicStyle, 'classic_overlay'>;
  active: boolean;
}) {
  const c = active ? '#E6E6D7' : '#475569';
  if (id === 'bottom_editorial') {
    return (
      <svg viewBox="0 0 20 20" className="w-4 h-4 shrink-0" aria-hidden="true">
        <rect x="2" y="2" width="16" height="16" rx="2.5" fill="none" stroke={c} strokeWidth="1.5" />
        <rect x="3" y="11" width="14" height="6" rx="1" fill={c} fillOpacity="0.85" />
      </svg>
    );
  }
  if (id === 'left_gradient') {
    return (
      <svg viewBox="0 0 20 20" className="w-4 h-4 shrink-0" aria-hidden="true">
        <rect x="2" y="2" width="16" height="16" rx="2.5" fill="none" stroke={c} strokeWidth="1.5" />
        <rect x="3" y="3" width="6" height="14" rx="1" fill={c} fillOpacity="0.85" />
        <rect x="9" y="3" width="3" height="14" fill={c} fillOpacity="0.35" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 20 20" className="w-4 h-4 shrink-0" aria-hidden="true">
      <rect x="2" y="2" width="16" height="16" rx="2.5" fill="none" stroke={c} strokeWidth="1.5" />
      <rect x="3" y="3" width="7" height="14" rx="1" fill={c} />
    </svg>
  );
}

function renderSubTile(
  photo: CollagePreviewPhoto | undefined,
  fallbackUrl: string | undefined,
  idxLabel: string,
  aspectClass: string,
  overlayUrl: string | null | undefined,
  isMainBrand: boolean,
  theme: { rgb: string; isLight: boolean },
  onOpenFocus?: (photo: CollagePreviewPhoto, label: string) => void
) {
  const url = photo?.url || fallbackUrl;
  const fx = photo ? Math.max(0, Math.min(1, photo.focalPoint.x)) : 0.5;
  const fy = photo
    ? Math.max(0.12, Math.min(0.92, photo.focalPoint.y + (isMainBrand ? 0.05 : 0)))
    : 0.5;
  const rot = photo?.rotationDeg || 0;
  const rad = (Math.abs(rot) * Math.PI) / 180;
  const isQuarter = Math.abs(rot) === 90 || Math.abs(rot) === 180;
  const rotZoom = rot === 0 || isQuarter ? 1 : Math.abs(Math.cos(rad)) + Math.abs(Math.sin(rad)) + 0.02;

  const logoSrc = theme.isLight
    ? '/post-assistant/elements/sv-logo-navy.png'
    : '/post-assistant/elements/sv-logo-cream.png';
  const footerSrc = theme.isLight
    ? '/post-assistant/elements/sv-contact-footer-navy.png'
    : '/post-assistant/elements/sv-contact-footer-cream.png';
  const topScrim = theme.isLight
    ? `linear-gradient(180deg, rgba(${theme.rgb}, 0.78) 0%, rgba(${theme.rgb}, 0) 100%)`
    : 'linear-gradient(180deg, rgba(0,0,0,0.44) 0%, rgba(0,0,0,0) 100%)';

  return (
    <div
      className={`${aspectClass} w-full h-full bg-slate-200 overflow-hidden relative group ${
        photo && onOpenFocus ? 'cursor-pointer' : ''
      }`}
      onClick={() => {
        if (photo && onOpenFocus) onOpenFocus(photo, idxLabel);
      }}
      title={photo && onOpenFocus ? `แตะเพื่อปรับจุดโฟกัส (${idxLabel})` : undefined}
    >
      {url ? (
        <>
          <img
            src={url}
            alt={idxLabel}
            className="w-full h-full object-cover"
            style={{
              objectPosition: `${Math.round(fx * 100)}% ${Math.round(fy * 100)}%`,
              transform: rot ? `rotate(${rot}deg) scale(${rotZoom.toFixed(3)})` : undefined,
            }}
          />
          {photo && onOpenFocus && (
            <span className="absolute top-1.5 right-1.5 z-10 inline-flex items-center justify-center w-6 h-6 rounded-full bg-black/55 text-white opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity pointer-events-none">
              <Crosshair className="w-3.5 h-3.5" />
            </span>
          )}
          {isMainBrand ? (
            <>
              <div className="absolute inset-x-0 top-0 h-[24%] pointer-events-none" style={{ background: topScrim }} />
              <div
                className="absolute inset-x-0 bottom-0 h-[30%] pointer-events-none"
                style={{
                  background: `linear-gradient(0deg, rgba(${theme.rgb}, 0.96) 0%, rgba(${theme.rgb}, 0.65) 45%, rgba(${theme.rgb}, 0) 100%)`,
                }}
              />
              <img
                src={logoSrc}
                alt=""
                aria-hidden="true"
                className="absolute top-[5%] left-[5%] w-[26%] h-auto pointer-events-none"
              />
              <img
                src={footerSrc}
                alt=""
                aria-hidden="true"
                className="absolute bottom-[4%] left-1/2 -translate-x-1/2 w-[58%] h-auto pointer-events-none"
              />
            </>
          ) : (
            overlayUrl && (
              <img
                src={overlayUrl}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-fill pointer-events-none"
              />
            )
          )}
        </>
      ) : (
        <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-400 font-medium">
          {idxLabel}
        </div>
      )}
    </div>
  );
}

export function CoverPreviewEditor({
  brand,
  fbPreviewUrl,
  igPreviewUrl,
  subPhotoPreviewUrls = [],
  collagePhotos = [],
  onUpdatePhotoFocalPoint,
  isRenderingCovers,
  headline,
  onChangeHeadline,
  coverDesign,
  onChangeCoverDesign,
  customGraphicName,
  onSelectCustomGraphic,
  coverReasonTh,
  designReasonTh,
  observedMoments,
  quality,
  gradeWarnings,
  isThai,
}: CoverPreviewEditorProps) {
  const profile = BRAND_PROFILES[brand];
  const [showInsights, setShowInsights] = useState(false);
  const [logoPlatformTab, setLogoPlatformTab] = useState<'facebook' | 'instagram'>('facebook');
  const [focusEditing, setFocusEditing] = useState<{ photo: CollagePreviewPhoto; label: string } | null>(null);

  const leadPhoto = collagePhotos[0];
  const subPhotos = collagePhotos.slice(1);
  const handleOpenFocus = onUpdatePhotoFocalPoint
    ? (photo: CollagePreviewPhoto, label: string) => setFocusEditing({ photo, label })
    : undefined;

  const isMain = brand === 'main';
  const activeCiTheme =
    CI_THEME_OPTIONS.find((t) => t.id === coverDesign.ciTheme) || CI_THEME_OPTIONS[0];
  const normalizedStyle: Exclude<CoverGraphicStyle, 'classic_overlay'> =
    coverDesign.coverStyle === 'classic_overlay' ? 'bottom_editorial' : coverDesign.coverStyle;

  const handleLayoutChange = (layout: FbCollageLayout) => {
    const nextStyle =
      layout === 'split_panorama_top' && normalizedStyle === 'bottom_editorial'
        ? 'left_gradient'
        : normalizedStyle;
    onChangeCoverDesign({
      ...coverDesign,
      collageLayout: layout,
      coverStyle: nextStyle,
    });
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-xs space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <ImageIcon className="w-4 h-4 text-slate-500" />
          <h2 className="font-semibold text-slate-900 text-sm sm:text-base">
            {isThai ? 'การจัดวางและพรีวิวภาพปก' : 'Layout & Cover Preview'}
          </h2>
        </div>
        {isRenderingCovers && (
          <Loader2 className="w-4 h-4 animate-spin text-[#173D66]" aria-label="Rendering" />
        )}
      </div>

      {/* AI Creative Director Recommendation Pill */}
      {designReasonTh && (
        <div className="rounded-lg bg-[#173D66]/5 border border-[#173D66]/15 px-3 py-2 text-xs text-slate-700 flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-[#173D66] shrink-0" />
          <span className="leading-snug">{designReasonTh}</span>
        </div>
      )}

      {/* Compact Icon-First Toolbar: Layout + Style + 5 CI Swatches */}
      <div className="space-y-3">
        {/* 5 Visual Collage Layout Buttons */}
        <div className="grid grid-cols-5 gap-1.5">
          {COLLAGE_LAYOUT_OPTIONS.map((opt) => {
            const active = coverDesign.collageLayout === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                title={isThai ? opt.labelTh : opt.labelEn}
                onClick={() => handleLayoutChange(opt.id)}
                className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border transition-all ${
                  active
                    ? 'border-[#173D66] bg-[#173D66]/5 ring-1 ring-[#173D66]/20 text-[#173D66]'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <LayoutIcon id={opt.id} active={active} />
                <span className="text-[10px] font-semibold leading-none truncate max-w-full">
                  {isThai ? opt.labelTh : opt.labelEn}
                </span>
              </button>
            );
          })}
        </div>

        {/* Cover Style Icons + 5 Official CI Color Swatches (Single Compact Row) */}
        {isMain && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
            <div className="inline-flex items-center gap-1 bg-slate-50 p-1 rounded-lg border border-slate-200">
              {COVER_STYLE_OPTIONS.map((s) => {
                const active = normalizedStyle === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    title={isThai ? s.labelTh : s.labelEn}
                    onClick={() => onChangeCoverDesign({ ...coverDesign, coverStyle: s.id })}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all ${
                      active
                        ? 'bg-[#173D66] text-[#E6E6D7] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <CoverStyleIcon id={s.id} active={active} />
                    <span>{isThai ? s.labelTh : s.labelEn}</span>
                  </button>
                );
              })}
            </div>

            <div className="inline-flex items-center gap-2" role="radiogroup" aria-label="CI Theme">
              {CI_THEME_OPTIONS.map((t) => {
                const active = coverDesign.ciTheme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    title={t.labelTh}
                    aria-label={t.labelTh}
                    onClick={() => onChangeCoverDesign({ ...coverDesign, ciTheme: t.id })}
                    className={`w-6 h-6 rounded-full border transition-all ${
                      active
                        ? 'ring-2 ring-offset-2 ring-[#173D66] scale-105'
                        : 'hover:scale-105'
                    } ${t.isLight ? 'border-slate-300' : 'border-black/20'}`}
                    style={{ backgroundColor: t.hex }}
                  />
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Live Facebook Feed Collage Preview + IG Cover Preview */}
      <div className={`grid gap-4 pt-2 border-t border-slate-100 ${profile.supportsInstagram ? 'grid-cols-1 sm:grid-cols-12' : 'grid-cols-1'}`}>
        <div className={`${profile.supportsInstagram ? 'sm:col-span-7' : ''} space-y-1.5`}>
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide block">
            Facebook
          </span>

          {!fbPreviewUrl ? (
            <div className="aspect-square rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center">
              <ImageIcon className="w-6 h-6 text-slate-300" />
            </div>
          ) : coverDesign.collageLayout === 'split_panorama_top' ? (
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-white p-[2px] space-y-[3px]">
              <div
                className={`relative aspect-[2/1] w-full overflow-hidden bg-slate-900 group ${leadPhoto && handleOpenFocus ? 'cursor-pointer' : ''}`}
                onClick={() => leadPhoto && handleOpenFocus?.(leadPhoto, isThai ? 'ภาพปก' : 'Cover')}
              >
                <img src={fbPreviewUrl} alt="Split Panorama Cover" className="w-full h-full object-cover" />
                <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[3px] bg-white/95 pointer-events-none" />
                {leadPhoto && handleOpenFocus && (
                  <span className="absolute top-1.5 right-1.5 z-10 inline-flex items-center justify-center w-6 h-6 rounded-full bg-black/55 text-white opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity pointer-events-none">
                    <Crosshair className="w-3.5 h-3.5" />
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-[3px]">
                {renderSubTile(subPhotos[0], subPhotoPreviewUrls[0], '#3', 'aspect-square', profile.overlays.sub1x1, isMain, activeCiTheme, handleOpenFocus)}
                {renderSubTile(subPhotos[1], subPhotoPreviewUrls[1], '#4', 'aspect-square', profile.overlays.sub1x1, isMain, activeCiTheme, handleOpenFocus)}
                {renderSubTile(subPhotos[2], subPhotoPreviewUrls[2], '#5', 'aspect-square', profile.overlays.sub1x1, isMain, activeCiTheme, handleOpenFocus)}
              </div>
            </div>
          ) : coverDesign.collageLayout === 'editorial_2_3' ? (
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-white p-[2px] aspect-square grid grid-cols-2 gap-[3px]">
              <div className="grid grid-rows-2 gap-[3px] min-h-0">
                <div
                  className={`relative w-full h-full overflow-hidden bg-slate-100 group ${leadPhoto && handleOpenFocus ? 'cursor-pointer' : ''}`}
                  onClick={() => leadPhoto && handleOpenFocus?.(leadPhoto, isThai ? 'ภาพปก' : 'Cover')}
                >
                  <img src={fbPreviewUrl} alt="FB Cover" className="w-full h-full object-cover" />
                  {leadPhoto && handleOpenFocus && (
                    <span className="absolute top-1.5 right-1.5 z-10 inline-flex items-center justify-center w-6 h-6 rounded-full bg-black/55 text-white opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity pointer-events-none">
                      <Crosshair className="w-3.5 h-3.5" />
                    </span>
                  )}
                </div>
                {renderSubTile(subPhotos[0], subPhotoPreviewUrls[0], '#2', 'min-h-0', profile.overlays.sub1x1, isMain, activeCiTheme, handleOpenFocus)}
              </div>
              <div className="grid grid-rows-3 gap-[3px] min-h-0">
                {renderSubTile(subPhotos[1], subPhotoPreviewUrls[1], '#3', 'min-h-0', profile.overlays.sub4x3, isMain, activeCiTheme, handleOpenFocus)}
                {renderSubTile(subPhotos[2], subPhotoPreviewUrls[2], '#4', 'min-h-0', profile.overlays.sub4x3, isMain, activeCiTheme, handleOpenFocus)}
                {renderSubTile(subPhotos[3], subPhotoPreviewUrls[3], '#5', 'min-h-0', profile.overlays.sub4x3, isMain, activeCiTheme, handleOpenFocus)}
              </div>
            </div>
          ) : coverDesign.collageLayout === 'hero_wide_top' ? (
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-white p-[2px] space-y-[3px]">
              <div
                className={`relative aspect-[3/2] w-full overflow-hidden bg-slate-100 group ${leadPhoto && handleOpenFocus ? 'cursor-pointer' : ''}`}
                onClick={() => leadPhoto && handleOpenFocus?.(leadPhoto, isThai ? 'ภาพปก' : 'Cover')}
              >
                <img src={fbPreviewUrl} alt="Hero Wide Cover" className="w-full h-full object-cover" />
                {leadPhoto && handleOpenFocus && (
                  <span className="absolute top-1.5 right-1.5 z-10 inline-flex items-center justify-center w-6 h-6 rounded-full bg-black/55 text-white opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity pointer-events-none">
                    <Crosshair className="w-3.5 h-3.5" />
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-[3px]">
                {renderSubTile(subPhotos[0], subPhotoPreviewUrls[0], '#2', 'aspect-square', profile.overlays.sub1x1, isMain, activeCiTheme, handleOpenFocus)}
                {renderSubTile(subPhotos[1], subPhotoPreviewUrls[1], '#3', 'aspect-square', profile.overlays.sub1x1, isMain, activeCiTheme, handleOpenFocus)}
                {renderSubTile(subPhotos[2], subPhotoPreviewUrls[2], '#4', 'aspect-square', profile.overlays.sub1x1, isMain, activeCiTheme, handleOpenFocus)}
              </div>
            </div>
          ) : coverDesign.collageLayout === 'tall_editorial_left' ? (
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-white p-[2px] aspect-square grid grid-cols-3 gap-[3px]">
              <div
                className={`relative col-span-2 w-full h-full overflow-hidden bg-slate-100 min-h-0 group ${leadPhoto && handleOpenFocus ? 'cursor-pointer' : ''}`}
                onClick={() => leadPhoto && handleOpenFocus?.(leadPhoto, isThai ? 'ภาพปก' : 'Cover')}
              >
                <img src={fbPreviewUrl} alt="Tall Cover" className="w-full h-full object-cover" />
                {leadPhoto && handleOpenFocus && (
                  <span className="absolute top-1.5 right-1.5 z-10 inline-flex items-center justify-center w-6 h-6 rounded-full bg-black/55 text-white opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity pointer-events-none">
                    <Crosshair className="w-3.5 h-3.5" />
                  </span>
                )}
              </div>
              <div className="col-span-1 grid grid-rows-3 gap-[3px] min-h-0">
                {renderSubTile(subPhotos[0], subPhotoPreviewUrls[0], '#2', 'min-h-0', profile.overlays.sub1x1, isMain, activeCiTheme, handleOpenFocus)}
                {renderSubTile(subPhotos[1], subPhotoPreviewUrls[1], '#3', 'min-h-0', profile.overlays.sub1x1, isMain, activeCiTheme, handleOpenFocus)}
                {renderSubTile(subPhotos[2], subPhotoPreviewUrls[2], '#4', 'min-h-0', profile.overlays.sub1x1, isMain, activeCiTheme, handleOpenFocus)}
              </div>
            </div>
          ) : (
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-white p-[2px] space-y-[3px]">
              <div className="grid grid-cols-2 gap-[3px]">
                <div
                  className={`relative aspect-square w-full overflow-hidden bg-slate-100 group ${leadPhoto && handleOpenFocus ? 'cursor-pointer' : ''}`}
                  onClick={() => leadPhoto && handleOpenFocus?.(leadPhoto, isThai ? 'ภาพปก' : 'Cover')}
                >
                  <img src={fbPreviewUrl} alt="FB Cover" className="w-full h-full object-cover" />
                  {leadPhoto && handleOpenFocus && (
                    <span className="absolute top-1.5 right-1.5 z-10 inline-flex items-center justify-center w-6 h-6 rounded-full bg-black/55 text-white opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity pointer-events-none">
                      <Crosshair className="w-3.5 h-3.5" />
                    </span>
                  )}
                </div>
                {renderSubTile(subPhotos[0], subPhotoPreviewUrls[0], '#2', 'aspect-square', profile.overlays.sub1x1, isMain, activeCiTheme, handleOpenFocus)}
              </div>
              <div className="grid grid-cols-3 gap-[3px]">
                {renderSubTile(subPhotos[1], subPhotoPreviewUrls[1], '#3', 'aspect-square', profile.overlays.sub1x1, isMain, activeCiTheme, handleOpenFocus)}
                {renderSubTile(subPhotos[2], subPhotoPreviewUrls[2], '#4', 'aspect-square', profile.overlays.sub1x1, isMain, activeCiTheme, handleOpenFocus)}
                {renderSubTile(subPhotos[3], subPhotoPreviewUrls[3], '#5', 'aspect-square', profile.overlays.sub1x1, isMain, activeCiTheme, handleOpenFocus)}
              </div>
            </div>
          )}
        </div>

        {profile.supportsInstagram && (
          <div className="sm:col-span-5 space-y-1.5">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide block">
              Instagram (4:5)
            </span>
            <div className="aspect-[4/5] max-h-[340px] mx-auto rounded-xl overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center">
              {igPreviewUrl ? (
                <img src={igPreviewUrl} alt="IG Cover Preview" className="w-full h-full object-contain" />
              ) : (
                <ImageIcon className="w-6 h-6 text-slate-300" />
              )}
            </div>
          </div>
        )}
      </div>

      {/* Cover Foreground: Text vs Event Logo PNG */}
      {profile.supportsCoverHeadline && (
        <div className="space-y-3 pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => onChangeCoverDesign({ ...coverDesign, contentMode: 'text' })}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all ${
                  coverDesign.contentMode === 'text'
                    ? 'bg-[#173D66] text-[#E6E6D7]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Type className="w-3.5 h-3.5" />
                <span>{isThai ? 'ข้อความพาดหัว' : 'Headline'}</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeCoverDesign({ ...coverDesign, contentMode: 'graphic' })}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all ${
                  coverDesign.contentMode === 'graphic'
                    ? 'bg-[#173D66] text-[#E6E6D7]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{isThai ? 'โลโก้กิจกรรม' : 'Event Logo'}</span>
              </button>
            </div>
          </div>

          {coverDesign.contentMode === 'text' ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={headline.headline}
                onChange={(e) => onChangeHeadline({ ...headline, headline: e.target.value })}
                placeholder="HEADLINE"
                aria-label="Headline"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-900"
              />
              <input
                type="text"
                value={headline.subhead}
                onChange={(e) => onChangeHeadline({ ...headline, subhead: e.target.value })}
                placeholder="Subhead"
                aria-label="Subhead"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900"
              />
              <input
                type="text"
                value={headline.detail}
                onChange={(e) => onChangeHeadline({ ...headline, detail: e.target.value })}
                placeholder="26 Nov 2026 · Prep School"
                aria-label="Detail"
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900"
              />
            </div>
          ) : (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#173D66] text-[#E6E6D7] text-xs font-semibold cursor-pointer hover:opacity-90">
                    <Upload className="w-3.5 h-3.5" />
                    <span>PNG</span>
                    <input
                      type="file"
                      accept="image/png,image/webp,image/svg+xml"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        if (f) onSelectCustomGraphic(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {customGraphicName && (
                    <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white border border-slate-200 text-xs text-slate-700">
                      <span className="max-w-[140px] truncate">{customGraphicName}</span>
                      <button
                        type="button"
                        onClick={() => onSelectCustomGraphic(null)}
                        className="text-slate-400 hover:text-rose-600"
                        aria-label="Remove logo"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  )}
                </div>

                {profile.supportsInstagram && (
                  <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                    <button
                      type="button"
                      onClick={() => setLogoPlatformTab('facebook')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                        logoPlatformTab === 'facebook'
                          ? 'bg-[#173D66] text-[#E6E6D7]'
                          : 'text-slate-600'
                      }`}
                    >
                      FB
                    </button>
                    <button
                      type="button"
                      onClick={() => setLogoPlatformTab('instagram')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                        logoPlatformTab === 'instagram'
                          ? 'bg-[#6E0D22] text-[#E6E6D7]'
                          : 'text-slate-600'
                      }`}
                    >
                      IG
                    </button>
                  </div>
                )}
              </div>

              {(() => {
                const isIgTab = profile.supportsInstagram && logoPlatformTab === 'instagram';
                const currentScale = isIgTab
                  ? (coverDesign.igGraphicScale ?? 100)
                  : (coverDesign.graphicScale ?? 100);
                const currentX = isIgTab
                  ? (coverDesign.igGraphicX ?? 50)
                  : (coverDesign.graphicX ?? 6);
                const currentY = isIgTab
                  ? (coverDesign.igGraphicY ?? 92)
                  : (coverDesign.graphicY ?? 88);

                const updatePos = (patch: { scale?: number; x?: number; y?: number }) => {
                  if (isIgTab) {
                    onChangeCoverDesign({
                      ...coverDesign,
                      ...(patch.scale !== undefined ? { igGraphicScale: patch.scale } : {}),
                      ...(patch.x !== undefined ? { igGraphicX: patch.x } : {}),
                      ...(patch.y !== undefined ? { igGraphicY: patch.y } : {}),
                    });
                  } else {
                    onChangeCoverDesign({
                      ...coverDesign,
                      ...(patch.scale !== undefined ? { graphicScale: patch.scale } : {}),
                      ...(patch.x !== undefined ? { graphicX: patch.x } : {}),
                      ...(patch.y !== undefined ? { graphicY: patch.y } : {}),
                    });
                  }
                };

                return (
                  <div className="space-y-2 pt-1.5 border-t border-slate-200/70">
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          title={isThai ? 'ซ้ายล่าง' : 'Bottom Left'}
                          onClick={() => updatePos({ x: 4, y: 92 })}
                          className="p-1.5 rounded bg-white border border-slate-200 hover:border-[#173D66] text-slate-700"
                        >
                          <AlignLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title={isThai ? 'กึ่งกลางล่าง' : 'Bottom Centre'}
                          onClick={() => updatePos({ x: 50, y: 92 })}
                          className="p-1.5 rounded bg-white border border-slate-200 hover:border-[#173D66] text-slate-700"
                        >
                          <AlignCenter className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title={isThai ? 'ขวาล่าง' : 'Bottom Right'}
                          onClick={() => updatePos({ x: 96, y: 92 })}
                          className="p-1.5 rounded bg-white border border-slate-200 hover:border-[#173D66] text-slate-700"
                        >
                          <AlignRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2 flex-1 max-w-[200px]">
                        <span className="text-[10px] font-mono text-slate-500">{currentScale}%</span>
                        <input
                          type="range"
                          min={60}
                          max={150}
                          value={currentScale}
                          onChange={(e) => updatePos({ scale: Number(e.target.value) })}
                          aria-label="Scale"
                          className="w-full accent-[#173D66]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono text-slate-500 w-5">X</span>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={currentX}
                          onChange={(e) => updatePos({ x: Number(e.target.value) })}
                          aria-label="X"
                          className="w-full accent-[#173D66]"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono text-slate-500 w-5">Y</span>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={currentY}
                          onChange={(e) => updatePos({ y: Number(e.target.value) })}
                          aria-label="Y"
                          className="w-full accent-[#173D66]"
                        />
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      )}

      {/* Editorial Notes & Quality Check (Collapsible) */}
      {(coverReasonTh || (observedMoments && observedMoments.length > 0) || quality) && (
        <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-2">
          <button
            type="button"
            onClick={() => setShowInsights((v) => !v)}
            className="w-full flex items-center justify-between text-xs font-semibold text-slate-800"
          >
            <span className="inline-flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-slate-500" />
              <span>
                {isThai ? 'รายละเอียดคุณภาพ AI' : 'AI Quality Notes'}
                {quality ? ` (${quality.overall}/100)` : ''}
              </span>
            </span>
            {showInsights ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showInsights && (
            <div className="space-y-2 pt-1 text-xs text-slate-700">
              {coverReasonTh && <p>{coverReasonTh}</p>}
              {observedMoments && observedMoments.length > 0 && (
                <ul className="list-disc pl-4 space-y-0.5 text-slate-600">
                  {observedMoments.map((m, idx) => (
                    <li key={idx}>{m}</li>
                  ))}
                </ul>
              )}
              {quality && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200">
                    Brand: <strong>{quality.brand}</strong>
                  </span>
                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200">
                    Story: <strong>{quality.story}</strong>
                  </span>
                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200">
                    Emotion: <strong>{quality.emotion}</strong>
                  </span>
                </div>
              )}
              {gradeWarnings && gradeWarnings.length > 0 && (
                <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                  {gradeWarnings.join(' · ')}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Quick Tap-to-Focus Modal for any collage tile */}
      {focusEditing && onUpdatePhotoFocalPoint && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setFocusEditing(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Crosshair className="w-4 h-4 text-[#173D66]" />
                <span>
                  {isThai ? `แตะจุดโฟกัส (${focusEditing.label})` : `Tap Focal Point (${focusEditing.label})`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setFocusEditing(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-slate-900 flex items-center justify-center">
              <div
                className="relative inline-block max-h-[65vh] cursor-crosshair select-none"
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const x = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / rect.width));
                  const y = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / rect.height));
                  const nextFp: FocalPoint = { x, y };
                  onUpdatePhotoFocalPoint(focusEditing.photo.id, nextFp);
                  setFocusEditing({
                    ...focusEditing,
                    photo: { ...focusEditing.photo, focalPoint: nextFp },
                  });
                }}
              >
                <img
                  src={focusEditing.photo.url}
                  alt={focusEditing.label}
                  className="max-h-[65vh] w-auto rounded-lg block"
                />
                <div
                  className="absolute w-7 h-7 -ml-3.5 -mt-3.5 rounded-full border-2 border-white bg-[#173D66]/65 shadow-lg pointer-events-none flex items-center justify-center"
                  style={{
                    left: `${focusEditing.photo.focalPoint.x * 100}%`,
                    top: `${focusEditing.photo.focalPoint.y * 100}%`,
                  }}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-white" />
                </div>
              </div>
            </div>
            <div className="px-4 py-3 flex items-center justify-between bg-slate-50 border-t border-slate-100 text-xs">
              <span className="text-slate-600">
                {Math.round(focusEditing.photo.focalPoint.x * 100)}%,{' '}
                {Math.round(focusEditing.photo.focalPoint.y * 100)}%
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const center = { x: 0.5, y: 0.5 };
                    onUpdatePhotoFocalPoint(focusEditing.photo.id, center);
                    setFocusEditing({
                      ...focusEditing,
                      photo: { ...focusEditing.photo, focalPoint: center },
                    });
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-medium hover:bg-slate-100"
                >
                  {isThai ? 'กึ่งกลาง' : 'Centre'}
                </button>
                <button
                  type="button"
                  onClick={() => setFocusEditing(null)}
                  className="px-3.5 py-1.5 rounded-lg bg-[#173D66] text-white font-semibold hover:bg-[#102d4d]"
                >
                  {isThai ? 'เสร็จสิ้น' : 'Done'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
