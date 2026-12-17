(() => {
  'use strict';
  const MODULES = [
    { id: 'modeling', label: 'Modeling dan Bentuk 3D', short: 'Modeling', file: '01-modeling-dan-bentuk-3d.pdf', description: 'Mesh, topology, prosedur modeling, terrain, dan penggunaan Blender serta SketchUp.' },
    { id: 'visual', label: 'Tampilan Visual Scene', short: 'Visual', file: '02-tampilan-visual-scene.pdf', description: 'Material, pencahayaan, kamera, composition, dan rendering scene.' },
    { id: 'animation', label: 'Animasi dan Simulasi', short: 'Animasi', file: '03-animasi-dan-simulasi.pdf', description: 'Perencanaan, keyframe, rigging, teknik animasi, dan simulasi.' },
    { id: 'game', label: 'Workflow Aset Game dan VR', short: 'Game/VR', file: '04-workflow-aset-game-vr.pdf', description: 'Pipeline aset real-time, UV, baking, optimasi, ekspor, game, dan VR.' }
  ];
  const TYPE_LABELS = { single: 'Pilihan tunggal', multiple: 'Pilih beberapa', true_false: 'Benar / salah' };
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const state = { bank: [], attempt: [], answers: new Map(), checked: new Set(), feedback: 'end', flagged: new Set(), picked: new Set(), index: 0, reviewFilter: 'all', currentMaterial: 0 };
  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const sorted = (a) => [...a].sort();
  const equalAnswers = (a, b) => sorted(a || []).join('|') === sorted(b || []).join('|');
  const labelModule = (id) => MODULES.find((m) => m.id === id)?.label || id;
  const sourceLabel = (q) => q.source === 'classroom' ? `Kuis kelas · nomor ${q.sourceNumber}` : `Latihan tambahan · nomor ${q.sourceNumber}`;

  async function loadBank() {
    const files = MODULES.map((m) => fetch(`./data/questions/${m.id}.json`).then((r) => {
      if (!r.ok) throw new Error(`Tidak dapat memuat ${m.id}.json`);
      return r.json();
    }));
    const parts = await Promise.all(files);
    state.bank = parts.flatMap((part) => part.questions);
    renderBankSummary();
    renderPicker();
    $('#start-quiz').disabled = false;
  }
  function selectedValues(name) { return $$(`input[name="${name}"]:checked`).map((input) => input.value); }
  function currentPool() {
    const modules = selectedValues('module');
    const sources = selectedValues('source');
    const types = selectedValues('type');
    return state.bank.filter((q) => modules.includes(q.module) && sources.includes(q.source === 'classroom' ? 'classroom' : 'practice') && types.includes(q.type));
  }
  function renderBankSummary() {
    const classCount = state.bank.filter((q) => q.source === 'classroom').length;
    const practiceCount = state.bank.length - classCount;
    $('#bank-count').textContent = `${state.bank.length} soal`;
    $('#classroom-count').textContent = classCount;
    $('#practice-count').textContent = practiceCount;
    MODULES.forEach((m) => { const node = $(`[data-count="${m.id}"]`); if (node) node.textContent = `${state.bank.filter((q) => q.module === m.id).length}`; });
    refreshPool();
  }
  function refreshPool() {
    const pool = currentPool();
    const count = $('#question-count');
    count.max = String(Math.max(pool.length, 1));
    if (Number(count.value) > pool.length) count.value = String(pool.length || 1);
    $('#pool-count').textContent = `${pool.length} soal sesuai pilihanmu`;
    $('#start-quiz').disabled = !state.bank.length || !pool.length;
    renderPicker();
  }
  function renderPicker() {
    const container = $('#picker-list');
    if (!container) return;
    const pool = currentPool();
    const query = $('#question-search').value.trim().toLocaleLowerCase('id');
    const matching = pool.filter((q) => {
      const no = q.source === 'classroom' ? `kuis kelas nomor ${q.sourceNumber}` : `latihan ${q.sourceNumber}`;
      return !query || `${q.prompt} ${no} ${labelModule(q.module)} ${sourceLabel(q)}`.toLocaleLowerCase('id').includes(query);
    });
    const pickedFromPool = new Set([...state.picked].filter((id) => pool.some((q) => q.id === id)));
    if (!matching.length) container.innerHTML = '<p class="empty-picker">Tidak ada soal yang cocok dengan filter ini.</p>';
    else container.innerHTML = matching.map((q) => {
      const ref = q.source === 'classroom' ? `Kuis kelas #${q.sourceNumber}` : `Latihan #${q.sourceNumber}`;
      return `<label class="picker-item"><input type="checkbox" value="${escapeHtml(q.id)}" ${pickedFromPool.has(q.id) ? 'checked' : ''}><span>${escapeHtml(q.prompt)}<small>${escapeHtml(labelModule(q.module))} · ${escapeHtml(ref)} · ${escapeHtml(TYPE_LABELS[q.type])}</small></span></label>`;
    }).join('');
    const pickedCount = state.picked.size;
    $('#picked-count').textContent = pickedCount ? `${pickedCount} nomor dipilih` : 'Belum ada nomor dipilih';
    $$('.picker-item input', container).forEach((input) => input.addEventListener('change', () => {
      input.checked ? state.picked.add(input.value) : state.picked.delete(input.value);
      const selected = state.picked.size;
      $('#picked-count').textContent = selected ? `${selected} nomor dipilih` : 'Belum ada nomor dipilih';
      if (selected) $('#question-count').value = String(selected);
    }));
  }
  function showView(name) {
    const map = { builder: '#builder-view', quiz: '#quiz-view', results: '#results-view', materials: '#materials-view' };
    Object.entries(map).forEach(([key, selector]) => {
      const node = $(selector); node.hidden = key !== name; node.classList.toggle('is-visible', key === name);
    });
    $('#nav-quiz').classList.toggle('is-active', name === 'builder' || name === 'quiz' || name === 'results');
    $('#nav-materials').classList.toggle('is-active', name === 'materials');
    $('#nav-quiz').setAttribute('aria-current', name === 'builder' || name === 'quiz' || name === 'results' ? 'page' : 'false');
    $('#nav-materials').setAttribute('aria-current', name === 'materials' ? 'page' : 'false');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function startQuiz() {
    const pool = currentPool();
    const chosenIds = [...state.picked].filter((id) => pool.some((q) => q.id === id));
    const candidates = chosenIds.length ? pool.filter((q) => chosenIds.includes(q.id)) : pool;
    if (!candidates.length) { $('#form-error').hidden = false; $('#form-error').textContent = 'Pilih setidaknya satu materi, sumber, dan jenis soal.'; return; }
    const shuffle = $('#shuffle-questions').checked;
    const questions = [...candidates];
    if (shuffle) questions.sort(() => Math.random() - .5);
    state.attempt = chosenIds.length ? questions : questions.slice(0, Math.min(Number($('#question-count').value) || 1, questions.length));
    state.answers = new Map();
    state.checked.clear();
    state.feedback = $('input[name="feedback"]:checked').value;
    state.flagged = new Set(); state.index = 0;
    $('#form-error').hidden = true;
    $('#quiz-heading').textContent = `${state.attempt.length} soal`;
    const moduleIds = [...new Set(state.attempt.map((q) => q.module))];
    $('#quiz-module-label').textContent = moduleIds.length === 1 ? labelModule(moduleIds[0]).toLocaleUpperCase('id') : `${moduleIds.length} MATERI DIGABUNG`; 
    $('#finish-prompt').hidden = true;
    renderQuestion(); showView('quiz');
  }
  function renderQuestion() {
    const q = state.attempt[state.index];
    if (!q) return;
    const saved = state.answers.get(q.id) || [];
    $('#question-number').textContent = `Soal ${state.index + 1}`;
    $('#question-origin').textContent = sourceLabel(q);
    $('#question-prompt').textContent = q.prompt;
    $('#selection-hint').textContent = q.type === 'multiple' ? 'Pilih semua jawaban yang tepat.' : q.type === 'true_false' ? 'Pilih satu jawaban.' : 'Pilih satu jawaban.';
    $('#flag-question').setAttribute('aria-pressed', String(state.flagged.has(q.id)));
    $('#flag-question').textContent = state.flagged.has(q.id) ? 'Ditandai untuk dicek' : 'Tandai untuk dicek';
    const inputType = q.type === 'multiple' ? 'checkbox' : 'radio';
    const checked = state.checked.has(q.id);
    $('#answer-list').disabled = checked;
    $('#answer-list').innerHTML = '<legend class="sr-only">Pilih jawaban</legend>' + q.options.map((option) => `<label class="answer-option"><input type="${inputType}" name="answer" value="${escapeHtml(option.id)}" ${saved.includes(option.id) ? 'checked' : ''}><span class="answer-letter">${escapeHtml(option.id)}</span><span>${escapeHtml(option.text)}</span></label>`).join('');
    $('#question-position').textContent = `${state.index + 1} / ${state.attempt.length}`;
    $('#previous-question').disabled = state.index === 0;
    const feedback = $('#question-feedback');
    feedback.hidden = !checked;
    feedback.innerHTML = checked ? feedbackMarkup(q) : '';
    const last = state.index === state.attempt.length - 1;
    $('#next-question').textContent = last && !checked && state.feedback === 'immediate' && saved.length
      ? 'Cek jawaban'
      : last ? 'Selesai' : checked ? 'Lanjut ke soal berikutnya' : 'Berikutnya';
    $('#finish-prompt').hidden = true;
    renderQuestionNav();
  }
  function captureAnswer() {
    const q = state.attempt[state.index];
    if (!q || state.checked.has(q.id)) return;
    state.answers.set(q.id, $$('input[name="answer"]:checked').map((input) => input.value));
  }
  function renderQuestionNav() {
    const countAnswered = state.attempt.filter((q) => (state.answers.get(q.id) || []).length).length;
    $('#attempt-progress').textContent = `${countAnswered} / ${state.attempt.length} terjawab`;
    $('#question-nav').innerHTML = state.attempt.map((q, index) => `<button type="button" aria-label="Soal ${index + 1}${(state.answers.get(q.id) || []).length ? ', terjawab' : ', belum dijawab'}${state.flagged.has(q.id) ? ', ditandai' : ''}" class="${index === state.index ? 'is-current ' : ''}${(state.answers.get(q.id) || []).length ? 'is-answered ' : ''}${state.flagged.has(q.id) ? 'is-flagged' : ''}" data-question-index="${index}">${index + 1}</button>`).join('');
    $$('[data-question-index]').forEach((button) => button.addEventListener('click', () => { captureAnswer(); state.index = Number(button.dataset.questionIndex); renderQuestion(); }));
  }
  function showFinishPrompt() {
    captureAnswer();
    const unanswered = state.attempt.length - state.attempt.filter((q) => (state.answers.get(q.id) || []).length).length;
    $('#finish-message').textContent = unanswered ? `Masih ada ${unanswered} soal yang belum dijawab. Kirim latihan sekarang?` : 'Semua soal sudah dijawab. Kirim latihan sekarang?';
    $('#finish-prompt').hidden = false;
    $('#finish-prompt').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  function finishQuiz() {
    captureAnswer();
    const right = state.attempt.filter((q) => equalAnswers(state.answers.get(q.id), q.answer)).length;
    const total = state.attempt.length;
    const percent = Math.round((right / total) * 100);
    $('#score-value').textContent = `${right} / ${total}`;
    $('#score-detail').textContent = `${percent}% benar`;
    $('#result-summary').textContent = right === total ? 'Semua jawabanmu tepat. Lihat kembali penjelasannya untuk menguatkan konsep.' : `Periksa kembali jawaban yang belum tepat. Baca pembahasan untuk meninjau konsepnya.`;
    renderReview('all'); showView('results');
  }
  function answerText(q, ids) {
    if (!ids?.length) return 'Belum dijawab';
    return ids.map((id) => q.options.find((o) => o.id === id)?.text || id).join('; ');
  }
  function feedbackMarkup(q) {
    const chosen = state.answers.get(q.id);
    const correct = equalAnswers(chosen, q.answer);
    const status = correct ? 'Benar' : chosen?.length ? 'Belum tepat' : 'Belum dijawab';
    const detail = q.detail ? `<p>${escapeHtml(q.detail)}</p>` : '';
    return `<p class="review-answer"><strong class="review-status ${correct ? 'is-correct' : ''}">${status}</strong></p>
      <p class="review-answer"><strong>Jawabanmu</strong> · ${escapeHtml(answerText(q, chosen))}</p>
      <p class="review-answer"><strong>Jawaban benar</strong> · ${escapeHtml(answerText(q, q.answer))}</p>
      <div class="review-explanation"><strong>Pembahasan</strong><p>${escapeHtml(q.explanation)}</p>${detail}</div>`;
  }
  function renderReview(filter) {
    state.reviewFilter = filter;
    $$('.filter-tab').forEach((tab) => tab.classList.toggle('is-active', tab.dataset.reviewFilter === filter));
    const items = state.attempt.map((q, index) => ({ q, index, correct: equalAnswers(state.answers.get(q.id), q.answer) })).filter((item) => filter === 'all' || (filter === 'wrong' ? !item.correct : item.correct));
    $('#review-list').innerHTML = items.length ? items.map(({ q, index }) => `<article class="review-card"><div class="review-head"><span class="review-number">Soal ${index + 1} · ${escapeHtml(labelModule(q.module))}</span><span class="origin-label">${escapeHtml(sourceLabel(q))}</span></div><h3>${escapeHtml(q.prompt)}</h3>${feedbackMarkup(q)}</article>`).join('') : '<p class="empty-picker">Tidak ada soal pada filter ini.</p>';
  }
  function renderMaterials() {
    $('#material-list').innerHTML = MODULES.map((m, index) => `<button type="button" class="material-choice ${index === state.currentMaterial ? 'is-active' : ''}" data-material-index="${index}">${escapeHtml(m.label)}<small>Materi ${String(index + 1).padStart(2, '0')}</small></button>`).join('');
    $$('[data-material-index]').forEach((button) => button.addEventListener('click', () => selectMaterial(Number(button.dataset.materialIndex))));
    selectMaterial(state.currentMaterial, false);
  }
  function selectMaterial(index, refreshButtons = true) {
    state.currentMaterial = index;
    const m = MODULES[index];
    $('#material-kicker').textContent = `MATERI ${String(index + 1).padStart(2, '0')}`;
    $('#material-title').textContent = m.label;
    $('#material-description').textContent = m.description;
    const path = `./materi/panduan/${m.file}`;
    $('#material-frame').src = path;
    $('#material-download').href = path;
    $('#material-download').download = m.file;
    if (refreshButtons) $$('[data-material-index]').forEach((button) => button.classList.toggle('is-active', Number(button.dataset.materialIndex) === index));
  }

  $('#nav-quiz').addEventListener('click', () => showView('builder'));
  $('#nav-materials').addEventListener('click', () => showView('materials'));
  $$('[data-open-materials]').forEach((link) => link.addEventListener('click', (event) => { event.preventDefault(); renderMaterials(); showView('materials'); }));
  $('#quiz-form').addEventListener('submit', (event) => { event.preventDefault(); startQuiz(); });
  $$('input[name="module"], input[name="source"], input[name="type"]').forEach((input) => input.addEventListener('change', refreshPool));
  $('#question-search').addEventListener('input', renderPicker);
  $('#question-count').addEventListener('input', () => { const n = Number($('#question-count').value); if (n > 0 && state.picked.size) { state.picked.clear(); renderPicker(); } });
  $('#select-all-modules').addEventListener('click', () => { $$('input[name="module"]').forEach((el) => { el.checked = true; }); refreshPool(); });
  $('#clear-modules').addEventListener('click', () => { $$('input[name="module"]').forEach((el) => { el.checked = false; }); refreshPool(); });
  $('#pick-visible').addEventListener('click', () => { $$('.picker-item input').forEach((input) => { input.checked = true; state.picked.add(input.value); }); const n = state.picked.size; $('#picked-count').textContent = n ? `${n} nomor dipilih` : 'Belum ada nomor dipilih'; if (n) $('#question-count').value = String(n); });
  $('#unpick-visible').addEventListener('click', () => { $$('.picker-item input').forEach((input) => { input.checked = false; state.picked.delete(input.value); }); const n = state.picked.size; $('#picked-count').textContent = n ? `${n} nomor dipilih` : 'Belum ada nomor dipilih'; });
  $('#answer-form').addEventListener('change', () => {
    captureAnswer();
    renderQuestionNav();
    if (state.feedback === 'immediate' && state.index === state.attempt.length - 1) {
      const current = state.attempt[state.index];
      $('#next-question').textContent = state.answers.get(current.id)?.length ? 'Cek jawaban' : 'Selesai';
    }
  });
  $('#previous-question').addEventListener('click', () => { captureAnswer(); if (state.index > 0) state.index--; renderQuestion(); });
  $('#next-question').addEventListener('click', () => {
    captureAnswer();
    const q = state.attempt[state.index];
    if (state.feedback === 'immediate' && !state.checked.has(q.id) && state.answers.get(q.id)?.length) {
      state.checked.add(q.id);
      renderQuestion();
      $('#question-feedback').focus();
      return;
    }
    if (state.index === state.attempt.length - 1) {
      showFinishPrompt();
      return;
    }
    state.index++;
    renderQuestion();
    $('#question-prompt').focus();
  });
  $('#flag-question').addEventListener('click', () => { const id = state.attempt[state.index].id; state.flagged.has(id) ? state.flagged.delete(id) : state.flagged.add(id); renderQuestion(); });
  $('#confirm-finish').addEventListener('click', finishQuiz);
  $('#keep-working').addEventListener('click', () => { $('#finish-prompt').hidden = true; });
  $('#exit-quiz').addEventListener('click', () => { if (window.confirm('Keluar dari latihan ini? Jawaban yang belum dikirim akan hilang.')) showView('builder'); });
  $$('.filter-tab').forEach((tab) => tab.addEventListener('click', () => renderReview(tab.dataset.reviewFilter)));
  $('#new-quiz').addEventListener('click', () => showView('builder'));
  $('#review-wrong').addEventListener('click', () => { renderReview('wrong'); $('#review-list').scrollIntoView({ behavior: 'smooth' }); });
  renderMaterials();
  loadBank().catch((error) => {
    console.error(error);
    $('#bank-count').textContent = 'Soal belum termuat';
    $('#pool-count').textContent = 'Pastikan web dijalankan melalui server lokal atau hosting.';
    $('#form-error').hidden = false;
    $('#form-error').textContent = 'Bank soal gagal dimuat. Coba muat ulang halaman.';
  });
})();
