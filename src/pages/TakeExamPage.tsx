import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { useApp } from '../context/AuthContext';
import { apiRequest, formatDate } from '../lib/api';
import type { Examination, ExaminationQuestion, ExaminationResult } from '../types';
import { EmptyState } from '../components/ui/Primitives';

export function TakeExamPage({ examId }: { examId: string }) {
  const { user, navigate, toast } = useApp();
  const [exam, setExam] = useState<Examination | null>(null);
  const [questions, setQuestions] = useState<ExaminationQuestion[]>([]);
  const [results, setResults] = useState<ExaminationResult[]>([]);
  const [attemptsCount, setAttemptsCount] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [latestResult, setLatestResult] = useState<ExaminationResult | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [startedAt] = useState(() => new Date().toISOString());

  useEffect(() => {
    if (!user) return;
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const res = await apiRequest<{
          examination: Examination;
          questions: ExaminationQuestion[];
          attemptsCount: number;
          results: ExaminationResult[];
        }>(`/api/examinations/${encodeURIComponent(examId)}`);
        if (!active) return;
        setExam(res.examination);
        setQuestions(res.questions);
        setAttemptsCount(res.attemptsCount);
        setResults(res.results);
        if (res.examination.durationMinutes && res.attemptsCount < res.examination.maxAttempts) {
          setSecondsLeft(res.examination.durationMinutes * 60);
        }
      } catch (err: any) {
        toast(err?.message || 'Unable to load examination.', 'error');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [examId, user, toast]);

  const handleSubmit = async () => {
    if (!exam || submitting) return;
    setSubmitting(true);
    try {
      const payload = {
        startedAt,
        answers: questions.map((q) => ({ questionId: q.id, answer: answers[q.id] || '' })),
      };
      const res = await apiRequest<{ result: ExaminationResult; attemptsRemaining: number }>(
        `/api/examinations/${exam.id}/submit`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      setLatestResult(res.result);
      setResults((prev) => [res.result, ...prev]);
      setAttemptsCount((c) => c + 1);
      setSecondsLeft(null);
      toast(
        res.result.passed
          ? `Congratulations! You passed with ${res.result.percentage}%.`
          : `Examination graded: ${res.result.percentage}%.`,
        res.result.passed ? 'success' : 'info'
      );
    } catch (err: any) {
      toast(err?.message || 'Failed to submit examination.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (secondsLeft === null || latestResult) return;
    if (secondsLeft <= 0) {
      handleSubmit();
      return;
    }
    const timer = window.setInterval(() => {
      setSecondsLeft((s) => (s !== null ? s - 1 : null));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [secondsLeft, latestResult]);

  if (!user) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-14">
        <EmptyState
          icon={<Clock className="w-6 h-6" />}
          title="Sign in required"
          description="Please sign in to access your assigned examination."
          action={
            <button
              type="button"
              onClick={() => navigate(`/auth?next=/exams/${examId}`)}
              className="px-5 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold cursor-pointer"
            >
              Sign In
            </button>
          }
        />
      </div>
    );
  }

  if (loading || !exam) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <div className="h-56 rounded-2xl bg-[#F3F5F8] animate-pulse" />
      </div>
    );
  }

  const attemptsRemaining = Math.max(0, exam.maxAttempts - attemptsCount);
  const canTake = user.id === exam.learnerUserId && attemptsRemaining > 0 && !latestResult;

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <button
        type="button"
        onClick={() => navigate(user.id === exam.tutorUserId ? '/tutor/examinations' : '/profile/exams')}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#4A5A73] hover:text-[#1769E8] cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Examinations
      </button>

      <div className="rounded-2xl bg-[#F1F6FF] border border-[#D8E6FF] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#1769E8]">{exam.tutorialTitle}</p>
          <h1 className="text-2xl font-extrabold text-[#172B4D] mt-0.5">{exam.title}</h1>
          <p className="text-xs text-[#5A6B85] mt-1 tabular-nums">
            {exam.questionCount} questions · {exam.totalMarks} total marks · Pass mark: {exam.passMarkPercent}% · Attempts: {attemptsCount}/{exam.maxAttempts}
          </p>
        </div>
        {secondsLeft !== null && canTake && (
          <div className="rounded-xl bg-white border border-[#CBD5E1] px-4 py-2 text-center shrink-0">
            <p className="text-[11px] font-semibold text-[#64748B]">Time Left</p>
            <p className="text-xl font-bold font-mono tabular-nums text-[#1769E8]">
              {formatTimer(secondsLeft)}
            </p>
          </div>
        )}
      </div>

      {/* Latest Submitted Result Card */}
      {latestResult && (
        <div
          className={`rounded-2xl p-6 border ${
            latestResult.passed
              ? 'bg-[#F1F6FF] border-[#60A5FA]'
              : 'bg-[#FEF2F2] border-[#FECACA]'
          }`}
        >
          <div className="flex items-start gap-3">
            {latestResult.passed ? (
              <CheckCircle2 className="w-7 h-7 text-[#1769E8] shrink-0" />
            ) : (
              <XCircle className="w-7 h-7 text-[#B91C1C] shrink-0" />
            )}
            <div>
              <h2 className="text-xl font-extrabold text-[#172B4D]">
                {latestResult.passed ? 'Congratulations — You Passed!' : 'Not Passed This Attempt'}
              </h2>
              <p className="text-sm text-[#334155] mt-1 tabular-nums">
                Score: <strong>{latestResult.score} / {latestResult.maxScore}</strong> ({latestResult.percentage}%) · Pass mark: {exam.passMarkPercent}%
              </p>
              <p className="text-xs text-[#5A6B85] mt-1.5">
                {latestResult.passed
                  ? 'Your tutor has been notified and can now award your examination certificate.'
                  : attemptsRemaining > 0
                    ? `You have ${attemptsRemaining} attempt${attemptsRemaining === 1 ? '' : 's'} remaining.`
                    : 'No attempts remaining.'}
              </p>
              {!latestResult.passed && attemptsRemaining > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setLatestResult(null);
                    setAnswers({});
                    if (exam.durationMinutes) setSecondsLeft(exam.durationMinutes * 60);
                  }}
                  className="mt-4 px-5 py-2 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] cursor-pointer"
                >
                  Try Again
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Question Form */}
      {canTake && (
        <div className="space-y-4">
          {questions.map((q, idx) => (
            <div key={q.id} className="rounded-2xl border border-[#E2E8F0] bg-white p-6">
              <div className="flex items-center justify-between gap-2 text-xs text-[#64748B] mb-2">
                <span className="font-semibold text-[#1769E8]">
                  Question {idx + 1} · {q.type === 'objective' ? 'Multiple Choice' : 'Fill in the Gap'}
                </span>
                <span className="tabular-nums">{q.marks} mark{q.marks === 1 ? '' : 's'}</span>
              </div>
              <p className="text-base font-bold text-[#172B4D] leading-snug mb-4">{q.prompt}</p>

              {q.type === 'objective' && q.options ? (
                <div className="space-y-2">
                  {q.options.map((opt, optIdx) => {
                    const selected = answers[q.id] === opt;
                    const letter = String.fromCharCode(65 + optIdx);
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                        className={`w-full text-left px-4 py-3 rounded-xl border text-sm font-medium transition-colors flex items-center gap-3 cursor-pointer ${
                          selected
                            ? 'bg-[#F1F6FF] border-[#1769E8] text-[#0B47A1]'
                            : 'bg-white border-[#CBD5E1] text-[#334155] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <span
                          className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                            selected ? 'bg-[#1769E8] text-white' : 'bg-[#F3F5F8] text-[#4A5A73]'
                          }`}
                        >
                          {letter}
                        </span>
                        <span>{opt}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <input
                  type="text"
                  value={answers[q.id] || ''}
                  onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                  placeholder="Type your answer here..."
                  className="w-full rounded-xl border border-[#CBD5E1] px-4 py-3 text-sm outline-none focus:border-[#1769E8]"
                />
              )}
            </div>
          ))}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              className="px-8 py-3.5 rounded-xl bg-[#1769E8] text-white text-sm font-bold hover:bg-[#0B47A1] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Grading...' : 'Submit Examination'}
            </button>
          </div>
        </div>
      )}

      {/* Attempt History */}
      {results.length > 0 && (
        <div className="border-t border-[#E2E8F0] pt-6">
          <h3 className="text-base font-bold text-[#172B4D] mb-3">Attempt History</h3>
          <div className="divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white">
            {results.map((r) => (
              <div key={r.id} className="px-5 py-3.5 flex items-center justify-between text-sm">
                <span className="text-[#334155]">
                  Attempt #{r.attemptNumber} · {formatDate(r.gradedAt)}
                </span>
                <span className={`font-bold tabular-nums ${r.passed ? 'text-[#0B47A1]' : 'text-[#B91C1C]'}`}>
                  {r.score}/{r.maxScore} ({r.percentage}%) — {r.passed ? 'Passed' : 'Failed'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
