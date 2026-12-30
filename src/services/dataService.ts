import { apiRequest } from '../lib/api';
import type {
  Category,
  ExamTypeItem,
  LocationScope,
  PublicTutorProfileView,
  SubjectItem,
  TutorialCardView,
} from '../types';

export interface TutorSearchParams {
  q?: string;
  category?: string;
  level?: string;
  exam?: string;
  subject?: string;
  mode?: 'all' | 'online' | 'physical';
  state?: string;
  lga?: string;
  city?: string;
  scope?: LocationScope;
}

export interface TutorSearchResponse {
  tutorials: TutorialCardView[];
  total: number;
  nearbyCount: number;
  expandedOutside: boolean;
}

/**
 * Separated data service layer so the UI can cleanly transition from the local
 * Express backend to Supabase tables, RPCs, and RLS policies without rewriting components.
 */
export const dataService = {
  async searchTutorials(params: TutorSearchParams): Promise<TutorSearchResponse> {
    const query = new URLSearchParams();
    if (params.q?.trim()) query.set('q', params.q.trim());
    if (params.category) query.set('category', params.category);
    if (params.level) query.set('level', params.level);
    if (params.exam) query.set('exam', params.exam);
    if (params.subject) query.set('subject', params.subject);
    if (params.mode && params.mode !== 'all') query.set('mode', params.mode);
    if (params.state) query.set('state', params.state);
    if (params.lga) query.set('lga', params.lga);
    if (params.city) query.set('city', params.city);
    if (params.scope) query.set('scope', params.scope);
    return apiRequest<TutorSearchResponse>(`/api/tutorials?${query.toString()}`);
  },

  async getTutorial(id: string) {
    return apiRequest<{ tutorial: TutorialCardView; moreFromTutor: TutorialCardView[] }>(
      `/api/tutorials/${encodeURIComponent(id)}`
    );
  },

  async getPublicTutor(profileId: string) {
    return apiRequest<PublicTutorProfileView>(`/api/tutors/${encodeURIComponent(profileId)}`);
  },

  async getCatalogTaxonomies() {
    return apiRequest<{
      categories: Array<Category & { tutorialCount: number }>;
      subjects: SubjectItem[];
      examTypes: ExamTypeItem[];
    }>('/api/taxonomies');
  },
};
