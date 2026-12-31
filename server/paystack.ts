import crypto from 'node:crypto';
import type { Request } from 'express';
import { timingSafeEqualStrings } from './security';

const ALLOWED_PAYSTACK_API_HOSTS = new Set(['api.paystack.co']);
const DEFAULT_PAYSTACK_BASE_URL = 'https://api.paystack.co';
const REQUEST_TIMEOUT_MS = 15_000;

export type PaystackMode = 'live' | 'test' | 'unconfigured';

export interface PaystackStatus {
  configured: boolean;
  mode: PaystackMode;
  publicKeyConfigured: boolean;
  keysMatch: boolean;
  baseUrl: string;
  sandboxAllowed: boolean;
}

export interface PaystackInitializeParams {
  email: string;
  amountNgn: number;
  reference: string;
  callbackUrl: string;
  metadata: {
    tutorUserId: string;
    planId: string;
    planName: string;
  };
}

export interface PaystackVerifiedTransaction {
  reference: string;
  status: string;
  amountKobo: number;
  amountNgn: number;
  currency: string;
  customerEmail?: string;
  gatewayResponse?: string;
  channel?: string;
  paidAt?: string;
  transactionId?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Resolves and validates PAYSTACK_BASE_URL against an exact HTTPS allowlist
 * so outbound server requests can never be redirected to untrusted hosts.
 */
export function getPaystackBaseUrl(): string {
  const raw = (process.env.PAYSTACK_BASE_URL || '').trim();
  if (!raw) return DEFAULT_PAYSTACK_BASE_URL;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return DEFAULT_PAYSTACK_BASE_URL;
    if (!ALLOWED_PAYSTACK_API_HOSTS.has(parsed.hostname.toLowerCase())) {
      return DEFAULT_PAYSTACK_BASE_URL;
    }
    return `https://${parsed.hostname.toLowerCase()}`;
  } catch {
    return DEFAULT_PAYSTACK_BASE_URL;
  }
}

export function getPaystackSecretKey(): string {
  return (process.env.PAYSTACK_SECRET_KEY || '').trim();
}

export function getPaystackPublicKey(): string {
  return (process.env.PAYSTACK_PUBLIC_KEY || '').trim();
}

export function detectPaystackMode(secretKey = getPaystackSecretKey()): PaystackMode {
  if (!secretKey) return 'unconfigured';
  if (secretKey.startsWith('sk_live_')) return 'live';
  if (secretKey.startsWith('sk_test_')) return 'test';
  return 'unconfigured';
}

export function isSandboxPaymentsAllowed(): boolean {
  if (getPaystackSecretKey()) return false;
  if (process.env.ALLOW_SANDBOX_PAYMENTS === 'true') return true;
  if (process.env.VERCEL || process.env.NODE_ENV === 'production') return false;
  return true;
}

export function getPaystackStatus(): PaystackStatus {
  const secret = getPaystackSecretKey();
  const pub = getPaystackPublicKey();
  const secretMode = detectPaystackMode(secret);
  const pubMode: PaystackMode = !pub
    ? 'unconfigured'
    : pub.startsWith('pk_live_')
      ? 'live'
      : pub.startsWith('pk_test_')
        ? 'test'
        : 'unconfigured';
  const keysMatch = !pub || !secret || secretMode === pubMode;

  return {
    configured: Boolean(secret && secretMode !== 'unconfigured'),
    mode: secretMode,
    publicKeyConfigured: Boolean(pub && pubMode !== 'unconfigured'),
    keysMatch,
    baseUrl: getPaystackBaseUrl(),
    sandboxAllowed: isSandboxPaymentsAllowed(),
  };
}

/**
 * Ensures any redirect URL returned by Paystack is HTTPS and hosted on an official Paystack domain.
 */
export function isSafePaystackCheckoutUrl(rawUrl: string | undefined | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'paystack.com' ||
      host.endsWith('.paystack.com') ||
      host === 'paystack.co' ||
      host.endsWith('.paystack.co')
    );
  } catch {
    return false;
  }
}

/**
 * Resolves a trusted callback origin for Paystack redirects to prevent Host-header spoofing.
 */
export function resolveSafeCallbackOrigin(req: Request): string {
  const envUrl = (process.env.APP_URL || '').trim();
  if (envUrl) {
    try {
      const parsed = new URL(envUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Fall through to allowlisted host check
    }
  }

  const forwardedHost = String(req.headers['x-forwarded-host'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const host = (forwardedHost || String(req.get('host') || '').trim().toLowerCase()).split(':')[0];
  const isAllowedHost =
    host === 'grobaax.com' ||
    host === 'www.grobaax.com' ||
    host.endsWith('.vercel.app') ||
    host.endsWith('.run.app') ||
    host === 'localhost' ||
    host === '127.0.0.1';

  if (isAllowedHost) {
    const proto = host === 'localhost' || host === '127.0.0.1' ? 'http' : 'https';
    const rawHost = forwardedHost || String(req.get('host') || '').trim();
    return `${proto}://${rawHost}`;
  }

  return 'https://grobaax.com';
}

/**
 * Verifies the x-paystack-signature header using HMAC-SHA512 over the exact raw request bytes.
 */
export function verifyPaystackWebhookSignature(rawBody: Buffer, signatureHeader: string): boolean {
  const secret = getPaystackSecretKey();
  if (!secret || !Buffer.isBuffer(rawBody) || rawBody.length === 0) return false;
  const sig = signatureHeader.trim().toLowerCase();
  if (!/^[0-9a-f]{128}$/.test(sig)) return false;
  const expected = crypto.createHmac('sha512', secret).update(rawBody).digest('hex');
  return timingSafeEqualStrings(sig, expected);
}

/**
 * Initializes a Paystack transaction using strictly server-controlled pricing and currency (NGN).
 */
export async function initializePaystackTransaction(
  params: PaystackInitializeParams
): Promise<{ ok: true; authorizationUrl: string; accessCode?: string; reference: string } | { ok: false; error: string }> {
  const secret = getPaystackSecretKey();
  if (!secret) {
    return { ok: false, error: 'Paystack secret key is not configured on the server.' };
  }

  const amountKobo = Math.round(params.amountNgn * 100);
  if (!Number.isInteger(amountKobo) || amountKobo <= 0) {
    return { ok: false, error: 'Invalid subscription plan amount.' };
  }

  const endpoint = `${getPaystackBaseUrl()}/transaction/initialize`;
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        email: params.email.trim().toLowerCase(),
        amount: amountKobo,
        currency: 'NGN',
        reference: params.reference,
        callback_url: params.callbackUrl,
        metadata: params.metadata,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const data = (await response.json()) as {
      status?: boolean;
      message?: string;
      data?: { authorization_url?: string; access_code?: string; reference?: string };
    };

    if (!response.ok || !data?.status || !data.data?.authorization_url) {
      return { ok: false, error: data?.message || 'Unable to initialize Paystack checkout.' };
    }
    if (!isSafePaystackCheckoutUrl(data.data.authorization_url)) {
      return { ok: false, error: 'Paystack returned an unexpected checkout URL.' };
    }

    return {
      ok: true,
      authorizationUrl: data.data.authorization_url,
      accessCode: data.data.access_code,
      reference: data.data.reference || params.reference,
    };
  } catch {
    return { ok: false, error: 'Failed to reach Paystack payment server.' };
  }
}

export interface PaystackBankTransferDetails {
  reference: string;
  status: string;
  displayText: string;
  accountNumber: string;
  accountName: string;
  bankName: string;
  accountExpiresAt: string;
}

/**
 * Generates a temporary Paystack virtual bank account for direct Bank Transfer
 * right on Grobaax without redirecting users to Paystack's website.
 */
export async function initializePaystackBankTransfer(params: {
  email: string;
  amountNgn: number;
  reference: string;
  expiresInMinutes?: number;
  metadata: {
    tutorUserId: string;
    planId: string;
    planName: string;
  };
}): Promise<{ ok: true; transfer: PaystackBankTransferDetails } | { ok: false; error: string }> {
  const secret = getPaystackSecretKey();
  if (!secret) {
    return { ok: false, error: 'Paystack secret key is not configured on the server.' };
  }

  const amountKobo = Math.round(params.amountNgn * 100);
  if (!Number.isInteger(amountKobo) || amountKobo <= 0) {
    return { ok: false, error: 'Invalid subscription plan amount.' };
  }

  // Paystack enforces 15 minutes min, 8 hours max for temporary transfer accounts
  const clampedMinutes = Math.max(15, Math.min(480, Math.round(params.expiresInMinutes || 30)));
  const expiresAtIso = new Date(Date.now() + clampedMinutes * 60 * 1000).toISOString();

  const endpoint = `${getPaystackBaseUrl()}/charge`;
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        email: params.email.trim().toLowerCase(),
        amount: String(amountKobo),
        currency: 'NGN',
        reference: params.reference,
        metadata: params.metadata,
        bank_transfer: {
          account_expires_at: expiresAtIso,
        },
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const data = (await response.json()) as {
      status?: boolean;
      message?: string;
      data?: {
        reference?: string;
        status?: string;
        display_text?: string;
        account_number?: string;
        account_name?: string;
        bank?: { name?: string };
        account_expires_at?: string;
      };
    };

    const details = data?.data;
    if (!response.ok || !data?.status || !details?.account_number || !details?.bank?.name) {
      return {
        ok: false,
        error:
          data?.message ||
          'Direct bank transfer account could not be generated right now. You can use the Pay on Paystack option instead.',
      };
    }

    return {
      ok: true,
      transfer: {
        reference: String(details.reference || params.reference),
        status: String(details.status || 'pending_bank_transfer'),
        displayText: String(
          details.display_text || 'Transfer the exact amount to the account below. Your payment will be detected automatically.'
        ),
        accountNumber: String(details.account_number),
        accountName: String(details.account_name || 'Grobaax (Paystack)'),
        bankName: String(details.bank.name),
        accountExpiresAt: String(details.account_expires_at || expiresAtIso),
      },
    };
  } catch {
    return {
      ok: false,
      error: 'Unable to reach Paystack for bank transfer details. Please try again or pay on Paystack.',
    };
  }
}

/**
 * Verifies a Paystack transaction server-to-server against Paystack's API.
 */
export async function verifyPaystackTransaction(
  reference: string
): Promise<{ ok: true; tx: PaystackVerifiedTransaction } | { ok: false; error: string; statusCode?: number }> {
  const secret = getPaystackSecretKey();
  if (!secret) {
    return { ok: false, error: 'Paystack secret key is not configured on the server.', statusCode: 503 };
  }
  if (!/^TCH-[A-Z0-9-]+$/i.test(reference)) {
    return { ok: false, error: 'Invalid payment reference format.', statusCode: 400 };
  }

  const endpoint = `${getPaystackBaseUrl()}/transaction/verify/${encodeURIComponent(reference)}`;
  try {
    const response = await fetch(endpoint, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${secret}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const data = (await response.json()) as {
      status?: boolean;
      message?: string;
      data?: {
        id?: number | string;
        reference?: string;
        status?: string;
        amount?: number;
        currency?: string;
        gateway_response?: string;
        channel?: string;
        paid_at?: string;
        customer?: { email?: string };
        metadata?: Record<string, unknown>;
      };
    };

    if (!response.ok || !data?.status || !data.data) {
      return {
        ok: false,
        error: data?.message || 'Payment could not be verified with Paystack.',
        statusCode: 402,
      };
    }

    const tx = data.data;
    const amountKobo = Number(tx.amount);
    if (!Number.isInteger(amountKobo) || amountKobo <= 0) {
      return { ok: false, error: 'Invalid verified payment amount from Paystack.', statusCode: 400 };
    }

    return {
      ok: true,
      tx: {
        reference: String(tx.reference || ''),
        status: String(tx.status || '').toLowerCase(),
        amountKobo,
        amountNgn: amountKobo / 100,
        currency: String(tx.currency || '').toUpperCase(),
        customerEmail: tx.customer?.email ? String(tx.customer.email).trim().toLowerCase() : undefined,
        gatewayResponse: tx.gateway_response ? String(tx.gateway_response) : undefined,
        channel: tx.channel ? String(tx.channel) : undefined,
        paidAt: tx.paid_at ? String(tx.paid_at) : undefined,
        transactionId: tx.id !== undefined ? String(tx.id) : undefined,
        metadata: tx.metadata && typeof tx.metadata === 'object' ? tx.metadata : undefined,
      },
    };
  } catch {
    return { ok: false, error: 'Unable to verify payment with Paystack.', statusCode: 502 };
  }
}

/**
 * Simple sliding-window rate limiter to protect payment endpoints from abuse.
 */
const rateBuckets = new Map<string, number[]>();

export function checkPaymentRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const hits = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
  if (hits.length >= maxRequests) {
    rateBuckets.set(key, hits);
    return false;
  }
  hits.push(now);
  rateBuckets.set(key, hits);
  return true;
}
