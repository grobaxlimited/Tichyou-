// Session token kept strictly in JS memory (never written to localStorage or sessionStorage)
let sessionToken: string | null = null;
let authTokenRefresher: (() => Promise<string | null>) | null = null;

export function setSessionToken(token: string | null): void {
  sessionToken = token;
}

export function getSessionToken(): string | null {
  return sessionToken;
}

export function registerAuthTokenRefresher(fn: (() => Promise<string | null>) | null): void {
  authTokenRefresher = fn;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function performFetch(
  url: string,
  options: RequestInit,
  tokenOverride?: string | null
): Promise<{ response: Response; payload: any }> {
  const incomingHeaders = (options.headers as Record<string, string>) || {};
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...incomingHeaders,
  };
  if (!incomingHeaders.Authorization) {
    const activeToken = tokenOverride ?? sessionToken;
    if (activeToken) {
      headers.Authorization = `Bearer ${activeToken}`;
    }
  }
  const response = await fetch(url, {
    ...options,
    headers,
  });
  let payload: any = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    payload = await response.json();
  }
  return { response, payload };
}

export async function apiRequest<T = any>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const incomingHeaders = (options.headers as Record<string, string>) || {};
  const hasExplicitAuth = Boolean(incomingHeaders.Authorization);
  const canRefresh =
    !hasExplicitAuth &&
    Boolean(authTokenRefresher) &&
    !url.startsWith('/api/auth/supabase/sync') &&
    !url.startsWith('/api/auth/admin/verify-session');

  let activeToken = sessionToken;
  if (!activeToken && canRefresh && authTokenRefresher) {
    try {
      activeToken = await authTokenRefresher();
    } catch {
      activeToken = null;
    }
  }

  let { response, payload } = await performFetch(url, options, activeToken);

  // If the in-memory session token became stale (e.g., server restart), refresh once from Supabase Auth and retry
  if (response.status === 401 && canRefresh && authTokenRefresher) {
    try {
      const refreshed = await authTokenRefresher();
      if (refreshed && refreshed !== activeToken) {
        ({ response, payload } = await performFetch(url, options, refreshed));
      }
    } catch {
      // Fall through to throw original 401 error
    }
  }

  if (!response.ok) {
    throw new ApiError(
      payload?.error || 'Something went wrong. Please try again.',
      response.status,
      payload?.code
    );
  }
  return payload as T;
}

export function formatNaira(amount: number): string {
  return `₦${Number(amount || 0).toLocaleString('en-NG')}`;
}

export function formatDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatTeachingMode(mode: 'online' | 'physical' | 'both'): string {
  if (mode === 'online') return 'Online lessons';
  if (mode === 'physical') return 'In-person lessons';
  return 'Online & in-person';
}

export function buildWhatsAppLink(phone: string, tutorialTitle?: string): string {
  let digits = (phone || '').replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length === 11) {
    digits = `234${digits.slice(1)}`;
  }
  const msg = tutorialTitle
    ? `Hello, I found your tutorial "${tutorialTitle}" on Grobaax and I would like to learn from you.`
    : 'Hello, I found your tutorial on Grobaax and I would like to learn from you.';
  return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
}

export async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Resizes and compresses large photos client-side (e.g., mobile camera shots)
 * so uploads stay well under the server's 2 MB image limit and finish quickly.
 */
export async function compressImageToDataUrl(
  file: File,
  maxDimension = 1024,
  quality = 0.84
): Promise<string> {
  const originalDataUrl = await fileToDataUrl(file);
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return originalDataUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        const needsResize = width > maxDimension || height > maxDimension;
        const needsCompress = file.size > 900 * 1024;
        if (!needsResize && !needsCompress) {
          resolve(originalDataUrl);
          return;
        }
        if (needsResize) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(originalDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const targetMime = file.type === 'image/png' && file.size < 1.2 * 1024 * 1024 ? 'image/png' : 'image/jpeg';
        const compressed = canvas.toDataURL(targetMime, quality);
        resolve(compressed && compressed.startsWith('data:image/') ? compressed : originalDataUrl);
      } catch {
        resolve(originalDataUrl);
      }
    };
    img.onerror = () => resolve(originalDataUrl);
    img.src = originalDataUrl;
  });
}

export function getVerificationUrl(certificateNumber: string): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}/?route=${encodeURIComponent(`/verify/${certificateNumber}`)}`;
}
