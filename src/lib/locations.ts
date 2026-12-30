import {
  NIGERIA_LOCATIONS,
  type NigeriaLgaData,
  type NigeriaStateData,
} from './nigeriaLocationsData';

export { NIGERIA_LOCATIONS, type NigeriaLgaData, type NigeriaStateData };

export function getStateNames(): string[] {
  return NIGERIA_LOCATIONS.map((s) => s.name);
}

export function getLgasForState(stateName: string): string[] {
  const norm = (stateName || '').trim().toLowerCase();
  const lookup = norm === 'fct (abuja)' || norm === 'federal capital territory' ? 'fct' : norm;
  const found = NIGERIA_LOCATIONS.find((s) => s.name.toLowerCase() === lookup);
  return found ? found.lgas.map((l) => l.name) : [];
}

export function getCitiesForLga(stateName: string, lgaName: string): string[] {
  const norm = (stateName || '').trim().toLowerCase();
  const lookup = norm === 'fct (abuja)' || norm === 'federal capital territory' ? 'fct' : norm;
  const state = NIGERIA_LOCATIONS.find((s) => s.name.toLowerCase() === lookup);
  if (!state) return [];
  const lga = state.lgas.find(
    (l) => l.name.toLowerCase() === (lgaName || '').trim().toLowerCase()
  );
  return lga ? lga.cities : [];
}

export function getCitiesForState(stateName: string): string[] {
  const norm = (stateName || '').trim().toLowerCase();
  const lookup = norm === 'fct (abuja)' || norm === 'federal capital territory' ? 'fct' : norm;
  const state = NIGERIA_LOCATIONS.find((s) => s.name.toLowerCase() === lookup);
  return state ? state.cities : [];
}

export const EDUCATION_LEVELS = [
  { id: 'primary_school', label: 'Primary School', short: 'Primary', description: 'Tutors to help primary school pupils build strong foundations.' },
  { id: 'secondary_school', label: 'Secondary School', short: 'Secondary', description: 'Junior and senior secondary school subject tutoring (JSS1–SS3).' },
  { id: 'exam_preparation', label: 'Examination Preparation', short: 'Exam Prep', description: 'Targeted preparation for JAMB, WAEC, NECO, NABTEB, Common Entrance & BECE.' },
  { id: 'skills_vocational', label: 'Skills & Vocational Learning', short: 'Skills', description: 'Practical creative, tech, and vocational skills tutoring.' },
] as const;

export const EXAM_TYPES = [
  { id: 'jamb', name: 'JAMB / UTME', fullTitle: 'JAMB / UTME Preparation', description: 'Master CBT timing, past questions, and key syllabus topics.' },
  { id: 'waec', name: 'WAEC', fullTitle: 'WAEC Preparation', description: 'SSCE theory, objectives, and practical exam coaching.' },
  { id: 'neco', name: 'NECO', fullTitle: 'NECO Preparation', description: 'Structured revision and guided practice for NECO candidates.' },
  { id: 'nabteb', name: 'NABTEB', fullTitle: 'NABTEB Preparation', description: 'Technical, science, and trade subject exam preparation.' },
  { id: 'common_entrance', name: 'Common Entrance', fullTitle: 'Common Entrance Preparation', description: 'Verbal, quantitative reasoning, Maths & English for primary pupils.' },
  { id: 'bece', name: 'BECE / Junior WAEC', fullTitle: 'BECE / Junior WAEC Preparation', description: 'Confident preparation for JSS3 Basic Education Certificate exams.' },
] as const;

export const PRIMARY_SUBJECTS = [
  'Primary Mathematics',
  'English Language',
  'Basic Science',
  'Basic Technology',
  'Social Studies',
  'Civic Education',
  'Reading and Writing',
];

export const SECONDARY_SUBJECTS = [
  'Mathematics',
  'English Language',
  'Physics',
  'Chemistry',
  'Biology',
  'Economics',
  'Government',
  'Literature',
  'Agricultural Science',
  'Further Mathematics',
];

export const POPULAR_ACADEMIC_SUBJECTS = [
  'Mathematics',
  'English Language',
  'Physics',
  'Chemistry',
  'Biology',
  'Economics',
  'Government',
  'Literature',
  'Further Mathematics',
  'Basic Science',
];

export const VOCATIONAL_SKILLS = [
  'Graphic Design',
  'Programming',
  'Web Development',
  'Photography',
  'Fashion Design',
  'Video Editing',
  'Digital Marketing',
  'Music',
  'Cooking',
];
