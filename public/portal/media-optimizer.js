/**
 * Client-side Media Optimizer for SV Signage Portal
 * - Images: Resizes to max 1920x1080 and encodes to WebP (quality 0.82) via Canvas API.
 * - Videos (> 5MB or non-MP4): Hardware-accelerated H.264 (AVC) + AAC MP4 (faststart)
 *   re-encoding via WebCodecs + Mediabunny, with automatic safe fallback to original file.
 */
(function (global) {
  const MAX_IMAGE_WIDTH = 1920;
  const MAX_IMAGE_HEIGHT = 1080;
  const IMAGE_WEBP_QUALITY = 0.82;

  const VIDEO_REENCODE_THRESHOLD_BYTES = 5 * 1024 * 1024; // 5 MB
  const MAX_VIDEO_WIDTH = 1920;
  const MAX_VIDEO_HEIGHT = 1080;
  const TARGET_VIDEO_BITRATE = 1_800_000; // 1.8 Mbps (~13.5 MB/min, crisp on 1080p TV)
  const TARGET_AUDIO_BITRATE = 96_000;    // 96 kbps AAC
  const MEDIABUNNY_ESM_URL = 'https://cdn.jsdelivr.net/npm/mediabunny@1/+esm';

  let mediabunnyPromise = null;

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function replaceExtension(fileName, newExt) {
    const cleanExt = newExt.startsWith('.') ? newExt : `.${newExt}`;
    const idx = fileName.lastIndexOf('.');
    if (idx <= 0) return `${fileName}${cleanExt}`;
    return `${fileName.slice(0, idx)}${cleanExt}`;
  }

  function toEven(n) {
    const rounded = Math.max(2, Math.round(n));
    return rounded % 2 === 0 ? rounded : rounded - 1;
  }

  function fitDimensions(width, height, maxW, maxH, requireEven) {
    if (!width || !height) return { width: maxW, height: maxH, resized: false };
    const ratio = Math.min(1, maxW / width, maxH / height);
    let targetW = Math.round(width * ratio);
    let targetH = Math.round(height * ratio);
    if (requireEven) {
      targetW = toEven(targetW);
      targetH = toEven(targetH);
    }
    return {
      width: targetW,
      height: targetH,
      resized: ratio < 1,
    };
  }

  async function loadImageSource(file) {
    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(file);
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          cleanup: () => bitmap.close && bitmap.close(),
        };
      } catch {
        // Fallback to HTMLImageElement below
      }
    }

    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        resolve({
          source: img,
          width: img.naturalWidth || img.width,
          height: img.naturalHeight || img.height,
          cleanup: () => URL.revokeObjectURL(url),
        });
      };
      img.onerror = (err) => {
        URL.revokeObjectURL(url);
        reject(err || new Error('Failed to decode image'));
      };
      img.src = url;
    });
  }

  function canvasToBlob(canvas, mimeType, quality) {
    return new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob), mimeType, quality);
    });
  }

  async function optimizeImageFile(file, onStatus) {
    // Preserve animated GIFs and SVGs as-is
    if (file.type === 'image/gif' || file.type === 'image/svg+xml') {
      return { file, optimized: false, reason: 'skipped-format' };
    }

    onStatus && onStatus('กำลังบีบอัดรูปภาพเป็น WebP...');

    const img = await loadImageSource(file);
    try {
      const { width, height } = fitDimensions(
        img.width,
        img.height,
        MAX_IMAGE_WIDTH,
        MAX_IMAGE_HEIGHT,
        false
      );

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return { file, optimized: false, reason: 'no-canvas-context' };
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img.source, 0, 0, width, height);

      let blob = await canvasToBlob(canvas, 'image/webp', IMAGE_WEBP_QUALITY);
      let outExt = '.webp';
      let outType = 'image/webp';

      // Fallback to JPEG if browser cannot encode WebP
      if (!blob || blob.type !== 'image/webp') {
        blob = await canvasToBlob(canvas, 'image/jpeg', 0.84);
        outExt = '.jpg';
        outType = 'image/jpeg';
      }

      if (!blob || blob.size >= file.size * 0.96) {
        return { file, optimized: false, reason: 'already-optimal' };
      }

      const optimizedFile = new File([blob], replaceExtension(file.name, outExt), {
        type: outType,
        lastModified: Date.now(),
      });

      return {
        file: optimizedFile,
        optimized: true,
        originalSize: file.size,
        optimizedSize: optimizedFile.size,
      };
    } finally {
      img.cleanup();
    }
  }

  async function loadMediabunny() {
    if (!mediabunnyPromise) {
      mediabunnyPromise = import(MEDIABUNNY_ESM_URL).catch((err) => {
        mediabunnyPromise = null;
        throw err;
      });
    }
    return mediabunnyPromise;
  }

  async function optimizeVideoFile(file, onStatus) {
    const isMp4 = file.type === 'video/mp4' || /\.mp4$/i.test(file.name);

    // Skip already-small MP4 files
    if (isMp4 && file.size <= VIDEO_REENCODE_THRESHOLD_BYTES) {
      return { file, optimized: false, reason: 'under-threshold' };
    }

    // Require browser WebCodecs support
    if (typeof global.VideoEncoder !== 'function' || typeof global.VideoDecoder !== 'function') {
      return { file, optimized: false, reason: 'webcodecs-unsupported' };
    }

    onStatus && onStatus('กำลังโหลดตัวบีบอัดวิดีโอ...');
    const mb = await loadMediabunny();
    const {
      Input,
      Output,
      Conversion,
      ALL_FORMATS,
      BlobSource,
      Mp4OutputFormat,
      BufferTarget,
    } = mb;

    onStatus && onStatus('กำลังวิเคราะห์วิดีโอ...');
    const input = new Input({
      formats: ALL_FORMATS,
      source: new BlobSource(file),
    });

    try {
      let videoConfig = {
        codec: 'avc',
        bitrate: TARGET_VIDEO_BITRATE,
      };

      if (typeof input.getPrimaryVideoTrack === 'function') {
        try {
          const vTrack = await input.getPrimaryVideoTrack();
          if (vTrack) {
            const srcW = vTrack.displayWidth || vTrack.codedWidth || 0;
            const srcH = vTrack.displayHeight || vTrack.codedHeight || 0;
            if (srcW > 0 && srcH > 0) {
              const fitted = fitDimensions(srcW, srcH, MAX_VIDEO_WIDTH, MAX_VIDEO_HEIGHT, true);
              if (fitted.resized) {
                videoConfig.width = fitted.width;
                videoConfig.height = fitted.height;
              }
            }
          }
        } catch {
          // Proceed without explicit resize if track inspection is unavailable
        }
      }

      const output = new Output({
        format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
        target: new BufferTarget(),
      });

      const conversion = await Conversion.init({
        input,
        output,
        video: videoConfig,
        audio: {
          codec: 'aac',
          bitrate: TARGET_AUDIO_BITRATE,
        },
      });

      if (!conversion || !conversion.isValid) {
        return { file, optimized: false, reason: 'invalid-conversion' };
      }

      onStatus && onStatus('กำลังบีบอัดวิดีโอ... 0%');
      conversion.onProgress = (progress) => {
        const pct = Math.max(0, Math.min(99, Math.round((progress || 0) * 100)));
        onStatus && onStatus(`กำลังบีบอัดวิดีโอ... ${pct}%`);
      };

      await conversion.execute();

      const buffer = output.target && output.target.buffer;
      if (!buffer || buffer.byteLength === 0) {
        return { file, optimized: false, reason: 'empty-output' };
      }

      // Only use the re-encoded file if it's smaller (or if original wasn't MP4)
      if (isMp4 && buffer.byteLength >= file.size * 0.95) {
        return { file, optimized: false, reason: 'not-smaller' };
      }

      const optimizedFile = new File([buffer], replaceExtension(file.name, '.mp4'), {
        type: 'video/mp4',
        lastModified: Date.now(),
      });

      return {
        file: optimizedFile,
        optimized: true,
        originalSize: file.size,
        optimizedSize: optimizedFile.size,
      };
    } finally {
      if (typeof input.dispose === 'function') {
        try {
          input.dispose();
        } catch {
          // ignore
        }
      }
    }
  }

  async function optimizeMediaForSignage(file, options = {}) {
    const { onStatus } = options;
    if (!file) return { file, optimized: false, reason: 'no-file' };

    const isVideo =
      (file.type && file.type.startsWith('video/')) ||
      /\.(mp4|mov|webm|m4v|mkv)$/i.test(file.name || '');
    const isImage =
      (file.type && file.type.startsWith('image/')) ||
      /\.(png|jpe?g|webp|bmp|avif)$/i.test(file.name || '');

    try {
      if (isImage) {
        return await optimizeImageFile(file, onStatus);
      }
      if (isVideo) {
        return await optimizeVideoFile(file, onStatus);
      }
      return { file, optimized: false, reason: 'unsupported-type' };
    } catch (err) {
      console.warn('[MediaOptimizer] Re-encode failed, falling back to original file:', err);
      return { file, optimized: false, reason: 'error', error: err };
    }
  }

  global.SVMediaOptimizer = {
    optimizeMediaForSignage,
    formatBytes,
  };
})(window);
