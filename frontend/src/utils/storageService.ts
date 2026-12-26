/**
 * Storage Service for After Brakes
 * 
 * Compresses customer & dealer uploaded photos to lightweight, high-fidelity WebP
 * (max 1920px at 85% quality) and uploads directly to Supabase Storage.
 */

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || 'https://xbgrwwkidxttsarmsbuw.supabase.co').replace(/\/+$/, '');
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_J2dzEZM7vQImrOcTRZnReg_P-G6VBvs';
const BUCKET_NAME = 'afterbrakes-media';

export interface CompressionOptions {
  maxDimension?: number;
  quality?: number;
  allowLocalFallback?: boolean;
}

/**
 * Checks if a file or data URL is a PDF document
 */
export function isPdfDocument(input: File | Blob | string): boolean {
  if (typeof input === 'string') {
    return input.startsWith('data:application/pdf') || input.toLowerCase().endsWith('.pdf');
  }
  return input.type === 'application/pdf' || (input instanceof File && input.name.toLowerCase().endsWith('.pdf'));
}

/**
 * Client-side high-quality image compressor and WebP converter.
 * Resizes proportionally so max dimension is 1920px (full HD / Retina crisp)
 * and encodes to WebP at 0.85 quality.
 */
export async function compressImageToWebP(
  input: File | Blob | string,
  options: CompressionOptions = {}
): Promise<Blob> {
  const { maxDimension = 1920, quality = 0.85 } = options;

  return new Promise((resolve, reject) => {
    let settled = false;
    let srcUrl = '';
    let shouldRevoke = false;

    const finishResolve = (blob: Blob) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      if (shouldRevoke) URL.revokeObjectURL(srcUrl);
      resolve(blob);
    };

    const finishReject = (err: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      if (shouldRevoke) URL.revokeObjectURL(srcUrl);
      reject(err);
    };

    const timeoutId = setTimeout(() => {
      if (input instanceof Blob) {
        finishResolve(input);
      } else {
        finishReject(new Error('Image compression timed out'));
      }
    }, 8000);

    if (typeof input === 'string') {
      srcUrl = input;
    } else {
      srcUrl = URL.createObjectURL(input);
      shouldRevoke = true;
    }

    const img = new Image();
    img.decoding = 'async';

    img.onload = () => {
      let { width, height } = img;

      // Calculate proportional downscale if exceeding maxDimension
      if (width > maxDimension || height > maxDimension) {
        if (width >= height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, width);
      canvas.height = Math.max(1, height);

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        finishReject(new Error('Canvas 2D context not available'));
        return;
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, width, height);

      // Convert to WebP format
      canvas.toBlob(
        (blob) => {
          if (blob?.type === 'image/webp') {
            finishResolve(blob);
          } else {
            // Fallback to JPEG if browser canvas cannot export WebP
            canvas.toBlob(
              (fallbackBlob) => {
                if (fallbackBlob) finishResolve(fallbackBlob);
                else if (input instanceof Blob) finishResolve(input);
                else finishReject(new Error('Failed to encode image to blob'));
              },
              'image/jpeg',
              0.88
            );
          }
        },
        'image/webp',
        quality
      );
    };

    img.onerror = (err) => {
      finishReject(err);
    };

    img.src = srcUrl;
  });
}

/**
 * Uploads media (compressed WebP or native PDF) directly to Supabase Storage.
 * Returns the permanent, public Supabase CDN URL.
 */
export async function uploadMediaToSupabase(
  input: File | Blob | string,
  folder: 'vehicles' | 'shops' | 'documents' = 'vehicles',
  options: CompressionOptions = {}
): Promise<string> {
  try {
    const isPdf = isPdfDocument(input);
    let uploadBlob: Blob;
    let fileExtension = 'webp';
    let contentType = 'image/webp';

    if (isPdf) {
      fileExtension = 'pdf';
      contentType = 'application/pdf';
      if (typeof input === 'string') {
        // Base64 data URL to blob
        const res = await fetch(input);
        uploadBlob = await res.blob();
      } else {
        uploadBlob = input;
      }
    } else {
      // Compress and convert to high-efficiency WebP
      uploadBlob = await compressImageToWebP(input, options);
      if (uploadBlob.type === 'image/jpeg') {
        fileExtension = 'jpg';
        contentType = 'image/jpeg';
      }
    }

    const uniqueId = `${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const filePath = `${folder}/${uniqueId}.${fileExtension}`;

    const uploadUrl = `${SUPABASE_URL}/storage/v1/object/${BUCKET_NAME}/${filePath}`;
    const controller = new AbortController();
    const uploadTimer = setTimeout(() => controller.abort(), 20000);

    let response: Response;
    try {
      response = await fetch(uploadUrl, {
        method: 'POST',
        headers: {
          'apikey': SUPABASE_ANON_KEY,
          'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
          'Content-Type': contentType,
          ...(folder !== 'documents' && { 'Cache-Control': 'max-age=604800' }),
          'x-upsert': 'true',
        },
        body: uploadBlob,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(uploadTimer);
    }

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`Supabase upload failed: ${response.status} ${errText}`);
    }

    // Permanent public CDN URL
    const publicUrl = `${SUPABASE_URL}/storage/v1/object/public/${BUCKET_NAME}/${filePath}`;
    return publicUrl;
  } catch (error) {
    if (options.allowLocalFallback === false) throw error;
    console.warn('[Storage] Supabase upload notice, falling back to local representation:', error);

    // Fallback: If network issue occurs, keep user experience uninterrupted
    if (typeof input === 'string') {
      return input;
    }
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve((e.target?.result as string) || '');
      reader.onerror = () => resolve('');
      reader.readAsDataURL(input);
    });
  }
}
