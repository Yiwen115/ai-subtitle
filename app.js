import {
  uid, cleanCueText, basicSimplifiedToTraditional, formatClock, parseClock,
  cuesToSrt, cuesToVtt, cuesToTxt, parseSrt, parseTxtTranscript,
  normalizeCues, parseGlossary, highlightSegments,
  fillerPreview, cleanFillersFromText, detectIssues, ISSUE_CATEGORY_LABELS,
  trimPreview, applyTrim, TRIM_LEVELS,
  issuesToTxt, chapterCandidates, chaptersToTxt, wordsToCues,
} from './lib.js';

const $ = (id) => document.getElementById(id);
const els = {
  fileInput: $('file-input'), fileQueue: $('file-queue'), fileInfo: $('file-info'),
  model: $('model-select'), glossary: $('glossary-input'), importInput: $('import-input'),
  btnTranscribe: $('btn-transcribe'), btnCancel: $('btn-cancel'), btnContinue: $('btn-continue'),
  progressText: $('progress-text'), progressBar: $('progress-bar'),
  video: $('video'), overlay: $('subtitle-overlay'), currentLabel: $('current-cue-label'),
  cueList: $('cue-list'), search: $('search-input'), replace: $('replace-input'),
  replaceInfo: $('replace-info'), btnUndo: $('btn-undo'), btnRestore: $('btn-restore-original'),
  fillerPreview: $('filler-preview'), btnFillerApply: $('btn-filler-apply'),
  issueList: $('issue-list'), issuesSummary: $('issues-summary'), btnExportIssues: $('btn-export-issues'),
  chapterList: $('chapter-list'), btnExportChapters: $('btn-export-chapters'),
  exportNote: $('export-note'),
};

const state = {
  files: [], currentFile: null, objectUrl: null, duration: 0,
  cues: [], originalCues: [], preTrimCues: [], issues: [], chapters: [],
  undoStack: [], worker: null, audioData: null, nextBlock: 0, totalBlocks: 0,
  transcribing: false, loopCueId: null, fillerPlan: null, replacePlan: null,
  startedAt: 0, completedBlocks: 0,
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
function autosave() {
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
els.glossary.addEventListener('input', () => { autosave(); renderCues(); });

function glossary() { return parseGlossary(els.glossary.value); }

// ---------- 復原 ----------
function pushUndo(label) {
  state.undoStack.push({ label, cues: JSON.parse(JSON.stringify(state.cues)) });
  if (state.undoStack.length > 50) state.undoStack.shift();
  els.btnUndo.disabled = false;
  els.btnUndo.textContent = `復原上一步（${label}）`;
}
els.btnUndo.addEventListener('click', () => {
  const last = state.undoStack.pop();
  if (!last) return;
  state.cues = last.cues;
  els.btnUndo.disabled = state.undoStack.length === 0;
  els.btnUndo.textContent = state.undoStack.length ? `復原上一步（${state.undoStack[state.undoStack.length - 1].label}）` : '復原上一步';
  renderAll();
  autosave();
});
els.btnRestore.addEventListener('click', () => {
  if (!state.originalCues.length) return;
  pushUndo('還原辨識原稿前');
  state.cues = JSON.parse(JSON.stringify(state.originalCues));
  renderAll(); autosave();
});

// ---------- 檔案選擇 ----------
els.fileInput.addEventListener('change', () => {
  state.files = [...els.fileInput.files];
  renderFileQueue();
  if (state.files.length) selectFile(state.files[0]);
});
function renderFileQueue() {
  els.fileQueue.innerHTML = '';
  state.files.forEach((file, i) => {
    const btn = document.createElement('button');
    btn.textContent = `${i + 1}、${file.name}（${(file.size / 1024 / 1024).toFixed(1)}MB）`;
    if (state.currentFile === file) btn.className = 'current';
    btn.addEventListener('click', () => selectFile(file));
    els.fileQueue.appendChild(btn);
  });
}
function selectFile(file) {
  state.currentFile = file;
  state.audioData = null;
  state.nextBlock = 0;
  state.completedBlocks = 0;
  if (state.objectUrl) URL.revokeObjectURL(state.objectUrl);
  state.objectUrl = URL.createObjectURL(file);
  els.video.src = state.objectUrl;
  els.btnTranscribe.disabled = false;
  els.btnContinue.disabled = true;
  renderFileQueue();
  const restored = restoreSaved();
  els.fileInfo.textContent = restored
    ? `已選「${file.name}」，並接回上次自動存檔的字幕${state.cues.length}句，可直接校對或重新辨識`
    : `已選「${file.name}」，按開始辨識，影片不會上傳到任何伺服器`;
  renderAll();
  if (restored && state.cues.length) openWorkSteps();
  else setCurrentStep(1);
}
els.video.addEventListener('loadedmetadata', () => {
  state.duration = els.video.duration || 0;
  if (state.currentFile && state.duration) {
    const mins = state.duration / 60;
    els.fileInfo.textContent += `，片長${formatClock(state.duration)}${mins > 20 ? '，超過20分鐘會分段辨識，等待時間較長，請保持頁面開啟' : mins >= 10 ? '，屬於10到20分鐘課程影片，會分段辨識並顯示進度' : ''}`;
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

// ---------- 辨識 ----------
function setProgress(text, ratio) {
  els.progressText.textContent = text;
  if (ratio != null) els.progressBar.style.width = `${Math.min(100, Math.max(0, ratio * 100))}%`;
}
function startWorker() {
  if (state.worker) state.worker.terminate();
  state.worker = new Worker('asr-worker.js', { type: 'module' });
  state.worker.onmessage = onWorkerMessage;
  state.worker.onerror = (e) => {
    state.transcribing = false;
    els.btnCancel.disabled = true;
    els.btnTranscribe.disabled = false;
    els.btnContinue.disabled = state.nextBlock > 0;
    setProgress(`辨識中斷：${e.message || '模型載入失敗，請確認網路後再試，已完成段落有保留'}`, null);
  };
}
async function startTranscription(fromBlock = 0) {
  if (!state.currentFile) return;
  els.btnTranscribe.disabled = true;
  els.btnCancel.disabled = false;
  els.btnContinue.disabled = true;
  state.transcribing = true;
  state.startedAt = Date.now();
  try {
    if (!state.audioData) {
      setProgress('讀取影片音軌中，檔案只在本機處理', 0.02);
      const { data, duration } = await decodeAudio(state.currentFile);
      state.audioData = data;
      state.duration = duration;
    }
  } catch (err) {
    state.transcribing = false;
    els.btnTranscribe.disabled = false;
    els.btnCancel.disabled = true;
    setProgress(`讀不到這支影片的音軌，可能是格式不支援，請換MP4、MOV、WebM、MP3或WAV再試（${err.message}）`, null);
    return;
  }
  if (fromBlock === 0) {
    state.cues = [];
    state.issues = [];
    state.chapters = [];
    state.completedBlocks = 0;
    renderAll();
  }
  state.nextBlock = fromBlock;
  startWorker();
  const audioCopy = state.audioData.slice();
  const [modelId, mode] = els.model.value.split('|');
  state.worker.postMessage({
    type: 'transcribe', model: modelId, wordTimestamps: mode === 'word',
    audio: audioCopy, blockSeconds: 120, startBlock: fromBlock,
  }, [audioCopy.buffer]);
}
els.btnTranscribe.addEventListener('click', () => startTranscription(0));
els.btnContinue.addEventListener('click', () => startTranscription(state.nextBlock));
els.btnCancel.addEventListener('click', () => {
  if (state.worker) state.worker.terminate();
  state.worker = null;
  state.transcribing = false;
  els.btnCancel.disabled = true;
  els.btnTranscribe.disabled = false;
  els.btnContinue.disabled = !(state.nextBlock > 0 && state.nextBlock < state.totalBlocks);
  setProgress(`已中斷辨識，已完成${state.completedBlocks}段、${state.cues.length}句有保留，可按從中斷處繼續，不用整支重跑`, null);
  finishCues(false);
});

function onWorkerMessage(event) {
  const msg = event.data;
  if (msg.type === 'status') setProgress(msg.text, 0.05);
  else if (msg.type === 'model-progress') {
    setProgress(`第一次下載辨識模型中 ${msg.file.split('/').pop()}，已下載${(msg.loaded / 1024 / 1024).toFixed(0)}MB，下載完會存進瀏覽器快取，之後不用重抓`, 0.05 + 0.1 * (msg.progress / 100 || 0));
  } else if (msg.type === 'model-ready') {
    setProgress('模型載入完成，開始分段辨識', 0.15);
  } else if (msg.type === 'block-start') {
    state.totalBlocks = msg.totalBlocks;
    state.nextBlock = msg.block;
    const elapsed = (Date.now() - state.startedAt) / 1000;
    const doneRatio = msg.block / msg.totalBlocks;
    const eta = doneRatio > 0 ? Math.round(elapsed / doneRatio - elapsed) : null;
    setProgress(`辨識第${msg.block + 1}段，共${msg.totalBlocks}段，這段是${formatClock(msg.fromSec)}到${formatClock(msg.toSec)}${eta ? `，預估還要約${Math.max(1, Math.round(eta / 60))}分鐘` : ''}，請保持頁面開啟`, 0.15 + 0.85 * doneRatio);
  } else if (msg.type === 'block-done') {
    state.completedBlocks = msg.block + 1;
    state.nextBlock = msg.block + 1;
    let rawChunks = msg.chunks.map((c) => ({ ...c, text: toTraditional(c.text) }));
    const avgLen = rawChunks.length ? rawChunks.reduce((a, c) => a + c.text.length, 0) / rawChunks.length : 0;
    if (avgLen > 0 && avgLen <= 3) rawChunks = wordsToCues(rawChunks);
    const newCues = rawChunks;
    state.cues = normalizeCues([...state.cues, ...newCues]);
    if (state.cues.length) { openStep('step-proof'); setCurrentStep(2); }
    renderCues();
    autosave();
    setProgress(`已完成${msg.block + 1}段，共${msg.totalBlocks}段，目前${state.cues.length}句字幕`, 0.15 + 0.85 * ((msg.block + 1) / msg.totalBlocks));
  } else if (msg.type === 'done') {
    state.transcribing = false;
    els.btnCancel.disabled = true;
    els.btnTranscribe.disabled = false;
    els.btnContinue.disabled = true;
    finishCues(true);
    const mins = ((Date.now() - state.startedAt) / 60000).toFixed(1);
    setProgress(`辨識完成，共${state.cues.length}句，耗時約${mins}分鐘，校對與後面確認已展開`, 1);
  } else if (msg.type === 'error') {
    state.transcribing = false;
    els.btnCancel.disabled = true;
    els.btnTranscribe.disabled = false;
    els.btnContinue.disabled = state.nextBlock > 0;
    setProgress(`辨識失敗：${msg.message}，已完成段落有保留，可按從中斷處繼續，若一直失敗請改用快速模型或換瀏覽器`, null);
    finishCues(false);
  }
}
function finishCues(complete) {
  state.cues = normalizeCues(state.cues);
  if (complete || state.cues.length) {
    state.originalCues = JSON.parse(JSON.stringify(state.cues));
    els.btnRestore.disabled = false;
  }
  renderAll();
  autosave();
  if (state.cues.length) openWorkSteps();
}

// ---------- 匯入字幕 ----------
els.importInput.addEventListener('change', async () => {
  const file = els.importInput.files[0];
  if (!file) return;
  const text = await file.text();
  pushUndo('匯入字幕前');
  state.cues = file.name.toLowerCase().endsWith('.srt') ? parseSrt(text) : parseTxtTranscript(text);
  state.originalCues = JSON.parse(JSON.stringify(state.cues));
  els.btnRestore.disabled = false;
  setProgress(`已匯入${state.cues.length}句字幕，可直接校對與產生確認清單`, 1);
  renderAll(); autosave();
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
    els.cueList.innerHTML = '<p class="empty">還沒有字幕，先在上面選影片開始辨識，或匯入SRT、TXT</p>';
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
        <input aria-label="開始時間" value="${formatClock(cue.start, true)}">
        <input aria-label="結束時間" value="${formatClock(cue.end, true)}">
      </div>
      <div class="cue-main">
        <textarea rows="2">${cue.text.replace(/</g, '&lt;')}</textarea>
        <div class="cue-highlight">${highlightHtml(cue.text)}</div>
        <div class="cue-actions">
          <button class="small" data-act="jump">跳播</button>
          <button class="small" data-act="loop">循環這句</button>
          <button class="small" data-act="split">拆句</button>
          <button class="small" data-act="merge-prev">合併上一句</button>
          <button class="small" data-act="merge-next">合併下一句</button>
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
      pushUndo('改字幕文字');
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
    pushUndo('合併上一句');
    state.cues[i - 1].text = cleanCueText(state.cues[i - 1].text + '，' + cue.text);
    state.cues[i - 1].end = cue.end;
    state.cues.splice(i, 1);
    renderAll(); autosave();
  } else if (act === 'merge-next' && i < state.cues.length - 1) {
    pushUndo('合併下一句');
    cue.text = cleanCueText(cue.text + '，' + state.cues[i + 1].text);
    cue.end = state.cues[i + 1].end;
    state.cues.splice(i + 1, 1);
    renderAll(); autosave();
  } else if (act === 'delete') {
    pushUndo('刪除一句');
    state.cues.splice(i, 1);
    renderAll(); autosave();
  }
}
$('btn-add-cue').addEventListener('click', () => {
  pushUndo('新增一句');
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
  els.currentLabel.textContent = cue ? `目前第${state.cues.indexOf(cue) + 1}句，${formatClock(cue.start)}到${formatClock(cue.end)}` : '';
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
  $('btn-loop-cue').textContent = state.loopCueId ? '停止循環' : '循環目前句';
  if (state.loopCueId) { els.video.currentTime = cue.start; els.video.play(); }
});
$('btn-slow').addEventListener('click', () => {
  els.video.playbackRate = els.video.playbackRate === 0.75 ? 1 : 0.75;
  $('btn-slow').textContent = els.video.playbackRate === 0.75 ? '回到正常速度' : '0.75倍慢速';
});

// ---------- 全文搜尋與批次取代 ----------
$('btn-replace-preview').addEventListener('click', () => {
  const from = els.search.value.trim();
  const to = els.replace.value.trim();
  if (!from) { els.replaceInfo.textContent = '先輸入要搜尋的詞'; return; }
  let count = 0;
  const affected = [];
  for (const cue of state.cues) {
    const hits = cue.text.split(from).length - 1;
    if (hits > 0) { count += hits; affected.push(cue); }
  }
  if (!count) { els.replaceInfo.textContent = `找不到「${from}」`; state.replacePlan = null; return; }
  state.replacePlan = { from, to, count };
  els.replaceInfo.innerHTML = `找到${count}處，分布在${affected.length}句，確定把「${from}」全部改成「${to}」嗎 <button class="small" id="btn-replace-confirm">確認全部取代</button>`;
  $('btn-replace-confirm').addEventListener('click', () => {
    pushUndo('批次取代');
    for (const cue of state.cues) cue.text = cleanCueText(cue.text.split(from).join(to));
    els.replaceInfo.textContent = `已取代${count}處，可用復原上一步還原`;
    state.replacePlan = null;
    renderAll(); autosave();
  });
});

// ---------- 廢話精簡（只刪字幕文字，不剪聲音） ----------
function selectedTrimLevel() {
  return document.querySelector('input[name="trim-level"]:checked')?.value || 'concise';
}
$('btn-filler-preview').addEventListener('click', () => {
  const level = selectedTrimLevel();
  state.fillerPlan = trimPreview(state.cues, level, glossary());
  const plan = state.fillerPlan;
  if (!plan.items.length) {
    els.fillerPreview.innerHTML = '<p class="note">沒有偵測到可精簡的廢話</p>';
    els.btnFillerApply.disabled = true;
    return;
  }
  const wholeNote = plan.wholeSentenceCount
    ? `，另有整句候選${plan.wholeSentenceCount}句，只會列進後面確認逐項決定，不一鍵全刪` : '';
  els.fillerPreview.innerHTML =
    `<p><strong>${TRIM_LEVELS[level].label}預覽：刪${plan.wordCount}個詞、影響${plan.sentenceCount}句、字數少${plan.charSaved}字</strong>${wholeNote}，只刪字幕文字不剪聲音</p>` +
    plan.items.slice(0, 30).map((a) => `<div class="preview-item"><span class="issue-time">${formatClock(a.start)}｜${a.label}${a.wholeSentence ? '（逐項確認）' : ''}</span><br><span class="before">刪前：${a.original}</span><br><span class="after">刪後：${a.after || '（整句刪除候選）'}</span></div>`).join('') +
    (plan.items.length > 30 ? `<p class="note">只顯示前30項，實際${plan.items.length}項，完整清單在後面確認</p>` : '');
  els.btnFillerApply.disabled = plan.autoItems.length === 0;
});
els.btnFillerApply.addEventListener('click', () => {
  if (!state.fillerPlan) return;
  pushUndo('廢話精簡');
  if (!state.preTrimCues.length) state.preTrimCues = JSON.parse(JSON.stringify(state.cues));
  state.cues = applyTrim(state.cues, state.fillerPlan);
  els.fillerPreview.innerHTML = `<p class="note">已精簡，字數少${state.fillerPlan.charSaved}字，整句候選未自動刪，可復原或還原原稿，原話版與精簡版SRT都能下載</p>`;
  state.fillerPlan = null;
  els.btnFillerApply.disabled = true;
  renderAll(); autosave();
});

// ---------- 後段集中確認清單 ----------
const STATUS_LABELS = {
  pending: '尚未確認', keep: '保留原話', applied: '已改成建議', custom: '已自己修改',
  teacher: '需老師確認', cut: '建議剪掉或重錄',
};
$('btn-detect-issues').addEventListener('click', () => {
  setCurrentStep(3);
  if (!state.cues.length) { els.issuesSummary.textContent = '先產生或匯入字幕'; return; }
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
    els.issueList.innerHTML = '<p class="empty">尚未產生確認清單，字幕完成後按產生確認清單，專有名詞、疑似口誤、贅詞與品質問題會集中列在這裡</p>';
    els.issuesSummary.textContent = '';
    return;
  }
  const pending = state.issues.filter((i) => i.status === 'pending').length;
  els.issuesSummary.textContent = `共${state.issues.length}項，尚未確認${pending}項，這些是規則候選標記，不是確定判斷`;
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
        ${issue.term ? `<span>標示詞：<strong>${issue.term}</strong></span>` : ''}
        <span class="issue-status">${STATUS_LABELS[issue.status]}</span>
      </div>
      <p class="issue-original">${(cue ? cue.text : issue.original).replace(/</g, '&lt;')}</p>
      ${issue.suggestion ? `<p class="issue-meta">建議改法：${issue.suggestion.replace(/</g, '&lt;')}</p>` : ''}
      <p class="issue-meta">${issue.reason}</p>
      <div class="issue-actions">
        <button class="small" data-act="keep">保留原話</button>
        ${issue.suggestion || issue.action === 'delete-cue' ? `<button class="small" data-act="apply">${issue.action === 'delete-cue' ? '刪除整句' : '改成建議'}</button>` : ''}
        <input type="text" placeholder="自己修改成這一句" value="">
        <button class="small" data-act="custom">套用自己修改</button>
        <button class="small" data-act="teacher">需老師確認</button>
        <button class="small" data-act="cut">建議剪掉或重錄</button>
      </div>`;
    item.querySelectorAll('button[data-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.act;
        if (act === 'jump') { els.video.currentTime = issue.start; els.video.play(); return; }
        if (act === 'keep') issue.status = 'keep';
        else if (act === 'teacher') issue.status = 'teacher';
        else if (act === 'cut') issue.status = 'cut';
        else if (act === 'apply' && cue && (issue.suggestion || issue.action === 'delete-cue')) {
          pushUndo(issue.action === 'delete-cue' ? '確認清單刪除整句' : '確認清單改成建議');
          if (!state.preTrimCues.length) state.preTrimCues = JSON.parse(JSON.stringify(state.cues));
          if (issue.action === 'delete-cue') state.cues = state.cues.filter((c) => c.id !== cue.id);
          else cue.text = cleanCueText(issue.suggestion);
          issue.status = 'applied';
          renderCues();
        } else if (act === 'custom' && cue) {
          const value = item.querySelector('input[type="text"]').value.trim();
          if (!value) return;
          pushUndo('確認清單自己修改');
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
  els.chapterList.innerHTML = state.chapters.length ? '' : '<p class="empty">尚未產生章節候選</p>';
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
function baseName() {
  const name = state.currentFile ? state.currentFile.name : '字幕';
  return name.replace(/\.[^.]+$/, '');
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
  const blob = new Blob(['\ufeff' + cuesToSrt(state.cues)], { type: 'text/plain;charset=utf-8' });
  download(blob, `${baseName()}-精簡版字幕.srt`);
  els.exportNote.textContent = `已下載精簡版SRT，共${state.cues.length}句，UTF-8 with BOM`;
});
$('btn-export-original-srt').addEventListener('click', () => {
  setCurrentStep(4);
  const source = state.preTrimCues.length ? state.preTrimCues : (state.originalCues.length ? state.originalCues : state.cues);
  const blob = new Blob(['\ufeff' + cuesToSrt(source)], { type: 'text/plain;charset=utf-8' });
  download(blob, `${baseName()}-原話版字幕.srt`);
  els.exportNote.textContent = `已下載原話版SRT，共${source.length}句，UTF-8 with BOM`;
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
  els.btnRestore.disabled = state.originalCues.length === 0;
}
renderAll();
