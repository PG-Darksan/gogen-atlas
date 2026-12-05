(function () {
  'use strict';

  const { CATEGORIES, CERTAINTY_META, WORDS } = window.GOGEN_DATA;

  const STORAGE_KEYS = {
    theme: 'gogen-atlas:theme',
    bookmarks: 'gogen-atlas:bookmarks',
    read: 'gogen-atlas:read',
    custom: 'gogen-atlas:custom',
    bestStreak: 'gogen-atlas:best-streak',
  };

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore storage errors
    }
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const state = {
    theme: document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light',
    bookmarks: new Set(readJson(STORAGE_KEYS.bookmarks, [])),
    readIds: new Set(readJson(STORAGE_KEYS.read, [])),
    customWords: readJson(STORAGE_KEYS.custom, []),
    bestStreak: Number(readJson(STORAGE_KEYS.bestStreak, 0)) || 0,

    search: '',
    category: 'all',
    originRegion: 'all',
    certainty: 'all',
    collection: 'all',
    sortBy: 'featured',

    spotlightId: null,
    activeDetailId: null,

    quiz: {
      isOpen: false,
      currentWord: null,
      options: [],
      answeredIndex: null,
      score: 0,
      total: 0,
      streak: 0,
    },
  };

  // DOM References
  const els = {
    totalWordsInline: document.getElementById('total-words-inline'),
    readCountText: document.getElementById('read-count-text'),
    readMeterFill: document.getElementById('read-meter-fill'),
    themeToggleBtn: document.getElementById('theme-toggle-btn'),
    themeIcon: document.getElementById('theme-icon'),
    openQuizBtn: document.getElementById('open-quiz-btn'),
    randomWordBtn: document.getElementById('random-word-btn'),
    openAddModalBtn: document.getElementById('open-add-modal-btn'),
    searchInput: document.getElementById('word-search-input'),
    searchClearBtn: document.getElementById('search-clear-btn'),
    searchKbdHint: document.getElementById('search-kbd-hint'),
    spotlightCard: document.getElementById('spotlight-card'),
    categoryTabs: document.getElementById('category-tabs'),
    originFilter: document.getElementById('origin-filter'),
    certaintyFilter: document.getElementById('certainty-filter'),
    collectionFilter: document.getElementById('collection-filter'),
    sortSelect: document.getElementById('sort-select'),
    resetFiltersBtn: document.getElementById('reset-filters-btn'),
    visibleCount: document.getElementById('visible-count'),
    wordGrid: document.getElementById('word-grid'),
    emptyState: document.getElementById('empty-state'),
    emptyResetBtn: document.getElementById('empty-reset-btn'),
    emptyAddBtn: document.getElementById('empty-add-btn'),
    detailBackdrop: document.getElementById('detail-modal-backdrop'),
    detailContent: document.getElementById('detail-modal-content'),
    quizBackdrop: document.getElementById('quiz-modal-backdrop'),
    quizContent: document.getElementById('quiz-modal-content'),
    addBackdrop: document.getElementById('add-modal-backdrop'),
    closeAddModalBtn: document.getElementById('close-add-modal-btn'),
    cancelAddModalBtn: document.getElementById('cancel-add-modal-btn'),
    addWordForm: document.getElementById('add-word-form'),
    toastHost: document.getElementById('toast-host'),
  };

  let toastTimer = null;

  function showToast(message) {
    els.toastHost.innerHTML = `<div class="toast-item">${escapeHtml(message)}</div>`;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toastHost.innerHTML = '';
    }, 2500);
  }

  function getAllWords() {
    return [...state.customWords, ...WORDS];
  }

  function getWordById(id) {
    return getAllWords().find((item) => item.id === id) || null;
  }

  function getCategoryLabel(categoryId) {
    const found = CATEGORIES.find((c) => c.id === categoryId);
    return found ? found.label : categoryId;
  }

  function pickDailyWord() {
    const now = new Date();
    const dayKey = now.getFullYear() * 1000 + now.getMonth() * 40 + now.getDate();
    return WORDS[dayKey % WORDS.length];
  }

  function updateThemeUi() {
    document.documentElement.setAttribute('data-theme', state.theme);
    try {
      localStorage.setItem(STORAGE_KEYS.theme, state.theme);
    } catch {
      // Ignore
    }
    const isDark = state.theme === 'dark';
    els.themeToggleBtn.setAttribute(
      'aria-label',
      isDark ? 'ライトモードに切り替え' : 'ダークモードに切り替え',
    );
    els.themeIcon.innerHTML = isDark
      ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>`
      : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`;
  }

  function updateProgressUi() {
    const all = getAllWords();
    const validIds = new Set(all.map((w) => w.id));
    let readCount = 0;
    for (const id of state.readIds) {
      if (validIds.has(id)) readCount += 1;
    }
    els.totalWordsInline.textContent = String(all.length);
    els.readCountText.textContent = `${readCount} / ${all.length}`;
    const pct = all.length > 0 ? Math.round((readCount / all.length) * 100) : 0;
    els.readMeterFill.style.width = `${pct}%`;
  }

  function renderSpotlight() {
    const word = getWordById(state.spotlightId) || pickDailyWord();
    state.spotlightId = word.id;
    const certainty = CERTAINTY_META[word.certainty] || CERTAINTY_META.established;

    els.spotlightCard.innerHTML = `
      <div>
        <div class="spotlight-top">
          <span class="spotlight-eyebrow">今日のひとこと語源</span>
          <span class="badge ${certainty.className}">${escapeHtml(certainty.label)}</span>
        </div>
        <div class="spotlight-word-line">
          <h2 class="spotlight-word">${escapeHtml(word.word)}</h2>
          <span class="spotlight-reading">${escapeHtml(word.reading)}</span>
        </div>
      </div>

      <p class="spotlight-root">語源：${escapeHtml(word.original)}</p>
      <p class="spotlight-summary">${escapeHtml(word.summary)}</p>

      <div class="spotlight-footer">
        <button type="button" class="btn btn-ghost" id="spotlight-shuffle-btn">別の1語を見る</button>
        <button type="button" class="btn btn-primary" id="spotlight-open-btn">変遷を詳しく読む →</button>
      </div>
    `;

    document.getElementById('spotlight-shuffle-btn').addEventListener('click', () => {
      const pool = getAllWords().filter((item) => item.id !== state.spotlightId);
      if (pool.length === 0) return;
      const next = pool[Math.floor(Math.random() * pool.length)];
      state.spotlightId = next.id;
      renderSpotlight();
    });

    document.getElementById('spotlight-open-btn').addEventListener('click', () => {
      openDetailModal(word.id);
    });
  }

  function renderCategoryTabs() {
    const all = getAllWords();
    const counts = {};
    for (const item of all) {
      counts[item.category] = (counts[item.category] || 0) + 1;
    }

    const tabsHtml = [
      `<button type="button" role="tab" id="cat-tab-all" class="cat-tab ${state.category === 'all' ? 'active' : ''}" aria-selected="${state.category === 'all'}" data-category="all">
        <span>すべて</span>
        <span class="cat-count">${all.length}</span>
      </button>`,
      ...CATEGORIES.map((cat) => {
        const active = state.category === cat.id;
        return `<button type="button" role="tab" id="cat-tab-${cat.id}" class="cat-tab ${active ? 'active' : ''}" aria-selected="${active}" data-category="${cat.id}">
          <span>${escapeHtml(cat.shortLabel)}</span>
          <span class="cat-count">${counts[cat.id] || 0}</span>
        </button>`;
      }),
    ].join('');

    els.categoryTabs.innerHTML = tabsHtml;
  }

  function getFilteredWords() {
    const tokens = state.search
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    const list = getAllWords().filter((item) => {
      if (state.category !== 'all' && item.category !== state.category) return false;
      if (state.originRegion !== 'all' && item.originRegion !== state.originRegion) return false;
      if (state.certainty !== 'all' && item.certainty !== state.certainty) return false;

      if (state.collection === 'bookmarked' && !state.bookmarks.has(item.id)) return false;
      if (state.collection === 'read' && !state.readIds.has(item.id)) return false;
      if (state.collection === 'unread' && state.readIds.has(item.id)) return false;

      if (tokens.length > 0) {
        const stepText = (item.steps || [])
          .map((s) => `${s.stage} ${s.term} ${s.meaning}`)
          .join(' ');
        const haystack = [
          item.word,
          item.reading,
          item.original,
          item.originLabel,
          item.summary,
          item.story,
          item.trivia,
          getCategoryLabel(item.category),
          ...(item.tags || []),
          stepText,
        ]
          .join(' ')
          .toLowerCase();

        for (const token of tokens) {
          if (!haystack.includes(token)) return false;
        }
      }

      return true;
    });

    if (state.sortBy === 'kana') {
      list.sort((a, b) => a.reading.localeCompare(b.reading, 'ja'));
    } else if (state.sortBy === 'surprise') {
      list.sort(
        (a, b) =>
          (b.surprise || 3) - (a.surprise || 3) || a.reading.localeCompare(b.reading, 'ja'),
      );
    }

    return list;
  }

  function hasActiveFilters() {
    return (
      state.search.trim() !== '' ||
      state.category !== 'all' ||
      state.originRegion !== 'all' ||
      state.certainty !== 'all' ||
      state.collection !== 'all'
    );
  }

  function renderWordGrid() {
    const filtered = getFilteredWords();
    els.visibleCount.textContent = String(filtered.length);
    els.resetFiltersBtn.hidden = !hasActiveFilters();
    els.searchClearBtn.hidden = state.search.length === 0;
    els.searchKbdHint.hidden = state.search.length > 0;

    if (filtered.length === 0) {
      els.wordGrid.innerHTML = '';
      els.emptyState.hidden = false;
      return;
    }

    els.emptyState.hidden = true;

    els.wordGrid.innerHTML = filtered
      .map((item) => {
        const certainty = CERTAINTY_META[item.certainty] || CERTAINTY_META.established;
        const isBookmarked = state.bookmarks.has(item.id);
        const isRead = state.readIds.has(item.id);

        const chainHtml = (item.steps || [])
          .slice(0, 3)
          .map((step, index, arr) => {
            const arrow =
              index < arr.length - 1
                ? `<span class="chain-arrow-mini" aria-hidden="true">→</span>`
                : '';
            return `<span class="chain-node-mini" title="${escapeHtml(step.term)}">${escapeHtml(step.term)}</span>${arrow}`;
          })
          .join('');

        return `
          <article class="word-card" tabindex="0" data-word-id="${escapeHtml(item.id)}" aria-label="${escapeHtml(item.word)} の語源を開く">
            <div>
              <div class="word-card-header">
                <div class="word-head-main">
                  <span class="word-reading">${escapeHtml(item.reading)}</span>
                  <h2 class="word-title">${escapeHtml(item.word)}</h2>
                </div>
                <button
                  type="button"
                  class="icon-btn ${isBookmarked ? 'is-bookmarked' : ''}"
                  data-bookmark-id="${escapeHtml(item.id)}"
                  aria-label="${escapeHtml(item.word)} をしおりに追加・解除"
                  aria-pressed="${isBookmarked}"
                  title="${isBookmarked ? 'しおりを外す' : 'しおりに保存'}"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="${isBookmarked ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>
                  </svg>
                </button>
              </div>

              <div class="badge-row">
                <span class="badge badge-origin">${escapeHtml(item.originLabel)}</span>
                <span class="badge ${certainty.className}">${escapeHtml(certainty.label)}</span>
                ${isRead ? '<span class="badge badge-read">読了</span>' : ''}
                ${item.isCustom ? '<span class="badge badge-likely">マイ記録</span>' : ''}
              </div>

              <div class="word-root-preview" style="margin-top: 12px;">
                <span class="word-root-label">語源</span>${escapeHtml(item.original)}
              </div>

              <p class="word-summary" style="margin-top: 10px;">${escapeHtml(item.summary)}</p>
            </div>

            <div>
              ${chainHtml ? `<div class="chain-preview" style="margin-bottom: 12px;">${chainHtml}</div>` : ''}
              <div class="word-card-footer">
                <span>${escapeHtml(getCategoryLabel(item.category))}</span>
                <span class="card-read-cta">変遷を読む →</span>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function toggleBookmark(id) {
    if (state.bookmarks.has(id)) {
      state.bookmarks.delete(id);
      showToast('しおりから外しました');
    } else {
      state.bookmarks.add(id);
      showToast('しおりに保存しました');
    }
    writeJson(STORAGE_KEYS.bookmarks, Array.from(state.bookmarks));
    renderWordGrid();
    if (state.activeDetailId === id) {
      renderDetailModal(id);
    }
  }

  function markAsRead(id) {
    if (!state.readIds.has(id)) {
      state.readIds.add(id);
      writeJson(STORAGE_KEYS.read, Array.from(state.readIds));
      updateProgressUi();
      renderWordGrid();
    }
  }

  function renderDetailModal(id) {
    const word = getWordById(id);
    if (!word) return;
    const certainty = CERTAINTY_META[word.certainty] || CERTAINTY_META.established;
    const isBookmarked = state.bookmarks.has(word.id);

    const stepsHtml = (word.steps || [])
      .map(
        (step) => `
          <div class="timeline-step">
            <div class="timeline-marker" aria-hidden="true">
              <span class="timeline-dot"></span>
              <span class="timeline-line"></span>
            </div>
            <div>
              <div class="timeline-meta">
                <span class="timeline-stage">${escapeHtml(step.stage)}</span>
                <span class="timeline-term">${escapeHtml(step.term)}</span>
              </div>
              <p class="timeline-meaning">${escapeHtml(step.meaning)}</p>
            </div>
          </div>
        `,
      )
      .join('');

    const relatedWords = (word.related || [])
      .map((relId) => getWordById(relId))
      .filter(Boolean);

    const relatedHtml =
      relatedWords.length > 0
        ? `
          <div class="related-section">
            <span class="related-label">つながる言葉（語源ホッピング）</span>
            <div class="related-chips">
              ${relatedWords
                .map(
                  (rel) => `
                    <button type="button" class="related-chip" data-hop-id="${escapeHtml(rel.id)}">
                      <span>${escapeHtml(rel.word)}</span>
                      <span aria-hidden="true">→</span>
                    </button>
                  `,
                )
                .join('')}
            </div>
          </div>
        `
        : '';

    els.detailContent.innerHTML = `
      <div class="modal-header">
        <div class="reader-title-block">
          <span class="reader-reading">${escapeHtml(word.reading)}</span>
          <h2 id="reader-word-title" class="reader-word">${escapeHtml(word.word)}</h2>
          <span class="reader-original">${escapeHtml(word.original)}</span>
          <div class="badge-row" style="margin-top: 6px;">
            <span class="badge badge-origin">${escapeHtml(word.originLabel)}</span>
            <span class="badge ${certainty.className}">${escapeHtml(certainty.label)}</span>
            <span class="badge badge-likely">${escapeHtml(getCategoryLabel(word.category))}</span>
          </div>
        </div>
        <button type="button" class="icon-btn" id="close-detail-btn" aria-label="閉じる">×</button>
      </div>

      ${
        stepsHtml
          ? `
            <div class="etymology-timeline">
              <div class="timeline-heading">意味と形の変遷ルート</div>
              ${stepsHtml}
            </div>
          `
          : ''
      }

      <p class="reader-story">${escapeHtml(word.story)}</p>

      ${
        word.trivia
          ? `
            <div class="trivia-box">
              <strong>豆知識・よくある誤解</strong>
              ${escapeHtml(word.trivia)}
            </div>
          `
          : ''
      }

      ${relatedHtml}

      <div class="modal-footer">
        <div style="display: flex; gap: 8px; flex-wrap: wrap;">
          <button type="button" class="btn ${isBookmarked ? 'btn-primary' : 'btn-secondary'}" id="detail-bookmark-btn">
            ${isBookmarked ? 'しおり済み' : 'しおりに保存'}
          </button>
          <button type="button" class="btn btn-secondary" id="detail-copy-btn">解説をコピー</button>
          ${
            word.isCustom
              ? `<button type="button" class="btn btn-ghost" id="detail-delete-custom-btn" style="color: var(--vermilion-ink);">削除</button>`
              : ''
          }
        </div>
        <button type="button" class="btn btn-secondary" id="detail-random-next-btn">別の語源を引く →</button>
      </div>
    `;

    document.getElementById('close-detail-btn').addEventListener('click', closeDetailModal);
    document.getElementById('detail-bookmark-btn').addEventListener('click', () => {
      toggleBookmark(word.id);
    });
    document.getElementById('detail-copy-btn').addEventListener('click', async () => {
      const text = `【${word.word}（${word.reading}）】\n語源：${word.original}\n${word.summary}\n${word.story}`;
      try {
        await navigator.clipboard.writeText(text);
        showToast('語源の解説をコピーしました');
      } catch {
        showToast('コピーに失敗しました');
      }
    });
    document.getElementById('detail-random-next-btn').addEventListener('click', () => {
      const pool = getAllWords().filter((item) => item.id !== word.id);
      if (pool.length === 0) return;
      const next = pool[Math.floor(Math.random() * pool.length)];
      openDetailModal(next.id);
    });

    const delBtn = document.getElementById('detail-delete-custom-btn');
    if (delBtn) {
      delBtn.addEventListener('click', () => {
        state.customWords = state.customWords.filter((item) => item.id !== word.id);
        state.bookmarks.delete(word.id);
        state.readIds.delete(word.id);
        writeJson(STORAGE_KEYS.custom, state.customWords);
        writeJson(STORAGE_KEYS.bookmarks, Array.from(state.bookmarks));
        writeJson(STORAGE_KEYS.read, Array.from(state.readIds));
        closeDetailModal();
        renderCategoryTabs();
        updateProgressUi();
        renderWordGrid();
        showToast('カスタム語源を削除しました');
      });
    }

    els.detailContent.querySelectorAll('[data-hop-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openDetailModal(btn.getAttribute('data-hop-id'));
      });
    });
  }

  function openDetailModal(id) {
    state.activeDetailId = id;
    markAsRead(id);
    renderDetailModal(id);
    els.detailBackdrop.hidden = false;
    els.detailContent.scrollTop = 0;
  }

  function closeDetailModal() {
    state.activeDetailId = null;
    els.detailBackdrop.hidden = true;
  }

  // ==================== Quiz Logic ====================

  function buildNextQuestion() {
    const pool = getAllWords();
    const prevId = state.quiz.currentWord ? state.quiz.currentWord.id : null;
    const candidates = pool.filter((item) => item.id !== prevId);
    const target = candidates[Math.floor(Math.random() * candidates.length)] || pool[0];

    const distractors = pool
      .filter((item) => item.id !== target.id)
      .sort(() => Math.random() - 0.5)
      .slice(0, 2);

    const options = [
      { wordId: target.id, label: target.original, detail: target.summary, isCorrect: true },
      ...distractors.map((d) => ({
        wordId: d.id,
        label: d.original,
        detail: d.summary,
        isCorrect: false,
      })),
    ].sort(() => Math.random() - 0.5);

    state.quiz.currentWord = target;
    state.quiz.options = options;
    state.quiz.answeredIndex = null;
    renderQuizModal();
  }

  function renderQuizModal() {
    const { currentWord, options, answeredIndex, score, total, streak } = state.quiz;
    if (!currentWord) return;
    const isAnswered = answeredIndex !== null;

    const optionsHtml = options
      .map((opt, idx) => {
        let cls = 'quiz-option';
        if (isAnswered) {
          if (opt.isCorrect) cls += ' is-correct';
          else if (idx === answeredIndex) cls += ' is-wrong';
        }
        return `
          <button
            type="button"
            class="${cls}"
            data-quiz-index="${idx}"
            ${isAnswered ? 'disabled' : ''}
          >
            ${escapeHtml(opt.label)}
          </button>
        `;
      })
      .join('');

    const feedbackHtml = isAnswered
      ? `
        <div class="quiz-feedback">
          <strong>${options[answeredIndex].isCorrect ? '正解！' : '惜しい！'}</strong>
          「${escapeHtml(currentWord.word)}」の語源は <strong>${escapeHtml(currentWord.original)}</strong>。<br />
          ${escapeHtml(currentWord.summary)}
        </div>
      `
      : '';

    els.quizContent.innerHTML = `
      <div class="modal-header">
        <div>
          <h2 id="quiz-modal-title" class="modal-title">語源3択クイズ</h2>
          <div class="quiz-stats-bar" style="margin-top: 4px;">
            <span>正解: <strong>${score} / ${total}</strong></span>
            <span>連続正解: <strong>${streak}</strong></span>
            <span>最高記録: <strong>${state.bestStreak}</strong></span>
          </div>
        </div>
        <button type="button" class="icon-btn" id="close-quiz-btn" aria-label="閉じる">×</button>
      </div>

      <div class="quiz-question-box">
        <div class="quiz-prompt-label">次の言葉の本来の語源・由来はどれでしょう？</div>
        <h3 class="quiz-target-word">${escapeHtml(currentWord.word)}</h3>
        <div class="quiz-target-reading">${escapeHtml(currentWord.reading)}</div>
      </div>

      <div class="quiz-options">${optionsHtml}</div>

      ${feedbackHtml}

      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" id="quiz-open-detail-btn" ${isAnswered ? '' : 'disabled'}>
          この言葉の詳細を見る
        </button>
        <button type="button" class="btn btn-primary" id="quiz-next-btn">
          ${isAnswered ? '次の問題へ →' : '問題をスキップ'}
        </button>
      </div>
    `;

    document.getElementById('close-quiz-btn').addEventListener('click', closeQuizModal);
    document.getElementById('quiz-next-btn').addEventListener('click', buildNextQuestion);

    const openDetailBtn = document.getElementById('quiz-open-detail-btn');
    if (openDetailBtn && isAnswered) {
      openDetailBtn.addEventListener('click', () => {
        const targetId = currentWord.id;
        closeQuizModal();
        openDetailModal(targetId);
      });
    }

    els.quizContent.querySelectorAll('[data-quiz-index]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.quiz.answeredIndex !== null) return;
        const idx = Number(btn.getAttribute('data-quiz-index'));
        state.quiz.answeredIndex = idx;
        state.quiz.total += 1;
        if (state.quiz.options[idx].isCorrect) {
          state.quiz.score += 1;
          state.quiz.streak += 1;
          if (state.quiz.streak > state.bestStreak) {
            state.bestStreak = state.quiz.streak;
            writeJson(STORAGE_KEYS.bestStreak, state.bestStreak);
          }
        } else {
          state.quiz.streak = 0;
        }
        renderQuizModal();
      });
    });
  }

  function openQuizModal() {
    state.quiz.isOpen = true;
    els.quizBackdrop.hidden = false;
    buildNextQuestion();
  }

  function closeQuizModal() {
    state.quiz.isOpen = false;
    els.quizBackdrop.hidden = true;
  }

  // ==================== Add Custom Word Modal ====================

  function openAddModal() {
    els.addBackdrop.hidden = false;
    document.getElementById('custom-word-input').focus();
  }

  function closeAddModal() {
    els.addBackdrop.hidden = true;
  }

  function resetAllFilters() {
    state.search = '';
    state.category = 'all';
    state.originRegion = 'all';
    state.certainty = 'all';
    state.collection = 'all';
    els.searchInput.value = '';
    els.originFilter.value = 'all';
    els.certaintyFilter.value = 'all';
    els.collectionFilter.value = 'all';
    renderCategoryTabs();
    renderWordGrid();
  }

  // ==================== Event Bindings ====================

  function bindEvents() {
    els.themeToggleBtn.addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      updateThemeUi();
    });

    els.openQuizBtn.addEventListener('click', openQuizModal);
    els.openAddModalBtn.addEventListener('click', openAddModal);
    els.emptyAddBtn.addEventListener('click', openAddModal);

    els.randomWordBtn.addEventListener('click', () => {
      const pool = getAllWords();
      const picked = pool[Math.floor(Math.random() * pool.length)];
      if (picked) openDetailModal(picked.id);
    });

    els.searchInput.addEventListener('input', (event) => {
      state.search = event.target.value;
      renderWordGrid();
    });

    els.searchClearBtn.addEventListener('click', () => {
      state.search = '';
      els.searchInput.value = '';
      renderWordGrid();
      els.searchInput.focus();
    });

    document.querySelectorAll('[data-quick-search]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const keyword = btn.getAttribute('data-quick-search') || '';
        state.search = keyword;
        els.searchInput.value = keyword;
        renderWordGrid();
      });
    });

    els.categoryTabs.addEventListener('click', (event) => {
      const tab = event.target.closest('[data-category]');
      if (!tab) return;
      state.category = tab.getAttribute('data-category');
      renderCategoryTabs();
      renderWordGrid();
    });

    els.originFilter.addEventListener('change', (e) => {
      state.originRegion = e.target.value;
      renderWordGrid();
    });

    els.certaintyFilter.addEventListener('change', (e) => {
      state.certainty = e.target.value;
      renderWordGrid();
    });

    els.collectionFilter.addEventListener('change', (e) => {
      state.collection = e.target.value;
      renderWordGrid();
    });

    els.sortSelect.addEventListener('change', (e) => {
      state.sortBy = e.target.value;
      renderWordGrid();
    });

    els.resetFiltersBtn.addEventListener('click', resetAllFilters);
    els.emptyResetBtn.addEventListener('click', resetAllFilters);

    els.wordGrid.addEventListener('click', (event) => {
      const bookmarkBtn = event.target.closest('[data-bookmark-id]');
      if (bookmarkBtn) {
        event.stopPropagation();
        toggleBookmark(bookmarkBtn.getAttribute('data-bookmark-id'));
        return;
      }
      const card = event.target.closest('[data-word-id]');
      if (card) {
        openDetailModal(card.getAttribute('data-word-id'));
      }
    });

    els.wordGrid.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const card = event.target.closest('[data-word-id]');
      if (!card || event.target.closest('button')) return;
      event.preventDefault();
      openDetailModal(card.getAttribute('data-word-id'));
    });

    els.detailBackdrop.addEventListener('click', (event) => {
      if (event.target === els.detailBackdrop) closeDetailModal();
    });

    els.quizBackdrop.addEventListener('click', (event) => {
      if (event.target === els.quizBackdrop) closeQuizModal();
    });

    els.addBackdrop.addEventListener('click', (event) => {
      if (event.target === els.addBackdrop) closeAddModal();
    });

    els.closeAddModalBtn.addEventListener('click', closeAddModal);
    els.cancelAddModalBtn.addEventListener('click', closeAddModal);

    els.addWordForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const word = document.getElementById('custom-word-input').value.trim();
      const reading = document.getElementById('custom-reading-input').value.trim();
      const category = document.getElementById('custom-category-select').value;
      const originRegion = document.getElementById('custom-origin-select').value;
      const original = document.getElementById('custom-root-input').value.trim();
      const summary = document.getElementById('custom-summary-input').value.trim();
      const story = document.getElementById('custom-story-input').value.trim();
      const stepsRaw = document.getElementById('custom-steps-input').value.trim();

      if (!word || !reading || !original || !summary) return;

      const originMap = {
        japanese: '日本古語・文化',
        chinese: '漢籍・中国古典',
        classical: 'ギリシャ・ラテン・聖書',
        europe: '欧州諸語',
        world: '世界の言語',
      };

      const steps = stepsRaw
        ? stepsRaw
            .split('>')
            .map((part, idx) => ({
              stage: `Step ${idx + 1}`,
              term: part.trim(),
              meaning: idx === 0 ? '元の言葉・成り立ち' : '意味・形の変化',
            }))
            .filter((s) => s.term.length > 0)
        : [
            { stage: 'ルーツ', term: original, meaning: '由来となった言葉や出来事' },
            { stage: '現代', term: word, meaning: summary },
          ];

      const newEntry = {
        id: `custom-${Date.now()}`,
        word,
        reading,
        original,
        category,
        originRegion,
        originLabel: originMap[originRegion] || 'カスタム記録',
        certainty: 'likely',
        surprise: 4,
        summary,
        story: story || summary,
        trivia: '',
        steps,
        tags: [word, reading, original],
        related: [],
        isCustom: true,
      };

      state.customWords.unshift(newEntry);
      writeJson(STORAGE_KEYS.custom, state.customWords);
      els.addWordForm.reset();
      closeAddModal();
      renderCategoryTabs();
      updateProgressUi();
      renderWordGrid();
      showToast(`「${word}」を図鑑に追加しました`);
    });

    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        if (!els.detailBackdrop.hidden) closeDetailModal();
        if (!els.quizBackdrop.hidden) closeQuizModal();
        if (!els.addBackdrop.hidden) closeAddModal();
        return;
      }

      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      els.searchInput.focus();
    });
  }

  // Init
  updateThemeUi();
  updateProgressUi();
  renderSpotlight();
  renderCategoryTabs();
  renderWordGrid();
  bindEvents();
})();
