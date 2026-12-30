// Session token kept strictly in JS memory (never written to localStorage or sessionStorage)
let sessionToken: string | null = null;

export function setSessionToken(token: string | null): void {
  sessionToken = token;
}

export function getSessionToken(): string | null {
  return sessionToken;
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

export async function apiRequest<T = any>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (sessionToken) {
    headers.Authorization = `Bearer ${sessionToken}`;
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

export function getVerificationUrl(certificateNumber: string): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}/?route=${encodeURIComponent(`/verify/${certificateNumber}`)}`;
}
