/**
 * Utility to compress and resize images client-side before uploading.
 * High-resolution camera photos (10-30MB) are automatically resized to web-optimized dimensions (max 2048px)
 * and converted to JPEG/WebP with 0.85 quality, reducing size to ~300-800KB with zero visible degradation.
 */
export async function compressImage(file: File, maxWidth = 2048, quality = 0.85): Promise<File> {
  // If not an image (e.g. PDF), return original as-is
  if (!file.type.startsWith('image/')) {
    return file;
  }

  // If already under 1MB and not a massive PNG, keep it
  if (file.size <= 1024 * 1024 && file.type !== 'image/png') {
    return file;
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxWidth || height > maxWidth) {
          if (width > height) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxWidth) / height);
            height = maxWidth;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(file);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);

        // Convert large PNGs or photos to WebP (with JPEG fallback) to prevent huge lossless PNG uploads
        const tryMime = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
        const handleBlob = (blob: Blob | null, mimeUsed: string) => {
          // Safari returns a non-null image/png blob when image/webp encoding is unsupported
          if (!blob || (mimeUsed === 'image/webp' && blob.type !== 'image/webp')) {
            if (mimeUsed === 'image/webp') {
              canvas.toBlob((jpgBlob) => handleBlob(jpgBlob, 'image/jpeg'), 'image/jpeg', quality);
              return;
            }
            resolve(file);
            return;
          }
          const actualMime = blob.type || mimeUsed;
          const ext = actualMime === 'image/webp' ? '.webp' : '.jpg';
          const baseName = file.name.replace(/\.[^/.]+$/, '');
          const compressedFile = new File([blob], `${baseName}${ext}`, {
            type: actualMime,
            lastModified: Date.now(),
          });
          resolve(compressedFile);
        };

        canvas.toBlob(
          (blob) => handleBlob(blob, tryMime),
          tryMime,
          quality
        );
      };
      img.onerror = () => resolve(file);
      img.src = e.target?.result as string;
    };
    reader.onerror = () => resolve(file);
    reader.readAsDataURL(file);
  });
}
