import fs from 'node:fs';
import path from 'node:path';
import type {
  AcademicTutorStatus,
  AccountStatus,
  AuditLog,
  Category,
  Certificate,
  EducationLevel,
  ExamTypeItem,
  Examination,
  ExaminationQuestion,
  ExaminationResult,
  LearningRecord,
  NotificationItem,
  PaymentRecord,
  PlatformSettings,
  ReportRecord,
  SubjectItem,
  SubscriptionPlan,
  SubscriptionRecord,
  TutorApplication,
  TutorLearnerConnection,
  TutorProfile,
  Tutorial,
  TutorialCardView,
  UserPublic,
  UserRole,
} from '../src/types';
import {
  EXAM_TYPES,
  PRIMARY_SUBJECTS,
  SECONDARY_SUBJECTS,
  VOCATIONAL_SKILLS,
} from '../src/lib/locations';
import { DATA_DIR, ensureDirectories, generateId } from './security';

export interface UserEntity {
  id: string;
  fullName: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  status: AccountStatus;
  avatarUrl?: string;
  phone?: string;
  state?: string;
  lga?: string;
  city?: string;
  location?: string;
  createdAt: string;
}

export interface ExaminationAttemptEntity {
  id: string;
  examinationId: string;
  learnerUserId: string;
  attemptNumber: number;
  answers: Array<{
    questionId: string;
    answer: string;
  }>;
  startedAt: string;
  submittedAt: string;
}

export interface AdminUserEntity {
  id: string;
  userId: string;
  email: string;
  fullName: string;
  createdAt: string;
  source: 'claimed' | 'env_passcode' | 'demo' | 'supabase_uid';
}

export interface DatabaseSchema {
  users: UserEntity[];
  tutorProfiles: TutorProfile[];
  tutorApplications: TutorApplication[];
  tutorials: Tutorial[];
  categories: Category[];
  subjects: SubjectItem[];
  examTypes: ExamTypeItem[];
  subscriptionPlans: SubscriptionPlan[];
  subscriptions: SubscriptionRecord[];
  payments: PaymentRecord[];
  tutorLearnerConnections: TutorLearnerConnection[];
  learningRecords: LearningRecord[];
  examinations: Examination[];
  examinationQuestions: ExaminationQuestion[];
  examinationAttempts: ExaminationAttemptEntity[];
  examinationResults: ExaminationResult[];
  certificates: Certificate[];
  notifications: NotificationItem[];
  reports: ReportRecord[];
  adminUsers: AdminUserEntity[];
  auditLogs: AuditLog[];
  settings: Omit<PlatformSettings, 'paystackConfigured' | 'paystackPublicKeyHint'>;
}

const DB_FILE = path.resolve(DATA_DIR, 'tichyou-db.json');

function createSeedDatabase(): DatabaseSchema {
  const now = new Date().toISOString();
  const oneYearLater = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
  const daysAgo = (d: number) => new Date(Date.now() - d * 24 * 60 * 60 * 1000).toISOString();

  const categories: Category[] = [
    { id: 'cat_math', name: 'Mathematics', slug: 'mathematics', description: 'Algebra, geometry, calculus, JAMB & WAEC prep', iconName: 'calculator', isPopular: true, createdAt: daysAgo(90) },
    { id: 'cat_design', name: 'Graphic Design', slug: 'graphic-design', description: 'Photoshop, Canva, brand identity, visual layout', iconName: 'palette', isPopular: true, createdAt: daysAgo(90) },
    { id: 'cat_prog', name: 'Programming', slug: 'programming', description: 'Python, JavaScript, problem solving & automation', iconName: 'code', isPopular: true, createdAt: daysAgo(90) },
    { id: 'cat_cook', name: 'Cooking', slug: 'cooking', description: 'Nigerian dishes, continental cuisine & baking', iconName: 'utensils', isPopular: true, createdAt: daysAgo(90) },
    { id: 'cat_web', name: 'Web Development', slug: 'web-development', description: 'HTML, CSS, React, responsive websites', iconName: 'globe', isPopular: true, createdAt: daysAgo(85) },
    { id: 'cat_photo', name: 'Photography', slug: 'photography', description: 'Portrait lighting, smartphone & DSLR editing', iconName: 'camera', isPopular: true, createdAt: daysAgo(85) },
    { id: 'cat_eng', name: 'English Language', slug: 'english-language', description: 'Grammar, essay writing, IELTS & speaking fluency', iconName: 'book', isPopular: true, createdAt: daysAgo(80) },
    { id: 'cat_biz', name: 'Business', slug: 'business', description: 'Bookkeeping, strategy, sales & small business setup', iconName: 'briefcase', isPopular: true, createdAt: daysAgo(80) },
    { id: 'cat_fashion', name: 'Fashion Design', slug: 'fashion-design', description: 'Pattern drafting, sewing & garment finishing', iconName: 'scissors', isPopular: false, createdAt: daysAgo(75) },
    { id: 'cat_music', name: 'Music', slug: 'music', description: 'Piano, guitar, voice training & music theory', iconName: 'music', isPopular: false, createdAt: daysAgo(75) },
    { id: 'cat_mkt', name: 'Digital Marketing', slug: 'digital-marketing', description: 'Social media growth, SEO, content & ads', iconName: 'megaphone', isPopular: false, createdAt: daysAgo(70) },
    { id: 'cat_chem', name: 'Chemistry', slug: 'chemistry', description: 'Organic, inorganic & lab exam preparation', iconName: 'flask', isPopular: false, createdAt: daysAgo(70) },
  ];

  const subscriptionPlans: SubscriptionPlan[] = [
    {
      id: 'plan_monthly',
      name: 'Monthly',
      billingCycle: 'monthly',
      priceNgn: 2000,
      durationDays: 30,
      features: [
        'Publish unlimited tutorials',
        'Public tutor profile & WhatsApp link',
        'Connect learners & mark completions',
        'Create exams & issue certificates',
      ],
      isActive: true,
      isRecommended: false,
      createdAt: daysAgo(90),
      updatedAt: daysAgo(90),
    },
    {
      id: 'plan_quarterly',
      name: 'Quarterly',
      billingCycle: 'quarterly',
      priceNgn: 5000,
      durationDays: 90,
      features: [
        'Publish unlimited tutorials',
        'Save ₦1,000 compared to monthly',
        'Connect learners & mark completions',
        'Create exams & issue certificates',
      ],
      isActive: true,
      isRecommended: true,
      createdAt: daysAgo(90),
      updatedAt: daysAgo(90),
    },
    {
      id: 'plan_annual',
      name: 'Annual',
      billingCycle: 'annual',
      priceNgn: 18000,
      durationDays: 365,
      features: [
        'Publish unlimited tutorials',
        'Save ₦6,000 every year',
        'Connect learners & mark completions',
        'Priority listing support',
      ],
      isActive: true,
      isRecommended: false,
      createdAt: daysAgo(90),
      updatedAt: daysAgo(90),
    },
  ];

  const seedTutors = [
    {
      userId: 'usr_seed_adewale',
      profileId: 'tprof_adewale',
      appId: 'tapp_adewale',
      fullName: 'Mr. Adewale James',
      email: 'adewale.james@grobaax.demo',
      phone: '+2348034561122',
      whatsappNumber: '+2348034561122',
      location: 'Lagos, Nigeria',
      bio: 'I teach secondary school and JAMB Mathematics from beginner to advanced levels using clear, step-by-step methods. Over 8 years helping students pass WAEC, NECO, and UTME with confidence.',
      experience: '8 years classroom & private tutoring',
      expertise: ['Mathematics', 'JAMB Preparation', 'Algebra', 'Geometry'],
      teachingMode: 'both' as const,
      organizationName: 'Adewale Math Studio',
      tutorial: {
        id: 'tut_math_jamb',
        title: 'Secondary School & JAMB Mathematics',
        category: 'Mathematics',
        shortDescription: 'Clear step-by-step coaching in Algebra, Geometry, Trigonometry, and JAMB past questions.',
        detailedDescription:
          'Designed for SS1–SS3 students and exam candidates preparing for WAEC, NECO, and JAMB. Each session focuses on core concepts first, worked examples second, and timed practice questions third so you build genuine speed and accuracy.',
        skillsCovered: ['Algebra & Equations', 'Plane & Circle Geometry', 'Trigonometry', 'Word Problems', 'Exam Time Management'],
        keywords: ['math', 'maths', 'mathematics', 'waec', 'jamb', 'utme', 'algebra', 'geometry', 'calculus'],
        teachingMode: 'both' as const,
        location: 'Lagos, Nigeria',
        createdAt: daysAgo(12),
      },
    },
    {
      userId: 'usr_seed_funmilayo',
      profileId: 'tprof_funmilayo',
      appId: 'tapp_funmilayo',
      fullName: 'Mrs. Funmilayo Segun',
      email: 'funmilayo.segun@grobaax.demo',
      phone: '+2348058129904',
      whatsappNumber: '+2348058129904',
      location: 'Abuja, Nigeria',
      bio: 'Friendly mathematics educator helping primary, junior secondary, and adult learners strengthen fundamentals in arithmetic, fractions, and practical problem solving.',
      experience: '6 years private tutoring',
      expertise: ['Mathematics', 'Arithmetic', 'Foundation Algebra', 'Common Entrance'],
      teachingMode: 'online' as const,
      organizationName: 'BrightSteps Tutoring',
      tutorial: {
        id: 'tut_math_foundation',
        title: 'Mathematics for All Levels',
        category: 'Mathematics',
        shortDescription: 'Patient, practical lessons tailored to learners who want to truly understand numbers.',
        detailedDescription:
          'Whether you are catching up on school topics or preparing for entrance exams, these lessons break every formula into everyday examples without rushing.',
        skillsCovered: ['Fractions & Percentages', 'Linear Equations', 'Ratios & Proportions', 'Data Interpretation'],
        keywords: ['math', 'maths', 'mathematics', 'arithmetic', 'fractions', 'beginner math', 'abuja'],
        teachingMode: 'online' as const,
        location: 'Online',
        createdAt: daysAgo(8),
      },
    },
    {
      userId: 'usr_seed_chidinma',
      profileId: 'tprof_chidinma',
      appId: 'tapp_chidinma',
      fullName: 'Chidinma Okafor',
      email: 'chidinma.okafor@grobaax.demo',
      phone: '+2348123347789',
      whatsappNumber: '+2348123347789',
      location: 'Enugu, Nigeria',
      bio: 'Full-stack software developer mentoring beginners in HTML, CSS, JavaScript, React, and Python through hands-on projects you can actually put in your portfolio.',
      experience: '5 years industry & mentoring experience',
      expertise: ['Web Development', 'Programming', 'JavaScript', 'React', 'Python'],
      teachingMode: 'online' as const,
      organizationName: 'CodeCraft Academy',
      tutorial: {
        id: 'tut_web_dev',
        title: 'Modern Web Development for Beginners',
        category: 'Web Development',
        shortDescription: 'Build responsive websites from scratch using HTML, CSS, JavaScript, and React.',
        detailedDescription:
          'Ideal for complete beginners or career switchers. You will learn layout design, interactive JavaScript logic, Git basics, and how to deploy live websites step by step.',
        skillsCovered: ['HTML5 & Semantics', 'Responsive CSS', 'JavaScript Fundamentals', 'React Components', 'Hosting & Deployment'],
        keywords: ['web development', 'programming', 'coding', 'html', 'css', 'javascript', 'react', 'frontend', 'website'],
        teachingMode: 'online' as const,
        location: 'Online',
        createdAt: daysAgo(6),
      },
    },
    {
      userId: 'usr_seed_ibrahim',
      profileId: 'tprof_ibrahim',
      appId: 'tapp_ibrahim',
      fullName: 'Ibrahim Bello',
      email: 'ibrahim.bello@grobaax.demo',
      phone: '+2347069874410',
      whatsappNumber: '+2347069874410',
      location: 'Kano, Nigeria',
      bio: 'Brand designer helping students, entrepreneurs, and creatives master Canva, Adobe Photoshop, typography, and social media visual design.',
      experience: '7 years brand & print design',
      expertise: ['Graphic Design', 'Logo Design', 'Canva', 'Photoshop'],
      teachingMode: 'both' as const,
      organizationName: 'Bello Visuals',
      tutorial: {
        id: 'tut_graphic_design',
        title: 'Practical Graphic Design & Branding',
        category: 'Graphic Design',
        shortDescription: 'Learn flyers, logos, social media graphics, and color balance using Canva and Photoshop.',
        detailedDescription:
          'Skip heavy theory and focus on real client-style briefs. Learn typography hierarchy, spacing, export settings for print vs. digital, and how to price design work.',
        skillsCovered: ['Typography & Hierarchy', 'Color Pairing', 'Logo Construction', 'Social Media Templates', 'Print Export Setup'],
        keywords: ['graphic design', 'design', 'canva', 'photoshop', 'logo', 'branding', 'flyers'],
        teachingMode: 'both' as const,
        location: 'Kano, Nigeria',
        createdAt: daysAgo(5),
      },
    },
    {
      userId: 'usr_seed_amaka',
      profileId: 'tprof_amaka',
      appId: 'tapp_amaka',
      fullName: 'Chef Amaka Nwosu',
      email: 'amaka.nwosu@grobaax.demo',
      phone: '+2348092236615',
      whatsappNumber: '+2348092236615',
      location: 'Port Harcourt, Nigeria',
      bio: 'Culinary instructor teaching authentic Nigerian meals, continental dishes, pastry fundamentals, and plating for home cooks and food entrepreneurs.',
      experience: '9 years catering & culinary coaching',
      expertise: ['Cooking', 'Baking', 'Nigerian Dishes', 'Food Costing'],
      teachingMode: 'both' as const,
      organizationName: 'Amaka Kitchen Studio',
      tutorial: {
        id: 'tut_cooking_essentials',
        title: 'Nigerian & Continental Cooking Essentials',
        category: 'Cooking',
        shortDescription: 'Master soups, jollof, small chops, sauces, and kitchen prep from scratch.',
        detailedDescription:
          'Hands-on cooking lessons suited for individuals, newlyweds, or aspiring caterers. Covers ingredient selection, seasoning balance, batch prep, and safe food storage.',
        skillsCovered: ['Flavor Layering', 'Signature Nigerian Soups', 'Party Jollof Technique', 'Small Chops & Pastries', 'Kitchen Planning'],
        keywords: ['cooking', 'culinary', 'baking', 'jollof', 'food', 'catering', 'chef', 'recipes'],
        teachingMode: 'both' as const,
        location: 'Port Harcourt, Nigeria',
        createdAt: daysAgo(4),
      },
    },
    {
      userId: 'usr_seed_tunde',
      profileId: 'tprof_tunde',
      appId: 'tapp_tunde',
      fullName: 'Tunde Balogun',
      email: 'tunde.balogun@grobaax.demo',
      phone: '+2348145520091',
      whatsappNumber: '+2348145520091',
      location: 'Ibadan, Nigeria',
      bio: 'Portrait and commercial photographer teaching camera settings, natural lighting, framing, and mobile/Lightroom photo editing.',
      experience: '6 years photography & workshops',
      expertise: ['Photography', 'Photo Editing', 'Lighting', 'Smartphone Content'],
      teachingMode: 'both' as const,
      organizationName: 'Balogun Lenswork',
      tutorial: {
        id: 'tut_photography',
        title: 'Portrait & Smartphone Photography',
        category: 'Photography',
        shortDescription: 'Take sharp, well-lit photos using either a DSLR camera or your everyday smartphone.',
        detailedDescription:
          'Understand exposure, natural window lighting, posing fundamentals, and clean Lightroom editing workflows that give your images a professional look.',
        skillsCovered: ['Composition & Framing', 'Exposure Triangle', 'Natural Lighting', 'Posing Direction', 'Lightroom Editing'],
        keywords: ['photography', 'camera', 'photo', 'editing', 'lightroom', 'portrait', 'smartphone'],
        teachingMode: 'both' as const,
        location: 'Ibadan, Nigeria',
        createdAt: daysAgo(3),
      },
    },
    {
      userId: 'usr_seed_zainab',
      profileId: 'tprof_zainab',
      appId: 'tapp_zainab',
      fullName: 'Zainab Abdullahi',
      email: 'zainab.abdullahi@grobaax.demo',
      phone: '+2348027743308',
      whatsappNumber: '+2348027743308',
      location: 'Kaduna, Nigeria',
      bio: 'Python developer and data analyst teaching beginner programming, Excel automation, and data visualization for students and professionals.',
      experience: '4 years Python & analytics coaching',
      expertise: ['Programming', 'Python', 'Data Analysis', 'Excel'],
      teachingMode: 'online' as const,
      organizationName: 'DataPath Mentoring',
      tutorial: {
        id: 'tut_python_prog',
        title: 'Python Programming from Zero',
        category: 'Programming',
        shortDescription: 'Learn variables, loops, functions, files, and real automation scripts step by step.',
        detailedDescription:
          'A calm, beginner-friendly path into software programming using Python. Practice every concept with short exercises and build a working utility script by the end.',
        skillsCovered: ['Variables & Types', 'Conditions & Loops', 'Functions & Modules', 'Working with CSV/Files', 'Intro to Debugging'],
        keywords: ['programming', 'python', 'coding', 'automation', 'software', 'data analysis', 'beginner'],
        teachingMode: 'online' as const,
        location: 'Online',
        createdAt: daysAgo(2),
      },
    },
    {
      userId: 'usr_seed_kemi',
      profileId: 'tprof_kemi',
      appId: 'tapp_kemi',
      fullName: 'Kemi Adeyemi',
      email: 'kemi.adeyemi@grobaax.demo',
      phone: '+2348184412098',
      whatsappNumber: '+2348184412098',
      location: 'Lagos, Nigeria',
      bio: 'Certified English communication coach helping students and working adults master grammar, essay structure, spoken confidence, and IELTS prep.',
      experience: '7 years English coaching',
      expertise: ['English Language', 'IELTS', 'Public Speaking', 'Business Writing'],
      teachingMode: 'online' as const,
      organizationName: 'ClearVoice English',
      tutorial: {
        id: 'tut_english',
        title: 'English Fluency & Writing Mastery',
        category: 'English Language',
        shortDescription: 'Strengthen grammar, essay writing, vocabulary, and confident everyday speaking.',
        detailedDescription:
          'Focused 1-on-1 or small-group English sessions covering clear sentence construction, professional emails, comprehension strategy, and pronunciation clarity.',
        skillsCovered: ['Grammar Foundations', 'Essay & Email Writing', 'Speaking Fluency', 'IELTS Preparation', 'Reading Comprehension'],
        keywords: ['english', 'english language', 'ielts', 'grammar', 'writing', 'speaking', 'communication'],
        teachingMode: 'online' as const,
        location: 'Online',
        createdAt: daysAgo(1),
      },
    },
  ];

  const users: UserEntity[] = seedTutors.map((t) => ({
    id: t.userId,
    fullName: t.fullName,
    email: t.email,
    passwordHash: 'seed-non-login',
    role: 'tutor',
    status: 'active',
    phone: t.phone,
    location: t.location,
    createdAt: daysAgo(45),
  }));

  const tutorProfiles: TutorProfile[] = seedTutors.map((t) => ({
    id: t.profileId,
    userId: t.userId,
    fullName: t.fullName,
    phone: t.phone,
    whatsappNumber: t.whatsappNumber,
    location: t.location,
    bio: t.bio,
    experience: t.experience,
    expertise: t.expertise,
    teachingMode: t.teachingMode,
    status: 'approved',
    organizationName: t.organizationName,
    createdAt: daysAgo(40),
    updatedAt: daysAgo(5),
  }));

  const tutorApplications: TutorApplication[] = seedTutors.map((t) => ({
    id: t.appId,
    userId: t.userId,
    fullName: t.fullName,
    phone: t.phone,
    whatsappNumber: t.whatsappNumber,
    location: t.location,
    bio: t.bio,
    experience: t.experience,
    expertise: t.expertise,
    teachingMode: t.teachingMode,
    status: 'approved',
    submittedAt: daysAgo(42),
    reviewedAt: daysAgo(40),
    reviewedBy: 'system_seed',
  }));

  const subscriptions: SubscriptionRecord[] = seedTutors.map((t, idx) => ({
    id: `sub_seed_${idx + 1}`,
    tutorUserId: t.userId,
    tutorProfileId: t.profileId,
    planId: 'plan_annual',
    planName: 'Annual',
    billingCycle: 'annual',
    priceNgn: 18000,
    status: 'active',
    startedAt: daysAgo(30),
    expiresAt: oneYearLater,
    lastPaymentRef: `SEED-REF-${idx + 1}`,
    source: 'admin_manual',
    remindersSent: [],
    createdAt: daysAgo(30),
    updatedAt: daysAgo(30),
  }));

  const tutorials: Tutorial[] = seedTutors.map((t) => ({
    id: t.tutorial.id,
    tutorProfileId: t.profileId,
    tutorUserId: t.userId,
    title: t.tutorial.title,
    category: t.tutorial.category,
    shortDescription: t.tutorial.shortDescription,
    detailedDescription: t.tutorial.detailedDescription,
    skillsCovered: t.tutorial.skillsCovered,
    keywords: t.tutorial.keywords,
    teachingMode: t.tutorial.teachingMode,
    location: t.tutorial.location,
    status: 'published',
    createdAt: t.tutorial.createdAt,
    updatedAt: t.tutorial.createdAt,
  }));

  // One sample publicly verifiable certificate for testing the Verify Certificate page
  const certificates: Certificate[] = [
    {
      id: 'cert_sample_math',
      certificateNumber: 'TCH-2026-MATH-8841',
      type: 'examination',
      status: 'valid',
      tutorUserId: 'usr_seed_adewale',
      tutorProfileId: 'tprof_adewale',
      tutorName: 'Mr. Adewale James',
      organizationName: 'Adewale Math Studio',
      learnerUserId: 'usr_sample_learner',
      learnerName: 'Samuel Olatunji',
      tutorialId: 'tut_math_jamb',
      tutorialTitle: 'Secondary School & JAMB Mathematics',
      certificateTitle: 'Certificate of Achievement',
      description: 'Successfully completed the tutorial series and passed the final Mathematics mastery assessment.',
      template: 'classic_blue',
      issuedAt: daysAgo(7),
    },
  ];

  return {
    users,
    tutorProfiles,
    tutorApplications,
    tutorials,
    categories,
    subjects: [],
    examTypes: [],
    subscriptionPlans,
    subscriptions,
    payments: [],
    tutorLearnerConnections: [],
    learningRecords: [],
    examinations: [],
    examinationQuestions: [],
    examinationAttempts: [],
    examinationResults: [],
    certificates,
    notifications: [],
    reports: [],
    adminUsers: [],
    auditLogs: [],
    settings: {
      platformName: 'Grobaax',
      slogan: 'Find Your Tutor. Learn Better. Achieve More.',
      primaryColor: '#1769E8',
      deepColor: '#0B47A1',
      lightColor: '#60A5FA',
      iceColor: '#F5F8FF',
      supportEmail: 'support@grobaax.com',
      allowReapplyAfterRejection: true,
    },
  };
}

let dbInstance: DatabaseSchema | null = null;

export function getDb(): DatabaseSchema {
  if (dbInstance) return dbInstance;
  ensureDirectories();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as DatabaseSchema;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.tutorials)) {
        dbInstance = parsed;
        return dbInstance;
      }
    } catch {
      // Fall back to fresh seed if corrupted
    }
  }
  dbInstance = createSeedDatabase();
  saveDb();
  return dbInstance;
}

export function saveDb(): void {
  if (!dbInstance) return;
  ensureDirectories();
  const tempPath = `${DB_FILE}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(dbInstance, null, 2), 'utf8');
  fs.renameSync(tempPath, DB_FILE);
}

export function addNotification(
  userId: string,
  type: string,
  title: string,
  message: string,
  actionRoute?: string
): NotificationItem {
  const db = getDb();
  const item: NotificationItem = {
    id: generateId('ntf'),
    userId,
    type,
    title,
    message,
    isRead: false,
    actionRoute,
    createdAt: new Date().toISOString(),
  };
  db.notifications.unshift(item);
  // Keep latest 500 notifications overall to stay lean
  if (db.notifications.length > 500) {
    db.notifications = db.notifications.slice(0, 500);
  }
  return item;
}

export function addAuditLog(
  actor: { id: string; fullName: string; role: UserRole },
  action: string,
  entityType: string,
  entityId: string,
  details: string
): void {
  const db = getDb();
  const log: AuditLog = {
    id: generateId('aud'),
    actorUserId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role,
    action,
    entityType,
    entityId,
    details,
    createdAt: new Date().toISOString(),
  };
  db.auditLogs.unshift(log);
  if (db.auditLogs.length > 1000) {
    db.auditLogs = db.auditLogs.slice(0, 1000);
  }
}

export function getActiveSubscription(tutorUserId: string): SubscriptionRecord | null {
  const db = getDb();
  const now = Date.now();
  const subs = db.subscriptions
    .filter((s) => s.tutorUserId === tutorUserId && s.status === 'active')
    .sort((a, b) => new Date(b.expiresAt).getTime() - new Date(a.expiresAt).getTime());
  const active = subs.find((s) => new Date(s.expiresAt).getTime() > now);
  return active || null;
}

export function toPublicUser(user: UserEntity): UserPublic {
  const db = getDb();
  const tutorProfile = db.tutorProfiles.find((t) => t.userId === user.id);
  const latestApp = db.tutorApplications
    .filter((a) => a.userId === user.id)
    .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime())[0];
  const tutorStatus = tutorProfile?.status || latestApp?.status || null;
  const isApprovedTutor = tutorProfile?.status === 'approved';
  const hasActiveSubscription = Boolean(getActiveSubscription(user.id));

  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    status: user.status,
    avatarUrl: user.avatarUrl || tutorProfile?.avatarUrl,
    phone: user.phone,
    state: user.state,
    lga: user.lga,
    city: user.city,
    location: user.location,
    createdAt: user.createdAt,
    isApprovedTutor,
    tutorStatus,
    hasActiveSubscription,
  };
}

/**
 * Automated Subscription Expiry Enforcement & Reminders.
 * Deactivates published tutorials on expiry (without deleting them)
 * and sends threshold reminders (7d, 3d, 1d before expiry).
 */
export function runSubscriptionLifecycleSweep(): { expiredCount: number; remindersSentCount: number } {
  const db = getDb();
  const now = Date.now();
  let expiredCount = 0;
  let remindersSentCount = 0;
  let dirty = false;

  for (const sub of db.subscriptions) {
    if (sub.status !== 'active') continue;
    const expiryMs = new Date(sub.expiresAt).getTime();
    const diffDays = (expiryMs - now) / (1000 * 60 * 60 * 24);

    if (expiryMs <= now) {
      sub.status = 'expired';
      sub.updatedAt = new Date().toISOString();
      expiredCount += 1;
      dirty = true;

      // Deactivate all published tutorials without deleting them
      for (const tut of db.tutorials) {
        if (tut.tutorUserId === sub.tutorUserId && tut.status === 'published') {
          tut.status = 'inactive_expired';
          tut.updatedAt = new Date().toISOString();
        }
      }

      addNotification(
        sub.tutorUserId,
        'subscription_expired',
        'Your subscription has expired',
        `Your ${sub.planName} subscription has ended. Your published tutorials are temporarily hidden and preserved. Renew anytime to reactivate them automatically.`,
        '/tutor/subscription'
      );
      continue;
    }

    // Threshold reminders: 7 days, 3 days, 1 day
    const thresholds = [7, 3, 1];
    for (const dayMark of thresholds) {
      if (diffDays <= dayMark && !sub.remindersSent.includes(dayMark)) {
        sub.remindersSent.push(dayMark);
        sub.updatedAt = new Date().toISOString();
        remindersSentCount += 1;
        dirty = true;
        addNotification(
          sub.tutorUserId,
          'subscription_reminder',
          `Subscription expiring in ${Math.max(1, Math.ceil(diffDays))} day${Math.ceil(diffDays) === 1 ? '' : 's'}`,
          `Renew your ${sub.planName} plan before ${new Date(sub.expiresAt).toLocaleDateString()} to keep your tutorials visible to learners.`,
          '/tutor/subscription'
        );
        break;
      }
    }
  }

  if (dirty) {
    saveDb();
  }
  return { expiredCount, remindersSentCount };
}

export function buildTutorialCardView(tut: Tutorial): TutorialCardView | null {
  const db = getDb();
  const profile = db.tutorProfiles.find((p) => p.id === tut.tutorProfileId);
  if (!profile) return null;
  const user = db.users.find((u) => u.id === profile.userId);
  if (user && user.status === 'suspended') return null;

  return {
    ...tut,
    tutorName: profile.fullName,
    tutorAvatarUrl: profile.avatarUrl || user?.avatarUrl,
    tutorLocation: profile.location,
    tutorState: profile.state,
    tutorLga: profile.lga,
    tutorCity: profile.city,
    tutorWhatsappNumber: profile.whatsappNumber,
    tutorTeachingMode: profile.teachingMode,
    tutorBio: profile.bio,
    tutorExpertise: profile.expertise,
    tutorExperience: profile.experience,
    tutorOrganizationName: profile.organizationName,
    tutorLogoUrl: profile.logoUrl,
    tutorVerified: profile.status === 'approved',
    tutorAcademicStatus: profile.academicStatus,
  };
}

export function getPublicVisibleTutorials(): TutorialCardView[] {
  const db = getDb();
  runSubscriptionLifecycleSweep();
  const results: TutorialCardView[] = [];
  for (const tut of db.tutorials) {
    if (tut.status !== 'published') continue;
    const profile = db.tutorProfiles.find((p) => p.id === tut.tutorProfileId);
    if (!profile || profile.status !== 'approved') continue; // Suspension overrides active subscription
    const activeSub = getActiveSubscription(tut.tutorUserId);
    if (!activeSub) continue;
    const view = buildTutorialCardView(tut);
    if (view) results.push(view);
  }
  return results.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function reactivateEligibleTutorTutorials(tutorUserId: string): number {
  const db = getDb();
  const profile = db.tutorProfiles.find((p) => p.userId === tutorUserId);
  if (!profile || profile.status !== 'approved') return 0; // Suspended tutor cannot have tutorials active
  const user = db.users.find((u) => u.id === tutorUserId);
  if (user && user.status === 'suspended') return 0;

  let count = 0;
  const now = new Date().toISOString();
  for (const tut of db.tutorials) {
    if (tut.tutorUserId === tutorUserId && tut.status === 'inactive_expired') {
      tut.status = 'published';
      tut.updatedAt = now;
      count += 1;
    }
  }
  return count;
}

export function hasAdminConfigured(): { hasClaimedAdmin: boolean; hasEnvPasscode: boolean } {
  const db = getDb();
  const hasClaimedAdmin = db.adminUsers.some((a) => a.source === 'claimed');
  const hasEnvPasscode = Boolean((process.env.ADMIN_PASSCODE || '').trim());
  return { hasClaimedAdmin, hasEnvPasscode };
}

export function isDemoModeEnabled(): boolean {
  return false;
}

export const DEMO_ACCOUNT_IDS = {
  learner: 'usr_demo_learner',
  tutor: 'usr_seed_adewale',
  admin: 'usr_demo_admin',
} as const;

/**
 * Removes all demo/legacy admin accounts and guarantees only the single authorized
 * Supabase Auth UID can hold admin privileges in the local store.
 */
export function enforceSingleAdminUid(allowedAdminUid: string): void {
  const db = getDb();
  const allowedLower = allowedAdminUid.trim().toLowerCase();
  let dirty = false;

  // Delete synthetic demo admin accounts completely
  const beforeUsers = db.users.length;
  db.users = db.users.filter((u) => {
    const isDemoAdmin =
      u.id === DEMO_ACCOUNT_IDS.admin ||
      u.email.toLowerCase() === 'admin.demo@grobaax.com' ||
      (u.role === 'admin' && u.passwordHash === 'seed-non-login' && u.id.toLowerCase() !== allowedLower);
    return !isDemoAdmin;
  });
  if (db.users.length !== beforeUsers) dirty = true;

  // Demote any other non-matching account that somehow had role === 'admin'
  for (const u of db.users) {
    if (u.role === 'admin' && u.id.toLowerCase() !== allowedLower) {
      u.role = 'learner';
      dirty = true;
    }
    // Guarantee demo learner cannot be logged into with a password
    if (u.id === DEMO_ACCOUNT_IDS.learner && u.passwordHash !== 'seed-non-login') {
      u.passwordHash = 'seed-non-login';
      dirty = true;
    }
  }

  const beforeAdmins = db.adminUsers.length;
  db.adminUsers = db.adminUsers.filter((a) => a.userId.toLowerCase() === allowedLower);
  if (db.adminUsers.length !== beforeAdmins) dirty = true;

  if (dirty) saveDb();
}

/**
 * Demo login seeding has been permanently disabled.
 */
export function ensureDemoAccounts(): void {
  // No-op: demo logins are removed from Grobaax.
}

function _unusedEnsureDemoAccountsDisabled(): void {
  if (!isDemoModeEnabled()) return;
  const db = getDb();
  const daysAgo = (d: number) => new Date(Date.now() - d * 24 * 60 * 60 * 1000).toISOString();
  let dirty = false;

  // 1. Demo Learner: Samuel Olatunji
  let learner = db.users.find((u) => u.id === DEMO_ACCOUNT_IDS.learner);
  if (!learner) {
    learner = {
      id: DEMO_ACCOUNT_IDS.learner,
      fullName: 'Samuel Olatunji',
      email: 'learner.demo@grobaax.com',
      passwordHash: 'seed-non-login',
      role: 'learner',
      status: 'active',
      phone: '+2348091112233',
      location: 'Lagos, Nigeria',
      createdAt: daysAgo(25),
    };
    db.users.push(learner);
    dirty = true;
  }

  // 2. Demo Tutor: Mr. Adewale James (existing approved tutor profile with active Annual plan)
  let tutor = db.users.find((u) => u.id === DEMO_ACCOUNT_IDS.tutor);
  if (tutor && tutor.email !== 'tutor.demo@grobaax.com') {
    tutor.email = 'tutor.demo@grobaax.com';
    dirty = true;
  }
  const tutorProfile = db.tutorProfiles.find((p) => p.userId === DEMO_ACCOUNT_IDS.tutor);
  if (tutorProfile && !db.tutorials.some((t) => t.id === 'tut_demo_further_math')) {
    db.tutorials.unshift({
      id: 'tut_demo_further_math',
      tutorProfileId: tutorProfile.id,
      tutorUserId: tutorProfile.userId,
      title: 'Further Mathematics & Calculus Prep',
      category: 'Mathematics',
      shortDescription: 'Draft tutorial covering differentiation, integration, vectors, and mechanics.',
      detailedDescription:
        'A focused preparation track for students taking Further Mathematics in WAEC, NECO, or university entry exams. Edit this draft and publish whenever ready.',
      skillsCovered: ['Differentiation', 'Integration', 'Vectors', 'Matrices', 'Kinematics'],
      keywords: ['further math', 'calculus', 'vectors', 'mathematics'],
      teachingMode: 'online',
      location: 'Online',
      status: 'draft',
      createdAt: daysAgo(3),
      updatedAt: daysAgo(2),
    });
    dirty = true;
  }

  // 3. Demo Admin
  let admin = db.users.find((u) => u.id === DEMO_ACCOUNT_IDS.admin);
  if (!admin) {
    admin = {
      id: DEMO_ACCOUNT_IDS.admin,
      fullName: 'Grobaax Demo Admin',
      email: 'admin.demo@grobaax.com',
      passwordHash: 'seed-non-login',
      role: 'admin',
      status: 'active',
      location: 'Lagos, Nigeria',
      createdAt: daysAgo(30),
    };
    db.users.push(admin);
    dirty = true;
  }
  if (!db.adminUsers.some((a) => a.userId === DEMO_ACCOUNT_IDS.admin)) {
    db.adminUsers.push({
      id: 'admr_demo',
      userId: DEMO_ACCOUNT_IDS.admin,
      email: 'admin.demo@grobaax.com',
      fullName: 'Grobaax Demo Admin',
      createdAt: daysAgo(30),
      source: 'demo',
    });
    dirty = true;
  }

  // Link sample certificate TCH-2026-MATH-8841 to the Demo Learner
  const sampleCert = db.certificates.find((c) => c.id === 'cert_sample_math');
  if (sampleCert && sampleCert.learnerUserId !== DEMO_ACCOUNT_IDS.learner) {
    sampleCert.learnerUserId = DEMO_ACCOUNT_IDS.learner;
    dirty = true;
  }

  // Accepted tutor-learner connection + completed learning record
  if (tutorProfile && !db.tutorLearnerConnections.some((c) => c.id === 'conn_demo_adewale')) {
    db.tutorLearnerConnections.push({
      id: 'conn_demo_adewale',
      tutorUserId: tutorProfile.userId,
      tutorProfileId: tutorProfile.id,
      tutorName: tutorProfile.fullName,
      learnerUserId: DEMO_ACCOUNT_IDS.learner,
      learnerName: learner.fullName,
      learnerEmail: learner.email,
      tutorialId: 'tut_math_jamb',
      tutorialTitle: 'Secondary School & JAMB Mathematics',
      status: 'accepted',
      invitedAt: daysAgo(18),
      respondedAt: daysAgo(17),
    });
    dirty = true;
  }

  if (tutorProfile && !db.learningRecords.some((r) => r.id === 'lrec_demo_adewale')) {
    db.learningRecords.push({
      id: 'lrec_demo_adewale',
      connectionId: 'conn_demo_adewale',
      tutorUserId: tutorProfile.userId,
      tutorProfileId: tutorProfile.id,
      tutorName: tutorProfile.fullName,
      learnerUserId: DEMO_ACCOUNT_IDS.learner,
      learnerName: learner.fullName,
      tutorialId: 'tut_math_jamb',
      tutorialTitle: 'Secondary School & JAMB Mathematics',
      status: 'completed',
      completedAt: daysAgo(5),
      createdAt: daysAgo(17),
      updatedAt: daysAgo(5),
    });
    dirty = true;
  }

  // Pending invitation from Mrs. Funmilayo Segun so Demo Learner can Accept/Decline
  const funmiProfile = db.tutorProfiles.find((p) => p.id === 'tprof_funmilayo');
  if (funmiProfile && !db.tutorLearnerConnections.some((c) => c.id === 'conn_demo_funmilayo')) {
    db.tutorLearnerConnections.push({
      id: 'conn_demo_funmilayo',
      tutorUserId: funmiProfile.userId,
      tutorProfileId: funmiProfile.id,
      tutorName: funmiProfile.fullName,
      learnerUserId: DEMO_ACCOUNT_IDS.learner,
      learnerName: learner.fullName,
      learnerEmail: learner.email,
      tutorialId: 'tut_math_foundation',
      tutorialTitle: 'Mathematics for All Levels',
      status: 'pending',
      invitedAt: daysAgo(1),
    });
    dirty = true;
  }

  // Ready-to-take demo examination (5 questions: 3 objective + 2 fill-in-gap)
  if (tutorProfile && !db.examinations.some((e) => e.id === 'exm_demo_math')) {
    db.examinations.push({
      id: 'exm_demo_math',
      tutorUserId: tutorProfile.userId,
      tutorProfileId: tutorProfile.id,
      tutorName: tutorProfile.fullName,
      tutorialId: 'tut_math_jamb',
      tutorialTitle: 'Secondary School & JAMB Mathematics',
      learningRecordId: 'lrec_demo_adewale',
      learnerUserId: DEMO_ACCOUNT_IDS.learner,
      learnerName: learner.fullName,
      title: 'Algebra & Geometry Checkpoint',
      description: 'Answer all 5 questions to check your understanding and unlock an examination certificate.',
      passMarkPercent: 60,
      durationMinutes: 15,
      maxAttempts: 3,
      certificateEnabled: true,
      questionCount: 5,
      totalMarks: 10,
      createdAt: daysAgo(4),
      updatedAt: daysAgo(4),
    });

    db.examinationQuestions.push(
      {
        id: 'qst_demo_1',
        examinationId: 'exm_demo_math',
        orderIndex: 1,
        type: 'objective',
        prompt: 'What is 5 × 5?',
        options: ['10', '15', '20', '25'],
        correctAnswer: '25',
        marks: 2,
      },
      {
        id: 'qst_demo_2',
        examinationId: 'exm_demo_math',
        orderIndex: 2,
        type: 'objective',
        prompt: 'Solve for x: 2x + 4 = 12',
        options: ['2', '4', '6', '8'],
        correctAnswer: '4',
        marks: 2,
      },
      {
        id: 'qst_demo_3',
        examinationId: 'exm_demo_math',
        orderIndex: 3,
        type: 'objective',
        prompt: 'How many degrees are in a straight angle?',
        options: ['90', '180', '270', '360'],
        correctAnswer: '180',
        marks: 2,
      },
      {
        id: 'qst_demo_4',
        examinationId: 'exm_demo_math',
        orderIndex: 4,
        type: 'fill_in_gap',
        prompt: 'The sum of interior angles in any triangle is ______ degrees.',
        correctAnswer: '180',
        acceptableAnswers: ['180 degrees', 'one hundred and eighty'],
        marks: 2,
      },
      {
        id: 'qst_demo_5',
        examinationId: 'exm_demo_math',
        orderIndex: 5,
        type: 'fill_in_gap',
        prompt: 'A polygon with six sides is called a ______.',
        correctAnswer: 'hexagon',
        acceptableAnswers: ['Hexagon', 'a hexagon'],
        marks: 2,
      }
    );
    dirty = true;
  }

  // Pending tutor applications for Demo Admin review
  if (!db.tutorApplications.some((a) => a.id === 'tapp_demo_david')) {
    if (!db.users.some((u) => u.id === 'usr_demo_applicant_david')) {
      db.users.push({
        id: 'usr_demo_applicant_david',
        fullName: 'David Okonkwo',
        email: 'david.okonkwo@grobaax.demo',
        passwordHash: 'seed-non-login',
        role: 'learner',
        status: 'active',
        phone: '+2348065432109',
        location: 'Lagos, Nigeria',
        createdAt: daysAgo(6),
      });
    }
    db.tutorApplications.unshift({
      id: 'tapp_demo_david',
      userId: 'usr_demo_applicant_david',
      fullName: 'David Okonkwo',
      phone: '+2348065432109',
      whatsappNumber: '+2348065432109',
      location: 'Lagos, Nigeria',
      bio: 'Session guitarist and music teacher helping beginners play chords, worship progressions, and fingerstyle melodies.',
      experience: '5 years private guitar & theory lessons',
      expertise: ['Music', 'Acoustic Guitar', 'Music Theory'],
      teachingMode: 'both',
      status: 'pending',
      submittedAt: daysAgo(2),
    });
    dirty = true;
  }

  if (!db.tutorApplications.some((a) => a.id === 'tapp_demo_sadiya')) {
    if (!db.users.some((u) => u.id === 'usr_demo_applicant_sadiya')) {
      db.users.push({
        id: 'usr_demo_applicant_sadiya',
        fullName: 'Sadiya Musa',
        email: 'sadiya.musa@grobaax.demo',
        passwordHash: 'seed-non-login',
        role: 'learner',
        status: 'active',
        phone: '+2348039988776',
        location: 'Abuja, Nigeria',
        createdAt: daysAgo(5),
      });
    }
    db.tutorApplications.unshift({
      id: 'tapp_demo_sadiya',
      userId: 'usr_demo_applicant_sadiya',
      fullName: 'Sadiya Musa',
      phone: '+2348039988776',
      whatsappNumber: '+2348039988776',
      location: 'Abuja, Nigeria',
      bio: 'Fashion designer teaching pattern drafting, garment cutting, neat finishing, and ready-to-wear tailoring.',
      experience: '7 years fashion studio & apprentice training',
      expertise: ['Fashion Design', 'Pattern Drafting', 'Sewing'],
      teachingMode: 'physical',
      status: 'pending',
      submittedAt: daysAgo(1),
    });
    dirty = true;
  }

  // Open report for Demo Admin review
  if (!db.reports.some((r) => r.id === 'rpt_demo_1')) {
    db.reports.unshift({
      id: 'rpt_demo_1',
      reporterUserId: DEMO_ACCOUNT_IDS.learner,
      reporterName: learner.fullName,
      targetType: 'tutorial',
      targetId: 'tut_english',
      targetLabel: 'English Fluency & Writing Mastery',
      reason: 'Sample report: confirming whether weekend lesson hours are included in the listing description.',
      status: 'open',
      createdAt: daysAgo(1),
    });
    dirty = true;
  }

  // Helpful starter notifications for demo accounts
  if (!db.notifications.some((n) => n.id === 'ntf_demo_learner_1')) {
    db.notifications.unshift(
      {
        id: 'ntf_demo_learner_1',
        userId: DEMO_ACCOUNT_IDS.learner,
        type: 'exam_assigned',
        title: 'New examination assigned',
        message: 'Mr. Adewale James assigned "Algebra & Geometry Checkpoint" (5 questions) for Secondary School & JAMB Mathematics.',
        isRead: false,
        actionRoute: '/profile/exams',
        createdAt: daysAgo(4),
      },
      {
        id: 'ntf_demo_learner_2',
        userId: DEMO_ACCOUNT_IDS.learner,
        type: 'connection_invite',
        title: 'New tutor connection request',
        message: 'Mrs. Funmilayo Segun invited you to connect for "Mathematics for All Levels".',
        isRead: false,
        actionRoute: '/profile/learning',
        createdAt: daysAgo(1),
      }
    );
    dirty = true;
  }

  if (!db.notifications.some((n) => n.id === 'ntf_demo_tutor_1')) {
    db.notifications.unshift({
      id: 'ntf_demo_tutor_1',
      userId: DEMO_ACCOUNT_IDS.tutor,
      type: 'application_approved',
      title: 'Welcome to your demo Tutor Dashboard',
      message: 'Explore your tutorials, connected learners, examination builder, and certificate generator.',
      isRead: false,
      actionRoute: '/tutor/learners',
      createdAt: daysAgo(2),
    });
    dirty = true;
  }

  if (dirty) {
    saveDb();
  }
}

/**
 * Idempotently upgrades existing data/tichyou-db.json records with Nigerian
 * educational taxonomies, structured locations (State/LGA/City), and academic
 * tutors covering Primary, Secondary, and JAMB/WAEC/NECO/NABTEB/BECE/Common Entrance.
 */
export function ensureEducationalTaxonomyAndLocations(): void {
  const db = getDb();
  const daysAgo = (d: number) => new Date(Date.now() - d * 24 * 60 * 60 * 1000).toISOString();
  const oneYearLater = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
  let dirty = false;

  // 1. Update platform brand name, slogan & background color token if still legacy
  if (!db.settings.platformName || db.settings.platformName === 'Tichyou') {
    db.settings.platformName = 'Grobaax';
    dirty = true;
  }
  if (db.settings.supportEmail === 'support@tichyou.com') {
    db.settings.supportEmail = 'support@grobaax.com';
    dirty = true;
  }
  if (db.settings.slogan === 'Learn Anything. Find Anyone Who Can Teach.') {
    db.settings.slogan = 'Find Your Tutor. Learn Better. Achieve More.';
    dirty = true;
  }
  if (db.settings.iceColor !== '#F5F8FF') {
    db.settings.iceColor = '#F5F8FF';
    dirty = true;
  }

  // Idempotently update legacy Tichyou references in existing users, admins, notifications, and certificates
  for (const u of db.users) {
    if (u.fullName === 'Tichyou Demo Admin') {
      u.fullName = 'Grobaax Demo Admin';
      dirty = true;
    } else if (u.fullName === 'Tichyou Administrator') {
      u.fullName = 'Grobaax Administrator';
      dirty = true;
    }
    if (u.email.endsWith('@tichyou.com') || u.email.endsWith('@tichyou.demo')) {
      u.email = u.email.replace('@tichyou.com', '@grobaax.com').replace('@tichyou.demo', '@grobaax.demo');
      dirty = true;
    }
  }
  for (const a of db.adminUsers) {
    if (a.fullName === 'Tichyou Demo Admin') {
      a.fullName = 'Grobaax Demo Admin';
      dirty = true;
    } else if (a.fullName === 'Tichyou Administrator') {
      a.fullName = 'Grobaax Administrator';
      dirty = true;
    }
    if (a.email.endsWith('@tichyou.com')) {
      a.email = a.email.replace('@tichyou.com', '@grobaax.com');
      dirty = true;
    }
  }
  for (const n of db.notifications) {
    if (n.title.includes('Tichyou')) {
      n.title = n.title.replace(/Tichyou/g, 'Grobaax');
      dirty = true;
    }
    if (n.message.includes('Tichyou')) {
      n.message = n.message.replace(/Tichyou/g, 'Grobaax');
      dirty = true;
    }
  }
  for (const c of db.certificates) {
    if (c.description && c.description.includes('Tichyou')) {
      c.description = c.description.replace(/Tichyou/g, 'Grobaax');
      dirty = true;
    }
  }

  // 2. Ensure taxonomy arrays exist
  if (!Array.isArray(db.subjects)) {
    db.subjects = [];
    dirty = true;
  }
  if (!Array.isArray(db.examTypes)) {
    db.examTypes = [];
    dirty = true;
  }
  // Purge legacy Higher Institution records from existing DB file idempotently
  const rawDb = db as unknown as Record<string, unknown>;
  if ('institutions' in rawDb) {
    delete rawDb.institutions;
    dirty = true;
  }
  if ('departments' in rawDb) {
    delete rawDb.departments;
    dirty = true;
  }
  const removedTutorIds = new Set(['usr_seed_tobiloba', 'usr_seed_blessing', 'usr_seed_musa']);
  const removedProfileIds = new Set(['tprof_tobiloba', 'tprof_blessing', 'tprof_musa']);
  const removedTutorialIds = new Set(['tut_ui_cs_maths', 'tut_poly_accounting', 'tut_coe_education']);
  const removedSubIds = new Set(['sub_seed_hi_uni', 'sub_seed_hi_poly', 'sub_seed_hi_coe']);

  const beforeCats = db.categories.length;
  db.categories = db.categories.filter(
    (c) =>
      c.id !== 'cat_hi' &&
      c.name.toLowerCase() !== 'higher institution' &&
      (c.educationLevel as string | undefined) !== 'higher_institution'
  );
  if (db.categories.length !== beforeCats) dirty = true;

  const beforeTuts = db.tutorials.length;
  db.tutorials = db.tutorials.filter(
    (t) =>
      !removedTutorialIds.has(t.id) &&
      (t.educationLevel as string | undefined) !== 'higher_institution' &&
      t.category.toLowerCase() !== 'higher institution'
  );
  if (db.tutorials.length !== beforeTuts) dirty = true;

  const beforeProfs = db.tutorProfiles.length;
  db.tutorProfiles = db.tutorProfiles.filter((p) => !removedProfileIds.has(p.id));
  if (db.tutorProfiles.length !== beforeProfs) dirty = true;
  for (const p of db.tutorProfiles) {
    if (Array.isArray(p.educationLevels)) {
      const next = p.educationLevels.filter((lvl) => (lvl as string) !== 'higher_institution');
      if (next.length !== p.educationLevels.length) {
        p.educationLevels = next;
        dirty = true;
      }
    }
  }

  const beforeApps = db.tutorApplications.length;
  db.tutorApplications = db.tutorApplications.filter(
    (a) =>
      !removedTutorIds.has(a.userId) &&
      (a.educationLevel as string | undefined) !== 'higher_institution'
  );
  if (db.tutorApplications.length !== beforeApps) dirty = true;

  const beforeUsers = db.users.length;
  db.users = db.users.filter((u) => !removedTutorIds.has(u.id));
  if (db.users.length !== beforeUsers) dirty = true;

  const beforeSubs = db.subscriptions.length;
  db.subscriptions = db.subscriptions.filter((s) => !removedSubIds.has(s.id));
  if (db.subscriptions.length !== beforeSubs) dirty = true;

  // Seed subjects
  if (db.subjects.length === 0) {
    let idx = 1;
    for (const name of PRIMARY_SUBJECTS) {
      db.subjects.push({ id: `sub_pri_${idx++}`, name, educationLevel: 'primary_school', createdAt: daysAgo(60) });
    }
    idx = 1;
    for (const name of SECONDARY_SUBJECTS) {
      db.subjects.push({ id: `sub_sec_${idx++}`, name, educationLevel: 'secondary_school', createdAt: daysAgo(60) });
    }
    idx = 1;
    for (const name of VOCATIONAL_SKILLS) {
      db.subjects.push({ id: `sub_skl_${idx++}`, name, educationLevel: 'skills_vocational', createdAt: daysAgo(60) });
    }
    dirty = true;
  }

  // Seed exam types
  if (db.examTypes.length === 0) {
    for (const exam of EXAM_TYPES) {
      db.examTypes.push({
        id: `ext_${exam.id}`,
        name: exam.name,
        fullTitle: exam.fullTitle,
        description: exam.description,
        createdAt: daysAgo(60),
      });
    }
    dirty = true;
  }

  // 3. Ensure core educational categories exist (Primary, Secondary & Exam Prep)
  const coreAcademicCats: Array<{ id: string; name: string; slug: string; educationLevel: EducationLevel; description: string; iconName: string; isPopular: boolean }> = [
    { id: 'cat_phys', name: 'Physics', slug: 'physics', educationLevel: 'secondary_school', description: 'Mechanics, waves, electricity, WAEC & JAMB Physics', iconName: 'book', isPopular: true },
    { id: 'cat_bio', name: 'Biology', slug: 'biology', educationLevel: 'secondary_school', description: 'Genetics, ecology, human biology & exam prep', iconName: 'book', isPopular: true },
    { id: 'cat_econ', name: 'Economics', slug: 'economics', educationLevel: 'secondary_school', description: 'Micro, macro, demand & supply, WAEC/JAMB', iconName: 'briefcase', isPopular: true },
    { id: 'cat_gov', name: 'Government', slug: 'government', educationLevel: 'secondary_school', description: 'Nigerian government, politics & civics', iconName: 'book', isPopular: false },
    { id: 'cat_lit', name: 'Literature', slug: 'literature', educationLevel: 'secondary_school', description: 'Prose, drama, poetry & literary analysis', iconName: 'book', isPopular: false },
    { id: 'cat_pri', name: 'Primary School', slug: 'primary-school', educationLevel: 'primary_school', description: 'Foundational primary subjects and Common Entrance prep', iconName: 'book', isPopular: true },
  ];
  for (const c of coreAcademicCats) {
    if (!db.categories.some((existing) => existing.name.toLowerCase() === c.name.toLowerCase())) {
      db.categories.push({ ...c, createdAt: daysAgo(50) });
      dirty = true;
    }
  }

  // Assign educationLevel to existing categories where missing
  for (const cat of db.categories) {
    if (!cat.educationLevel) {
      const n = cat.name.toLowerCase();
      if (['mathematics', 'english language', 'chemistry', 'physics', 'biology', 'economics', 'government', 'literature'].includes(n)) {
        cat.educationLevel = 'secondary_school';
      } else if (n.includes('primary')) {
        cat.educationLevel = 'primary_school';
      } else {
        cat.educationLevel = 'skills_vocational';
      }
      dirty = true;
    }
  }

  // 4. Structured locations & metadata for existing seeded users/profiles/tutorials
  const locPatches: Array<{
    userId: string;
    state: string;
    lga: string;
    city: string;
    educationLevels: EducationLevel[];
    examTypes: string[];
    academicStatus: AcademicTutorStatus;
    subject: string;
    tutorialId?: string;
    tutorialLevel?: EducationLevel;
  }> = [
    {
      userId: 'usr_seed_adewale',
      state: 'Lagos',
      lga: 'Ikeja',
      city: 'Ikeja',
      educationLevels: ['exam_preparation', 'secondary_school'],
      examTypes: ['JAMB / UTME', 'WAEC', 'NECO'],
      academicStatus: 'professional_tutor',
      subject: 'Mathematics',
      tutorialId: 'tut_math_jamb',
      tutorialLevel: 'exam_preparation',
    },
    {
      userId: 'usr_seed_funmilayo',
      state: 'FCT',
      lga: 'Abuja Municipal (AMAC)',
      city: 'Wuse',
      educationLevels: ['primary_school', 'exam_preparation'],
      examTypes: ['Common Entrance', 'BECE / Junior WAEC'],
      academicStatus: 'professional_tutor',
      subject: 'Primary Mathematics',
      tutorialId: 'tut_math_foundation',
      tutorialLevel: 'primary_school',
    },
    {
      userId: 'usr_seed_kemi',
      state: 'Lagos',
      lga: 'Surulere',
      city: 'Surulere',
      educationLevels: ['secondary_school', 'exam_preparation'],
      examTypes: ['BECE / Junior WAEC', 'WAEC', 'NECO'],
      academicStatus: 'professional_tutor',
      subject: 'English Language',
      tutorialId: 'tut_english',
      tutorialLevel: 'secondary_school',
    },
    {
      userId: 'usr_seed_chidinma',
      state: 'Enugu',
      lga: 'Nsukka',
      city: 'Nsukka',
      educationLevels: ['skills_vocational'],
      examTypes: [],
      academicStatus: 'graduate',
      subject: 'Web Development',
      tutorialId: 'tut_web_dev',
      tutorialLevel: 'skills_vocational',
    },
    {
      userId: 'usr_seed_ibrahim',
      state: 'Kano',
      lga: 'Nassarawa',
      city: 'Kano',
      educationLevels: ['skills_vocational'],
      examTypes: [],
      academicStatus: 'graduate',
      subject: 'Graphic Design',
      tutorialId: 'tut_graphic_design',
      tutorialLevel: 'skills_vocational',
    },
    {
      userId: 'usr_seed_amaka',
      state: 'Rivers',
      lga: 'Port Harcourt',
      city: 'GRA Phase 2',
      educationLevels: ['skills_vocational'],
      examTypes: [],
      academicStatus: 'professional_tutor',
      subject: 'Cooking',
      tutorialId: 'tut_cooking_essentials',
      tutorialLevel: 'skills_vocational',
    },
    {
      userId: 'usr_seed_tunde',
      state: 'Oyo',
      lga: 'Ibadan South-West',
      city: 'Ring Road',
      educationLevels: ['skills_vocational'],
      examTypes: [],
      academicStatus: 'professional_tutor',
      subject: 'Photography',
      tutorialId: 'tut_photography',
      tutorialLevel: 'skills_vocational',
    },
    {
      userId: 'usr_seed_zainab',
      state: 'Kaduna',
      lga: 'Kaduna North',
      city: 'Ungwan Rimi',
      educationLevels: ['skills_vocational'],
      examTypes: [],
      academicStatus: 'graduate',
      subject: 'Programming',
      tutorialId: 'tut_python_prog',
      tutorialLevel: 'skills_vocational',
    },
  ];

  for (const patch of locPatches) {
    const publicLoc = `${patch.city}, ${patch.lga}, ${patch.state}`;
    const user = db.users.find((u) => u.id === patch.userId);
    if (user && (!user.state || !user.lga || !user.city)) {
      user.state = patch.state;
      user.lga = patch.lga;
      user.city = patch.city;
      user.location = publicLoc;
      dirty = true;
    }
    const profile = db.tutorProfiles.find((p) => p.userId === patch.userId);
    if (profile) {
      if (!profile.state || !profile.lga || !profile.city) {
        profile.state = patch.state;
        profile.lga = patch.lga;
        profile.city = patch.city;
        profile.location = publicLoc;
        dirty = true;
      }
      if (!profile.educationLevels || profile.educationLevels.length === 0) {
        profile.educationLevels = patch.educationLevels;
        dirty = true;
      }
      if (!profile.examTypes) {
        profile.examTypes = patch.examTypes;
        dirty = true;
      }
      if (!profile.academicStatus) {
        profile.academicStatus = patch.academicStatus;
        dirty = true;
      }
    }
    if (patch.tutorialId) {
      const tut = db.tutorials.find((t) => t.id === patch.tutorialId);
      if (tut) {
        if (!tut.educationLevel) {
          tut.educationLevel = patch.tutorialLevel;
          dirty = true;
        }
        if (!tut.examTypes && patch.examTypes.length > 0) {
          tut.examTypes = patch.examTypes;
          dirty = true;
        }
        if (!tut.subject) {
          tut.subject = patch.subject;
          dirty = true;
        }
        if (!tut.state || !tut.lga || !tut.city) {
          tut.state = patch.state;
          tut.lga = patch.lga;
          tut.city = patch.city;
          if (tut.location !== 'Online') tut.location = publicLoc;
          dirty = true;
        }
      }
    }
  }

  // Also patch the draft Further Math tutorial if present
  const draftFurther = db.tutorials.find((t) => t.id === 'tut_demo_further_math');
  if (draftFurther && !draftFurther.educationLevel) {
    draftFurther.educationLevel = 'exam_preparation';
    draftFurther.examTypes = ['WAEC', 'NECO', 'JAMB / UTME'];
    draftFurther.subject = 'Further Mathematics';
    draftFurther.state = 'Lagos';
    draftFurther.lga = 'Ikeja';
    draftFurther.city = 'Ikeja';
    dirty = true;
  }

  // Set Demo Learner location to Ikeja, Lagos so Nearby Tutors works out of the box
  const demoLearner = db.users.find((u) => u.id === DEMO_ACCOUNT_IDS.learner);
  if (demoLearner && (!demoLearner.state || !demoLearner.lga || !demoLearner.city)) {
    demoLearner.state = 'Lagos';
    demoLearner.lga = 'Ikeja';
    demoLearner.city = 'Ikeja';
    demoLearner.location = 'Ikeja, Ikeja, Lagos';
    dirty = true;
  }

  // 5. Seed additional Nigerian primary, secondary & exam-prep tutors idempotently
  const newAcademicTutors: Array<{
    userId: string;
    profileId: string;
    appId: string;
    subId: string;
    fullName: string;
    email: string;
    phone: string;
    state: string;
    lga: string;
    city: string;
    educationLevels: EducationLevel[];
    examTypes: string[];
    academicStatus: AcademicTutorStatus;
    bio: string;
    experience: string;
    expertise: string[];
    teachingMode: 'online' | 'physical' | 'both';
    organizationName: string;
    tutorial: {
      id: string;
      title: string;
      category: string;
      subject: string;
      educationLevel: EducationLevel;
      examTypes: string[];
      shortDescription: string;
      detailedDescription: string;
      skillsCovered: string[];
      keywords: string[];
      teachingMode: 'online' | 'physical' | 'both';
      daysAgo: number;
    };
  }> = [
    {
      userId: 'usr_seed_chukwuemeka',
      profileId: 'tprof_chukwuemeka',
      appId: 'tapp_chukwuemeka',
      subId: 'sub_seed_phys_1',
      fullName: 'Engr. Chukwuemeka Eze',
      email: 'chukwuemeka.eze@grobaax.demo',
      phone: '+2348037712209',
      state: 'Enugu',
      lga: 'Enugu North',
      city: 'Independence Layout',
      educationLevels: ['secondary_school', 'exam_preparation'],
      examTypes: ['WAEC', 'NECO', 'JAMB / UTME'],
      academicStatus: 'professional_tutor',
      bio: 'Mechanical engineer and Physics educator simplifying mechanics, electricity, optics, and past question derivations for SS1–SS3 students and exam candidates.',
      experience: '9 years WAEC & JAMB Physics coaching',
      expertise: ['Physics', 'Mechanics', 'Electricity', 'WAEC Preparation'],
      teachingMode: 'both',
      organizationName: 'Eze Science Tutors',
      tutorial: {
        id: 'tut_physics_waec',
        title: 'WAEC, NECO & JAMB Physics Mastery',
        category: 'Physics',
        subject: 'Physics',
        educationLevel: 'exam_preparation',
        examTypes: ['WAEC', 'NECO', 'JAMB / UTME'],
        shortDescription: 'Worked calculations, practical physics notes, and timed past question drills.',
        detailedDescription:
          'Covers kinematics, Newton laws, work and energy, heat, sound, light, and basic circuits with exam-marking schemes explained clearly.',
        skillsCovered: ['Mechanics & Motion', 'Waves & Optics', 'Electricity & Magnetism', 'WAEC Practicals', 'CBT Calculations'],
        keywords: ['physics', 'waec', 'neco', 'jamb', 'utme', 'science', 'enugu'],
        teachingMode: 'both',
        daysAgo: 10,
      },
    },
    {
      userId: 'usr_seed_hauwa',
      profileId: 'tprof_hauwa',
      appId: 'tapp_hauwa',
      subId: 'sub_seed_chem_1',
      fullName: 'Dr. Hauwa Abdullahi',
      email: 'hauwa.abdullahi@grobaax.demo',
      phone: '+2348062248811',
      state: 'Kano',
      lga: 'Tarauni',
      city: 'Tarauni',
      educationLevels: ['secondary_school', 'exam_preparation'],
      examTypes: ['WAEC', 'NABTEB', 'NECO'],
      academicStatus: 'professional_tutor',
      bio: 'Chemistry and Biology tutor helping science students understand stoichiometry, organic chemistry, cell biology, and exam practicals without cramming.',
      experience: '10 years science exam preparation',
      expertise: ['Chemistry', 'Biology', 'Organic Chemistry', 'NABTEB Preparation'],
      teachingMode: 'both',
      organizationName: 'Northern Science Hub',
      tutorial: {
        id: 'tut_chem_bio_nabteb',
        title: 'Chemistry & Biology for WAEC & NABTEB',
        category: 'Chemistry',
        subject: 'Chemistry',
        educationLevel: 'exam_preparation',
        examTypes: ['WAEC', 'NABTEB', 'NECO'],
        shortDescription: 'Clear chemical equations, titration guides, genetics, and exam revision plans.',
        detailedDescription:
          'Built for senior secondary and technical college students preparing for WAEC, NECO, and NABTEB science papers with simple visual memory aids.',
        skillsCovered: ['Stoichiometry & Moles', 'Organic Chemistry', 'Titration & Lab Notes', 'Genetics & Ecology', 'Past Paper Strategy'],
        keywords: ['chemistry', 'biology', 'nabteb', 'waec', 'neco', 'science', 'kano'],
        teachingMode: 'both',
        daysAgo: 9,
      },
    },
    {
      userId: 'usr_seed_femi',
      profileId: 'tprof_femi',
      appId: 'tapp_femi',
      subId: 'sub_seed_ikeja_pri',
      fullName: 'Mr. Femi Adesina',
      email: 'femi.adesina@grobaax.demo',
      phone: '+2348023319944',
      state: 'Lagos',
      lga: 'Ikeja',
      city: 'Ogba',
      educationLevels: ['primary_school', 'exam_preparation'],
      examTypes: ['Common Entrance', 'BECE / Junior WAEC'],
      academicStatus: 'professional_tutor',
      bio: 'Experienced Lagos primary & junior secondary educator specializing in Basic Science, Primary Maths, Verbal & Quantitative Reasoning, and Common Entrance prep.',
      experience: '7 years primary & entrance exam tutoring',
      expertise: ['Primary Mathematics', 'Basic Science', 'Reading and Writing', 'Common Entrance'],
      teachingMode: 'both',
      organizationName: 'Ikeja Bright Minds',
      tutorial: {
        id: 'tut_ikeja_common_entrance',
        title: 'Primary School & Common Entrance Prep',
        category: 'Primary School',
        subject: 'Basic Science',
        educationLevel: 'primary_school',
        examTypes: ['Common Entrance', 'BECE / Junior WAEC'],
        shortDescription: 'Structured coaching in Primary Maths, English, Basic Science, and Verbal Reasoning.',
        detailedDescription:
          'Ideal for Primary 4–6 pupils preparing for National and State Common Entrance examinations as well as JSS1–JSS3 foundational support in Ikeja and online.',
        skillsCovered: ['Quantitative Reasoning', 'Verbal Reasoning', 'Primary Mathematics', 'Basic Science', 'Reading Comprehension'],
        keywords: ['primary', 'common entrance', 'basic science', 'ikeja', 'lagos', 'ogba', 'bece', 'junior waec'],
        teachingMode: 'both',
        daysAgo: 4,
      },
    },
  ];

  for (const t of newAcademicTutors) {
    const publicLoc = `${t.city}, ${t.lga}, ${t.state}`;
    if (!db.users.some((u) => u.id === t.userId)) {
      db.users.push({
        id: t.userId,
        fullName: t.fullName,
        email: t.email,
        passwordHash: 'seed-non-login',
        role: 'tutor',
        status: 'active',
        phone: t.phone,
        state: t.state,
        lga: t.lga,
        city: t.city,
        location: publicLoc,
        createdAt: daysAgo(35),
      });
      dirty = true;
    }
    if (!db.tutorProfiles.some((p) => p.id === t.profileId)) {
      db.tutorProfiles.push({
        id: t.profileId,
        userId: t.userId,
        fullName: t.fullName,
        phone: t.phone,
        whatsappNumber: t.phone,
        state: t.state,
        lga: t.lga,
        city: t.city,
        location: publicLoc,
        educationLevels: t.educationLevels,
        examTypes: t.examTypes,
        academicStatus: t.academicStatus,
        bio: t.bio,
        experience: t.experience,
        expertise: t.expertise,
        teachingMode: t.teachingMode,
        status: 'approved',
        organizationName: t.organizationName,
        createdAt: daysAgo(34),
        updatedAt: daysAgo(4),
      });
      dirty = true;
    }
    if (!db.tutorApplications.some((a) => a.id === t.appId)) {
      db.tutorApplications.push({
        id: t.appId,
        userId: t.userId,
        fullName: t.fullName,
        phone: t.phone,
        whatsappNumber: t.phone,
        state: t.state,
        lga: t.lga,
        city: t.city,
        location: publicLoc,
        educationLevel: t.educationLevels[0],
        examTypes: t.examTypes,
        academicStatus: t.academicStatus,
        bio: t.bio,
        experience: t.experience,
        expertise: t.expertise,
        teachingMode: t.teachingMode,
        status: 'approved',
        submittedAt: daysAgo(35),
        reviewedAt: daysAgo(34),
        reviewedBy: 'system_seed',
      });
      dirty = true;
    }
    if (!db.subscriptions.some((s) => s.id === t.subId)) {
      db.subscriptions.push({
        id: t.subId,
        tutorUserId: t.userId,
        tutorProfileId: t.profileId,
        planId: 'plan_annual',
        planName: 'Annual',
        billingCycle: 'annual',
        priceNgn: 18000,
        status: 'active',
        startedAt: daysAgo(20),
        expiresAt: oneYearLater,
        lastPaymentRef: `SEED-REF-${t.subId}`,
        source: 'admin_manual',
        remindersSent: [],
        createdAt: daysAgo(20),
        updatedAt: daysAgo(20),
      });
      dirty = true;
    }
    if (!db.tutorials.some((tut) => tut.id === t.tutorial.id)) {
      db.tutorials.push({
        id: t.tutorial.id,
        tutorProfileId: t.profileId,
        tutorUserId: t.userId,
        title: t.tutorial.title,
        category: t.tutorial.category,
        educationLevel: t.tutorial.educationLevel,
        examTypes: t.tutorial.examTypes,
        subject: t.tutorial.subject,
        shortDescription: t.tutorial.shortDescription,
        detailedDescription: t.tutorial.detailedDescription,
        skillsCovered: t.tutorial.skillsCovered,
        keywords: t.tutorial.keywords,
        teachingMode: t.tutorial.teachingMode,
        state: t.state,
        lga: t.lga,
        city: t.city,
        location: publicLoc,
        status: 'published',
        createdAt: daysAgo(t.tutorial.daysAgo),
        updatedAt: daysAgo(t.tutorial.daysAgo),
      });
      dirty = true;
    }
  }

  // Upgrade pending demo applications with structured locations & academic categories
  const davidApp = db.tutorApplications.find((a) => a.id === 'tapp_demo_david');
  if (davidApp && !davidApp.state) {
    davidApp.state = 'Lagos';
    davidApp.lga = 'Lagos Mainland';
    davidApp.city = 'Yaba';
    davidApp.location = 'Yaba, Lagos Mainland, Lagos';
    davidApp.educationLevel = 'skills_vocational';
    davidApp.academicStatus = 'graduate';
    dirty = true;
  }
  const sadiyaApp = db.tutorApplications.find((a) => a.id === 'tapp_demo_sadiya');
  if (sadiyaApp && !sadiyaApp.state) {
    sadiyaApp.state = 'FCT';
    sadiyaApp.lga = 'Abuja Municipal (AMAC)';
    sadiyaApp.city = 'Gwarinpa';
    sadiyaApp.location = 'Gwarinpa, Abuja Municipal (AMAC), FCT';
    sadiyaApp.educationLevel = 'skills_vocational';
    sadiyaApp.academicStatus = 'professional_tutor';
    dirty = true;
  }

  if (dirty) {
    saveDb();
  }
}
