import { getServerAdminSupabaseClient, hasServerSecretKey } from './supabaseStore';

export const SUPABASE_MEDIA_BUCKET = 'grobaax-media';

let bucketEnsured = false;
let lastUploadError: string | null = null;
let lastUploadAt: string | null = null;

export function getSupabaseStorageStatus() {
  return {
    bucket: SUPABASE_MEDIA_BUCKET,
    configured: hasServerSecretKey(),
    bucketReady: bucketEnsured,
    lastUploadAt,
    lastUploadError,
  };
}

export async function ensureMediaBucket(): Promise<{ ok: boolean; error?: string }> {
  const admin = getServerAdminSupabaseClient();
  if (!admin) {
    return { ok: false, error: 'SUPABASE_SECRET_KEY is not configured.' };
  }
  if (bucketEnsured) {
    return { ok: true };
  }

  try {
    const { data: existing, error: getErr } = await admin.storage.getBucket(SUPABASE_MEDIA_BUCKET);
    if (existing && !getErr) {
      if (!existing.public) {
        await admin.storage.updateBucket(SUPABASE_MEDIA_BUCKET, {
          public: true,
          fileSizeLimit: 2 * 1024 * 1024,
          allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
        });
      }
      bucketEnsured = true;
      return { ok: true };
    }

    const { error: createErr } = await admin.storage.createBucket(SUPABASE_MEDIA_BUCKET, {
      public: true,
      fileSizeLimit: 2 * 1024 * 1024,
      allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
    });

    if (createErr && !/already exists/i.test(createErr.message)) {
      lastUploadError = createErr.message;
      return { ok: false, error: createErr.message };
    }

    bucketEnsured = true;
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Could not verify Supabase Storage bucket.';
    lastUploadError = message;
    return { ok: false, error: message };
  }
}

export async function uploadImageToSupabaseStorage(
  filename: string,
  buffer: Buffer,
  mimeType: string
): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const admin = getServerAdminSupabaseClient();
  if (!admin) {
    return { ok: false, error: 'SUPABASE_SECRET_KEY is not configured.' };
  }

  const bucketCheck = await ensureMediaBucket();
  if (!bucketCheck.ok) {
    return { ok: false, error: bucketCheck.error || 'Storage bucket is unavailable.' };
  }

  try {
    const { error } = await admin.storage
      .from(SUPABASE_MEDIA_BUCKET)
      .upload(filename, buffer, {
        contentType: mimeType,
        cacheControl: 'public, max-age=31536000, immutable',
        upsert: true,
      });

    if (error) {
      lastUploadError = error.message;
      return { ok: false, error: error.message };
    }

    const { data } = admin.storage.from(SUPABASE_MEDIA_BUCKET).getPublicUrl(filename);
    if (!data?.publicUrl) {
      lastUploadError = 'Supabase Storage did not return a public URL.';
      return { ok: false, error: lastUploadError };
    }

    lastUploadError = null;
    lastUploadAt = new Date().toISOString();
    return { ok: true, url: data.publicUrl };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Supabase Storage upload failed.';
    lastUploadError = message;
    return { ok: false, error: message };
  }
}

export async function downloadImageFromSupabaseStorage(
  filename: string
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  const admin = getServerAdminSupabaseClient();
  if (!admin) return null;

  try {
    const { data, error } = await admin.storage.from(SUPABASE_MEDIA_BUCKET).download(filename);
    if (error || !data) return null;
    const arrayBuffer = await data.arrayBuffer();
    return {
      buffer: Buffer.from(arrayBuffer),
      mimeType: data.type || 'application/octet-stream',
    };
  } catch {
    return null;
  }
}
