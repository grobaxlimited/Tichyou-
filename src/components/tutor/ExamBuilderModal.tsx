import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { LearningRecord, QuestionType } from '../../types';
import { Modal } from '../ui/Primitives';

interface DraftQuestion {
  type: QuestionType;
  prompt: string;
  options: string[];
  correctAnswer: string;
  acceptableAnswers: string;
  marks: number;
}

function emptyQuestion(): DraftQuestion {
  return {
    type: 'objective',
    prompt: '',
    options: ['', '', '', ''],
    correctAnswer: '',
    acceptableAnswers: '',
    marks: 1,
  };
}

export function ExamBuilderModal({
  open,
  record,
  onClose,
  onCreated,
  toast,
}: {
  open: boolean;
  record: LearningRecord | null;
  onClose: () => void;
  onCreated: () => void;
  toast: (text: string, tone?: 'info' | 'success' | 'error') => void;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [passMarkPercent, setPassMarkPercent] = useState(50);
  const [durationMinutes, setDurationMinutes] = useState('');
  const [maxAttempts, setMaxAttempts] = useState(2);
  const [certificateEnabled, setCertificateEnabled] = useState(true);
  const [questions, setQuestions] = useState<DraftQuestion[]>([emptyQuestion()]);
  const [submitting, setSubmitting] = useState(false);

  const updateQuestion = (idx: number, patch: Partial<DraftQuestion>) => {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  };

  const updateOption = (qIdx: number, optIdx: number, value: string) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx) return q;
        const nextOpts = [...q.options];
        const prevVal = nextOpts[optIdx];
        nextOpts[optIdx] = value;
        const nextCorrect = q.correctAnswer === prevVal ? value : q.correctAnswer;
        return { ...q, options: nextOpts, correctAnswer: nextCorrect };
      })
    );
  };

  const addQuestion = () => {
    if (questions.length >= 10) return;
    setQuestions((prev) => [...prev, emptyQuestion()]);
  };

  const removeQuestion = (idx: number) => {
    if (questions.length <= 1) return;
    setQuestions((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!record) return;
    setSubmitting(true);
    try {
      await apiRequest('/api/tutor/examinations', {
        method: 'POST',
        body: JSON.stringify({
          learningRecordId: record.id,
          title: title.trim(),
          description: description.trim(),
          passMarkPercent,
          durationMinutes: durationMinutes ? Number(durationMinutes) : undefined,
          maxAttempts,
          certificateEnabled,
          questions: questions.map((q) => ({
            type: q.type,
            prompt: q.prompt.trim(),
            options: q.type === 'objective' ? q.options.map((o) => o.trim()).filter(Boolean) : undefined,
            correctAnswer: q.correctAnswer.trim(),
            acceptableAnswers: q.type === 'fill_in_gap' ? q.acceptableAnswers : undefined,
            marks: q.marks,
          })),
        }),
      });
      toast(`Examination assigned to ${record.learnerName}.`, 'success');
      setTitle('');
      setDescription('');
      setQuestions([emptyQuestion()]);
      onCreated();
      onClose();
    } catch (err: any) {
      toast(err?.message || 'Unable to create examination.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={record ? `Create Examination for ${record.learnerName}` : 'Create Examination'}
      maxWidth="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {record && (
          <p className="text-sm text-[#4A5A73] bg-[#F1F6FF] rounded-xl p-3">
            Tutorial: <strong className="text-[#172B4D]">{record.tutorialTitle}</strong> · Max 10 questions (multiple choice or fill-in-the-gap).
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-sm font-semibold text-[#172B4D] mb-1">Examination Title *</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Algebra Mastery Assessment"
              className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-sm font-semibold text-[#172B4D] mb-1">Instructions (optional)</label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short note for the learner"
              className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm outline-none focus:border-[#1769E8]"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-[#172B4D] mb-1">Pass Mark (%)</label>
            <input
              type="number"
              min={10}
              max={100}
              value={passMarkPercent}
              onChange={(e) => setPassMarkPercent(Number(e.target.value))}
              className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm tabular-nums outline-none focus:border-[#1769E8]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold text-[#172B4D] mb-1">Duration (mins)</label>
              <input
                type="number"
                min={5}
                max={180}
                placeholder="Optional"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm tabular-nums outline-none focus:border-[#1769E8]"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-[#172B4D] mb-1">Attempts</label>
              <input
                type="number"
                min={1}
                max={10}
                value={maxAttempts}
                onChange={(e) => setMaxAttempts(Number(e.target.value))}
                className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-sm tabular-nums outline-none focus:border-[#1769E8]"
              />
            </div>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-sm text-[#334155] cursor-pointer">
          <input
            type="checkbox"
            checked={certificateEnabled}
            onChange={(e) => setCertificateEnabled(e.target.checked)}
            className="rounded border-[#CBD5E1] text-[#1769E8]"
          />
          Enable examination-based certificate after passing
        </label>

        {/* Questions List */}
        <div className="space-y-4 pt-2 border-t border-[#E2E8F0]">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-[#172B4D] tabular-nums">
              Questions ({questions.length} / 10)
            </h4>
            <button
              type="button"
              disabled={questions.length >= 10}
              onClick={addQuestion}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F1F6FF] text-[#0B47A1] text-xs font-semibold hover:bg-[#DCEAFE] disabled:opacity-50 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Question
            </button>
          </div>

          {questions.map((q, qIdx) => (
            <div key={qIdx} className="rounded-xl bg-[#F3F5F8] p-4 space-y-3 border border-[#E2E8F0]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#172B4D]">Q{qIdx + 1}</span>
                  <select
                    value={q.type}
                    onChange={(e) => updateQuestion(qIdx, { type: e.target.value as QuestionType, correctAnswer: '' })}
                    className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#172B4D]"
                  >
                    <option value="objective">Objective (Multiple Choice)</option>
                    <option value="fill_in_gap">Fill in the Gap</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs text-[#5A6B85]">Marks</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={q.marks}
                    onChange={(e) => updateQuestion(qIdx, { marks: Number(e.target.value) || 1 })}
                    className="w-16 rounded-lg border border-[#CBD5E1] bg-white px-2 py-1 text-xs tabular-nums"
                  />
                  {questions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeQuestion(qIdx)}
                      aria-label="Remove question"
                      className="p-1 text-[#64748B] hover:text-[#B91C1C]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <input
                required
                value={q.prompt}
                onChange={(e) => updateQuestion(qIdx, { prompt: e.target.value })}
                placeholder={
                  q.type === 'objective'
                    ? 'e.g. What is 5 × 5?'
                    : 'e.g. The capital of Nigeria is ______.'
                }
                className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm outline-none focus:border-[#1769E8]"
              />

              {q.type === 'objective' ? (
                <div className="space-y-2">
                  <p className="text-xs text-[#5A6B85]">Enter answer options and select the correct one:</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {q.options.map((opt, optIdx) => (
                      <div key={optIdx} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name={`correct_${qIdx}`}
                          checked={Boolean(opt.trim()) && q.correctAnswer === opt}
                          onChange={() => updateQuestion(qIdx, { correctAnswer: opt })}
                          title="Mark as correct answer"
                        />
                        <input
                          value={opt}
                          onChange={(e) => updateOption(qIdx, optIdx, e.target.value)}
                          placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                          className="flex-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-sm outline-none focus:border-[#1769E8]"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#172B4D] mb-1">Correct Answer *</label>
                    <input
                      required
                      value={q.correctAnswer}
                      onChange={(e) => updateQuestion(qIdx, { correctAnswer: e.target.value })}
                      placeholder="e.g. Abuja"
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm outline-none focus:border-[#1769E8]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#172B4D] mb-1">Alternative Answers (optional)</label>
                    <input
                      value={q.acceptableAnswers}
                      onChange={(e) => updateQuestion(qIdx, { acceptableAnswers: e.target.value })}
                      placeholder="Comma-separated"
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm outline-none focus:border-[#1769E8]"
                    />
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-sm font-semibold text-[#4A5A73] hover:bg-[#F3F5F8] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-2.5 rounded-xl bg-[#1769E8] text-white text-sm font-semibold hover:bg-[#0B47A1] disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Assigning...' : 'Assign Examination'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
