import {
  uid, cleanCueText, basicSimplifiedToTraditional, formatClock, parseClock,
  cuesToSrt, cuesToVtt, cuesToTxt, parseSrt, parseTxtTranscript,
  normalizeCues, parseGlossary, highlightSegments,
  fillerPreview, cleanFillersFromText, detectIssues, ISSUE_CATEGORY_LABELS,
  DEFAULT_DELETE_WORDS, parseUserRules, userRulesPreview, applyUserRules,
  issuesToTxt, chapterCandidates, chaptersToTxt, wordsToCues,
  autoProcessCues, srtDownload, formatAutoProgress, runAutoQueue,
} from './lib.js';

const $ = (id) => document.getElementById(id);
const els = {
  fileInput: $('file-input'), fileQueue: $('file-queue'), fileInfo: $('file-info'),
  model: $('model-select'), glossary: $('glossary-input'), importInput: $('import-input'),
  deleteWords: $('delete-words-input'), replaceRules: $('replace-rules-input'),
  btnSaveRules: $('btn-save-rules'), btnClearRules: $('btn-clear-rules'), rulesStatus: $('rules-status'),
  btnAuto: $('btn-auto'), btnTranscribe: $('btn-transcribe'), btnCancel: $('btn-cancel'), btnContinue: $('btn-continue'),
  progressText: $('progress-text'), progressBar: $('progress-bar'),
  video: $('video'), overlay: $('subtitle-overlay'), currentLabel: $('current-cue-label'),
  cueList: $('cue-list'), search: $('search-input'), replace: $('replace-input'),
  replaceInfo: $('replace-info'), btnUndo: $('btn-undo'), btnRestore: $('btn-restore-original'),
  fillerPreview: $('filler-preview'), btnFillerApply: $('btn-filler-apply'),
  issueList: $('issue-list'), issuesSummary: $('issues-summary'), btnExportIssues: $('btn-export-issues'),
  chapterList: $('chapter-list'), btnExportChapters: $('btn-export-chapters'),
  exportNote: $('export-note'), exportList: $('export-list'),
};

const state = {
  files: [], results: [], currentFile: null, currentIndex: -1, objectUrl: null, duration: 0,
  cues: [], originalCues: [], preTrimCues: [], issues: [], chapters: [],
  undoStack: [], worker: null, audioData: null, nextBlock: 0, totalBlocks: 0,
  transcribing: false, loopCueId: null, fillerPlan: null, replacePlan: null,
  startedAt: 0, completedBlocks: 0,
  autoRunning: false, autoPaused: false, autoPauseRequested: false, autoNextIndex: 0,
  jobResolve: null, jobAuto: false, cancelRequested: false, decoding: false,
};

// ---------- 步驟導覽與區塊展開 ----------
function setCurrentStep(n) {
  document.querySelectorAll('[data-step-link]').forEach((a) => {
    if (Number(a.dataset.stepLink) === n) a.setAttribute('aria-current', 'step');
    else a.removeAttribute('aria-current');
  });
}
function openStep(id) {
  const el = $(id);
  if (el && el.tagName === 'DETAILS') el.open = true;
}
function openWorkSteps() {
  openStep('step-proof');
  openStep('step-review');
  openStep('step-export');
  setCurrentStep(2);
}
document.querySelectorAll('[data-step-link]').forEach((a) => {
  a.addEventListener('click', () => {
    setCurrentStep(Number(a.dataset.stepLink));
    openStep(a.getAttribute('href').slice(1));
  });
});

// ---------- 簡轉繁（OpenCC，載入失敗時用基本對照表） ----------
let openccConvert = null;
async function initOpenCC() {
  try {
    const mod = await import('https://cdn.jsdelivr.net/npm/opencc-js@1.0.5/dist/esm/cn2t.js');
    openccConvert = mod.Converter({ from: 'cn', to: 'tw' });
  } catch {
    try {
      const mod = await import('https://cdn.jsdelivr.net/npm/opencc-js@1.0.5/+esm');
      openccConvert = mod.Converter({ from: 'cn', to: 'tw' });
    } catch { openccConvert = null; }
  }
}
initOpenCC();
function toTraditional(text) {
  const t = openccConvert ? openccConvert(text) : basicSimplifiedToTraditional(text);
  return cleanCueText(t);
}

// ---------- 自動存檔 ----------
function storageKey() {
  if (!state.currentFile) return null;
  return `ai-subtitle:${state.currentFile.name}:${state.currentFile.size}`;
}
function blankResult(file) {
  return {
    file, status: '待處理', cues: [], originalCues: [], preTrimCues: [],
    issues: [], chapters: [], nextBlock: 0, totalBlocks: 0, error: '', deletedCount: 0, replacedCount: 0,
  };
}
function currentResult() {
  return state.currentIndex >= 0 ? state.results[state.currentIndex] : null;
}
function syncCurrentResult(status) {
  const result = currentResult();
  if (!result) return;
  result.cues = state.cues;
  result.originalCues = state.originalCues;
  result.preTrimCues = state.preTrimCues;
  result.issues = state.issues;
  result.chapters = state.chapters;
  result.nextBlock = state.nextBlock;
  result.totalBlocks = state.totalBlocks;
  if (status) result.status = status;
}
function autosave() {
  syncCurrentResult();
  const key = storageKey();
  if (key) {
    try {
      localStorage.setItem(key, JSON.stringify({
        cues: state.cues, originalCues: state.originalCues, preTrimCues: state.preTrimCues,
        issues: state.issues, chapters: state.chapters, savedAt: Date.now(),
      }));
    } catch { /* 空間不足時略過 */ }
  }
  try { localStorage.setItem('ai-subtitle:glossary', els.glossary.value); } catch {}
  saveRules();
}
function restoreSaved() {
  const key = storageKey();
  if (!key) return false;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return false;
    const data = JSON.parse(raw);
    if (data.cues && data.cues.length) {
      state.cues = data.cues;
      state.originalCues = data.originalCues || [];
      state.preTrimCues = data.preTrimCues || [];
      state.issues = data.issues || [];
      state.chapters = data.chapters || [];
      return true;
    }
  } catch {}
  return false;
}
els.glossary.value = localStorage.getItem('ai-subtitle:glossary') || '';
const savedDeleteWords = localStorage.getItem('ai-subtitle:delete-words');
els.deleteWords.value = savedDeleteWords === null ? DEFAULT_DELETE_WORDS.join('\n') : savedDeleteWords;
els.replaceRules.value = localStorage.getItem('ai-subtitle:replace-rules') || '';
function clearRulePreview() {
  state.fillerPlan = null;
  els.fillerPreview.innerHTML = '';
  els.btnFillerApply.disabled = true;
}
els.glossary.addEventListener('input', () => { clearRulePreview(); autosave(); renderCues(); });
for (const input of [els.deleteWords, els.replaceRules]) {
  input.addEventListener('input', () => {
    els.rulesStatus.textContent = '';
    clearRulePreview();
    autosave();
  });
}
function saveRules() {
  try {
    localStorage.setItem('ai-subtitle:delete-words', els.deleteWords.value);
    localStorage.setItem('ai-subtitle:replace-rules', els.replaceRules.value);
    return true;
  } catch {
    return false;
  }
}
els.btnSaveRules.addEventListener('click', () => {
  els.rulesStatus.textContent = saveRules() ? '已儲存' : '儲存失敗';
});
els.btnClearRules.addEventListener('click', () => {
  els.deleteWords.value = '';
  els.replaceRules.value = '';
  clearRulePreview();
  els.rulesStatus.textContent = saveRules() ? '已清空' : '儲存失敗';
});

function glossary() { return parseGlossary(els.glossary.value); }
function userRules() { return parseUserRules(els.deleteWords.value, els.replaceRules.value); }

// ---------- 復原 ----------
function pushUndo(label) {
  state.undoStack.push({ label, cues: JSON.parse(JSON.stringify(state.cues)) });
  if (state.undoStack.length > 50) state.undoStack.shift();
  els.btnUndo.disabled = false;
  els.btnUndo.textContent = '復原';
}
els.btnUndo.addEventListener('click', () => {
  const last = state.undoStack.pop();
  if (!last) return;
  state.cues = last.cues;
  els.btnUndo.disabled = state.undoStack.length === 0;
  els.btnUndo.textContent = '復原';
  renderAll();
  autosave();
});
els.btnRestore.addEventListener('click', () => {
  if (!state.originalCues.length) return;
  pushUndo('還原');
  state.cues = JSON.parse(JSON.stringify(state.originalCues));
  renderAll(); autosave();
});

// ---------- 檔案選擇 ----------
els.fileInput.addEventListener('change', () => {
  if (state.autoRunning || state.transcribing) return;
  state.files = [...els.fileInput.files];
  state.results = state.files.map(blankResult);
  state.autoPaused = false;
  state.autoNextIndex = 0;
  renderFileQueue();
  renderExportList();
  if (state.files.length) selectFile(state.files[0], 0);
});
function renderFileQueue() {
  els.fileQueue.innerHTML = '';
  state.files.forEach((file, i) => {
    const result = state.results[i] || blankResult(file);
    const row = document.createElement('div');
    row.className = 'file-row';
    const btn = document.createElement('button');
    btn.className = 'file-main' + (state.currentIndex === i ? ' current' : '');
    btn.textContent = `${i + 1}、${file.name}（${(file.size / 1024 / 1024).toFixed(1)}MB）`;
    btn.disabled = state.autoRunning || state.transcribing;
    btn.addEventListener('click', () => selectFile(file, i));
    row.appendChild(btn);
    if (result.status !== '待處理') {
      const status = document.createElement('span');
      status.className = 'file-status';
      status.textContent = result.status;
      row.appendChild(status);
    }
    if (result.status === '完成' && result.cues.length) {
      const dl = document.createElement('button');
      dl.className = 'small';
      dl.textContent = 'SRT';
      dl.addEventListener('click', () => downloadResultSrt(result));
      row.appendChild(dl);
    }
    els.fileQueue.appendChild(row);
  });
}
function selectFile(file, index = state.files.indexOf(file)) {
  const sameFile = state.currentFile === file && state.currentIndex === index;
  state.currentFile = file;
  state.currentIndex = index;
  const result = currentResult();
  if (!sameFile) {
    state.audioData = null;
    state.cues = [];
    state.originalCues = [];
    state.preTrimCues = [];
    state.issues = [];
    state.chapters = [];
    state.undoStack = [];
    els.btnUndo.disabled = true;
  }
  state.nextBlock = result ? result.nextBlock || 0 : 0;
  state.totalBlocks = result ? result.totalBlocks || 0 : 0;
  state.completedBlocks = state.nextBlock;
  if (!sameFile) {
    if (state.objectUrl) URL.revokeObjectURL(state.objectUrl);
    state.objectUrl = URL.createObjectURL(file);
    els.video.src = state.objectUrl;
  }
  const busy = state.autoRunning || state.transcribing;
  els.btnAuto.disabled = busy || !state.files.length;
  els.btnTranscribe.disabled = busy;
  els.btnContinue.disabled = busy || !(state.autoPaused || (state.nextBlock > 0 && state.nextBlock < state.totalBlocks));
  let restored = false;
  if (result && result.cues.length) {
    state.cues = result.cues;
    state.originalCues = result.originalCues || [];
    state.preTrimCues = result.preTrimCues || [];
    state.issues = result.issues || [];
    state.chapters = result.chapters || [];
    restored = true;
  } else if (!sameFile) {
    restored = restoreSaved();
    if (restored) syncCurrentResult(state.cues.length ? '完成' : undefined);
  }
  els.fileInfo.textContent = restored ? `${file.name}，${state.cues.length}句` : file.name;
  renderFileQueue();
  renderAll();
  if (restored && state.cues.length && !state.autoRunning) openWorkSteps();
  else if (!state.autoRunning) setCurrentStep(1);
}
els.video.addEventListener('loadedmetadata', () => {
  state.duration = els.video.duration || 0;
  if (state.currentFile && state.duration) {
    els.fileInfo.textContent += `，${formatClock(state.duration)}`;
  }
});

// ---------- 音訊解碼成16kHz單聲道 ----------
async function decodeAudio(file) {
  const buffer = await file.arrayBuffer();
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const decoded = await ctx.decodeAudioData(buffer);
  const rate = 16000;
  const offline = new OfflineAudioContext(1, Math.ceil(decoded.duration * rate), rate);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();
  await ctx.close();
  return { data: rendered.getChannelData(0).slice(), duration: decoded.duration };
}

// ---------- 辨識與自動完成 ----------
function setProgress(text, ratio) {
  els.progressText.textContent = text;
  if (ratio != null) els.progressBar.style.width = `${Math.min(100, Math.max(0, ratio * 100))}%`;
}
function progressPhase(phase, ratio = null, block = null, totalBlocks = null) {
  const text = state.autoRunning
    ? formatAutoProgress({
      index: Math.max(0, state.currentIndex), total: state.files.length || 1,
      phase, percent: ratio == null ? null : ratio * 100, block, totalBlocks,
    })
    : formatAutoProgress({
      index: 0, total: 1, phase,
      percent: ratio == null ? null : ratio * 100, block, totalBlocks,
    });
  setProgress(text, ratio);
}
function updateBusyButtons() {
  const busy = state.autoRunning || state.transcribing;
  els.btnAuto.disabled = busy || !state.files.length;
  els.btnTranscribe.disabled = busy || !state.currentFile;
  els.btnCancel.disabled = !busy;
  els.btnContinue.disabled = busy || !(state.autoPaused || (state.nextBlock > 0 && state.nextBlock < state.totalBlocks));
  els.fileInput.disabled = busy;
  els.model.disabled = busy;
}
function resolveJob(outcome) {
  const resolve = state.jobResolve;
  state.jobResolve = null;
  state.transcribing = false;
  updateBusyButtons();
  if (resolve) resolve(outcome);
}
function startWorker() {
  if (!state.worker) {
    state.worker = new Worker('asr-worker.js', { type: 'module' });
    state.worker.onmessage = onWorkerMessage;
    state.worker.onerror = (e) => {
      if (state.worker) state.worker.terminate();
      state.worker = null;
      const message = e.message || '模型載入失敗';
      progressPhase('失敗', null);
      finishCues(false, '失敗');
      resolveJob({ status: 'failed', error: message });
    };
  }
  return state.worker;
}
async function startTranscription(fromBlock = 0, options = {}) {
  if (!state.currentFile) return { status: 'failed', error: '無影片' };
  state.jobAuto = Boolean(options.auto);
  state.cancelRequested = false;
  state.transcribing = true;
  state.startedAt = Date.now();
  updateBusyButtons();
  const outcomePromise = new Promise((resolve) => { state.jobResolve = resolve; });
  try {
    if (!state.audioData) {
      progressPhase('讀取中', 0.02);
      state.decoding = true;
      try {
        const { data, duration } = await decodeAudio(state.currentFile);
        state.audioData = data;
        state.duration = duration;
      } finally {
        state.decoding = false;
      }
    }
  } catch (err) {
    if (state.cancelRequested) {
      progressPhase('已中斷', null);
      finishCues(false, '已中斷');
      resolveJob({ status: 'paused' });
      return outcomePromise;
    }
    progressPhase('失敗', null);
    finishCues(false, '失敗');
    resolveJob({ status: 'failed', error: err.message });
    return outcomePromise;
  }
  if (state.cancelRequested) {
    progressPhase('已中斷', null);
    finishCues(false, '已中斷');
    resolveJob({ status: 'paused' });
    return outcomePromise;
  }
  if (fromBlock === 0) {
    state.cues = [];
    state.originalCues = [];
    state.preTrimCues = [];
    state.issues = [];
    state.chapters = [];
    state.completedBlocks = 0;
    syncCurrentResult(state.jobAuto ? '辨識中' : undefined);
    renderAll();
    renderFileQueue();
  }
  state.nextBlock = fromBlock;
  const worker = startWorker();
  const audioCopy = state.audioData.slice();
  const [modelId, mode] = els.model.value.split('|');
  worker.postMessage({
    type: 'transcribe', model: modelId, wordTimestamps: mode === 'word',
    audio: audioCopy, blockSeconds: 120, startBlock: fromBlock,
  }, [audioCopy.buffer]);
  return outcomePromise;
}
els.btnTranscribe.addEventListener('click', () => { startTranscription(0); });
els.btnContinue.addEventListener('click', () => {
  if (state.autoPaused) runAuto(state.autoNextIndex);
  else startTranscription(state.nextBlock);
});
els.btnCancel.addEventListener('click', () => {
  state.cancelRequested = true;
  if (state.autoRunning) state.autoPauseRequested = true;
  if (state.decoding) {
    progressPhase('已中斷', null);
    return;
  }
  if (state.worker) state.worker.terminate();
  state.worker = null;
  if (state.jobResolve) {
    progressPhase('已中斷', null);
    finishCues(false, '已中斷');
    resolveJob({ status: 'paused' });
  }
});

function onWorkerMessage(event) {
  const msg = event.data;
  if (msg.type === 'status') progressPhase('載入中', 0.05);
  else if (msg.type === 'model-progress') {
    progressPhase('下載模型', Math.min(0.14, 0.05 + 0.09 * ((msg.progress || 0) / 100)));
  } else if (msg.type === 'model-ready') {
    progressPhase('辨識中', 0.15);
  } else if (msg.type === 'block-start') {
    state.totalBlocks = msg.totalBlocks;
    state.nextBlock = msg.block;
    syncCurrentResult();
    progressPhase('辨識中', msg.block / msg.totalBlocks, msg.block + 1, msg.totalBlocks);
  } else if (msg.type === 'block-done') {
    state.completedBlocks = msg.block + 1;
    state.nextBlock = msg.block + 1;
    let rawChunks = msg.chunks.map((c) => ({ ...c, text: toTraditional(c.text) }));
    const avgLen = rawChunks.length ? rawChunks.reduce((a, c) => a + c.text.length, 0) / rawChunks.length : 0;
    if (avgLen > 0 && avgLen <= 3) rawChunks = wordsToCues(rawChunks);
    state.cues = normalizeCues([...state.cues, ...rawChunks]);
    syncCurrentResult();
    if (state.cues.length && !state.autoRunning) { openStep('step-proof'); setCurrentStep(2); }
    renderCues();
    autosave();
    progressPhase('辨識中', (msg.block + 1) / msg.totalBlocks, msg.block + 1, msg.totalBlocks);
  } else if (msg.type === 'done') {
    if (state.jobAuto) {
      state.cues = normalizeCues(state.cues);
      syncCurrentResult();
      renderCues();
      autosave();
    } else {
      finishCues(true, state.cues.length ? '完成' : '失敗');
      progressPhase(state.cues.length ? '完成' : '失敗', 1);
    }
    resolveJob({ status: 'complete' });
  } else if (msg.type === 'error') {
    if (state.worker) state.worker.terminate();
    state.worker = null;
    progressPhase('失敗', null);
    finishCues(false, '失敗');
    resolveJob({ status: 'failed', error: msg.message });
  }
}
function finishCues(complete, status) {
  state.cues = normalizeCues(state.cues);
  if (complete || state.cues.length) {
    if (!state.originalCues.length || complete) {
      state.originalCues = JSON.parse(JSON.stringify(state.cues));
    }
    els.btnRestore.disabled = false;
  }
  syncCurrentResult(status);
  renderAll();
  renderFileQueue();
  autosave();
  if (state.cues.length && !state.autoRunning) openWorkSteps();
}

async function runAuto(startIndex = 0) {
  if (state.autoRunning || state.transcribing || !state.files.length) return;
  if (startIndex === 0 && state.results.length && state.results.every((r) => r.status === '完成')) {
    setProgress(`完成${state.files.length}/${state.files.length}支`, 1);
    openStep('step-review');
    openStep('step-export');
    setCurrentStep(4);
    return;
  }
  state.autoRunning = true;
  state.autoPaused = false;
  state.autoPauseRequested = false;
  updateBusyButtons();
  renderFileQueue();

  const queue = await runAutoQueue(state.files, async (file, index) => {
    const result = state.results[index];
    if (result.status === '完成' && result.cues.length) return { status: 'complete', skipped: true };
    selectFile(file, index);
    result.status = '辨識中';
    result.error = '';
    renderFileQueue();
    progressPhase('辨識中', 0);
    const outcome = await startTranscription(result.nextBlock || 0, { auto: true });
    if (outcome.status === 'paused') {
      syncCurrentResult('已中斷');
      renderFileQueue();
      return { status: 'paused' };
    }
    if (outcome.status === 'failed' || !state.cues.length) {
      result.error = outcome.error || '無字幕';
      syncCurrentResult('失敗');
      renderFileQueue();
      renderExportList();
      return { status: 'failed', error: result.error };
    }
    result.status = '整理中';
    renderFileQueue();
    progressPhase('整理中', 1);
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (state.autoPauseRequested) {
      syncCurrentResult('已中斷');
      renderFileQueue();
      return { status: 'paused' };
    }
    const processed = autoProcessCues(state.cues, glossary(), userRules());
    state.cues = processed.cues;
    state.originalCues = processed.originalCues;
    state.preTrimCues = processed.preTrimCues;
    state.issues = processed.issues;
    state.chapters = [];
    result.deletedCount = processed.deletedCount;
    result.replacedCount = processed.replacedCount;
    els.btnRestore.disabled = false;
    syncCurrentResult('完成');
    renderAll();
    renderFileQueue();
    autosave();
    progressPhase(`完成，刪${processed.deletedCount}，替換${processed.replacedCount}`, 1);
    return { status: 'complete', cueCount: state.cues.length, issueCount: state.issues.length, deletedCount: processed.deletedCount, replacedCount: processed.replacedCount };
  }, {
    startIndex,
    shouldPause: () => state.autoPauseRequested,
    onUpdate: () => { renderFileQueue(); renderExportList(); },
  });

  state.autoRunning = false;
  state.autoPaused = queue.paused;
  state.autoNextIndex = queue.nextIndex;
  state.autoPauseRequested = false;
  updateBusyButtons();
  renderFileQueue();
  renderExportList();

  if (queue.paused) {
    progressPhase('已中斷', null);
    els.btnContinue.disabled = false;
    return;
  }
  const doneCount = state.results.filter((r) => r.status === '完成').length;
  const failedCount = state.results.filter((r) => r.status === '失敗').length;
  const deletedCount = state.results.reduce((sum, r) => sum + (r.deletedCount || 0), 0);
  const replacedCount = state.results.reduce((sum, r) => sum + (r.replacedCount || 0), 0);
  setProgress(`完成${doneCount}/${state.files.length}支，刪${deletedCount}，替換${replacedCount}${failedCount ? `，失敗${failedCount}` : ''}`, 1);
  const current = currentResult();
  if ((!current || current.status !== '完成') && doneCount) {
    const firstDone = state.results.findIndex((r) => r.status === '完成');
    selectFile(state.files[firstDone], firstDone);
  }
  openStep('step-review');
  openStep('step-export');
  setCurrentStep(4);
}
els.btnAuto.addEventListener('click', () => runAuto(0));

// ---------- 匯入字幕 ----------
els.importInput.addEventListener('change', async () => {
  const file = els.importInput.files[0];
  if (!file) return;
  const text = await file.text();
  pushUndo('匯入');
  state.cues = file.name.toLowerCase().endsWith('.srt') ? parseSrt(text) : parseTxtTranscript(text);
  state.originalCues = JSON.parse(JSON.stringify(state.cues));
  els.btnRestore.disabled = false;
  setProgress(`已匯入${state.cues.length}句`, 1);
  syncCurrentResult(state.cues.length ? '完成' : undefined);
  renderAll(); renderFileQueue(); autosave();
  if (state.cues.length) openWorkSteps();
});

// ---------- 字幕列表渲染 ----------
function highlightHtml(text) {
  return highlightSegments(text, glossary()).map((seg) => {
    const escaped = seg.text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    if (!seg.mark) return escaped;
    return `<mark class="${seg.mark}" title="${seg.label}">${escaped}</mark>`;
  }).join('');
}
function renderCues() {
  const has = state.cues.length > 0;
  $('btn-export-srt').disabled = !has;
  $('btn-export-original-srt').disabled = !(has || state.preTrimCues.length || state.originalCues.length);
  $('btn-export-vtt').disabled = !has;
  $('btn-export-txt').disabled = !has;
  if (!has) {
    els.cueList.innerHTML = '<p class="empty">無字幕</p>';
    return;
  }
  els.cueList.innerHTML = '';
  state.cues.forEach((cue, i) => {
    const row = document.createElement('div');
    row.className = 'cue-row';
    row.dataset.cueId = cue.id;
    row.innerHTML = `
      <div class="cue-index">${i + 1}</div>
      <div class="cue-times">
        <input aria-label="開始" value="${formatClock(cue.start, true)}">
        <input aria-label="結束" value="${formatClock(cue.end, true)}">
      </div>
      <div class="cue-main">
        <textarea rows="2">${cue.text.replace(/</g, '&lt;')}</textarea>
        <div class="cue-highlight">${highlightHtml(cue.text)}</div>
        <div class="cue-actions">
          <button class="small" data-act="jump">跳播</button>
          <button class="small" data-act="loop">循環</button>
          <button class="small" data-act="split">拆句</button>
          <button class="small" data-act="merge-prev">合併上</button>
          <button class="small" data-act="merge-next">合併下</button>
          <button class="small" data-act="delete">刪除</button>
        </div>
      </div>`;
    const [startInput, endInput] = row.querySelectorAll('.cue-times input');
    const textarea = row.querySelector('textarea');
    startInput.addEventListener('change', () => {
      const v = parseClock(startInput.value);
      if (v != null) { pushUndo('改時間'); cue.start = v; autosave(); }
      startInput.value = formatClock(cue.start, true);
    });
    endInput.addEventListener('change', () => {
      const v = parseClock(endInput.value);
      if (v != null) { pushUndo('改時間'); cue.end = Math.max(v, cue.start + 0.1); autosave(); }
      endInput.value = formatClock(cue.end, true);
    });
    textarea.addEventListener('focus', () => { textarea.dataset.before = textarea.value; });
    textarea.addEventListener('change', () => {
      pushUndo('改字');
      cue.text = cleanCueText(textarea.value);
      textarea.value = cue.text;
      row.querySelector('.cue-highlight').innerHTML = highlightHtml(cue.text);
      autosave();
    });
    row.querySelectorAll('button[data-act]').forEach((btn) => {
      btn.addEventListener('click', () => cueAction(btn.dataset.act, cue, i));
    });
    els.cueList.appendChild(row);
  });
}
function cueAction(act, cue, i) {
  if (act === 'jump') { els.video.currentTime = cue.start; els.video.play(); }
  else if (act === 'loop') { state.loopCueId = cue.id; els.video.currentTime = cue.start; els.video.play(); }
  else if (act === 'split') {
    pushUndo('拆句');
    const text = cue.text;
    let cut = Math.floor(text.length / 2);
    const punct = text.lastIndexOf('，', cut + 4);
    if (punct > text.length * 0.3) cut = punct;
    const ratio = cut / text.length;
    const mid = cue.start + (cue.end - cue.start) * ratio;
    const second = { id: uid(), start: mid, end: cue.end, text: cleanCueText(text.slice(cut + (text[cut] === '，' ? 1 : 0))) };
    cue.text = cleanCueText(text.slice(0, cut));
    cue.end = mid;
    state.cues.splice(i + 1, 0, second);
    renderAll(); autosave();
  } else if (act === 'merge-prev' && i > 0) {
    pushUndo('合併上');
    state.cues[i - 1].text = cleanCueText(state.cues[i - 1].text + '，' + cue.text);
    state.cues[i - 1].end = cue.end;
    state.cues.splice(i, 1);
    renderAll(); autosave();
  } else if (act === 'merge-next' && i < state.cues.length - 1) {
    pushUndo('合併下');
    cue.text = cleanCueText(cue.text + '，' + state.cues[i + 1].text);
    cue.end = state.cues[i + 1].end;
    state.cues.splice(i + 1, 1);
    renderAll(); autosave();
  } else if (act === 'delete') {
    pushUndo('刪除');
    state.cues.splice(i, 1);
    renderAll(); autosave();
  }
}
$('btn-add-cue').addEventListener('click', () => {
  pushUndo('新增');
  const t = els.video.currentTime || (state.cues.length ? state.cues[state.cues.length - 1].end : 0);
  state.cues.push({ id: uid(), start: t, end: t + 3, text: '' });
  state.cues.sort((a, b) => a.start - b.start);
  renderAll(); autosave();
});

// ---------- 預覽同步與快速校對 ----------
function currentCue() {
  const t = els.video.currentTime;
  return state.cues.find((c) => t >= c.start && t < c.end) || null;
}
els.video.addEventListener('timeupdate', () => {
  const cue = currentCue();
  els.overlay.textContent = cue ? cue.text : '';
  els.currentLabel.textContent = cue ? `${state.cues.indexOf(cue) + 1}，${formatClock(cue.start)}-${formatClock(cue.end)}` : '';
  document.querySelectorAll('.cue-row').forEach((row) => {
    row.classList.toggle('current', cue && row.dataset.cueId === cue.id);
  });
  if (state.loopCueId) {
    const loop = state.cues.find((c) => c.id === state.loopCueId);
    if (loop && els.video.currentTime >= loop.end) els.video.currentTime = loop.start;
  }
});
function jumpRelative(delta) {
  const cue = currentCue();
  let idx = cue ? state.cues.indexOf(cue) + delta : (delta > 0 ? 0 : state.cues.length - 1);
  idx = Math.min(state.cues.length - 1, Math.max(0, idx));
  if (state.cues[idx]) { els.video.currentTime = state.cues[idx].start; els.video.play(); }
}
$('btn-prev-cue').addEventListener('click', () => jumpRelative(-1));
$('btn-next-cue').addEventListener('click', () => jumpRelative(1));
$('btn-loop-cue').addEventListener('click', () => {
  const cue = currentCue() || state.cues[0];
  if (!cue) return;
  state.loopCueId = state.loopCueId === cue.id ? null : cue.id;
  $('btn-loop-cue').textContent = state.loopCueId ? '停循環' : '循環';
  if (state.loopCueId) { els.video.currentTime = cue.start; els.video.play(); }
});
$('btn-slow').addEventListener('click', () => {
  els.video.playbackRate = els.video.playbackRate === 0.75 ? 1 : 0.75;
  $('btn-slow').textContent = els.video.playbackRate === 0.75 ? '1倍' : '0.75倍';
});

// ---------- 全文搜尋與批次取代 ----------
$('btn-replace-preview').addEventListener('click', () => {
  const from = els.search.value.trim();
  const to = els.replace.value.trim();
  if (!from) { els.replaceInfo.textContent = '輸入搜尋'; return; }
  let count = 0;
  const affected = [];
  for (const cue of state.cues) {
    const hits = cue.text.split(from).length - 1;
    if (hits > 0) { count += hits; affected.push(cue); }
  }
  if (!count) { els.replaceInfo.textContent = `找不到「${from}」`; state.replacePlan = null; return; }
  state.replacePlan = { from, to, count };
  els.replaceInfo.innerHTML = `${count}處 <button class="small" id="btn-replace-confirm">確認</button>`;
  $('btn-replace-confirm').addEventListener('click', () => {
    pushUndo('取代');
    for (const cue of state.cues) cue.text = cleanCueText(cue.text.split(from).join(to));
    els.replaceInfo.textContent = `已取代${count}處`;
    state.replacePlan = null;
    renderAll(); autosave();
  });
});

// ---------- 使用者規則（只改字幕文字，不剪聲音） ----------
function escapeHtml(text) {
  return String(text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
$('btn-filler-preview').addEventListener('click', () => {
  state.fillerPlan = userRulesPreview(state.cues, userRules(), glossary());
  const plan = state.fillerPlan;
  if (!plan.items.length) {
    els.fillerPreview.innerHTML = '<p class="note">無</p>';
    els.btnFillerApply.disabled = true;
    return;
  }
  els.fillerPreview.innerHTML =
    `<p><strong>刪${plan.deletedCount}，替換${plan.replacedCount}，${plan.sentenceCount}句</strong></p>` +
    plan.items.slice(0, 30).map((a) => `<div class="preview-item"><span class="issue-time">${formatClock(a.start)}</span><br><span class="before">${escapeHtml(a.original)}</span><br><span class="after">${escapeHtml(a.after)}</span></div>`).join('') +
    (plan.items.length > 30 ? `<p class="note">共${plan.items.length}項</p>` : '');
  els.btnFillerApply.disabled = false;
});
els.btnFillerApply.addEventListener('click', () => {
  if (!state.fillerPlan) return;
  const plan = state.fillerPlan;
  pushUndo('套用規則');
  if (!state.preTrimCues.length) state.preTrimCues = JSON.parse(JSON.stringify(state.cues));
  state.cues = applyUserRules(state.cues, plan);
  els.fillerPreview.innerHTML = `<p class="note">已套用，刪${plan.deletedCount}，替換${plan.replacedCount}</p>`;
  state.fillerPlan = null;
  els.btnFillerApply.disabled = true;
  renderAll(); autosave();
});

// ---------- 後段集中確認清單 ----------
const STATUS_LABELS = {
  pending: '未確認', keep: '已保留', applied: '已修改', custom: '已修改',
  teacher: '待老師', cut: '剪掉重錄',
};
$('btn-detect-issues').addEventListener('click', () => {
  setCurrentStep(3);
  if (!state.cues.length) { els.issuesSummary.textContent = '無字幕'; return; }
  const previous = new Map(state.issues.map((i) => [`${i.category}|${i.cueId}|${i.term}`, i.status]));
  state.issues = detectIssues(state.cues, glossary());
  for (const issue of state.issues) {
    const old = previous.get(`${issue.category}|${issue.cueId}|${issue.term}`);
    if (old) issue.status = old;
  }
  renderIssues(); autosave();
});
function renderIssues() {
  els.btnExportIssues.disabled = state.issues.length === 0;
  if (!state.issues.length) {
    els.issueList.innerHTML = '';
    els.issuesSummary.textContent = '';
    return;
  }
  const pending = state.issues.filter((i) => i.status === 'pending').length;
  els.issuesSummary.textContent = `${state.issues.length}項，未確認${pending}項`;
  els.issueList.innerHTML = '';
  let currentCategory = '';
  for (const issue of state.issues) {
    if (issue.category !== currentCategory) {
      currentCategory = issue.category;
      const h = document.createElement('h3');
      h.textContent = ISSUE_CATEGORY_LABELS[currentCategory] || currentCategory;
      els.issueList.appendChild(h);
    }
    const cue = state.cues.find((c) => c.id === issue.cueId);
    const item = document.createElement('div');
    item.className = 'issue-item';
    item.innerHTML = `
      <div class="issue-head">
        <button class="small" data-act="jump">${formatClock(issue.start)}跳播</button>
        ${issue.term ? `<span><strong>${issue.term}</strong></span>` : ''}
        <span class="issue-status">${STATUS_LABELS[issue.status]}</span>
      </div>
      <p class="issue-original">${(cue ? cue.text : issue.original).replace(/</g, '&lt;')}</p>
      ${issue.suggestion ? `<p class="issue-meta">→${issue.suggestion.replace(/</g, '&lt;')}</p>` : ''}
      <p class="issue-meta">${issue.reason}</p>
      <div class="issue-actions">
        <button class="small" data-act="keep">保留</button>
        ${issue.suggestion || issue.action === 'delete-cue' ? `<button class="small" data-act="apply">${issue.action === 'delete-cue' ? '刪整句' : '改建議'}</button>` : ''}
        <input type="text" placeholder="修改" value="">
        <button class="small" data-act="custom">套用</button>
        <button class="small" data-act="teacher">老師確認</button>
        <button class="small" data-act="cut">剪掉重錄</button>
      </div>`;
    item.querySelectorAll('button[data-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.act;
        if (act === 'jump') { els.video.currentTime = issue.start; els.video.play(); return; }
        if (act === 'keep') issue.status = 'keep';
        else if (act === 'teacher') issue.status = 'teacher';
        else if (act === 'cut') issue.status = 'cut';
        else if (act === 'apply' && cue && (issue.suggestion || issue.action === 'delete-cue')) {
          pushUndo('確認');
          if (!state.preTrimCues.length) state.preTrimCues = JSON.parse(JSON.stringify(state.cues));
          if (issue.action === 'delete-cue') state.cues = state.cues.filter((c) => c.id !== cue.id);
          else cue.text = cleanCueText(issue.suggestion);
          issue.status = 'applied';
          renderCues();
        } else if (act === 'custom' && cue) {
          const value = item.querySelector('input[type="text"]').value.trim();
          if (!value) return;
          pushUndo('確認');
          cue.text = cleanCueText(value);
          issue.status = 'custom';
          renderCues();
        }
        renderIssues(); autosave();
      });
    });
    els.issueList.appendChild(item);
  }
}
els.btnExportIssues.addEventListener('click', () => {
  const withLabels = state.issues.map((i) => ({ ...i, statusLabel: STATUS_LABELS[i.status] }));
  download(new Blob(['\ufeff' + issuesToTxt(withLabels, state.currentFile?.name || '')], { type: 'text/plain;charset=utf-8' }),
    `${baseName()}-確認清單.txt`);
});

// ---------- 章節候選 ----------
$('btn-chapters').addEventListener('click', () => {
  state.chapters = chapterCandidates(state.cues);
  renderChapters(); autosave();
});
function renderChapters() {
  els.btnExportChapters.disabled = state.chapters.length === 0;
  els.chapterList.innerHTML = '';
  for (const chapter of state.chapters) {
    const row = document.createElement('div');
    row.className = 'chapter-row';
    row.innerHTML = `
      <button class="small">${formatClock(chapter.start)}</button>
      <input type="text" value="${chapter.title.replace(/"/g, '&quot;')}">
      <span class="note">${chapter.reason}</span>`;
    row.querySelector('button').addEventListener('click', () => { els.video.currentTime = chapter.start; els.video.play(); });
    row.querySelector('input').addEventListener('change', (e) => { chapter.title = e.target.value; autosave(); });
    els.chapterList.appendChild(row);
  }
}
els.btnExportChapters.addEventListener('click', () => {
  download(new Blob(['\ufeff' + chaptersToTxt(state.chapters)], { type: 'text/plain;charset=utf-8' }), `${baseName()}-章節時間戳.txt`);
});

// ---------- 匯出 ----------
function baseName(file = state.currentFile) {
  const name = file ? file.name : '字幕';
  return name.replace(/\.[^.]+$/, '');
}
function downloadResultSrt(result) {
  if (!result || !result.cues.length) return;
  const file = srtDownload(result.cues, result.file.name);
  download(new Blob([file.text], { type: 'text/plain;charset=utf-8' }), file.filename);
  els.exportNote.textContent = `已下載，${result.cues.length}句`;
}
function renderExportList() {
  if (!els.exportList) return;
  els.exportList.innerHTML = '';
  state.results.forEach((result) => {
    if (result.status !== '完成' || !result.cues.length) return;
    const btn = document.createElement('button');
    btn.textContent = `${baseName(result.file)} SRT`;
    btn.addEventListener('click', () => downloadResultSrt(result));
    els.exportList.appendChild(btn);
  });
}
function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
$('btn-export-srt').addEventListener('click', () => {
  setCurrentStep(4);
  // UTF-8 with BOM：開頭加 \ufeff，Windows與摩課師後台讀中文不亂碼
  const file = srtDownload(state.cues, state.currentFile?.name || '字幕');
  download(new Blob([file.text], { type: 'text/plain;charset=utf-8' }), file.filename);
  els.exportNote.textContent = `已下載，${state.cues.length}句`;
});
$('btn-export-original-srt').addEventListener('click', () => {
  setCurrentStep(4);
  const source = state.preTrimCues.length ? state.preTrimCues : (state.originalCues.length ? state.originalCues : state.cues);
  const blob = new Blob(['\ufeff' + cuesToSrt(source)], { type: 'text/plain;charset=utf-8' });
  download(blob, `${baseName()}-原話.srt`);
  els.exportNote.textContent = `已下載，${source.length}句`;
});
$('btn-export-vtt').addEventListener('click', () => {
  download(new Blob(['\ufeff' + cuesToVtt(state.cues)], { type: 'text/plain;charset=utf-8' }), `${baseName()}-字幕.vtt`);
});
$('btn-export-txt').addEventListener('click', () => {
  download(new Blob(['\ufeff' + cuesToTxt(state.cues)], { type: 'text/plain;charset=utf-8' }), `${baseName()}-逐字稿.txt`);
});

function renderAll() {
  renderCues();
  renderIssues();
  renderChapters();
  renderExportList();
  els.btnRestore.disabled = state.originalCues.length === 0;
}
renderAll();
