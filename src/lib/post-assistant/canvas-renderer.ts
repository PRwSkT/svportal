'use client';

import { BRAND_PROFILES, HeadlineLineSpec } from './brand-glossary';
import {
  BrandId,
  CoverCiTheme,
  CoverDesignConfig,
  CoverHeadline,
  FocalPoint,
} from './types';

export const DEFAULT_COVER_DESIGN: CoverDesignConfig = {
  collageLayout: 'classic_square',
  coverStyle: 'bottom_editorial',
  ciTheme: 'navy',
  contentMode: 'text',
  graphicScale: 100,
  graphicX: 6,
  graphicY: 88,
  igGraphicScale: 100,
  igGraphicX: 50,
  igGraphicY: 92,
};

const CI_CREAM = '#E6E6D7';
const CI_NAVY = '#173D66';
const CI_THEME_RGB: Record<
  CoverCiTheme,
  { hex: string; rgb: [number, number, number]; isLight: boolean }
> = {
  navy: { hex: '#173D66', rgb: [23, 61, 102], isLight: false },
  maroon: { hex: '#6E0D22', rgb: [110, 13, 34], isLight: false },
  black: { hex: '#000000', rgb: [0, 0, 0], isLight: false },
  cream: { hex: '#E6E6D7', rgb: [230, 230, 215], isLight: true },
  white: { hex: '#FFFFFF', rgb: [255, 255, 255], isLight: true },
};

const SV_LOGO_CREAM_URL = '/post-assistant/elements/sv-logo-cream.png';
const SV_CREST_CREAM_URL = '/post-assistant/elements/sv-crest-cream.png';
const SV_FOOTER_CREAM_URL = '/post-assistant/elements/sv-contact-footer-cream.png';
const SV_LOGO_NAVY_URL = '/post-assistant/elements/sv-logo-navy.png';
const SV_CREST_NAVY_URL = '/post-assistant/elements/sv-crest-navy.png';
const SV_FOOTER_NAVY_URL = '/post-assistant/elements/sv-contact-footer-navy.png';

const overlayImageCache = new Map<string, Promise<HTMLImageElement | null>>();
let fontReadyPromise: Promise<void> | null = null;

function ensureFontsReady(): Promise<void> {
  if (!fontReadyPromise && typeof document !== 'undefined' && document.fonts?.ready) {
    fontReadyPromise = document.fonts.ready.then(() => undefined).catch(() => undefined);
  }
  return fontReadyPromise || Promise.resolve();
}

function loadOverlayImage(url: string | null): Promise<HTMLImageElement | null> {
  if (!url || typeof window === 'undefined') return Promise.resolve(null);
  const existing = overlayImageCache.get(url);
  if (existing) return existing;

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
  overlayImageCache.set(url, promise);
  return promise;
}

function yieldFrame(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function fitAndDrawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  basePx: number,
  weight: HeadlineLineSpec['weight'],
  maxWidth: number
) {
  if (!text) return;
  const family = "'Sukhumvit Set', 'DM Sans', sans-serif";
  let size = basePx;
  ctx.font = `${weight} ${size}px ${family}`;
  while (ctx.measureText(text).width > maxWidth && size > 24) {
    size -= 1;
    ctx.font = `${weight} ${size}px ${family}`;
  }
  ctx.fillText(text, x, y);
}

async function decodeImageSource(
  file: Blob,
  rotationDeg = 0
): Promise<{
  width: number;
  height: number;
  drawTo: (ctx: CanvasRenderingContext2D, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number) => void;
  cleanup: () => void;
}> {
  let base: {
    width: number;
    height: number;
    drawTo: (ctx: CanvasRenderingContext2D, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number) => void;
    cleanup: () => void;
  };

  if (typeof createImageBitmap === 'function') {
    const bmp = await createImageBitmap(file);
    base = {
      width: bmp.width,
      height: bmp.height,
      drawTo: (ctx, sx, sy, sw, sh, dx, dy, dw, dh) => ctx.drawImage(bmp, sx, sy, sw, sh, dx, dy, dw, dh),
      cleanup: () => {
        try {
          bmp.close();
        } catch {
          // ignore
        }
      },
    };
  } else {
    const objUrl = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => {
        URL.revokeObjectURL(objUrl);
        reject(new Error('Failed to decode image'));
      };
      el.src = objUrl;
    });
    base = {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      drawTo: (ctx, sx, sy, sw, sh, dx, dy, dw, dh) => ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh),
      cleanup: () => URL.revokeObjectURL(objUrl),
    };
  }

  const normalizedRot = Number.isFinite(rotationDeg) ? rotationDeg : 0;
  if (Math.abs(normalizedRot) < 0.25) {
    return base;
  }

  // Rotate / straighten onto an intermediate canvas (auto-zoom small angles to avoid empty corners)
  const isRightAngle = Math.abs(Math.abs(normalizedRot) - 90) < 0.5;
  const outW = isRightAngle ? base.height : base.width;
  const outH = isRightAngle ? base.width : base.height;
  const rotCanvas = document.createElement('canvas');
  rotCanvas.width = outW;
  rotCanvas.height = outH;
  const rCtx = rotCanvas.getContext('2d');
  if (!rCtx) {
    return base;
  }

  const rad = (normalizedRot * Math.PI) / 180;
  let zoom = 1;
  if (!isRightAngle && Math.abs(Math.abs(normalizedRot) - 180) > 0.5) {
    const absCos = Math.abs(Math.cos(rad));
    const absSin = Math.abs(Math.sin(rad));
    const scaleX = absCos + absSin * (base.height / Math.max(1, base.width));
    const scaleY = absCos + absSin * (base.width / Math.max(1, base.height));
    zoom = Math.max(scaleX, scaleY);
  }

  rCtx.translate(outW / 2, outH / 2);
  rCtx.rotate(rad);
  rCtx.scale(zoom, zoom);
  base.drawTo(rCtx, 0, 0, base.width, base.height, -base.width / 2, -base.height / 2, base.width, base.height);
  base.cleanup();

  return {
    width: outW,
    height: outH,
    drawTo: (ctx, sx, sy, sw, sh, dx, dy, dw, dh) => ctx.drawImage(rotCanvas, sx, sy, sw, sh, dx, dy, dw, dh),
    cleanup: () => resetCanvas(rotCanvas),
  };
}

function computeCoverSourceCrop(
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  focalPoint?: FocalPoint
): { sx: number; sy: number; sw: number; sh: number } {
  const fx = Math.max(0, Math.min(1, focalPoint?.x ?? 0.5));
  const fy = Math.max(0, Math.min(1, focalPoint?.y ?? 0.5));

  const srcAspect = srcW / srcH;
  const dstAspect = dstW / dstH;

  let sw = srcW;
  let sh = srcH;

  if (srcAspect > dstAspect) {
    // Source is wider than target; crop horizontally around fx
    sw = srcH * dstAspect;
    sh = srcH;
  } else {
    // Source is taller than target; crop vertically around fy
    sw = srcW;
    sh = srcW / dstAspect;
  }

  const maxOffsetX = Math.max(0, srcW - sw);
  const maxOffsetY = Math.max(0, srcH - sh);
  const sx = Math.max(0, Math.min(maxOffsetX, fx * srcW - sw / 2));
  const sy = Math.max(0, Math.min(maxOffsetY, fy * srcH - sh / 2));

  return { sx, sy, sw, sh };
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          if (mime === 'image/webp') {
            canvas.toBlob(
              (fallbackBlob) => {
                if (fallbackBlob) resolve(fallbackBlob);
                else reject(new Error('Canvas encoding returned empty blob'));
              },
              'image/jpeg',
              quality
            );
            return;
          }
          reject(new Error('Canvas encoding returned empty blob'));
          return;
        }
        resolve(blob);
      },
      mime,
      quality
    );
  });
}

function resetCanvas(canvas: HTMLCanvasElement) {
  canvas.width = 0;
  canvas.height = 0;
}

function rgba(rgb: [number, number, number], alpha: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

async function drawDesignerCoverLayer(params: {
  ctx: CanvasRenderingContext2D;
  targetW: number;
  targetH: number;
  design: CoverDesignConfig;
  headline: CoverHeadline | null;
  customGraphicFile?: Blob | null;
  isMainBrand: boolean;
  forInstagram?: boolean;
}) {
  const { ctx, targetW, targetH, design, headline, customGraphicFile, isMainBrand, forInstagram } = params;
  const theme = CI_THEME_RGB[design.ciTheme] || CI_THEME_RGB.navy;
  const fgColor = theme.isLight ? CI_NAVY : CI_CREAM;
  const accentLineColor = theme.isLight ? 'rgba(23, 61, 102, 0.35)' : 'rgba(230, 230, 215, 0.5)';
  const isWide = targetW / targetH >= 1.35;
  const isTall = targetH / targetW >= 1.2;
  const style = design.coverStyle === 'classic_overlay' ? 'bottom_editorial' : design.coverStyle;
  const unit = Math.min(targetW, targetH);
  const padX = Math.round(unit * 0.055);
  const padY = Math.round(unit * 0.055);

  const [logoImg, crestImg, customGraphicSrc] = await Promise.all([
    isMainBrand ? loadOverlayImage(theme.isLight ? SV_LOGO_NAVY_URL : SV_LOGO_CREAM_URL) : Promise.resolve(null),
    isMainBrand ? loadOverlayImage(theme.isLight ? SV_CREST_NAVY_URL : SV_CREST_CREAM_URL) : Promise.resolve(null),
    design.contentMode === 'graphic' && customGraphicFile
      ? decodeImageSource(customGraphicFile).catch(() => null)
      : Promise.resolve(null),
  ]);

  try {
    // 1. Background Graphic / Gradient Layer
    if (style === 'left_panel') {
      if (isTall) {
        // On tall portrait (2:3 or IG 4:5), solid CI panel sits cleanly at bottom 34%
        const panelH = Math.round(targetH * 0.34);
        const topScrim = ctx.createLinearGradient(0, 0, 0, Math.round(targetH * 0.22));
        topScrim.addColorStop(0, theme.isLight ? rgba(theme.rgb, 0.72) : 'rgba(0,0,0,0.45)');
        topScrim.addColorStop(1, theme.isLight ? rgba(theme.rgb, 0) : 'rgba(0,0,0,0)');
        ctx.fillStyle = topScrim;
        ctx.fillRect(0, 0, targetW, Math.round(targetH * 0.22));

        ctx.fillStyle = theme.hex;
        ctx.fillRect(0, targetH - panelH, targetW, panelH);
        ctx.fillStyle = accentLineColor;
        ctx.fillRect(0, targetH - panelH, targetW, Math.max(3, Math.round(unit * 0.0025)));
      } else {
        const panelW = Math.round(targetW * (isWide ? 0.35 : 0.44));
        ctx.fillStyle = theme.hex;
        ctx.fillRect(0, 0, panelW, targetH);
        ctx.fillStyle = accentLineColor;
        ctx.fillRect(panelW - Math.max(3, Math.round(unit * 0.0025)), 0, Math.max(3, Math.round(unit * 0.0025)), targetH);
      }
    } else if (style === 'left_gradient') {
      // 10-stop smoothstep-eased gradient (Photoshop-style feather, zero Mach banding or visible seam)
      const gradW = Math.round(targetW * (isWide ? 0.64 : 0.82));
      const grad = ctx.createLinearGradient(0, 0, gradW, 0);
      const stops: Array<[number, number]> = [
        [0.0, 0.94],
        [0.14, 0.91],
        [0.26, 0.84],
        [0.38, 0.72],
        [0.5, 0.56],
        [0.62, 0.39],
        [0.74, 0.23],
        [0.85, 0.11],
        [0.94, 0.03],
        [1.0, 0.0],
      ];
      for (const [pos, alpha] of stops) {
        grad.addColorStop(pos, rgba(theme.rgb, alpha));
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, gradW, targetH);
    } else {
      // bottom_editorial (same timeless CI aesthetic as cover-fb.png)
      const topH = Math.round(targetH * 0.24);
      const topScrim = ctx.createLinearGradient(0, 0, 0, topH);
      topScrim.addColorStop(0, theme.isLight ? rgba(theme.rgb, 0.78) : 'rgba(0,0,0,0.46)');
      topScrim.addColorStop(0.55, theme.isLight ? rgba(theme.rgb, 0.35) : 'rgba(0,0,0,0.16)');
      topScrim.addColorStop(1, theme.isLight ? rgba(theme.rgb, 0) : 'rgba(0,0,0,0)');
      ctx.fillStyle = topScrim;
      ctx.fillRect(0, 0, targetW, topH);

      const botH = Math.round(targetH * (isWide ? 0.5 : 0.44));
      const botGrad = ctx.createLinearGradient(0, targetH, 0, targetH - botH);
      botGrad.addColorStop(0.0, rgba(theme.rgb, 0.96));
      botGrad.addColorStop(0.32, rgba(theme.rgb, 0.84));
      botGrad.addColorStop(0.62, rgba(theme.rgb, 0.46));
      botGrad.addColorStop(0.86, rgba(theme.rgb, 0.14));
      botGrad.addColorStop(1.0, rgba(theme.rgb, 0));
      ctx.fillStyle = botGrad;
      ctx.fillRect(0, targetH - botH, targetW, botH);
    }

    // 2. Official School Logo Lockup (Top-Left, #E6E6D7 Cream)
    if (logoImg) {
      const targetLogoW = Math.round(unit * (isWide ? 0.3 : 0.28));
      const logoH = Math.round((logoImg.naturalHeight / Math.max(1, logoImg.naturalWidth)) * targetLogoW);
      ctx.drawImage(logoImg, padX, padY, targetLogoW, logoH);
    }

    if (!isMainBrand) return;

    // 3. Foreground Content Area: Headline Text OR Custom Event Logo Graphic
    const contentBoxMaxW =
      style === 'left_panel' && !isTall
        ? Math.round(targetW * (isWide ? 0.35 : 0.44)) - padX * 2
        : style === 'left_gradient'
          ? Math.round(targetW * (isWide ? 0.42 : 0.74)) - padX
          : targetW - padX * 2 - Math.round(unit * 0.05);

    if (design.contentMode === 'graphic' && customGraphicSrc) {
      const rawScale = forInstagram ? (design.igGraphicScale ?? 100) : (design.graphicScale ?? 100);
      const rawX = forInstagram ? (design.igGraphicX ?? 50) : (design.graphicX ?? 6);
      const rawY = forInstagram ? (design.igGraphicY ?? 92) : (design.graphicY ?? 88);
      const scalePct = Math.max(60, Math.min(150, rawScale)) / 100;
      const maxGraphicW = Math.round(contentBoxMaxW * 0.92 * scalePct);
      const maxGraphicH = Math.round(targetH * (style === 'left_panel' && isTall ? 0.26 : 0.4) * scalePct);
      const fitScale = Math.min(
        maxGraphicW / Math.max(1, customGraphicSrc.width),
        maxGraphicH / Math.max(1, customGraphicSrc.height)
      );
      const drawW = Math.round(customGraphicSrc.width * fitScale);
      const drawH = Math.round(customGraphicSrc.height * fitScale);
      const posX = Math.max(0, Math.min(100, rawX)) / 100;
      const posY = Math.max(0, Math.min(100, rawY)) / 100;
      const minX = padX;
      const maxX = Math.max(minX, targetW - padX - drawW);
      const minY = padY;
      const maxY = Math.max(minY, targetH - padY - drawH);
      const drawX = Math.round(minX + (maxX - minX) * posX);
      const drawY = Math.round(minY + (maxY - minY) * posY);
      customGraphicSrc.drawTo(
        ctx,
        0,
        0,
        customGraphicSrc.width,
        customGraphicSrc.height,
        drawX,
        drawY,
        drawW,
        drawH
      );
      return;
    }

    if (!headline) return;

    // 3-Line Typography with Official Crest + Thin Vertical Cream Line (#E6E6D7)
    const size1 = Math.round(unit * (isWide ? 0.048 : 0.042));
    const size2 = Math.round(unit * (isWide ? 0.036 : 0.036));
    const size3 = Math.round(unit * (isWide ? 0.024 : 0.023));
    const gap12 = Math.round(size2 * 1.18);
    const gap23 = Math.round(size3 * 1.45);
    const totalTextH = size1 + gap12 + gap23;

    const lineX = padX + Math.round(unit * 0.012);
    const textX = lineX + Math.round(unit * 0.024);
    const textMaxW = Math.max(200, contentBoxMaxW - (textX - padX));

    const bottomBaseY =
      style === 'left_panel' && isTall
        ? targetH - Math.round((targetH * 0.34 - totalTextH) / 2)
        : targetH - padY - Math.round(unit * 0.012);

    const y3 = bottomBaseY;
    const y2 = y3 - gap23;
    const y1 = y2 - gap12;

    // Vertical accent bar + tiny crest finial
    const barTop = y1 - Math.round(size1 * 0.85);
    const barBottom = y3 + Math.round(size3 * 0.2);
    const barWidth = Math.max(3, Math.round(unit * 0.0022));
    ctx.fillStyle = fgColor;
    ctx.fillRect(lineX, barTop, barWidth, Math.max(10, barBottom - barTop));

    if (crestImg) {
      const crestH = Math.round(unit * 0.034);
      const crestW = Math.round((crestImg.naturalWidth / Math.max(1, crestImg.naturalHeight)) * crestH);
      ctx.drawImage(
        crestImg,
        lineX + barWidth / 2 - crestW / 2,
        barTop - crestH - Math.round(unit * 0.008),
        crestW,
        crestH
      );
    }

    ctx.fillStyle = fgColor;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    fitAndDrawText(ctx, (headline.headline || '').toUpperCase(), textX, y1, size1, 'bold', textMaxW);
    fitAndDrawText(ctx, headline.subhead || '', textX, y2, size2, '500', textMaxW);
    fitAndDrawText(ctx, headline.detail || '', textX, y3, size3, '400', textMaxW);
  } finally {
    customGraphicSrc?.cleanup();
  }
}

async function renderCoverCanvasElement(params: {
  brand: BrandId;
  file: Blob;
  targetW: number;
  targetH: number;
  headline: CoverHeadline | null;
  focalPoint?: FocalPoint;
  rotationDeg?: number;
  design?: CoverDesignConfig;
  customGraphicFile?: Blob | null;
  forInstagram?: boolean;
}): Promise<HTMLCanvasElement> {
  await ensureFontsReady();
  const profile = BRAND_PROFILES[params.brand];
  const rawDesign = params.design || DEFAULT_COVER_DESIGN;
  // Instagram ALWAYS uses bottom gradient only (never left gradient / left panel)
  const effectiveStyle = params.forInstagram
    ? 'bottom_editorial'
    : rawDesign.coverStyle === 'classic_overlay'
      ? 'bottom_editorial'
      : rawDesign.coverStyle;
  const design: CoverDesignConfig = {
    ...rawDesign,
    coverStyle: effectiveStyle,
  };
  const isMain = params.brand === 'main';
  const useSubBrandPngOverlay = !isMain;

  const overlayUrl = params.forInstagram ? profile.overlays.coverIg : profile.overlays.coverFb;

  const [src, overlayImg] = await Promise.all([
    decodeImageSource(params.file, params.rotationDeg || 0),
    useSubBrandPngOverlay ? loadOverlayImage(overlayUrl) : Promise.resolve(null),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = params.targetW;
  canvas.height = params.targetH;

  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');

    const isWide = params.targetW / params.targetH >= 1.35;
    const isWideOrSquare = params.targetW / params.targetH >= 0.95;
    const baseFp: FocalPoint = params.focalPoint || { x: 0.5, y: 0.45 };

    if (!useSubBrandPngOverlay && effectiveStyle === 'left_panel' && isWideOrSquare) {
      // Photo fills the clean right area (65% on wide, 56% on square) centered on focalPoint
      const panelW = Math.round(params.targetW * (isWide ? 0.35 : 0.44));
      const photoW = params.targetW - panelW;
      const { sx, sy, sw, sh } = computeCoverSourceCrop(
        src.width,
        src.height,
        photoW,
        params.targetH,
        baseFp
      );
      src.drawTo(ctx, sx, sy, sw, sh, panelW, 0, photoW, params.targetH);
    } else if (!useSubBrandPngOverlay && effectiveStyle === 'left_gradient') {
      // Full-bleed photo (zero vertical edge/seam) with gentle horizontal focal shift so subjects sit cleanly to the right
      const adjFp: FocalPoint = {
        x: Math.max(0.18, baseFp.x - (isWide ? 0.12 : 0.08)),
        y: Math.max(0.12, Math.min(0.9, baseFp.y)),
      };
      const { sx, sy, sw, sh } = computeCoverSourceCrop(
        src.width,
        src.height,
        params.targetW,
        params.targetH,
        adjFp
      );
      src.drawTo(ctx, sx, sy, sw, sh, 0, 0, params.targetW, params.targetH);
    } else {
      // Bottom editorial (FB or IG): shift crop window slightly downward so faces/subjects sit in the clear upper safe zone
      // Never clamp below 0.92 — subjects standing below tall backdrops/stages often sit at y=0.65..0.82!
      const safeY = Math.max(0.18, Math.min(0.92, baseFp.y + (isWide ? 0.08 : 0.1)));
      const adjFp: FocalPoint = { x: baseFp.x, y: safeY };
      const { sx, sy, sw, sh } = computeCoverSourceCrop(
        src.width,
        src.height,
        params.targetW,
        params.targetH,
        adjFp
      );
      src.drawTo(ctx, sx, sy, sw, sh, 0, 0, params.targetW, params.targetH);
    }

    if (useSubBrandPngOverlay) {
      if (overlayImg) {
        ctx.drawImage(overlayImg, 0, 0, params.targetW, params.targetH);
      }
    } else {
      await drawDesignerCoverLayer({
        ctx,
        targetW: params.targetW,
        targetH: params.targetH,
        design,
        headline: profile.supportsCoverHeadline ? params.headline : null,
        customGraphicFile: params.customGraphicFile,
        isMainBrand: isMain,
        forInstagram: params.forInstagram,
      });
    }

    return canvas;
  } finally {
    src.cleanup();
  }
}

async function sliceCanvasHorizontally(
  master: HTMLCanvasElement,
  quality = 0.82
): Promise<{ leftBlob: Blob; rightBlob: Blob }> {
  const halfW = Math.floor(master.width / 2);
  const h = master.height;

  const leftCanvas = document.createElement('canvas');
  leftCanvas.width = halfW;
  leftCanvas.height = h;
  const rightCanvas = document.createElement('canvas');
  rightCanvas.width = master.width - halfW;
  rightCanvas.height = h;

  try {
    const lCtx = leftCanvas.getContext('2d');
    const rCtx = rightCanvas.getContext('2d');
    if (!lCtx || !rCtx) throw new Error('Canvas 2D context unavailable');
    lCtx.drawImage(master, 0, 0, halfW, h, 0, 0, halfW, h);
    rCtx.drawImage(master, halfW, 0, master.width - halfW, h, 0, 0, master.width - halfW, h);
    const [leftBlob, rightBlob] = await Promise.all([
      canvasToBlob(leftCanvas, 'image/jpeg', quality),
      canvasToBlob(rightCanvas, 'image/jpeg', quality),
    ]);
    return { leftBlob, rightBlob };
  } finally {
    resetCanvas(leftCanvas);
    resetCanvas(rightCanvas);
  }
}

async function renderMainSubPhotoCanvas(params: {
  file: Blob;
  targetW: number;
  targetH: number;
  ciTheme: CoverCiTheme;
  focalPoint?: FocalPoint;
  rotationDeg?: number;
  quality?: number;
}): Promise<Blob> {
  const theme = CI_THEME_RGB[params.ciTheme] || CI_THEME_RGB.navy;
  const [src, logoImg, footerImg] = await Promise.all([
    decodeImageSource(params.file, params.rotationDeg || 0),
    loadOverlayImage(theme.isLight ? SV_LOGO_NAVY_URL : SV_LOGO_CREAM_URL),
    loadOverlayImage(theme.isLight ? SV_FOOTER_NAVY_URL : SV_FOOTER_CREAM_URL),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = params.targetW;
  canvas.height = params.targetH;

  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');

    // Lift subject slightly above the bottom contact footer watermark
    const subFp: FocalPoint | undefined = params.focalPoint
      ? {
          x: params.focalPoint.x,
          y: Math.max(0.12, Math.min(0.92, params.focalPoint.y + 0.05)),
        }
      : { x: 0.5, y: 0.55 };

    const { sx, sy, sw, sh } = computeCoverSourceCrop(
      src.width,
      src.height,
      params.targetW,
      params.targetH,
      subFp
    );
    src.drawTo(ctx, sx, sy, sw, sh, 0, 0, params.targetW, params.targetH);

    const unit = Math.min(params.targetW, params.targetH);
    const padX = Math.round(unit * 0.048);
    const padY = Math.round(unit * 0.046);

    // Top subtle scrim for logo legibility (light scrim for cream/white themes, dark scrim for dark themes)
    const topH = Math.round(params.targetH * 0.22);
    const topGrad = ctx.createLinearGradient(0, 0, 0, topH);
    topGrad.addColorStop(0, theme.isLight ? rgba(theme.rgb, 0.78) : 'rgba(0, 0, 0, 0.44)');
    topGrad.addColorStop(0.55, theme.isLight ? rgba(theme.rgb, 0.34) : 'rgba(0, 0, 0, 0.16)');
    topGrad.addColorStop(1, theme.isLight ? rgba(theme.rgb, 0) : 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, params.targetW, topH);

    // Bottom smooth CI-themed gradient (matches cover theme!)
    const botH = Math.round(params.targetH * 0.28);
    const botGrad = ctx.createLinearGradient(0, params.targetH, 0, params.targetH - botH);
    botGrad.addColorStop(0.0, rgba(theme.rgb, 0.96));
    botGrad.addColorStop(0.28, rgba(theme.rgb, 0.84));
    botGrad.addColorStop(0.58, rgba(theme.rgb, 0.44));
    botGrad.addColorStop(0.84, rgba(theme.rgb, 0.12));
    botGrad.addColorStop(1.0, rgba(theme.rgb, 0));
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, params.targetH - botH, params.targetW, botH);

    // Top-left school logo lockup (#E6E6D7 cream)
    if (logoImg) {
      const targetLogoW = Math.round(unit * 0.25);
      const logoH = Math.round((logoImg.naturalHeight / Math.max(1, logoImg.naturalWidth)) * targetLogoW);
      ctx.drawImage(logoImg, padX, padY, targetLogoW, logoH);
    }

    // Bottom-centered contact footer (#E6E6D7 cream)
    if (footerImg) {
      const targetFooterW = Math.min(Math.round(params.targetW * 0.56), Math.round(unit * 0.62));
      const footerH = Math.round((footerImg.naturalHeight / Math.max(1, footerImg.naturalWidth)) * targetFooterW);
      const footerX = Math.round((params.targetW - targetFooterW) / 2);
      const footerY = params.targetH - Math.round(unit * 0.032) - footerH;
      ctx.drawImage(footerImg, footerX, footerY, targetFooterW, footerH);
    }

    return await canvasToBlob(canvas, 'image/jpeg', params.quality ?? 0.8);
  } finally {
    src.cleanup();
    resetCanvas(canvas);
  }
}

function getFacebookCoverDimensions(design?: CoverDesignConfig): { w: number; h: number } {
  const layout = design?.collageLayout || 'classic_square';
  if (layout === 'split_panorama_top') return { w: 4320, h: 2150 };
  if (layout === 'hero_wide_top') return { w: 2160, h: 1440 };
  if (layout === 'tall_editorial_left') return { w: 1440, h: 2160 };
  return { w: 2160, h: 2160 };
}

async function renderBrandedCanvas(params: {
  file: Blob;
  targetW: number;
  targetH: number;
  overlayUrl: string | null;
  headline: CoverHeadline | null;
  coords: [HeadlineLineSpec, HeadlineLineSpec, HeadlineLineSpec] | null;
  focalPoint?: FocalPoint;
  rotationDeg?: number;
  quality?: number;
}): Promise<Blob> {
  await ensureFontsReady();
  const [src, overlayImg] = await Promise.all([
    decodeImageSource(params.file, params.rotationDeg || 0),
    loadOverlayImage(params.overlayUrl),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = params.targetW;
  canvas.height = params.targetH;

  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');

    // Lift subject slightly above the bottom contact footer watermark
    const subFp: FocalPoint | undefined = params.focalPoint
      ? {
          x: params.focalPoint.x,
          y: Math.max(0.12, Math.min(0.92, params.focalPoint.y + 0.05)),
        }
      : { x: 0.5, y: 0.55 };

    const { sx, sy, sw, sh } = computeCoverSourceCrop(
      src.width,
      src.height,
      params.targetW,
      params.targetH,
      subFp
    );
    src.drawTo(ctx, sx, sy, sw, sh, 0, 0, params.targetW, params.targetH);

    if (overlayImg) {
      ctx.drawImage(overlayImg, 0, 0, params.targetW, params.targetH);
    }

    if (params.headline && params.coords) {
      ctx.fillStyle = '#e6e6d7';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      const leftMost = Math.min(params.coords[0].x, params.coords[1].x, params.coords[2].x);
      const sharedMaxWidth = params.targetW - leftMost - 80;
      fitAndDrawText(ctx, params.headline.headline || '', params.coords[0].x, params.coords[0].y, params.coords[0].size, params.coords[0].weight, sharedMaxWidth);
      fitAndDrawText(ctx, params.headline.subhead || '', params.coords[1].x, params.coords[1].y, params.coords[1].size, params.coords[1].weight, sharedMaxWidth);
      fitAndDrawText(ctx, params.headline.detail || '', params.coords[2].x, params.coords[2].y, params.coords[2].size, params.coords[2].weight, sharedMaxWidth);
    }

    return await canvasToBlob(canvas, 'image/jpeg', params.quality ?? 0.8);
  } finally {
    src.cleanup();
    resetCanvas(canvas);
  }
}

/**
 * Generates a 512px JPEG thumbnail (q=0.72) as base64 (without data URI prefix) for Gemini Vision analysis.
 */
export async function renderAiThumbnail(file: Blob): Promise<string> {
  const src = await decodeImageSource(file);
  const maxDim = 512;
  const scale = Math.min(1, maxDim / Math.max(src.width, src.height));
  const w = Math.max(1, Math.round(src.width * scale));
  const h = Math.max(1, Math.round(src.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;

  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    src.drawTo(ctx, 0, 0, src.width, src.height, 0, 0, w, h);
    const blob = await canvasToBlob(canvas, 'image/jpeg', 0.72);
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to encode thumbnail'));
      reader.readAsDataURL(blob);
    });
    return dataUrl.split(',')[1] || '';
  } finally {
    src.cleanup();
    resetCanvas(canvas);
  }
}

export async function renderBrandCoverPreviews(params: {
  brand: BrandId;
  file: Blob;
  headline: CoverHeadline | null;
  focalPoint?: FocalPoint;
  rotationDeg?: number;
  design?: CoverDesignConfig;
  customGraphicFile?: Blob | null;
}): Promise<{ fbBlob: Blob; igBlob: Blob | null }> {
  const profile = BRAND_PROFILES[params.brand];
  const dims = getFacebookCoverDimensions(params.design);
  const fbCanvas = await renderCoverCanvasElement({
    brand: params.brand,
    file: params.file,
    targetW: dims.w,
    targetH: dims.h,
    headline: profile.supportsCoverHeadline ? params.headline : null,
    focalPoint: params.focalPoint,
    rotationDeg: params.rotationDeg,
    design: params.design,
    customGraphicFile: params.customGraphicFile,
    forInstagram: false,
  });
  let fbBlob: Blob;
  try {
    fbBlob = await canvasToBlob(fbCanvas, 'image/jpeg', 0.8);
  } finally {
    resetCanvas(fbCanvas);
  }

  await yieldFrame();

  let igBlob: Blob | null = null;
  if (profile.supportsInstagram && profile.overlays.coverIg) {
    const igCanvas = await renderCoverCanvasElement({
      brand: params.brand,
      file: params.file,
      targetW: 2048,
      targetH: 2560,
      headline: profile.supportsCoverHeadline ? params.headline : null,
      focalPoint: params.focalPoint,
      rotationDeg: params.rotationDeg,
      design: params.design,
      customGraphicFile: params.customGraphicFile,
      forInstagram: true,
    });
    try {
      igBlob = await canvasToBlob(igCanvas, 'image/jpeg', 0.8);
    } finally {
      resetCanvas(igCanvas);
    }
  }

  return { fbBlob, igBlob };
}

export async function renderFacebookPhotoByIndex(params: {
  brand: BrandId;
  index: number;
  file: Blob;
  headline: CoverHeadline | null;
  focalPoint?: FocalPoint;
  rotationDeg?: number;
  design?: CoverDesignConfig;
  customGraphicFile?: Blob | null;
}): Promise<Blob> {
  const profile = BRAND_PROFILES[params.brand];
  const design = params.design || DEFAULT_COVER_DESIGN;
  const layout = design.collageLayout;

  if (params.index === 0) {
    const dims = getFacebookCoverDimensions(design);
    const canvas = await renderCoverCanvasElement({
      brand: params.brand,
      file: params.file,
      targetW: dims.w,
      targetH: dims.h,
      headline: profile.supportsCoverHeadline ? params.headline : null,
      focalPoint: params.focalPoint,
      rotationDeg: params.rotationDeg,
      design,
      customGraphicFile: params.customGraphicFile,
      forInstagram: false,
    });
    try {
      return await canvasToBlob(canvas, 'image/jpeg', 0.82);
    } finally {
      resetCanvas(canvas);
    }
  }

  const renderSub = (targetW: number, targetH: number, overlayUrl: string | null) => {
    if (params.brand === 'main') {
      return renderMainSubPhotoCanvas({
        file: params.file,
        targetW,
        targetH,
        ciTheme: design.ciTheme,
        focalPoint: params.focalPoint,
        rotationDeg: params.rotationDeg,
      });
    }
    return renderBrandedCanvas({
      file: params.file,
      targetW,
      targetH,
      overlayUrl,
      headline: null,
      coords: null,
      focalPoint: params.focalPoint,
      rotationDeg: params.rotationDeg,
    });
  };

  // Editorial 2+3: #2 = 1:1 (2160x2160), #3-#5 = 3:2 (2160x1440) so right column matches left column height exactly
  if (layout === 'editorial_2_3') {
    if (params.index === 1) {
      return renderSub(2160, 2160, profile.overlays.sub1x1);
    }
    if (params.index >= 2 && params.index <= 4) {
      return renderSub(2160, 1440, profile.overlays.sub4x3);
    }
  }

  // Hero Wide Top & Tall Editorial Left: #2-#4 forced 1:1
  if ((layout === 'hero_wide_top' || layout === 'tall_editorial_left') && params.index <= 3) {
    return renderSub(2160, 2160, profile.overlays.sub1x1);
  }

  // Classic Square (5 photos 1:1): #1-#5 forced 1:1
  if (layout === 'classic_square' && params.index <= 4) {
    return renderSub(2160, 2160, profile.overlays.sub1x1);
  }

  // Split-Panorama Top: photos after cover (#3-#5 in FB feed = indices 1..3 here) forced 1:1
  if (layout === 'split_panorama_top' && params.index <= 3) {
    return renderSub(2160, 2160, profile.overlays.sub1x1);
  }

  // Remaining photos: orientation-adaptive (4:3 landscape / 4:5 portrait)
  const src = await decodeImageSource(params.file, params.rotationDeg || 0);
  const isLandscape = src.width >= src.height;
  src.cleanup();

  if (isLandscape) {
    return renderSub(2160, 1620, profile.overlays.sub4x3);
  }

  return renderSub(2048, 2560, profile.overlays.sub4x5);
}

/**
 * Renders the full ordered list of Facebook JPEG blobs for a post.
 * In `split_panorama_top` mode, Photo 0 is rendered as a 4320x2150 master panorama
 * and sliced into 2 seamless tiles (#1 Top-Left 2160x2150, #2 Top-Right 2160x2150),
 * followed by remaining photos (#3+ = 1:1 bottom row).
 */
export async function renderFacebookPostPhotos(params: {
  brand: BrandId;
  items: Array<{ file: Blob; focalPoint?: FocalPoint; rotationDeg?: number }>;
  headline: CoverHeadline | null;
  design?: CoverDesignConfig;
  customGraphicFile?: Blob | null;
  maxImages?: number;
  onProgress?: (current: number, total: number) => void;
}): Promise<Array<{ blob: Blob; filenameSuffix: string }>> {
  const { brand, items, headline, customGraphicFile, maxImages = 20, onProgress } = params;
  const design = params.design || DEFAULT_COVER_DESIGN;
  const profile = BRAND_PROFILES[brand];
  const output: Array<{ blob: Blob; filenameSuffix: string }> = [];
  if (items.length === 0) return output;

  // Only slice into 2 halves when we have >= 4 photos so Facebook renders the 2-top + 3-bottom grid cleanly
  const isSplit = design.collageLayout === 'split_panorama_top' && items.length >= 4;
  const effectiveDesign: CoverDesignConfig =
    design.collageLayout === 'split_panorama_top' && !isSplit
      ? { ...design, collageLayout: 'hero_wide_top' }
      : design;
  const maxSourceItems = isSplit ? Math.min(items.length, Math.max(1, maxImages - 1)) : Math.min(items.length, maxImages);
  const totalOut = isSplit ? maxSourceItems + 1 : maxSourceItems;

  if (isSplit) {
    onProgress?.(1, totalOut);
    const masterCanvas = await renderCoverCanvasElement({
      brand,
      file: items[0].file,
      targetW: 4320,
      targetH: 2150,
      headline: profile.supportsCoverHeadline ? headline : null,
      focalPoint: items[0].focalPoint,
      rotationDeg: items[0].rotationDeg,
      design,
      customGraphicFile,
      forInstagram: false,
    });
    try {
      const { leftBlob, rightBlob } = await sliceCanvasHorizontally(masterCanvas, 0.82);
      output.push({ blob: leftBlob, filenameSuffix: 'FB_Cover_Left' });
      onProgress?.(2, totalOut);
      output.push({ blob: rightBlob, filenameSuffix: 'FB_Cover_Right' });
    } finally {
      resetCanvas(masterCanvas);
    }
    await yieldFrame();

    for (let i = 1; i < maxSourceItems; i++) {
      onProgress?.(i + 2, totalOut);
      const blob = await renderFacebookPhotoByIndex({
        brand,
        index: i,
        file: items[i].file,
        headline: null,
        focalPoint: items[i].focalPoint,
        rotationDeg: items[i].rotationDeg,
        design,
        customGraphicFile,
      });
      output.push({ blob, filenameSuffix: 'FB_Photo' });
      await yieldFrame();
    }
    return output;
  }

  for (let i = 0; i < maxSourceItems; i++) {
    onProgress?.(i + 1, totalOut);
    const blob = await renderFacebookPhotoByIndex({
      brand,
      index: i,
      file: items[i].file,
      headline,
      focalPoint: items[i].focalPoint,
      rotationDeg: items[i].rotationDeg,
      design: effectiveDesign,
      customGraphicFile,
    });
    output.push({ blob, filenameSuffix: i === 0 ? 'FB_Cover' : 'FB_Photo' });
    await yieldFrame();
  }

  return output;
}

export async function renderInstagramPhotoByIndex(params: {
  brand: BrandId;
  index: number;
  file: Blob;
  headline: CoverHeadline | null;
  focalPoint?: FocalPoint;
  rotationDeg?: number;
  design?: CoverDesignConfig;
  customGraphicFile?: Blob | null;
}): Promise<Blob | null> {
  const profile = BRAND_PROFILES[params.brand];
  if (!profile.supportsInstagram) return null;

  if (params.index === 0 && profile.overlays.coverIg) {
    const canvas = await renderCoverCanvasElement({
      brand: params.brand,
      file: params.file,
      targetW: 2048,
      targetH: 2560,
      headline: profile.supportsCoverHeadline ? params.headline : null,
      focalPoint: params.focalPoint,
      rotationDeg: params.rotationDeg,
      design: params.design,
      customGraphicFile: params.customGraphicFile,
      forInstagram: true,
    });
    try {
      return await canvasToBlob(canvas, 'image/jpeg', 0.82);
    } finally {
      resetCanvas(canvas);
    }
  }

  if (params.brand === 'main') {
    return renderMainSubPhotoCanvas({
      file: params.file,
      targetW: 2048,
      targetH: 2560,
      ciTheme: (params.design || DEFAULT_COVER_DESIGN).ciTheme,
      focalPoint: params.focalPoint,
      rotationDeg: params.rotationDeg,
    });
  }

  return renderBrandedCanvas({
    file: params.file,
    targetW: 2048,
    targetH: 2560,
    overlayUrl: profile.overlays.sub4x5,
    headline: null,
    coords: null,
    focalPoint: params.focalPoint,
  });
}

/**
 * Renders a clean, unwatermarked WebP image (<=1600px, q=0.84, EXIF stripped)
 * for somkidvittaya.ac.th gallery & news storage.
 */
export async function renderCleanWebsiteWebP(
  file: Blob,
  rotationDeg = 0
): Promise<{ blob: Blob; width: number; height: number; mimeType: string }> {
  const src = await decodeImageSource(file, rotationDeg);
  const maxDim = 1600;
  const scale = Math.min(1, maxDim / Math.max(src.width, src.height));
  const w = Math.max(1, Math.round(src.width * scale));
  const h = Math.max(1, Math.round(src.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;

  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    src.drawTo(ctx, 0, 0, src.width, src.height, 0, 0, w, h);
    let blob = await canvasToBlob(canvas, 'image/webp', 0.84);
    // Safari does not support WebP encoding on Canvas and silently falls back to huge lossless PNG.
    // Re-encode as JPEG when WebP encoding is unavailable to keep files ~150-300KB instead of 3-4MB.
    if (blob.type !== 'image/webp') {
      blob = await canvasToBlob(canvas, 'image/jpeg', 0.84);
    }
    return { blob, width: w, height: h, mimeType: blob.type || 'image/jpeg' };
  } finally {
    src.cleanup();
    resetCanvas(canvas);
  }
}

/**
 * Renders a clean, unwatermarked 1200px JPEG cover for universal Open Graph (LINE / FB scrapers).
 */
export async function renderCleanOgCoverJpeg(
  file: Blob,
  focalPoint?: FocalPoint,
  rotationDeg = 0
): Promise<{ blob: Blob; width: number; height: number }> {
  const src = await decodeImageSource(file, rotationDeg);
  const targetW = 1200;
  const targetH = 630;
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;

  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    const { sx, sy, sw, sh } = computeCoverSourceCrop(
      src.width,
      src.height,
      targetW,
      targetH,
      focalPoint
    );
    src.drawTo(ctx, sx, sy, sw, sh, 0, 0, targetW, targetH);
    const blob = await canvasToBlob(canvas, 'image/jpeg', 0.86);
    return { blob, width: targetW, height: targetH };
  } finally {
    src.cleanup();
    resetCanvas(canvas);
  }
}

export async function getImageDimensions(file: Blob): Promise<{ width: number; height: number }> {
  const src = await decodeImageSource(file);
  const dims = { width: src.width, height: src.height };
  src.cleanup();
  return dims;
}

export { yieldFrame };
