export const SITE_NAME = 'Grobaax';
export const DEFAULT_SEO_TITLE = 'Grobaax – Nigerian School & Exam Prep Tutors';
export const DEFAULT_SEO_DESCRIPTION =
  'Find experienced tutors across Nigeria for primary school, secondary school, JAMB, WAEC, NECO, NABTEB, Common Entrance, BECE, and practical skills on Grobaax.';

const DYNAMIC_JSONLD_ID = 'grobaax-dynamic-ldjson';

export interface SeoMetadata {
  title: string;
  description: string;
  canonicalPath?: string;
  ogType?: 'website' | 'profile' | 'article';
  noIndex?: boolean;
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>>;
}

function truncateText(value: string, maxLength: number): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLength) return clean;
  const sliced = clean.slice(0, maxLength - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonicalLink(href: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function buildCanonicalUrl(canonicalPath?: string): string {
  if (typeof window === 'undefined') return canonicalPath || '/';
  const origin = window.location.origin;
  const rawPath = canonicalPath ?? window.location.pathname;
  const [pathnamePart, queryPart] = rawPath.split('?');
  const normalizedPath = pathnamePart.replace(/\/+$/, '') || '/';
  return queryPart ? `${origin}${normalizedPath}?${queryPart}` : `${origin}${normalizedPath}`;
}

export function clearDynamicJsonLd(): void {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById(DYNAMIC_JSONLD_ID);
  if (existing && existing.parentNode) {
    existing.parentNode.removeChild(existing);
  }
}

export function applySeoMetadata(meta: SeoMetadata): void {
  if (typeof document === 'undefined') return;

  const title = truncateText(meta.title || DEFAULT_SEO_TITLE, 70);
  const description = truncateText(meta.description || DEFAULT_SEO_DESCRIPTION, 165);
  const canonicalUrl = buildCanonicalUrl(meta.canonicalPath);
  const ogType = meta.ogType || 'website';
  const robots = meta.noIndex ? 'noindex, nofollow' : 'index, follow';

  document.title = title;

  upsertMeta('name', 'description', description);
  upsertMeta('name', 'robots', robots);
  upsertMeta('property', 'og:type', ogType);
  upsertMeta('property', 'og:site_name', SITE_NAME);
  upsertMeta('property', 'og:locale', 'en_NG');
  upsertMeta('property', 'og:title', title);
  upsertMeta('property', 'og:description', description);
  upsertMeta('property', 'og:url', canonicalUrl);
  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', title);
  upsertMeta('name', 'twitter:description', description);
  upsertCanonicalLink(canonicalUrl);

  if (meta.jsonLd) {
    let script = document.getElementById(DYNAMIC_JSONLD_ID) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = DYNAMIC_JSONLD_ID;
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify(meta.jsonLd);
  } else {
    clearDynamicJsonLd();
  }
}

const LEVEL_LABELS: Record<string, string> = {
  primary_school: 'Primary School',
  secondary_school: 'Secondary School',
  exam_preparation: 'Exam Preparation',
  skills_vocational: 'Practical Skills',
};

export function getRouteSeo(path: string, params: URLSearchParams): SeoMetadata {
  if (path === '/') {
    return {
      title: DEFAULT_SEO_TITLE,
      description: DEFAULT_SEO_DESCRIPTION,
      canonicalPath: '/',
      ogType: 'website',
    };
  }

  if (path === '/about') {
    return {
      title: 'About Grobaax – Tutor Discovery Across Nigeria',
      description:
        'Learn how Grobaax connects Nigerian primary and secondary students, exam candidates, and skill learners directly with tutors across all 36 states and FCT.',
      canonicalPath: '/about',
      ogType: 'website',
    };
  }

  if (path === '/contact') {
    return {
      title: 'Contact Grobaax – Support & Enquiries',
      description:
        'Contact the Grobaax team via Email, WhatsApp, Telegram, or Phone for help finding tutors, tutor approval, subscriptions, and certificates.',
      canonicalPath: '/contact',
      ogType: 'website',
    };
  }

  if (path === '/search') {
    const exam = (params.get('exam') || '').trim();
    const level = (params.get('level') || '').trim();
    const subject = (params.get('subject') || '').trim();
    const q = (params.get('q') || '').trim();
    const state = (params.get('state') || '').trim();
    const lga = (params.get('lga') || '').trim();
    const city = (params.get('city') || '').trim();

    const topic = exam || subject || LEVEL_LABELS[level] || q || '';
    const location = city || lga || state || 'Nigeria';

    const title = topic
      ? `${topic} Tutors in ${location} | Grobaax`
      : state
        ? `Find Tutors in ${location} | Grobaax`
        : 'Find Tutors in Nigeria | Grobaax';

    const description = topic
      ? `Browse verified ${topic} tutors in ${location} on Grobaax. Compare teaching formats, subjects, and connect directly with tutors on WhatsApp.`
      : `Search primary school, secondary school, JAMB, WAEC, NECO, NABTEB, Common Entrance, BECE, and skill tutors in ${location} on Grobaax.`;

    // Preserve meaningful canonical search parameters for clean landing URLs
    const canonicalParams = new URLSearchParams();
    if (level && LEVEL_LABELS[level]) canonicalParams.set('level', level);
    if (exam) canonicalParams.set('exam', exam);
    if (subject) canonicalParams.set('subject', subject);
    if (state) canonicalParams.set('state', state);
    if (!exam && !level && !subject && q) canonicalParams.set('q', q);
    const qs = canonicalParams.toString();

    return {
      title,
      description,
      canonicalPath: qs ? `/search?${qs}` : '/search',
      ogType: 'website',
    };
  }

  if (path === '/verify' || path.startsWith('/verify/')) {
    return {
      title: 'Verify a Grobaax Certificate | Grobaax',
      description:
        'Check the authenticity of a Grobaax learner certificate using its unique verification code. Fast public verification for parents, schools, and learners.',
      canonicalPath: '/verify',
      ogType: 'website',
      noIndex: path.startsWith('/verify/') && path.length > '/verify/'.length,
    };
  }

  if (path.startsWith('/tutorials/')) {
    return {
      title: 'Tutorial Listing | Grobaax',
      description: DEFAULT_SEO_DESCRIPTION,
      canonicalPath: path,
      ogType: 'article',
    };
  }

  if (path.startsWith('/tutors/')) {
    return {
      title: 'Tutor Profile | Grobaax',
      description: DEFAULT_SEO_DESCRIPTION,
      canonicalPath: path,
      ogType: 'profile',
    };
  }

  // Private, account, auth, exam-taking, tutor-portal, and admin routes should not be indexed
  if (path === '/auth' || path.startsWith('/auth/')) {
    return {
      title: 'Sign In or Create Account | Grobaax',
      description: 'Sign in to your Grobaax learner or tutor account.',
      canonicalPath: path,
      noIndex: true,
    };
  }

  if (path.startsWith('/admin')) {
    return {
      title: 'Admin Console | Grobaax',
      description: 'Grobaax administrative portal.',
      canonicalPath: path,
      noIndex: true,
    };
  }

  if (path === '/tutor' || path.startsWith('/tutor/')) {
    return {
      title: 'Tutor Dashboard | Grobaax',
      description: 'Manage your Grobaax tutor profile, tutorials, learners, and subscription.',
      canonicalPath: path,
      noIndex: true,
    };
  }

  if (path === '/profile' || path.startsWith('/profile/')) {
    return {
      title: 'My Account | Grobaax',
      description: 'Manage your Grobaax learner profile, learning records, exams, and certificates.',
      canonicalPath: path,
      noIndex: true,
    };
  }

  if (path === '/notifications') {
    return {
      title: 'Notifications | Grobaax',
      description: 'View your Grobaax account notifications.',
      canonicalPath: '/notifications',
      noIndex: true,
    };
  }

  if (path.startsWith('/exams/')) {
    return {
      title: 'Examination | Grobaax',
      description: 'Take an assigned Grobaax examination.',
      canonicalPath: path,
      noIndex: true,
    };
  }

  return {
    title: DEFAULT_SEO_TITLE,
    description: DEFAULT_SEO_DESCRIPTION,
    canonicalPath: '/',
    ogType: 'website',
  };
}
