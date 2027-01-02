export type UserRole = 'learner' | 'tutor' | 'admin';
export type AccountStatus = 'active' | 'suspended';
export type TutorApplicationStatus = 'pending' | 'approved' | 'rejected' | 'suspended';
export type TeachingMode = 'online' | 'physical' | 'both';
export type TutorialStatus = 'draft' | 'published' | 'unpublished' | 'inactive_expired' | 'suspended';
export type BillingCycle = 'monthly' | 'quarterly' | 'annual';
export type SubscriptionStatus = 'active' | 'expired' | 'cancelled';
export type ConnectionStatus = 'pending' | 'accepted' | 'declined';
export type LearningStatus = 'active' | 'completed';
export type QuestionType = 'objective' | 'fill_in_gap';
export type CertificateType = 'examination' | 'manual';
export type CertificateStatus = 'valid' | 'revoked';

export type EducationLevel =
  | 'primary_school'
  | 'secondary_school'
  | 'exam_preparation'
  | 'skills_vocational';

export type AcademicTutorStatus = 'current_student' | 'graduate' | 'professional_tutor';

export type LocationScope = 'city' | 'lga' | 'state' | 'anywhere';

export interface UserPublic {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  status: AccountStatus;
  avatarUrl?: string;
  phone?: string;
  state?: string;
  lga?: string;
  city?: string;
  location?: string;
  createdAt: string;
  isApprovedTutor: boolean;
  tutorStatus?: TutorApplicationStatus | null;
  hasActiveSubscription: boolean;
  tutorTutorialCount?: number;
  publishedTutorialCount?: number;
}

export interface TutorProfile {
  id: string;
  userId: string;
  fullName: string;
  avatarUrl?: string;
  phone: string;
  whatsappNumber: string;
  state?: string;
  lga?: string;
  city?: string;
  location: string;
  educationLevels?: EducationLevel[];
  examTypes?: string[];
  academicStatus?: AcademicTutorStatus;
  portfolioUrl?: string;
  bio: string;
  experience: string;
  expertise: string[];
  teachingMode: TeachingMode;
  status: TutorApplicationStatus;
  organizationName?: string;
  logoUrl?: string;
  signatureUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TutorApplication {
  id: string;
  userId: string;
  fullName: string;
  avatarUrl?: string;
  phone: string;
  whatsappNumber: string;
  state?: string;
  lga?: string;
  city?: string;
  location: string;
  educationLevel?: EducationLevel;
  examTypes?: string[];
  academicStatus?: AcademicTutorStatus;
  portfolioUrl?: string;
  bio: string;
  experience: string;
  expertise: string[];
  teachingMode: TeachingMode;
  status: TutorApplicationStatus;
  adminNote?: string;
  submittedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  educationLevel?: EducationLevel;
  description: string;
  iconName: string;
  isPopular: boolean;
  createdAt: string;
}

export interface SubjectItem {
  id: string;
  name: string;
  educationLevel: EducationLevel;
  createdAt: string;
}

export interface ExamTypeItem {
  id: string;
  name: string;
  fullTitle: string;
  description: string;
  createdAt: string;
}

export interface Tutorial {
  id: string;
  tutorProfileId: string;
  tutorUserId: string;
  title: string;
  category: string;
  educationLevel?: EducationLevel;
  examTypes?: string[];
  subject?: string;
  shortDescription: string;
  detailedDescription: string;
  skillsCovered: string[];
  keywords: string[];
  teachingMode: TeachingMode;
  state?: string;
  lga?: string;
  city?: string;
  location: string;
  status: TutorialStatus;
  adminFlagNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TutorialCardView extends Tutorial {
  tutorName: string;
  tutorAvatarUrl?: string;
  tutorLocation: string;
  tutorState?: string;
  tutorLga?: string;
  tutorCity?: string;
  tutorWhatsappNumber: string;
  tutorTeachingMode: TeachingMode;
  tutorBio: string;
  tutorExpertise: string[];
  tutorExperience: string;
  tutorOrganizationName?: string;
  tutorLogoUrl?: string;
  tutorVerified: boolean;
  tutorAcademicStatus?: AcademicTutorStatus;
  matchTier?: 'city' | 'lga' | 'state' | 'other';
  isPaidPlan?: boolean;
  isLockedPreview?: boolean;
  connectionsEnabled?: boolean;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  billingCycle: BillingCycle;
  priceNgn: number;
  durationDays: number;
  maxTutorials?: number;
  features: string[];
  isActive: boolean;
  isRecommended?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionRecord {
  id: string;
  tutorUserId: string;
  tutorProfileId: string;
  planId: string;
  planName: string;
  billingCycle: BillingCycle;
  priceNgn: number;
  maxTutorials?: number;
  status: SubscriptionStatus;
  startedAt: string;
  expiresAt: string;
  lastPaymentRef?: string;
  source: 'paystack' | 'sandbox' | 'admin_manual';
  remindersSent: number[];
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  reference: string;
  tutorUserId: string;
  planId: string;
  planName: string;
  amountNgn: number;
  currency: 'NGN';
  gateway: 'paystack' | 'sandbox' | 'admin_manual';
  status: 'pending' | 'verified' | 'failed';
  authorizationUrl?: string;
  paidAt?: string;
  verifiedAt?: string;
  createdAt: string;
}

export interface TutorLearnerConnection {
  id: string;
  tutorUserId: string;
  tutorProfileId: string;
  tutorName: string;
  learnerUserId: string;
  learnerName: string;
  learnerEmail: string;
  tutorialId?: string;
  tutorialTitle?: string;
  initiatedBy?: 'tutor' | 'learner';
  learnerMessage?: string;
  status: ConnectionStatus;
  invitedAt: string;
  respondedAt?: string;
}

export interface LearningRecord {
  id: string;
  connectionId: string;
  tutorUserId: string;
  tutorProfileId: string;
  tutorName: string;
  learnerUserId: string;
  learnerName: string;
  tutorialId: string;
  tutorialTitle: string;
  status: LearningStatus;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExaminationQuestion {
  id: string;
  examinationId: string;
  orderIndex: number;
  type: QuestionType;
  prompt: string;
  options?: string[];
  correctAnswer?: string;
  acceptableAnswers?: string[];
  marks: number;
}

export interface Examination {
  id: string;
  tutorUserId: string;
  tutorProfileId: string;
  tutorName: string;
  tutorialId: string;
  tutorialTitle: string;
  learningRecordId: string;
  learnerUserId: string;
  learnerName: string;
  title: string;
  description: string;
  passMarkPercent: number;
  durationMinutes?: number;
  maxAttempts: number;
  certificateEnabled: boolean;
  questionCount: number;
  totalMarks: number;
  createdAt: string;
  updatedAt: string;
  questions?: ExaminationQuestion[];
  attemptCount?: number;
  bestResult?: ExaminationResult | null;
  hasCertificate?: boolean;
}

export interface ExaminationResult {
  id: string;
  examinationId: string;
  examinationTitle: string;
  attemptId: string;
  learnerUserId: string;
  learnerName: string;
  tutorUserId: string;
  score: number;
  maxScore: number;
  percentage: number;
  passed: boolean;
  attemptNumber: number;
  gradedAt: string;
}

export interface Certificate {
  id: string;
  certificateNumber: string;
  type: CertificateType;
  status: CertificateStatus;
  tutorUserId: string;
  tutorProfileId: string;
  tutorName: string;
  organizationName?: string;
  tutorLogoUrl?: string;
  tutorSignatureUrl?: string;
  learnerUserId: string;
  learnerName: string;
  tutorialId?: string;
  tutorialTitle: string;
  certificateTitle: string;
  description?: string;
  template: 'classic_blue' | 'modern_minimal' | 'executive_navy';
  examinationId?: string;
  examinationResultId?: string;
  issuedAt: string;
  revokedAt?: string;
  revokeReason?: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  actionRoute?: string;
  createdAt: string;
}

export interface ReportRecord {
  id: string;
  reporterUserId?: string;
  reporterName?: string;
  targetType: 'tutorial' | 'tutor' | 'certificate' | 'user';
  targetId: string;
  targetLabel: string;
  reason: string;
  status: 'open' | 'reviewed' | 'resolved';
  adminNote?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface AuditLog {
  id: string;
  actorUserId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export interface PlatformSettings {
  platformName: string;
  slogan: string;
  primaryColor: string;
  deepColor: string;
  lightColor: string;
  iceColor: string;
  supportEmail: string;
  supportWhatsapp?: string;
  supportTelegram?: string;
  supportPhone?: string;
  supportHours?: string;
  allowReapplyAfterRejection: boolean;
  paystackConfigured: boolean;
  paystackPublicKeyHint?: string;
}

export interface PublicTutorProfileView {
  profile: TutorProfile;
  tutorials: TutorialCardView[];
  learnerCount: number;
  certificateCount: number;
  available: boolean;
  locked?: boolean;
  message?: string;
}
