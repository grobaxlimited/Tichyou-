import React, { useEffect } from 'react';
import {
  ArrowRight,
  Clock,
  ExternalLink,
  Mail,
  MessageCircle,
  Phone,
  Send,
} from 'lucide-react';
import { useApp } from '../context/AuthContext';

function buildWhatsAppUrl(raw?: string): string | null {
  const val = (raw || '').trim();
  if (!val) return null;
  if (/^https?:\/\//i.test(val)) return val;
  let digits = val.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('0') && digits.length === 11) {
    digits = `234${digits.slice(1)}`;
  }
  return `https://wa.me/${digits}`;
}

function buildTelegramUrl(raw?: string): string | null {
  const val = (raw || '').trim();
  if (!val) return null;
  if (/^https?:\/\//i.test(val)) return val;
  const handle = val.replace(/^@+/, '').trim();
  if (!handle) return null;
  return `https://t.me/${encodeURIComponent(handle)}`;
}

function buildTelUrl(raw?: string): string | null {
  const val = (raw || '').trim();
  if (!val) return null;
  const sanitized = val.replace(/[^\d+]/g, '');
  if (!sanitized) return null;
  return `tel:${sanitized}`;
}

function displayTelegram(raw?: string): string {
  const val = (raw || '').trim();
  if (!val) return '';
  if (/^https?:\/\/t\.me\//i.test(val)) {
    const slug = val.replace(/^https?:\/\/t\.me\//i, '').replace(/\/+$/, '');
    return slug ? `@${slug}` : val;
  }
  return val.startsWith('@') ? val : `@${val}`;
}

export function ContactPage() {
  const { navigate, settings, refreshMeta } = useApp();

  useEffect(() => {
    refreshMeta().catch(() => {});
  }, [refreshMeta]);

  const platformName = settings?.platformName || 'Grobaax';
  const email = (settings?.supportEmail || '').trim();
  const whatsappRaw = (settings?.supportWhatsapp || '').trim();
  const telegramRaw = (settings?.supportTelegram || '').trim();
  const phoneRaw = (settings?.supportPhone || '').trim();
  const supportHours = (settings?.supportHours || '').trim();

  const whatsappUrl = buildWhatsAppUrl(whatsappRaw);
  const telegramUrl = buildTelegramUrl(telegramRaw);
  const telUrl = buildTelUrl(phoneRaw);

  const channels = [
    {
      id: 'email',
      title: 'Email Support',
      description: 'Send us detailed enquiries, feedback, or account requests by email.',
      value: email,
      href: email ? `mailto:${encodeURIComponent(email)}` : null,
      cta: 'Send Email',
      icon: Mail,
      external: false,
    },
    {
      id: 'whatsapp',
      title: 'WhatsApp',
      description: 'Chat directly with our support team on WhatsApp for quick assistance.',
      value: whatsappRaw,
      href: whatsappUrl,
      cta: 'Chat on WhatsApp',
      icon: MessageCircle,
      external: true,
    },
    {
      id: 'telegram',
      title: 'Telegram',
      description: 'Reach us on Telegram for updates, support messages, and community help.',
      value: displayTelegram(telegramRaw),
      href: telegramUrl,
      cta: 'Message on Telegram',
      icon: Send,
      external: true,
    },
    {
      id: 'phone',
      title: 'Phone Call',
      description: 'Speak directly with our support desk during available hours.',
      value: phoneRaw,
      href: telUrl,
      cta: 'Call Us',
      icon: Phone,
      external: false,
    },
  ];

  const anyConfigured = channels.some((c) => Boolean(c.href));

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <section className="bg-white rounded-3xl border border-[#DCE6F5] p-8 sm:p-12">
        <p className="text-xs font-bold uppercase tracking-wider text-[#1769E8]">
          Contact {platformName}
        </p>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-[#172B4D] tracking-tight mt-2 max-w-2xl">
          We Are Here to Help You Learn and Teach Better
        </h1>
        <p className="text-base text-[#4A5A73] mt-4 max-w-2xl leading-relaxed">
          Have a question about finding a tutor, tutor approval, subscriptions, examinations, or certificates? Reach out to the {platformName} team using any of our official support channels below.
        </p>
        {supportHours && (
          <div className="inline-flex items-center gap-2 mt-6 px-4 py-2 rounded-xl bg-[#F5F8FF] border border-[#DCE6F5] text-sm font-semibold text-[#0B47A1]">
            <Clock className="w-4 h-4 text-[#1769E8] shrink-0" />
            <span>Support Hours: {supportHours}</span>
          </div>
        )}
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        {channels.map((channel) => {
          const Icon = channel.icon;
          const configured = Boolean(channel.href && channel.value);
          return (
            <div
              key={channel.id}
              className="bg-white rounded-2xl border border-[#DCE6F5] p-6 flex flex-col justify-between gap-5"
            >
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-xl bg-[#F5F8FF] text-[#1769E8] flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#172B4D]">{channel.title}</h2>
                  <p className="text-sm text-[#5A6B85] mt-1 leading-relaxed">
                    {channel.description}
                  </p>
                </div>
                {configured ? (
                  <p className="text-sm font-semibold text-[#0B47A1] break-all pt-1">
                    {channel.value}
                  </p>
                ) : (
                  <p className="text-xs font-medium text-[#64748B] pt-1">
                    Not configured yet. Check back soon.
                  </p>
                )}
              </div>

              {configured && channel.href ? (
                <a
                  href={channel.href}
                  target={channel.external ? '_blank' : undefined}
                  rel={channel.external ? 'noopener noreferrer' : undefined}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] transition-colors w-full sm:w-auto self-start"
                >
                  <span>{channel.cta}</span>
                  {channel.external ? (
                    <ExternalLink className="w-4 h-4" />
                  ) : (
                    <ArrowRight className="w-4 h-4" />
                  )}
                </a>
              ) : (
                <span className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[#F3F5F8] text-[#64748B] text-sm font-semibold self-start">
                  Unavailable
                </span>
              )}
            </div>
          );
        })}
      </section>

      {!anyConfigured && (
        <section className="rounded-2xl bg-[#F1F6FF] border border-[#DCEAFE] p-6 text-sm text-[#0B47A1]">
          Official contact channels are currently being updated by our team. Please check back shortly.
        </section>
      )}

      <section className="bg-[#0B47A1] text-white rounded-3xl p-8 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="max-w-xl">
          <h2 className="text-2xl font-extrabold">Looking for a Tutor or Verifying a Certificate?</h2>
          <p className="text-sm text-[#DBEAFE] mt-2 leading-relaxed">
            You can browse tutors near your location right away or verify any issued certificate code online in seconds.
          </p>
        </div>
        <div className="flex flex-wrap gap-3 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/search')}
            className="px-5 py-3 rounded-xl bg-white text-[#0B47A1] text-sm font-bold hover:bg-[#F5F8FF] transition-colors whitespace-nowrap cursor-pointer"
          >
            Find Tutors
          </button>
          <button
            type="button"
            onClick={() => navigate('/verify')}
            className="px-5 py-3 rounded-xl bg-white/10 text-white border border-white/25 text-sm font-bold hover:bg-white/20 transition-colors whitespace-nowrap cursor-pointer"
          >
            Verify Certificate
          </button>
        </div>
      </section>
    </main>
  );
}
