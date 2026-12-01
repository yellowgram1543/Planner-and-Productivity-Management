/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { BookOpen, Check, ChevronLeft, ChevronRight, Pencil, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { usePlanner } from '../context/PlannerContext';
import {
  createVocabularyWord,
  deleteVocabularyWord,
  updateVocabularyWord,
} from '../services/plannerDb';
import type { VocabStatus, VocabularyWord } from '../types/planner';
import { getTodayStr, getWeekBounds, getYearMonthStr } from '../utils/dates';

export const VocabularyView: React.FC = () => {
  const { user, profile, vocabulary } = usePlanner();

  const today = getTodayStr();
  const weekBounds = useMemo(() => getWeekBounds(today, profile.weekStartsOn), [today, profile.weekStartsOn]);
  const thisMonth = getYearMonthStr(new Date().getFullYear(), new Date().getMonth() + 1);

  // Form state
  const [word, setWord] = useState('');
  const [meaning, setMeaning] = useState('');
  const [synonyms, setSynonyms] = useState('');
  const [antonyms, setAntonyms] = useState('');
  const [example, setExample] = useState('');
  const [dateLearned, setDateLearned] = useState(today);
  const [submitting, setSubmitting] = useState(false);

  // Edit Modal state
  const [editingWord, setEditingWord] = useState<VocabularyWord | null>(null);
  const [editWordStr, setEditWordStr] = useState('');
  const [editMeaningStr, setEditMeaningStr] = useState('');
  const [editSynonymsStr, setEditSynonymsStr] = useState('');
  const [editAntonymsStr, setEditAntonymsStr] = useState('');
  const [editExampleStr, setEditExampleStr] = useState('');
  const [editDateStr, setEditDateStr] = useState(today);
  const [editStatusVal, setEditStatusVal] = useState<VocabStatus>('learning');
  const [editSaving, setEditSaving] = useState(false);

  // Filter, search & pagination state
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<VocabStatus | 'all'>('all');
  const [dateFilter, setDateFilter] = useState<string>('all'); // 'all', 'today', 'week', 'month'
  const [pageSize, setPageSize] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Revision deck state
  const [reviewMode, setReviewMode] = useState(false);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);

  const todayCount = useMemo(
    () => vocabulary.filter((w) => w.dateLearned === dateLearned).length,
    [vocabulary, dateLearned]
  );
  const realTodayCount = useMemo(
    () => vocabulary.filter((w) => w.dateLearned === today).length,
    [vocabulary, today]
  );
  const weekCount = useMemo(
    () => vocabulary.filter((w) => w.dateLearned >= weekBounds.weekStart && w.dateLearned <= weekBounds.weekEnd).length,
    [vocabulary, weekBounds]
  );
  const monthCount = useMemo(
    () => vocabulary.filter((w) => w.dateLearned.startsWith(thisMonth)).length,
    [vocabulary, thisMonth]
  );

  const filteredWords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vocabulary
      .filter((w) => {
        if (statusFilter !== 'all' && w.status !== statusFilter) return false;
        if (dateFilter === 'today' && w.dateLearned !== today) return false;
        if (dateFilter === 'week' && (w.dateLearned < weekBounds.weekStart || w.dateLearned > weekBounds.weekEnd)) return false;
        if (dateFilter === 'month' && !w.dateLearned.startsWith(thisMonth)) return false;
        if (!q) return true;
        return (
          w.word.toLowerCase().includes(q) ||
          w.meaning.toLowerCase().includes(q) ||
          w.synonyms.toLowerCase().includes(q) ||
          w.antonyms.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.dateLearned.localeCompare(a.dateLearned));
  }, [vocabulary, search, statusFilter, dateFilter, today, weekBounds, thisMonth]);

  const totalPages = Math.max(1, Math.ceil(filteredWords.length / pageSize));
  const paginatedWords = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredWords.slice(start, start + pageSize);
  }, [filteredWords, currentPage, pageSize]);

  // Reset page when filter or page size changes
  useMemo(() => {
    setCurrentPage(1);
  }, [search, statusFilter, dateFilter, pageSize]);

  const revisionPool = useMemo(
    () => vocabulary.filter((w) => w.status !== 'remembered'),
    [vocabulary]
  );
  const activeReviewWord = revisionPool[reviewIndex % Math.max(1, revisionPool.length)];

  const handleAddWord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !word.trim() || !meaning.trim()) return;
    setSubmitting(true);
    try {
      await createVocabularyWord(user.uid, {
        word: word.trim(),
        meaning: meaning.trim(),
        synonyms: synonyms.trim(),
        antonyms: antonyms.trim(),
        example: example.trim(),
        dateLearned,
        status: 'learning',
      });
      setWord('');
      setMeaning('');
      setSynonyms('');
      setAntonyms('');
      setExample('');
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (item: VocabularyWord) => {
    setEditingWord(item);
    setEditWordStr(item.word);
    setEditMeaningStr(item.meaning);
    setEditSynonymsStr(item.synonyms || '');
    setEditAntonymsStr(item.antonyms || '');
    setEditExampleStr(item.example || '');
    setEditDateStr(item.dateLearned);
    setEditStatusVal(item.status);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !editingWord || !editWordStr.trim()) return;
    setEditSaving(true);
    try {
      await updateVocabularyWord(user.uid, editingWord.id, {
        word: editWordStr.trim(),
        meaning: editMeaningStr.trim(),
        synonyms: editSynonymsStr.trim(),
        antonyms: editAntonymsStr.trim(),
        example: editExampleStr.trim(),
        dateLearned: editDateStr,
        status: editStatusVal,
      });
      setEditingWord(null);
    } finally {
      setEditSaving(false);
    }
  };

  const handleStatusChange = async (id: string, next: VocabStatus) => {
    if (!user) return;
    await updateVocabularyWord(user.uid, id, { status: next });
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E4E0D8] dark:border-[#2E2D29] pb-5">
        <div>
          <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
            Daily 5-Word Target · Meaning, Synonyms, Antonyms &amp; Revision
          </p>
          <h1 className="font-display text-3xl font-medium tracking-tight mt-1">
            Vocabulary Journal
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <span className="font-mono text-xs text-[#5C5A54] dark:text-[#A8A49B] tabular-nums">
            Today {realTodayCount}/{profile.dailyVocabTarget} · Week {weekCount} · Month {monthCount}
          </span>
          <button
            type="button"
            onClick={() => {
              setReviewMode((v) => !v);
              setRevealed(false);
              setReviewIndex(0);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] bg-white dark:bg-[#1C1C1A] hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>{reviewMode ? 'Back to List' : `Revision Deck (${revisionPool.length})`}</span>
          </button>
        </div>
      </header>

      {/* Flashcard Revision Mode */}
      {reviewMode && (
        <section className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-8 max-w-2xl mx-auto text-center space-y-6">
          {!activeReviewWord ? (
            <div className="space-y-2 py-4">
              <p className="font-display text-xl">All words marked as remembered</p>
              <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B]">
                Add new words or mark any word as needing revision to practice again.
              </p>
            </div>
          ) : (
            <>
              <p className="font-mono text-xs text-[#7A7770]">
                Card {(reviewIndex % revisionPool.length) + 1} of {revisionPool.length} · Learned{' '}
                {activeReviewWord.dateLearned}
              </p>
              <h2 className="font-display text-4xl font-medium">{activeReviewWord.word}</h2>

              {!revealed ? (
                <button
                  type="button"
                  onClick={() => setRevealed(true)}
                  className="px-5 py-2.5 text-sm font-medium rounded-md bg-[#2D6A4F] text-white hover:bg-[#23533D] cursor-pointer"
                >
                  Reveal Meaning
                </button>
              ) : (
                <div className="space-y-4 pt-2 border-t border-[#EFECE5] dark:border-[#2A2925] text-left">
                  <p className="text-base">{activeReviewWord.meaning}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded bg-[#FAF9F6] dark:bg-[#141413]">
                      <span className="text-[#7A7770] block mb-0.5">Synonyms</span>
                      <span>{activeReviewWord.synonyms || '—'}</span>
                    </div>
                    <div className="p-3 rounded bg-[#FAF9F6] dark:bg-[#141413]">
                      <span className="text-[#7A7770] block mb-0.5">Antonyms</span>
                      <span>{activeReviewWord.antonyms || '—'}</span>
                    </div>
                  </div>
                  {activeReviewWord.example && (
                    <p className="text-xs italic text-[#5C5A54] dark:text-[#A8A49B]">
                      &ldquo;{activeReviewWord.example}&rdquo;
                    </p>
                  )}

                  <div className="flex items-center justify-center gap-3 pt-3">
                    <button
                      type="button"
                      onClick={async () => {
                        await handleStatusChange(activeReviewWord.id, 'needs_revision');
                        setRevealed(false);
                        setReviewIndex((i) => i + 1);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md border border-[#C86D51] text-[#C86D51] hover:bg-[#FCECE6] dark:hover:bg-[#2D1F1B] cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Needs Revision</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await handleStatusChange(activeReviewWord.id, 'remembered');
                        setRevealed(false);
                        setReviewIndex((i) => i + 1);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md bg-[#2D6A4F] text-white hover:bg-[#23533D] cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Mark Remembered</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* Add Word Form */}
      <section className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-medium">Log New Word</h2>
          {profile.dailyVocabTarget > 0 && (
            <div className="flex items-center gap-1.5" title={`Logged for ${dateLearned}`}>
              {Array.from({ length: profile.dailyVocabTarget }, (_, i) => (
                <span
                  key={i}
                  className={`w-2.5 h-2.5 rounded-full transition-colors ${
                    i < todayCount ? 'bg-[#2D6A4F] dark:bg-[#52B788]' : 'bg-[#E4E0D8] dark:border-[#2E2D29]'
                  }`}
                />
              ))}
              <span className="font-mono text-[11px] text-[#7A7770] ml-1">({dateLearned})</span>
            </div>
          )}
        </div>

        <form onSubmit={handleAddWord} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <input
            type="text"
            required
            maxLength={80}
            value={word}
            onChange={(e) => setWord(e.target.value)}
            placeholder="Word"
            className="sm:col-span-3 px-3 py-2 text-sm font-medium rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
          />
          <input
            type="text"
            required
            maxLength={400}
            value={meaning}
            onChange={(e) => setMeaning(e.target.value)}
            placeholder="Meaning / definition"
            className="sm:col-span-5 px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
          />
          <input
            type="text"
            maxLength={200}
            value={synonyms}
            onChange={(e) => setSynonyms(e.target.value)}
            placeholder="Synonyms"
            className="sm:col-span-2 px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
          />
          <input
            type="text"
            maxLength={200}
            value={antonyms}
            onChange={(e) => setAntonyms(e.target.value)}
            placeholder="Antonyms"
            className="sm:col-span-2 px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
          />
          <input
            type="text"
            maxLength={400}
            value={example}
            onChange={(e) => setExample(e.target.value)}
            placeholder="Example sentence using the word (optional)"
            className="sm:col-span-8 px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
          />
          <input
            type="date"
            value={dateLearned}
            onChange={(e) => setDateLearned(e.target.value)}
            aria-label="Date learned"
            className="sm:col-span-2 px-2.5 py-2 text-xs font-mono rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
          />
          <button
            type="submit"
            disabled={submitting}
            className="sm:col-span-2 px-4 py-2 text-xs font-medium rounded-md bg-[#2D6A4F] hover:bg-[#23533D] text-white cursor-pointer disabled:opacity-50"
          >
            {submitting ? 'Saving...' : 'Add Word'}
          </button>
        </form>
      </section>

      {/* Search, Filters & Vocabulary Table with Pagination */}
      <section className="bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-[#8E8A82] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search words, meanings, synonyms..."
              className="w-full pl-9 pr-3 py-1.5 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Date Range Filter */}
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Date filter"
              className="text-xs px-2.5 py-1.5 rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] bg-[#FAF9F6] dark:bg-[#141413]"
            >
              <option value="all">All Dates</option>
              <option value="today">Today</option>
              <option value="week">This Week</option>
              <option value="month">This Month</option>
            </select>

            {/* Status Filter Tabs */}
            <div className="flex items-center gap-1 p-1 rounded-md bg-[#EFECE5] dark:bg-[#242320]">
              {(['all', 'learning', 'needs_revision', 'remembered'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 text-xs rounded transition-colors cursor-pointer ${
                    statusFilter === st
                      ? 'bg-white dark:bg-[#1C1C1A] font-medium'
                      : 'text-[#5C5A54] dark:text-[#A8A49B]'
                  }`}
                >
                  {st === 'all'
                    ? 'All'
                    : st === 'needs_revision'
                    ? 'Revise'
                    : st === 'remembered'
                    ? 'Remembered'
                    : 'Learning'}
                </button>
              ))}
            </div>

            {/* Page Size Selector */}
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value) || 10)}
              aria-label="Words per page"
              className="text-xs px-2 py-1.5 rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] bg-[#FAF9F6] dark:bg-[#141413]"
            >
              <option value={10}>10 / page</option>
              <option value={20}>20 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
            </select>
          </div>
        </div>

        {paginatedWords.length === 0 ? (
          <p className="text-xs text-[#5C5A54] dark:text-[#A8A49B] py-8 text-center">
            No vocabulary words match your filter criteria.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#EFECE5] dark:border-[#2A2925] text-xs text-[#7A7770]">
                    <th className="py-2 text-left font-medium">Word</th>
                    <th className="py-2 text-left font-medium">Meaning &amp; Example</th>
                    <th className="py-2 text-left font-medium">Synonyms</th>
                    <th className="py-2 text-left font-medium">Antonyms</th>
                    <th className="py-2 text-left font-medium">Status</th>
                    <th className="py-2 w-20 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE5] dark:divide-[#2A2925]">
                  {paginatedWords.map((item) => (
                    <tr key={item.id} className="hover:bg-[#FAF9F6]/60 dark:hover:bg-[#141413]/40">
                      <td className="py-3 pr-3 align-top">
                        <p className="font-display font-medium text-base">{item.word}</p>
                        <p className="font-mono text-[10px] text-[#7A7770]">{item.dateLearned}</p>
                      </td>
                      <td className="py-3 pr-3 align-top max-w-sm">
                        <p className="text-xs leading-relaxed">{item.meaning}</p>
                        {item.example && (
                          <p className="text-[11px] italic text-[#7A7770] mt-1">{item.example}</p>
                        )}
                      </td>
                      <td className="py-3 pr-3 align-top text-xs text-[#2D6A4F] dark:text-[#52B788]">
                        {item.synonyms || '—'}
                      </td>
                      <td className="py-3 pr-3 align-top text-xs text-[#C86D51]">
                        {item.antonyms || '—'}
                      </td>
                      <td className="py-3 pr-2 align-top">
                        <select
                          value={item.status}
                          onChange={(e) => void handleStatusChange(item.id, e.target.value as VocabStatus)}
                          aria-label={`Status for ${item.word}`}
                          className="text-xs px-2 py-1 rounded border border-[#E4E0D8] dark:border-[#2E2D29] bg-[#FAF9F6] dark:bg-[#141413]"
                        >
                          <option value="learning">Learning</option>
                          <option value="needs_revision">Needs revision</option>
                          <option value="remembered">Remembered</option>
                        </select>
                      </td>
                      <td className="py-3 text-right align-top">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            aria-label={`Edit ${item.word}`}
                            className="p-1 text-[#7A7770] hover:text-[#1C1B18] dark:hover:text-[#F2EFE9] cursor-pointer"
                            title="Edit word"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => user && void deleteVocabularyWord(user.uid, item.id)}
                            aria-label={`Delete ${item.word}`}
                            className="p-1 text-[#8E8A82] hover:text-[#B91C1C] cursor-pointer"
                            title="Delete word"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-3 border-t border-[#EFECE5] dark:border-[#2A2925] text-xs">
                <p className="text-[#5C5A54] dark:text-[#A8A49B]">
                  Showing {(currentPage - 1) * pageSize + 1}–
                  {Math.min(filteredWords.length, currentPage * pageSize)} of {filteredWords.length} words
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="p-1.5 rounded border border-[#E4E0D8] dark:border-[#2E2D29] bg-white dark:bg-[#1C1C1A] disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="font-mono tabular-nums">
                    Page {currentPage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="p-1.5 rounded border border-[#E4E0D8] dark:border-[#2E2D29] bg-white dark:bg-[#1C1C1A] disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Edit Word Modal */}
      {editingWord && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          onClick={() => setEditingWord(null)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-[#1C1C1A] border border-[#E4E0D8] dark:border-[#2E2D29] rounded-lg shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#EFECE5] dark:border-[#2A2925] flex items-center justify-between">
              <h3 className="font-display text-lg font-medium">Edit Vocabulary Word</h3>
              <button
                type="button"
                onClick={() => setEditingWord(null)}
                aria-label="Close modal"
                className="p-1 rounded hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveEdit(e)} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                    Word
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={editWordStr}
                    onChange={(e) => setEditWordStr(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-medium rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                    Date Learned
                  </label>
                  <input
                    type="date"
                    required
                    value={editDateStr}
                    onChange={(e) => setEditDateStr(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                  Meaning / Definition
                </label>
                <textarea
                  rows={2}
                  required
                  maxLength={400}
                  value={editMeaningStr}
                  onChange={(e) => setEditMeaningStr(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                    Synonyms
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={editSynonymsStr}
                    onChange={(e) => setEditSynonymsStr(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                    Antonyms
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={editAntonymsStr}
                    onChange={(e) => setEditAntonymsStr(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                  Example Sentence
                </label>
                <input
                  type="text"
                  maxLength={400}
                  value={editExampleStr}
                  onChange={(e) => setEditExampleStr(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#44423D] dark:text-[#C5C1B8] mb-1">
                  Status
                </label>
                <select
                  value={editStatusVal}
                  onChange={(e) => setEditStatusVal(e.target.value as VocabStatus)}
                  className="w-full px-3 py-2 text-sm rounded-md bg-[#FAF9F6] dark:bg-[#141413] border border-[#E4E0D8] dark:border-[#2E2D29]"
                >
                  <option value="learning">Learning</option>
                  <option value="needs_revision">Needs revision</option>
                  <option value="remembered">Remembered</option>
                </select>
              </div>

              <div className="pt-2 border-t border-[#EFECE5] dark:border-[#2A2925] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingWord(null)}
                  className="px-3.5 py-2 rounded-md border border-[#E4E0D8] dark:border-[#2E2D29] text-xs font-medium hover:bg-[#F3F1EC] dark:hover:bg-[#242320] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="px-4 py-2 rounded-md bg-[#2D6A4F] hover:bg-[#23533D] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  {editSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
