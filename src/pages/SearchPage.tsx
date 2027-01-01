import React, { useCallback, useEffect, useState } from 'react';
import { Globe, MapPin, Search, SlidersHorizontal, X } from 'lucide-react';
import { useApp } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import type { LocationScope, TutorialCardView } from '../types';
import { EDUCATION_LEVELS, EXAM_TYPES } from '../lib/locations';
import { LocationSelector } from '../components/ui/LocationSelector';
import { TutorCard } from '../components/ui/TutorCard';
import { EmptyState } from '../components/ui/Primitives';

interface SearchPageProps {
  initialQuery?: string;
  initialCategory?: string;
  initialLevel?: string;
  initialExam?: string;
  initialSubject?: string;
  initialState?: string;
  initialLga?: string;
  initialCity?: string;
  initialScope?: LocationScope;
  initialMode?: string;
}

export function SearchPage({
  initialQuery = '',
  initialCategory = '',
  initialLevel = '',
  initialExam = '',
  initialSubject = '',
  initialState = '',
  initialLga = '',
  initialCity = '',
  initialScope,
  initialMode = '',
}: SearchPageProps) {
  const { navigate, user } = useApp();

  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState(initialCategory);
  const [level, setLevel] = useState(initialLevel);
  const [exam, setExam] = useState(initialExam);
  const [subject, setSubject] = useState(initialSubject);
  const [mode, setMode] = useState<'all' | 'online' | 'physical'>(
    initialMode === 'online' || initialMode === 'physical' ? initialMode : 'all'
  );

  const [locState, setLocState] = useState(
    initialState || (initialScope === 'anywhere' ? '' : user?.state || '')
  );
  const [locLga, setLocLga] = useState(
    initialLga || (initialState || initialScope === 'anywhere' ? '' : user?.lga || '')
  );
  const [locCity, setLocCity] = useState(
    initialCity || (initialState || initialScope === 'anywhere' ? '' : user?.city || '')
  );
  const [scope, setScope] = useState<LocationScope>(
    initialScope || (initialState ? 'state' : 'anywhere')
  );

  const [showFilters, setShowFilters] = useState(false);
  const [results, setResults] = useState<TutorialCardView[]>([]);
  const [totalAllLocations, setTotalAllLocations] = useState<number>(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setQuery(initialQuery);
    setCategory(initialCategory);
    setLevel(initialLevel);
    setExam(initialExam);
    setSubject(initialSubject);
    setMode(initialMode === 'online' || initialMode === 'physical' ? initialMode : 'all');
    if (initialState) {
      setLocState(initialState);
      setLocLga(initialLga);
      setLocCity(initialCity);
    } else if (initialScope === 'anywhere') {
      setLocState('');
      setLocLga('');
      setLocCity('');
    }
    if (initialScope) {
      setScope(initialScope);
    } else if (initialState) {
      setScope('state');
    }
  }, [
    initialQuery,
    initialCategory,
    initialLevel,
    initialExam,
    initialSubject,
    initialState,
    initialLga,
    initialCity,
    initialScope,
    initialMode,
  ]);

  const runSearch = useCallback(async () => {
    setLoading(true);
    try {
      const res = await dataService.searchTutorials({
        q: query.trim() || undefined,
        category: category || undefined,
        level: level || undefined,
        exam: exam || undefined,
        subject: subject || undefined,
        mode,
        state: scope === 'anywhere' ? locState || undefined : locState || user?.state || undefined,
        lga: scope === 'anywhere' ? locLga || undefined : locLga || user?.lga || undefined,
        city: scope === 'anywhere' ? locCity || undefined : locCity || user?.city || undefined,
        scope,
      });
      setResults(res.tutorials || []);
      const extra = res as unknown as { totalAllLocations?: number };
      setTotalAllLocations(typeof extra.totalAllLocations === 'number' ? extra.totalAllLocations : res.total);
    } catch {
      setResults([]);
      setTotalAllLocations(0);
    } finally {
      setLoading(false);
    }
  }, [
    query,
    category,
    level,
    exam,
    subject,
    mode,
    locState,
    locLga,
    locCity,
    scope,
    user?.state,
    user?.lga,
    user?.city,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      runSearch();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [runSearch]);

  const clearFilters = () => {
    setQuery('');
    setCategory('');
    setLevel('');
    setExam('');
    setSubject('');
    setMode('all');
    setScope('anywhere');
    setLocState('');
    setLocLga('');
    setLocCity('');
  };

  const activeHeadline = exam
    ? `${exam} Preparation Tutors`
    : subject
    ? `${subject} Tutors`
    : level
    ? `${EDUCATION_LEVELS.find((l) => l.id === level)?.label || 'Academic'} Tutors`
    : category
    ? `${category} Tutors`
    : query
    ? `Results for "${query}"`
    : 'Find Tutors Across Nigeria';

  const hasLocationChosen = Boolean(locState || locLga || locCity || user?.state);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Top Search & Filter Bar */}
      <section className="bg-white rounded-3xl border border-[#DCE6F5] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#172B4D]">{activeHeadline}</h1>
            <p className="text-sm text-[#5A6B85] mt-1">
              {hasLocationChosen && scope !== 'anywhere'
                ? `Filtering by ${scope === 'city' ? locCity || 'your city' : scope === 'lga' ? locLga || 'your LGA' : locState || 'your state'}.`
                : locState
                ? `Showing tutors closest to ${[locCity, locLga, locState].filter(Boolean).join(', ')} first.`
                : 'Search by subject, exam type, institution, or Nigerian state.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F5F8FF] text-[#0B47A1] border border-[#D8E6FF] text-sm font-semibold hover:bg-[#E7F0FF] whitespace-nowrap self-start sm:self-auto"
          >
            <SlidersHorizontal className="w-4 h-4" />
            {showFilters ? 'Hide filters' : 'More filters'}
          </button>
        </div>

        {/* Search Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSearch();
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <div className="flex-1 flex items-center gap-2.5 bg-[#F5F8FF] border border-[#CBD9EE] rounded-xl px-4 py-2.5 focus-within:border-[#1769E8] focus-within:bg-white transition-colors">
            <Search className="w-5 h-5 text-[#1769E8] shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Mathematics, JAMB, WAEC, Physics, Accounting, UI..."
              className="w-full text-sm text-[#172B4D] placeholder:text-[#7C8BA1] bg-transparent outline-none"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} aria-label="Clear search" className="text-[#64748B] hover:text-[#172B4D]">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="px-6 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-bold hover:bg-[#0B47A1] transition-colors whitespace-nowrap"
          >
            Search Tutors
          </button>
        </form>

        {/* Simple Location Scope Control */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A6B85] mr-1">
            <MapPin className="w-3.5 h-3.5 text-[#1769E8]" /> Search area:
          </span>
          {(
            [
              { id: 'city', label: 'My City' },
              { id: 'lga', label: 'My LGA' },
              { id: 'state', label: 'My State' },
              { id: 'anywhere', label: 'Anywhere in Nigeria' },
            ] as const
          ).map((opt) => {
            const active = scope === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setScope(opt.id);
                  if (opt.id !== 'anywhere' && !locState && user?.state) {
                    setLocState(user.state);
                    setLocLga(user.lga || '');
                    setLocCity(user.city || '');
                  }
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#1769E8] text-white'
                    : 'bg-[#F5F8FF] text-[#4A5A73] border border-[#DCE6F5] hover:border-[#60A5FA]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Core Academic Filters Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            aria-label="Education level"
            className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#172B4D] outline-none focus:border-[#1769E8]"
          >
            <option value="">All Education Levels</option>
            {EDUCATION_LEVELS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>

          <select
            value={exam}
            onChange={(e) => setExam(e.target.value)}
            aria-label="Examination type"
            className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#172B4D] outline-none focus:border-[#1769E8]"
          >
            <option value="">All Exam Types</option>
            {EXAM_TYPES.map((ex) => (
              <option key={ex.id} value={ex.name}>
                {ex.name}
              </option>
            ))}
          </select>

          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as 'all' | 'online' | 'physical')}
            aria-label="Lesson mode"
            className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#172B4D] outline-none focus:border-[#1769E8]"
          >
            <option value="all">Online &amp; In-person</option>
            <option value="online">Online only</option>
            <option value="physical">In-person only</option>
          </select>
        </div>

        {/* Expanded Location Filters */}
        {showFilters && (
          <div className="pt-4 border-t border-[#EEF3FC] space-y-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#64748B] mb-2">
                Search Another Nigerian Location (Optional)
              </p>
              <LocationSelector
                compact
                value={{ state: locState, lga: locLga, city: locCity }}
                onChange={(next) => {
                  setLocState(next.state);
                  setLocLga(next.lga);
                  setLocCity(next.city);
                  if (next.city) setScope('city');
                  else if (next.lga) setScope('lga');
                  else if (next.state) setScope('state');
                }}
              />
            </div>
          </div>
        )}

        {/* Active Clear Action */}
        {(query || category || level || exam || subject || mode !== 'all' || locState) && (
          <div className="flex items-center justify-between pt-2 border-t border-[#EEF3FC] text-xs">
            <span className="text-[#5A6B85] font-medium tabular-nums">
              Showing {results.length} tutor listing{results.length === 1 ? '' : 's'}
            </span>
            <button
              type="button"
              onClick={clearFilters}
              className="text-[#1769E8] font-semibold hover:text-[#0B47A1]"
            >
              Clear all filters
            </button>
          </div>
        )}
      </section>

      {/* Expand-Location Banner when local scope narrows results */}
      {!loading && scope !== 'anywhere' && totalAllLocations > results.length && (
        <div className="bg-white rounded-2xl border border-[#BFD6FA] px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-[#172B4D]">
            <Globe className="w-4 h-4 text-[#1769E8] shrink-0" />
            <span>
              <strong>{totalAllLocations - results.length}</strong> more matching tutor{totalAllLocations - results.length === 1 ? '' : 's'} available outside this area.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setScope('anywhere')}
            className="px-4 py-2 rounded-xl bg-[#F5F8FF] text-[#0B47A1] border border-[#D8E6FF] text-xs font-bold hover:bg-[#1769E8] hover:text-white transition-colors whitespace-nowrap"
          >
            Search outside my location
          </button>
        </div>
      )}

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-56 bg-white rounded-2xl border border-[#DCE6F5] animate-pulse" />
          ))}
        </div>
      ) : results.length === 0 ? (
        <EmptyState
          icon={<Search className="w-6 h-6" />}
          title="No matching tutors found"
          description={
            scope !== 'anywhere'
              ? 'We could not find tutors matching your filters inside this location. You can expand your search anywhere in Nigeria.'
              : 'Try adjusting your subject, exam type, or search keywords.'
          }
          action={
            <div className="flex flex-wrap items-center justify-center gap-3">
              {scope !== 'anywhere' && (
                <button
                  type="button"
                  onClick={() => setScope('anywhere')}
                  className="px-5 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1]"
                >
                  Search outside my location
                </button>
              )}
              <button
                type="button"
                onClick={clearFilters}
                className="px-5 py-2.5 rounded-xl bg-white border border-[#CBD5E1] text-[#172B4D] text-sm font-semibold hover:bg-[#F5F8FF]"
              >
                Clear filters
              </button>
            </div>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {results.map((tut) => (
            <TutorCard
              key={tut.id}
              item={tut}
              onViewTutor={(pid) =>
                pid === 'locked' || tut.isLockedPreview
                  ? navigate(`/tutorials/${tut.id}`)
                  : navigate(`/tutors/${pid}`)
              }
              onViewTutorial={(tid) => navigate(`/tutorials/${tid}`)}
            />
          ))}
        </div>
      )}
    </main>
  );
}
