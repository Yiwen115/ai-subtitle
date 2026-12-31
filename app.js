import {
  uid, cleanCueText, basicSimplifiedToTraditional, formatClock, parseClock,
  cuesToSrt, cuesToVtt, cuesToTxt, cuesToAss, assDownload, convertSubtitleFormat, parseSrt, parseAss, parseSubtitleFile, parseTxtTranscript,
  shiftCues, estimateSyncOffset, estimateSyncOffsetFromSamples, SUBTITLE_STYLE_PRESETS, subtitleStylePreset,
  normalizeCues, parseGlossary, highlightSegments,
  fillerPreview, cleanFillersFromText, detectIssues, ISSUE_CATEGORY_LABELS,
  DEFAULT_DELETE_WORDS, parseUserRules, userRulesPreview, applyUserRules,
  issuesToTxt, chapterCandidates, chaptersToTxt, wordsToCues,
  autoProcessCues, srtDownload, formatAutoProgress, runAutoQueue,
  parseGlossaryEntries, normalizeTranslationTargets, TRANSLATION_LANGUAGES,
  translateCues, translationCheckIssues, bilingualSrtDownload,
  validateTranslation, cleanTranslationText, naturalSegmentCues, segmentLongCues, splitCueAtOffset, mergeCueWithPrevious, detectCueGaps, estimateEtaSeconds,
  waveformPeaks, clampCueDrag, displayCueAt, normalizeSubtitleStyle, subtitleDisplayText,
  correctionRule, mergeCorrectionRule, pickRecorderMime, RECORDER_MIME_CANDIDATES, EXPORT_VIDEO_SPEC, formatEta, wrapChineseText,
  planNaturalParts, silenceCandidatesFromSamples, cuesForPart, partSrtDownload, transcriptionBlocks,
  planAiEdit, aiEditSrtDownload, verifyAiEdit, normalizeIntroOutro, offsetCues, ruleBasedIntroOutro,
  normalizeBrandKit, introImagePrompt, titleCardFrame, titleLineRatio, wrapTitleLines, thumbnailTitle, summarizeCues, transcriptParagraphs,
  normalizeExportMode, exportModePlan, exportSummary, detectSubtitleLanguage, planAlignedSplit, planAlignedVideoParts,
  recommendCut, scanPageState, assistantReply, setReferenceModel, powerDirectorMcpGuide, powerDirectorMcpInstructionFile,
  editingStyleProfile, editingStyleSummary, applyEditingStyle, editingStyleSkillMarkdown,
  searchCommandPalette, normalizeTacks, addTack, removeTack, batchChangeSummary, projectFileDownload, parseProjectFile,
  TEMPLATE_CATEGORIES, filterTemplates, normalizeTemplateSettings, templateSettingsText,
  normalizeIntroLayers, parseIntroLayers, serializeIntroLayers, normalizeEffectLevel, effectMotion, introFadeAlpha,
  cutCandidates, snapToCut, creditsDownload,
  processingLocationNotice, extractTermCandidates, mergeGlossaryTerms,
} from './lib.js?v=20270101-0100';

const $ = (id) => document.getElementById(id);
// 輕量參考模型：邊界機率、詞庫、修正、翻譯記憶，載不到就用內建規則
fetch('reference-model.json?v=20270101-0100').then((r) => r.ok ? r.json() : null)
  .then((model) => { if (model) { setReferenceModel(model); renderStyleCard(); } }).catch(() => {});
const els = {
  fileInput: $('file-input'), fileQueue: $('file-queue'), fileInfo: $('file-info'),
  model: $('model-select'), glossary: $('glossary-input'), importInput: $('import-input'),
  deleteWords: $('delete-words-input'), replaceRules: $('replace-rules-input'),
  btnSaveRules: $('btn-save-rules'), btnClearRules: $('btn-clear-rules'), rulesStatus: $('rules-status'),
  btnAuto: $('btn-auto'), btnTranslate: $('btn-translate'), langEn: $('lang-en'), langTh: $('lang-th'),
  btnTranscribe: $('btn-transcribe'), btnCancel: $('btn-cancel'), btnContinue: $('btn-continue'),
  progressText: $('progress-text'), progressBar: $('progress-bar'),
  video: $('video'), overlay: $('subtitle-overlay'), currentLabel: $('current-cue-label'),
  cueList: $('cue-list'), search: $('search-input'), replace: $('replace-input'),
  replaceInfo: $('replace-info'), btnUndo: $('btn-undo'), btnRestore: $('btn-restore-original'),
  fillerPreview: $('filler-preview'), btnFillerApply: $('btn-filler-apply'),
  issueList: $('issue-list'), issuesSummary: $('issues-summary'), btnExportIssues: $('btn-export-issues'),
  chapterList: $('chapter-list'), btnExportChapters: $('btn-export-chapters'),
  exportNote: $('export-note'), exportList: $('export-list'),
  cloudUrl: $('cloud-url-input'), btnSaveCloud: $('btn-save-cloud'), cloudStatus: $('cloud-status'),
  waveform: $('waveform'), waveWindow: $('wave-window'), waveTime: $('wave-time'),
  subSize: $('sub-size'), subPosition: $('sub-position'), subColor: $('sub-color'), subNoPunct: $('sub-no-punct'), subPreset: $('sub-preset'),
  syncOffset: $('sync-offset'), btnSyncShift: $('btn-sync-shift'), btnSyncAuto: $('btn-sync-auto'), syncStatus: $('sync-status'),
  btnExportVideo: $('btn-export-video'), btnCancelVideo: $('btn-cancel-video'),
  videoExportStatus: $('video-export-status'), videoExportResult: $('video-export-result'),
  partList: $('part-list'), partExportList: $('part-export-list'),
  btnModeTogether: $('btn-mode-together'), btnModeSeparate: $('btn-mode-separate'), exportModeNote: $('export-mode-note'),
  alignedInput: $('aligned-input'), alignedList: $('aligned-list'), alignedCut: $('aligned-cut'),
  btnAlignedSplit: $('btn-aligned-split'), alignedReport: $('aligned-report'),
  btnAiEdit: $('btn-ai-edit'), aiPlan: $('ai-plan'), aiTrim: $('ai-trim-silence'), btnAiExport: $('btn-ai-export'),
  introEnabled: $('intro-enabled'), introTitle: $('intro-title'), introSubtitle: $('intro-subtitle'),
  outroText: $('outro-text'), btnAiIntro: $('btn-ai-intro'), btnPreviewIntro: $('btn-preview-intro'),
  introStatus: $('intro-status'), introOverlay: $('intro-overlay'), assetOverlay: $('asset-overlay'),
  brandName: $('brand-name'), btnThumbnail: $('btn-thumbnail'), btnSummary: $('btn-summary'), summaryBox: $('summary-box'),
  btnTranscriptView: $('btn-transcript-view'), btnFillerOneClick: $('btn-filler-oneclick'), cueStatus: $('cue-status'), exportSummary: $('export-summary'),
  assetImage: $('asset-image-input'), assetPosition: $('asset-position'), assetSize: $('asset-size'),
  assetMusic: $('asset-music-input'), musicVolume: $('music-volume'),
  assetClip: $('asset-clip-input'), assetList: $('asset-list'),
  previewEmpty: $('preview-empty'), mediaBinCount: $('media-bin-count'), timelineNote: $('timeline-note'),
  styleCard: $('style-card'), btnApplyStyle: $('btn-apply-style'), btnDownloadSkill: $('btn-download-skill'), styleStatus: $('style-status'),
  btnCommandPalette: $('btn-command-palette'), commandPalette: $('command-palette'),
  commandPaletteInput: $('command-palette-input'), commandPaletteList: $('command-palette-list'),
  tackText: $('tack-text'), btnAddTack: $('btn-add-tack'), tackList: $('tack-list'), tackStatus: $('tack-status'),
  btnExportProject: $('btn-export-project'), projectInput: $('project-input'), projectStatus: $('project-status'),
  templateChips: $('template-chips'), templateGrid: $('template-grid'), templateStatus: $('template-status'),
  introLayerPreview: $('intro-layer-preview'), btnDownloadCredits: $('btn-download-credits'), creditsStatus: $('credits-status'),
  microToast: $('micro-toast'), stepsIndicator: $('steps-indicator'),
  processingHome: $('processing-location-home'), processingEditor: $('processing-location-editor'),
  btnExtractTerms: $('btn-extract-terms'), btnAddTerms: $('btn-add-terms'),
  termCandidates: $('term-candidates'), termCandidatesStatus: $('term-candidates-status'),
};

const state = {
  files: [], results: [], currentFile: null, currentIndex: -1, objectUrl: null, duration: 0,
  cues: [], originalCues: [], preTrimCues: [], issues: [], chapters: [],
  undoStack: [], worker: null, audioData: null, nextBlock: 0, totalBlocks: 0,
  transcribing: false, loopCueId: null, fillerPlan: null, replacePlan: null,
  startedAt: 0, completedBlocks: 0, progressKey: '', progressStartedAt: 0,
  cloudUrl: (() => { try { return localStorage.getItem('ai-subtitle:cloud-url') || 'https://ai-subtitle-cloud.yiwen951127.workers.dev'; } catch { return ''; } })(),
  autoRunning: false, autoPaused: false, autoPauseRequested: false, autoNextIndex: 0,
  jobResolve: null, jobAuto: false, cancelRequested: false, decoding: false,
  importedName: '', translating: false, translationPaused: false,
  translationWorker: null, translationPending: new Map(), translationSeq: 0,
  chromeTranslators: new Map(),
  peaks: null, peaksFor: null, wavePromise: null, waveStart: 0, waveDrag: null,
  pendingCorrection: null, exportingVideo: false, cancelVideoExport: false, lastOverlayText: null,
  parts: [], blocks: [], silences: [], aiEditPlan: null, completingFilm: false, alignedTracks: {},
  assets: { image: null, imageName: '', musicFile: null, musicUrl: null, clips: [] },
  introImage: null, introImageSource: '', transcriptView: false,
  exportMode: (() => { try { return normalizeExportMode(localStorage.getItem('ai-subtitle:export-mode')); } catch { return 'together'; } })(),
  tacks: (() => { try { return normalizeTacks(JSON.parse(localStorage.getItem('ai-subtitle:tacks') || '[]')); } catch { return []; } })(),
  introLayers: (() => { try { return parseIntroLayers(localStorage.getItem('ai-subtitle:intro-layers') || '{}'); } catch { return normalizeIntroLayers(); } })(),
  effectLevel: (() => { try { return normalizeEffectLevel(localStorage.getItem('ai-subtitle:effect-level')); } catch { return 'standard'; } })(),
  templateId: (() => { try { return localStorage.getItem('ai-subtitle:template-id') || ''; } catch { return ''; } })(),
  processingMode: '', termCandidates: [],
};

// 微互動回饋，輕量提示不擋操作，減少動態時只淡入淡出
let microToastTimer = 0;
function showMicroToast(text) {
  if (!els.microToast) return;
  els.microToast.textContent = text;
  els.microToast.hidden = false;
  els.microToast.classList.remove('show');
  void els.microToast.offsetWidth;
  els.microToast.classList.add('show');
  clearTimeout(microToastTimer);
  microToastTimer = setTimeout(() => { els.microToast.classList.remove('show'); els.microToast.hidden = true; }, 2600);
}
async function copyTextWithFeedback(text, okText) {
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
    else {
      const area = document.createElement('textarea');
      area.value = text; area.style.position = 'fixed'; area.style.opacity = '0';
      document.body.appendChild(area); area.select();
      const ok = document.execCommand('copy');
      area.remove();
      if (!ok) throw new Error('copy failed');
    }
    showMicroToast(okText);
    return true;
  } catch {
    showMicroToast('複製失敗，瀏覽器擋住剪貼簿，請手動選取文字複製');
    return false;
  }
}

// ---------- 步驟導覽與區塊展開 ----------
function setCurrentStep(n) {
  let current = null;
  document.querySelectorAll('[data-step-link]').forEach((a) => {
    if (Number(a.dataset.stepLink) === n) { a.setAttribute('aria-current', 'step'); current = a; }
    else a.removeAttribute('aria-current');
  });
  // 分頁滑動指示，底線滑到目前步驟，減少動態時直接定位
  const indicator = els.stepsIndicator;
  if (indicator && current) {
    const nav = current.closest('.steps');
    if (nav) {
      const navRect = nav.getBoundingClientRect();
      const rect = current.getBoundingClientRect();
      indicator.style.width = `${rect.width}px`;
      indicator.style.transform = `translateX(${rect.left - navRect.left}px)`;
      indicator.classList.add('ready');
    }
  }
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
    if (a.dataset.gotoTab) setMobileTab(a.dataset.gotoTab);
  });
});
// 左側圖示欄切換右側檢查器，手機改底部欄，一次只看一個面板
function setMobileTab(tab) {
  document.body.dataset.tab = tab;
  document.querySelectorAll('.tabbar [data-tab]').forEach((b) => {
    if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  const target = { material: 'step-upload', proof: 'step-proof', review: 'step-review', export: 'step-export' }[tab];
  if (target) openStep(target);
  const editor = document.querySelector('.editor');
  if (editor) { editor.classList.remove('panel-switch'); void editor.offsetWidth; editor.classList.add('panel-switch'); }
}
document.querySelectorAll('.tabbar [data-tab]').forEach((b) => {
  b.addEventListener('click', () => setMobileTab(b.dataset.tab));
});
document.querySelector('.timeline')?.addEventListener('toggle', (e) => {
  if (e.target.open && typeof drawWaveform === 'function') drawWaveform();
});
// 無影片空狀態：像威力導演先看到暗預覽、素材庫與空軌道，匯入後才亮起
function syncEditorEmptyState() {
  const hasVideo = Boolean(state.currentFile);
  if (els.previewEmpty) els.previewEmpty.hidden = hasVideo;
  document.body.classList.toggle('editor-has-video', hasVideo);
  document.body.classList.toggle('editor-empty', !hasVideo);
  if (els.mediaBinCount) els.mediaBinCount.textContent = `${state.files.length}個素材`;
  if (els.timelineNote) els.timelineNote.textContent = hasVideo || state.cues.length ? '拖字幕塊改時間' : '匯入影片後，素材會出現在時間軸';
  if (!hasVideo) startEmptyTimelineAnimation();
}
let emptyTimelineRaf = 0;
function startEmptyTimelineAnimation() {
  if (emptyTimelineRaf || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const tick = () => {
    emptyTimelineRaf = 0;
    if (document.body.classList.contains('wizard-mode') || state.currentFile || state.cues.length) return;
    if (typeof drawWaveform === 'function') drawWaveform();
    emptyTimelineRaf = requestAnimationFrame(tick);
  };
  emptyTimelineRaf = requestAnimationFrame(tick);
}

// ---------- 簡轉繁（本機OpenCC，lib.js靜態載入） ----------
function toTraditional(text) {
  return cleanCueText(text);
}
function convertCuesTraditional(cues) {
  for (const cue of cues || []) {
    if (cue.text) cue.text = toTraditional(cue.text);
    for (const lang of Object.keys(cue.backTranslations || {})) {
      cue.backTranslations[lang] = toTraditional(cue.backTranslations[lang]);
    }
  }
  return cues;
}
function convertAllTraditional() {
  convertCuesTraditional(state.cues);
  convertCuesTraditional(state.originalCues);
  convertCuesTraditional(state.preTrimCues);
  for (const result of state.results || []) {
    convertCuesTraditional(result.cues);
    convertCuesTraditional(result.originalCues);
    convertCuesTraditional(result.preTrimCues);
  }
  for (const issue of state.issues || []) {
    for (const key of ['original', 'term', 'suggestion', 'backTranslation']) {
      if (issue[key]) issue[key] = basicSimplifiedToTraditional(issue[key]);
    }
  }
  for (const chapter of state.chapters || []) {
    if (chapter.title) chapter.title = basicSimplifiedToTraditional(chapter.title);
  }
}

function subtitleStyle() {
  return normalizeSubtitleStyle({
    preset: els.subPreset?.value,
    size: Number(els.subSize?.value), position: els.subPosition?.value,
    color: els.subColor?.value, noPunctuation: els.subNoPunct?.checked,
  });
}
function applyOverlayStyle() {
  const st = subtitleStyle();
  els.overlay.style.color = st.fill;
  els.overlay.style.fontWeight = st.bold ? '700' : '';
  els.overlay.style.background = st.background && st.background !== 'transparent' ? st.background : '';
  els.overlay.style.fontSize = `${Math.round(st.size * 0.8)}px`;
  els.overlay.style.textShadow = `0 1px 3px ${st.outline}, 0 0 8px ${st.outline}, -1px 0 0 ${st.outline}, 1px 0 0 ${st.outline}`;
  els.overlay.style.top = st.position === 'top' ? '6%' : st.position === 'middle' ? '46%' : '';
  els.overlay.style.bottom = st.position === 'bottom' ? '7%' : '';
  try { localStorage.setItem('ai-subtitle:sub-style', JSON.stringify({
    preset: els.subPreset?.value, size: els.subSize.value, position: els.subPosition.value,
    color: els.subColor.value, noPunct: els.subNoPunct.checked,
  })); } catch {}
  state.lastOverlayText = null;
  updateOverlay();
}
try {
  const savedStyle = JSON.parse(localStorage.getItem('ai-subtitle:sub-style') || 'null');
  if (savedStyle) {
    if (savedStyle.preset && els.subPreset) els.subPreset.value = savedStyle.preset;
    if (savedStyle.size) els.subSize.value = savedStyle.size;
    if (savedStyle.position) els.subPosition.value = savedStyle.position;
    if (savedStyle.color) els.subColor.value = savedStyle.color;
    els.subNoPunct.checked = savedStyle.noPunct !== false;
  }
} catch {}
for (const input of [els.subSize, els.subPosition, els.subColor, els.subNoPunct]) {
  input.addEventListener('input', applyOverlayStyle);
  input.addEventListener('change', applyOverlayStyle);
}
els.subPreset?.addEventListener('change', () => {
  const preset = subtitleStylePreset(els.subPreset.value);
  els.subSize.value = preset.size; els.subPosition.value = preset.position;
  els.subColor.value = preset.color; els.subNoPunct.checked = preset.noPunctuation;
  applyOverlayStyle();
});

// ---------- 自動存檔 ----------
function storageKey() {
  if (state.currentFile) return `ai-subtitle:${state.currentFile.name}:${state.currentFile.size}`;
  if (state.importedName) return `ai-subtitle:import:${state.importedName}`;
  return null;
}
function blankResult(file) {
  return {
    file, status: '待處理', cues: [], originalCues: [], preTrimCues: [],
    issues: [], chapters: [], parts: [], nextBlock: 0, totalBlocks: 0, error: '', deletedCount: 0, replacedCount: 0, translationFailed: 0, translationCheck: 0,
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
  result.parts = state.parts;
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
        issues: state.issues, chapters: state.chapters, parts: state.parts, savedAt: Date.now(),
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
      state.parts = data.parts || [];
      return true;
    }
  } catch {}
  return false;
}
els.glossary.value = localStorage.getItem('ai-subtitle:glossary') || '';
const savedDeleteWords = localStorage.getItem('ai-subtitle:delete-words');
// 舊預設沒改過就補上「好」，排除法只刪單獨出現的好，自訂過的清單不動
els.deleteWords.value = savedDeleteWords === null || savedDeleteWords === '嗯\n啊\n呃\n欸'
  ? DEFAULT_DELETE_WORDS.join('\n') : savedDeleteWords;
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
function glossaryEntries() { return parseGlossaryEntries(els.glossary.value); }
function userRules() { return parseUserRules(els.deleteWords.value, els.replaceRules.value); }

// 處理位置講清楚，首頁與辨識區同一份狀態，雲端失敗退本機時跟著改
function renderProcessingLocation(mode) {
  if (mode) state.processingMode = mode;
  if (!state.processingMode) state.processingMode = cloudBase() ? 'cloud' : 'local';
  const notice = processingLocationNotice({ cloudUrl: state.cloudUrl, mode: state.processingMode });
  state.processingMode = notice.mode;
  for (const el of [els.processingHome, els.processingEditor]) {
    if (!el) continue;
    el.innerHTML = '';
    const strong = document.createElement('strong');
    strong.textContent = notice.label;
    el.append(strong, document.createTextNode(`，${notice.detail}`));
    el.dataset.mode = notice.mode;
  }
  return notice;
}
function renderTermCandidates() {
  if (!els.termCandidates) return;
  els.termCandidates.innerHTML = '';
  if (els.btnAddTerms) els.btnAddTerms.disabled = !state.termCandidates.length;
  for (const item of state.termCandidates) {
    const label = document.createElement('label');
    label.className = 'term-candidate';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.value = item.term;
    box.checked = true;
    box.dataset.termCandidate = item.term;
    const body = document.createElement('span');
    const strong = document.createElement('strong');
    strong.textContent = item.term;
    const meta = document.createElement('span');
    meta.className = 'term-meta';
    meta.textContent = `${item.kind}，出現${item.count}次，${item.cueCount}句，例，${item.example || '無'}`;
    body.append(strong, meta);
    label.append(box, body);
    els.termCandidates.appendChild(label);
  }
}
els.btnExtractTerms?.addEventListener('click', () => {
  if (!state.cues.length) {
    state.termCandidates = [];
    renderTermCandidates();
    if (els.termCandidatesStatus) els.termCandidatesStatus.textContent = '還沒有字幕，先放字幕或產生字幕再萃取術語';
    return;
  }
  state.termCandidates = extractTermCandidates(state.cues, glossaryEntries());
  renderTermCandidates();
  if (els.termCandidatesStatus) {
    els.termCandidatesStatus.textContent = state.termCandidates.length
      ? `找到${state.termCandidates.length}個術語候選，勾選後加入詞庫，翻譯保護與標示會生效`
      : '找不到新的術語候選，已在詞庫的詞不會重複列';
  }
});
els.btnAddTerms?.addEventListener('click', () => {
  const checked = [...(els.termCandidates?.querySelectorAll('input[data-term-candidate]:checked') || [])]
    .map((input) => input.value);
  if (!checked.length) {
    if (els.termCandidatesStatus) els.termCandidatesStatus.textContent = '先勾選要加入的術語';
    return;
  }
  const merged = mergeGlossaryTerms(els.glossary.value, checked);
  els.glossary.value = merged.text;
  state.termCandidates = state.termCandidates.filter((item) => !checked.includes(item.term));
  renderTermCandidates();
  clearRulePreview();
  refreshTranslationIssues();
  renderCues();
  renderIssues();
  autosave();
  if (els.termCandidatesStatus) {
    els.termCandidatesStatus.textContent = merged.added
      ? `已加入${merged.added}個術語到詞庫，之後翻譯會保護、校對會標示`
      : '勾選的術語已在詞庫，沒有重複加入';
  }
});
function translationTargets() {
  return normalizeTranslationTargets([
    els.langEn.checked ? 'en' : '',
    els.langTh.checked ? 'th' : '',
  ]);
}
try {
  const savedTargets = normalizeTranslationTargets(JSON.parse(localStorage.getItem('ai-subtitle:translation-targets') || '[]'));
  els.langEn.checked = savedTargets.includes('en');
  els.langTh.checked = savedTargets.includes('th');
} catch {}
for (const input of [els.langEn, els.langTh]) {
  input.addEventListener('change', () => {
    try { localStorage.setItem('ai-subtitle:translation-targets', JSON.stringify(translationTargets())); } catch {}
    refreshTranslationIssues();
    applyExportMode();
renderAll();
applyOverlayStyle();
drawWaveform();
    updateBusyButtons();
    autosave();
  });
}
function markTranslationsStale(cues = state.cues) {
  for (const cue of cues || []) {
    cue.translationStatus = cue.translationStatus || {};
    for (const lang of Object.keys(cue.translations || {})) {
      if (cue.translations[lang]) cue.translationStatus[lang] = 'stale';
    }
  }
}
function refreshTranslationIssues() {
  const previous = new Map(state.issues
    .filter((issue) => issue.category === 'translation')
    .map((issue) => [`${issue.cueId}|${issue.lang}|${issue.reason}`, issue.status]));
  const fresh = translationCheckIssues(state.cues, translationTargets(), glossaryEntries());
  for (const issue of fresh) {
    const old = previous.get(`${issue.cueId}|${issue.lang}|${issue.reason}`);
    if (old) issue.status = old;
  }
  state.issues = [
    ...state.issues.filter((issue) => issue.category !== 'translation'),
    ...fresh,
  ];
  return fresh;
}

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
  refreshTranslationIssues();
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
function loadMediaFiles(files) {
  if (state.autoRunning || state.transcribing || !files.length) return;
  state.files = [...files];
  state.results = state.files.map(blankResult);
  state.autoPaused = false;
  state.autoNextIndex = 0;
  renderFileQueue();
  renderExportList();
  selectFile(state.files[0], 0);
}
els.fileInput.addEventListener('change', () => loadMediaFiles(els.fileInput.files));
for (const zone of [els.previewEmpty, els.fileQueue]) {
  zone?.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('drag-over'); });
  zone?.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
  zone?.addEventListener('drop', (e) => {
    e.preventDefault(); zone.classList.remove('drag-over');
    loadMediaFiles([...e.dataTransfer.files].filter((f) => /^(video|audio)\//.test(f.type)));
  });
}
function renderFileQueue() {
  els.fileQueue.innerHTML = '';
  if (!state.files.length) {
    const empty = document.createElement('div');
    empty.className = 'media-bin-empty';
    empty.innerHTML = '<span aria-hidden="true">＋</span><strong>素材庫是空的</strong><small>匯入影片後會顯示在這裡</small>';
    els.fileQueue.appendChild(empty);
  }
  state.files.forEach((file, i) => {
    const result = state.results[i] || blankResult(file);
    const row = document.createElement('div');
    row.className = 'file-row media-card' + (state.currentIndex === i ? ' current' : '');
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
      dl.textContent = '中文SRT';
      dl.addEventListener('click', () => downloadResultSrt(result));
      row.appendChild(dl);
      for (const lang of ['en', 'th']) {
        if (!result.cues.some((cue) => cue.translations?.[lang])) continue;
        const bilingual = document.createElement('button');
        bilingual.className = 'small';
        bilingual.textContent = `${TRANSLATION_LANGUAGES[lang].pairLabel}SRT`;
        bilingual.addEventListener('click', () => downloadResultSrt(result, lang));
        row.appendChild(bilingual);
      }
    }
    els.fileQueue.appendChild(row);
  });
  syncEditorEmptyState();
}
function selectFile(file, index = state.files.indexOf(file)) {
  const sameFile = state.currentFile === file && state.currentIndex === index;
  state.currentFile = file;
  state.currentIndex = index;
  const result = currentResult();
  // 先匯入SRT再選影片：字幕要留著，不能先清掉importedName再判斷
  const importedCues = !sameFile && state.importedName && state.cues.length && !(result && result.cues.length)
    ? {
      cues: state.cues, originalCues: state.originalCues, preTrimCues: state.preTrimCues,
      issues: state.issues, chapters: state.chapters,
    }
    : null;
  if (!sameFile) {
    state.audioData = null;
    state.peaks = null; state.peaksFor = null; state.waveStart = 0; state.pendingCorrection = null;
    state.cues = [];
    state.originalCues = [];
    state.preTrimCues = [];
    state.issues = [];
    state.chapters = [];
    state.parts = []; state.blocks = []; state.silences = [];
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
    els.video.load();
  }
  const busy = state.autoRunning || state.transcribing;
  els.btnAuto.disabled = busy || !(state.files.length || state.cues.length);
  els.btnTranscribe.disabled = busy;
  els.btnContinue.disabled = busy || !(state.autoPaused || (state.nextBlock > 0 && state.nextBlock < state.totalBlocks));
  let restored = false;
  if (result && result.cues.length) {
    state.cues = result.cues;
    state.originalCues = result.originalCues || [];
    state.preTrimCues = result.preTrimCues || [];
    state.issues = result.issues || [];
    state.chapters = result.chapters || [];
    state.parts = result.parts || [];
    restored = true;
  } else if (importedCues) {
    state.cues = importedCues.cues;
    state.originalCues = importedCues.originalCues;
    state.preTrimCues = importedCues.preTrimCues;
    state.issues = importedCues.issues;
    state.chapters = importedCues.chapters;
    state.parts = [];
    restored = true;
    syncCurrentResult('完成');
  } else if (!sameFile) {
    restored = restoreSaved();
    if (restored) syncCurrentResult(state.cues.length ? '完成' : undefined);
  }
  els.fileInfo.textContent = restored ? `${file.name}，${state.cues.length}句` : file.name;
  renderFileQueue();
  renderAll();
  // 手機版預覽在素材上方，選完捲回預覽，不然看起來像影片不見了
  document.querySelector('.panel-center')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  ensureWaveform(file);
  if (restored && state.cues.length && !state.autoRunning) openWorkSteps();
  else if (!state.autoRunning) setCurrentStep(1);
}
els.video.addEventListener('loadedmetadata', () => {
  state.duration = els.video.duration || 0;
  if (state.duration && !state.transcribing) updateParts(Math.max(state.duration, cueEndSeconds()), state.silences);
  drawWaveform();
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


// ---------- 超過10分鐘平均自然切段 ----------
function updateParts(duration = state.duration, silences = state.silences) {
  const total = Number(duration) || 0;
  if (!total) { state.parts = []; renderParts(); return state.parts; }
  state.parts = planNaturalParts(total, { silences: silences || [], cues: state.cues });
  state.blocks = transcriptionBlocks(state.parts, 120);
  syncCurrentResult();
  renderParts();
  drawWaveform();
  return state.parts;
}
function cueEndSeconds() {
  return state.cues.length ? Math.max(...state.cues.map((c) => c.end)) : 0;
}
function currentParts() {
  if (state.parts.length) return state.parts;
  const total = timelineDuration();
  return total > 600 ? planNaturalParts(total, { silences: state.silences, cues: state.cues }) : [];
}
function exportPlan() { return exportModePlan(state.exportMode); }
function applyExportMode() {
  const plan = exportPlan();
  els.btnModeTogether?.setAttribute('aria-pressed', String(plan.mode === 'together'));
  els.btnModeSeparate?.setAttribute('aria-pressed', String(plan.mode === 'separate'));
  if (els.exportModeNote) els.exportModeNote.textContent = plan.burnSubtitles
    ? '字幕燒進影片，另附SRT' : '乾淨影片不燒字幕，SRT分開下載';
  if (els.btnAiExport) els.btnAiExport.textContent = plan.burnSubtitles ? '匯出剪好影片+字幕' : '匯出乾淨影片+SRT';
  if (els.btnExportVideo) els.btnExportVideo.textContent = plan.burnSubtitles ? '匯出字幕版影片' : '匯出乾淨影片';
}
function setExportMode(mode) {
  state.exportMode = normalizeExportMode(mode);
  try { localStorage.setItem('ai-subtitle:export-mode', state.exportMode); } catch {}
  applyExportMode(); renderParts(); updateBusyButtons();
}
els.btnModeTogether?.addEventListener('click', () => setExportMode('together'));
els.btnModeSeparate?.addEventListener('click', () => setExportMode('separate'));
function renderParts() {
  renderAligned();
  const parts = currentParts();
  if (els.exportSummary) els.exportSummary.textContent = exportSummary({
    cueCount: state.cues.length, mode: state.exportMode,
    hasVideo: Boolean(state.currentFile), partCount: parts.length,
  });
  if (els.partList) {
    els.partList.innerHTML = '';
    if (parts.length > 1) {
      parts.forEach((part) => {
        const btn = document.createElement('button');
        btn.className = 'part-btn';
        btn.textContent = `第${part.index}段 ${formatClock(part.start)}-${formatClock(part.end)}`;
        btn.addEventListener('click', () => {
          if (els.video.src) { els.video.currentTime = part.start; els.video.play().catch(() => {}); }
          drawWaveform();
        });
        els.partList.appendChild(btn);
      });
    }
  }
  if (els.partExportList) {
    els.partExportList.innerHTML = '';
    const plan = exportPlan();
    const makeRow = (labelText, mainText, onMain, mainDisabled, extras) => {
      const row = document.createElement('div');
      row.className = 'part-export-row';
      const label = document.createElement('span');
      label.textContent = labelText;
      row.appendChild(label);
      const main = document.createElement('button');
      main.className = 'primary';
      main.textContent = mainText;
      main.disabled = mainDisabled;
      main.addEventListener('click', onMain);
      row.appendChild(main);
      extras(row);
      els.partExportList.appendChild(row);
    };
    // 整支：一起=燒字幕影片+SRT，分開=乾淨影片+SRT
    makeRow('整支',
      plan.burnSubtitles ? '整支影片+字幕' : '整支乾淨影片+SRT',
      () => exportWhole(),
      !state.cues.length || state.exportingVideo,
      (row) => {
        const srt = document.createElement('button');
        srt.className = 'small'; srt.textContent = '只要SRT';
        srt.disabled = !state.cues.length;
        srt.addEventListener('click', () => downloadWholeSrt());
        row.appendChild(srt);
        const videoBtn = document.createElement('button');
        videoBtn.className = 'small';
        videoBtn.textContent = plan.burnSubtitles ? '只要字幕版影片' : '只要乾淨影片';
        videoBtn.disabled = !state.currentFile || state.exportingVideo;
        videoBtn.addEventListener('click', () => exportBurnedVideo());
        row.appendChild(videoBtn);
      });
    if (parts.length > 1) {
      parts.forEach((part) => {
        makeRow(`第${part.index}段 ${formatClock(part.start)}-${formatClock(part.end)}`,
          plan.burnSubtitles ? `第${part.index}段影片+字幕` : `第${part.index}段乾淨影片+SRT`,
          () => exportPartTogether(part),
          !cuesForPart(state.cues, part).length || state.exportingVideo,
          (row) => {
            const srt = document.createElement('button');
            srt.className = 'small'; srt.textContent = '只要SRT';
            srt.disabled = !cuesForPart(state.cues, part).length;
            srt.addEventListener('click', () => downloadPartSrt(part));
            row.appendChild(srt);
            for (const lang of ['en', 'th']) {
              if (!cuesForPart(state.cues, part).some((cue) => cue.translations?.[lang])) continue;
              const bilingual = document.createElement('button');
              bilingual.className = 'small';
              bilingual.textContent = `${TRANSLATION_LANGUAGES[lang].pairLabel}SRT`;
              bilingual.addEventListener('click', () => downloadPartSrt(part, lang));
              row.appendChild(bilingual);
            }
            const videoBtn = document.createElement('button');
            videoBtn.className = 'small';
            videoBtn.textContent = plan.burnSubtitles ? '只要字幕版影片' : '只要乾淨影片';
            videoBtn.disabled = !state.currentFile || state.exportingVideo;
            videoBtn.addEventListener('click', () => exportBurnedVideo(part));
            row.appendChild(videoBtn);
          });
      });
    }
  }
}
function downloadWholeSrt() {
  convertAllTraditional();
  const file = srtDownload(state.cues, state.currentFile?.name || state.importedName || '字幕');
  download(new Blob([file.text], { type: 'text/plain;charset=utf-8' }), file.filename);
}
async function exportWhole() {
  if (!state.cues.length) { els.exportNote.textContent = '先產生或匯入字幕'; return; }
  downloadWholeSrt();
  if (!state.currentFile) {
    els.exportNote.textContent = '整支SRT已下載，選影片才能匯出影片';
    return;
  }
  els.exportNote.textContent = exportPlan().burnSubtitles ? '整支SRT已下載，字幕版影片匯出中' : '整支SRT已下載，乾淨影片匯出中';
  await exportBurnedVideo();
}
function downloadPartSrt(part, lang = null) {
  convertAllTraditional();
  const file = partSrtDownload(state.cues, state.currentFile?.name || state.importedName || '字幕', part, lang);
  download(new Blob([file.text], { type: 'text/plain;charset=utf-8' }), file.filename);
  els.exportNote.textContent = `已下載第${part.index}段，${cuesForPart(state.cues, part).length}句${exportWarning(lang)}`;
}

async function exportPartTogether(part) {
  if (!cuesForPart(state.cues, part).length) {
    els.exportNote.textContent = '先產生或匯入字幕';
    return;
  }
  downloadPartSrt(part);
  if (!state.currentFile) {
    els.exportNote.textContent = `第${part.index}段SRT已下載，選影片才能一起匯出影片`;
    els.videoExportStatus.textContent = '選影片後再按一次，就會一起匯出影片+字幕';
    document.querySelector('.panel-left')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  els.exportNote.textContent = exportPlan().burnSubtitles ? `第${part.index}段SRT已下載，字幕版影片匯出中` : `第${part.index}段SRT已下載，乾淨影片匯出中`;
  await exportBurnedVideo(part);
}


// ---------- 對照分段：中文基準切點，中英泰一起切上下集 ----------
function alignedBaseName() {
  const zh = state.alignedTracks.zh;
  return state.currentFile?.name || zh?.name || state.importedName || '字幕';
}
function detectAlignedCut() {
  // 切點每支影片不同：用中文基準字幕即時偵測，其次AI剪片計畫與分段
  const zh = state.alignedTracks.zh?.cues?.length ? state.alignedTracks.zh.cues : state.cues;
  if (zh?.length) {
    const dur = Math.max(timelineDuration(), ...zh.map((c) => c.end));
    const rec = recommendCut(zh, dur, { silences: state.silences });
    if (rec) return rec.cut;
    const plan = planAiEdit(zh, dur, { trimSilences: false });
    if (plan.cuts.length) return plan.cuts[0];
  }
  if (state.aiEditPlan?.cuts?.length) return state.aiEditPlan.cuts[0];
  const parts = currentParts();
  return parts.length > 1 ? parts[0].end : null;
}
function renderAligned() {
  if (!els.alignedList) return;
  els.alignedList.innerHTML = '';
  for (const lang of ['zh', 'en', 'th']) {
    const track = state.alignedTracks[lang];
    const row = document.createElement('div');
    row.className = 'aligned-row';
    const select = document.createElement('select');
    select.setAttribute('aria-label', '字幕語言');
    for (const [value, label] of [['zh', '中文基準字幕'], ['en', '英文'], ['th', '泰文']]) {
      const opt = document.createElement('option');
      opt.value = value; opt.textContent = label; opt.selected = value === lang;
      select.appendChild(opt);
    }
    select.disabled = !track;
    select.addEventListener('change', () => {
      if (!track) return;
      const target = select.value;
      const other = state.alignedTracks[target];
      state.alignedTracks[target] = track;
      if (other && other !== track) state.alignedTracks[lang] = other;
      else delete state.alignedTracks[lang];
      renderAligned();
    });
    const info = document.createElement('span');
    info.textContent = track ? `${track.name}，${track.cues.length}句` : '未匯入';
    row.append(select, info);
    els.alignedList.appendChild(row);
  }
  const has = Object.values(state.alignedTracks).some((t) => t?.cues?.length) || state.cues.length;
  if (els.btnAlignedSplit) els.btnAlignedSplit.disabled = !has;
  const cut = detectAlignedCut();
  if (els.alignedCut && cut != null) els.alignedCut.placeholder = `偵測切點 ${formatClock(cut)}，可自己改`;
}
els.alignedInput?.addEventListener('change', async () => {
  for (const file of els.alignedInput.files) {
    const text = await file.text();
    // 英泰不走中文自然斷句，保留原句與時間；中文轉繁體
    let cues = parseSrt(text);
    const lang = detectSubtitleLanguage(file.name, cues);
    if (lang === 'zh') cues = cues.map((c) => ({ ...c, text: cleanCueText(c.text) }));
    state.alignedTracks[lang] = { name: file.name, cues };
    if (lang === 'zh' && !state.cues.length) {
      state.cues = naturalSegmentCues(cues, glossary());
      state.importedName = file.name;
      updateParts(Math.max(state.duration || 0, cueEndSeconds()), state.silences);
      renderAll(); updateBusyButtons();
    }
  }
  els.alignedInput.value = '';
  renderAligned();
  const cut = detectAlignedCut();
  if (els.alignedReport) {
    els.alignedReport.textContent = cut != null
      ? `中文基準偵測切點 ${formatClock(cut)}，中英泰照這個切`
      : '先匯入中文基準字幕，或自己填切點';
  }
});
els.btnAlignedSplit?.addEventListener('click', async () => {
  const manual = els.alignedCut?.value.trim() ? parseClock(els.alignedCut.value.trim()) : null;
  const cut = manual ?? detectAlignedCut();
  if (cut == null) { els.alignedReport.textContent = '找不到切點，先匯入中文基準或填切點'; return; }
  const tracks = {};
  for (const lang of ['zh', 'en', 'th']) {
    if (state.alignedTracks[lang]?.cues?.length) tracks[lang] = state.alignedTracks[lang].cues;
  }
  if (!tracks.zh && state.cues.length) tracks.zh = state.cues;
  // 已產生翻譯也可對照切
  if (!tracks.en && state.cues.some((c) => c.translations?.en)) {
    tracks.en = state.cues.filter((c) => c.translations?.en)
      .map((c) => ({ start: c.start, end: c.end, text: c.translations.en }));
  }
  if (!tracks.th && state.cues.some((c) => c.translations?.th)) {
    tracks.th = state.cues.filter((c) => c.translations?.th)
      .map((c) => ({ start: c.start, end: c.end, text: c.translations.th }));
  }
  const videoDuration = state.currentFile ? (state.duration || els.video.duration || timelineDuration()) : 0;
  const plan = planAlignedSplit(tracks, cut, alignedBaseName(), {
    duration: videoDuration, exportMode: state.exportMode,
  });
  plan.files.forEach((file, i) => {
    setTimeout(() => download(new Blob([file.text], { type: 'text/plain;charset=utf-8' }), file.filename), i * 250);
  });
  const srtReport = `切點 ${formatClock(cut)}，已下載${plan.files.length}個SRT。${plan.reports.join('，')}`;
  if (!state.currentFile) {
    els.alignedReport.textContent = `${srtReport}。沒有影片，只下載字幕上下集`;
    els.videoExportStatus.textContent = '沒有影片，只下載字幕上下集';
    return;
  }
  if (!plan.video.valid) {
    els.alignedReport.textContent = `${srtReport}。${plan.video.reason}，影片未匯出`;
    return;
  }
  els.btnAlignedSplit.disabled = true;
  try {
    const modeLabel = plan.video.burnSubtitles ? '字幕版' : '乾淨版';
    els.alignedReport.textContent = `${srtReport}。${modeLabel}上集影片匯出中`;
    for (const part of plan.videoParts) {
      els.alignedReport.textContent = `${srtReport}。${modeLabel}${part.label}影片匯出中`;
      const ok = await exportBurnedVideo(part, null, {
        cues: tracks.zh || state.cues,
        filenameStem: part.filenameStem,
        label: part.label,
      });
      if (!ok) {
        els.alignedReport.textContent = `${srtReport}。${part.label}影片匯出未完成`;
        return;
      }
    }
    els.alignedReport.textContent = `${srtReport}。${modeLabel}上集影片與下集影片已匯出`;
    showMicroToast('上下集影片與字幕都匯出好了');
  } finally {
    renderAligned();
  }
});

// ---------- AI剪片：計畫、片頭片尾、素材 ----------
function brandKit() { return normalizeBrandKit({ name: els.brandName?.value }); }
function introOutroFor(partIndex = 1, partCount = 1) {
  const fallback = ruleBasedIntroOutro(state.cues, state.currentFile?.name || state.importedName, partIndex, partCount);
  const io = normalizeIntroOutro({
    enabled: els.introEnabled?.checked !== false,
    title: els.introTitle?.value.trim() || fallback.title,
    subtitle: els.introSubtitle?.value.trim() || fallback.subtitle,
    outro: els.outroText?.value.trim() || fallback.outro,
    introSeconds: 2.5, outroSeconds: 2.5,
  });
  io.layers = normalizeIntroLayers(state.introLayers);
  io.effectLevel = normalizeEffectLevel(state.effectLevel);
  return io;
}
function currentAiPlan() {
  convertAllTraditional();
  state.aiEditPlan = planAiEdit(state.cues, timelineDuration(), {
    silences: state.silences, trimSilences: els.aiTrim?.checked !== false,
  });
  return state.aiEditPlan;
}
function renderAiPlan() {
  if (!state.cues.length) { els.aiPlan.innerHTML = '<p>先選影片，再按完成一部片</p>'; return null; }
  const plan = currentAiPlan();
  const qa = verifyAiEdit(plan);
  const lines = [];
  if (plan.cuts.length) lines.push(`切點 ${plan.cuts.map((c) => formatClock(c)).join('、')}`);
  lines.push(plan.trimCount ? `剪掉${plan.trimCount}段停頓，共${Math.round(plan.totalTrimSeconds)}秒` : '沒有長停頓要剪');
  if (plan.fillerCount) lines.push(`贅詞句${plan.fillerCount}句不顯示`);
  for (const part of plan.parts) {
    const io = introOutroFor(part.index, plan.parts.length);
    const extra = io.enabled ? io.introSeconds + io.outroSeconds : 0;
    lines.push(`第${part.index}段 ${formatClock(part.editedDuration + extra)}`);
  }
  lines.push(qa.ok ? '驗收通過，時間同步、繁體' : `驗收待確認，${qa.warnings[0]}`);
  els.aiPlan.innerHTML = lines.map((line) => `<p>${line}</p>`).join('');
  els.btnAiExport.disabled = !state.currentFile || state.exportingVideo;
  return plan;
}
els.btnAiEdit?.addEventListener('click', () => { renderAiPlan(); });
els.aiTrim?.addEventListener('change', () => { if (state.aiEditPlan) renderAiPlan(); });

async function exportAiEditAll() {
  const plan = renderAiPlan();
  if (!plan || !state.currentFile) { els.aiPlan.innerHTML = '<p>先選影片</p>'; return false; }
  for (const part of plan.parts) {
    const io = introOutroFor(part.index, plan.parts.length);
    const offsetPart = { ...part, cues: offsetCues(part.cues, io.enabled ? io.introSeconds : 0) };
    const file = aiEditSrtDownload(offsetPart, state.currentFile.name);
    download(new Blob([file.text], { type: 'text/plain;charset=utf-8' }), file.filename);
    const ok = await exportBurnedVideo(part, part);
    if (!ok) return false;
  }
  return true;
}
els.btnAiExport?.addEventListener('click', exportAiEditAll);

els.btnAiIntro?.addEventListener('click', async () => {
  els.introStatus.textContent = '產生中，先想標題再試AI生圖';
  els.btnAiIntro.disabled = true;
  let generated = null;
  try {
    const data = await cloudFetch('/generate', {
      transcript: state.cues.slice(0, 80).map((c) => c.text).join(''),
      filename: state.currentFile?.name || state.importedName || '',
    });
    if (data?.title) generated = normalizeIntroOutro(data);
  } catch { /* 退回規則萃取 */ }
  if (!generated) generated = ruleBasedIntroOutro(state.cues, state.currentFile?.name || state.importedName, 1, currentAiPlan().parts.length || 1);
  els.introEnabled.checked = true;
  els.introTitle.value = generated.title;
  els.introSubtitle.value = generated.subtitle;
  els.outroText.value = generated.outro;
  // 試免費雲端生圖當片頭片尾背景，標題不給模型畫、由字卡疊，避免亂字
  state.introImage = null; state.introImageSource = '';
  try {
    const data = await cloudFetch('/intro-image', { prompt: introImagePrompt(generated.title, generated.subtitle) });
    if (!data?.image) throw new Error('no image');
    const img = new Image();
    await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject;
      img.src = `data:${data.mime || 'image/jpeg'};base64,${data.image}`; });
    state.introImage = img; state.introImageSource = 'cloud';
    els.introStatus.textContent = '好了，AI生圖當背景，標題疊在上面，可直接改';
  } catch (err) {
    els.introStatus.textContent = err?.code === 'quota'
      ? '雲端免費額度用完，先用暗色剪輯室片頭，標題可直接改'
      : '雲端生圖沒回應，先用暗色剪輯室片頭，標題可直接改';
  } finally { els.btnAiIntro.disabled = false; }
});
els.btnThumbnail?.addEventListener('click', () => {
  const io = introOutroFor();
  const canvas = document.createElement('canvas'); canvas.width = 1280; canvas.height = 720;
  drawTitleCard(canvas.getContext('2d'), canvas, thumbnailTitle(state.cues, state.currentFile?.name || state.importedName), io.subtitle, 1);
  canvas.toBlob((blob) => { if (blob) download(blob, `${baseName()}-封面.png`); }, 'image/png');
  els.introStatus.textContent = !state.introLayers.background ? '封面好了，背景圖層已關閉，用純色底' : state.introImage ? '封面好了，用AI生圖背景' : '封面好了，用暗色剪輯室背景';
  showMicroToast('封面下載好了');
});
let introPreviewTimers = [];
els.btnPreviewIntro?.addEventListener('click', () => {
  const io = introOutroFor();
  const logoSvg = `<svg class="intro-logo-svg" viewBox="0 0 96 72" fill="none" aria-hidden="true"><rect class="logo-frame" x="5" y="5" width="86" height="62" rx="14"/><path class="logo-line logo-line-a" d="M24 30h34"/><path class="logo-line logo-line-b" d="M24 45h48"/><path class="logo-play" d="M66 24l14 8-14 8z"/></svg>`;
  // 全屏預覽掛到body，避免被預覽框或祖先transform困住；overlay不擋點擊，底下按鈕可先按，只有跳過鈕可點
  if (els.introOverlay.parentElement !== document.body) document.body.append(els.introOverlay);
  const clearTimers = () => { introPreviewTimers.forEach(clearTimeout); introPreviewTimers = []; };
  const finish = () => {
    clearTimers();
    els.introOverlay.hidden = true;
    els.introOverlay.classList.remove('playing');
    els.introStatus.textContent = '預覽好了，匯出影片會帶同一個片頭動畫';
  };
  const show = (title, sub, isOutro) => {
    const lines = wrapTitleLines(title);
    els.introOverlay.innerHTML = `<canvas class="intro-bg-canvas" width="1280" height="720" aria-hidden="true"></canvas>`
      + `<div class="intro-black-overlay" aria-hidden="true"></div>`
      + `<button type="button" class="intro-skip">跳過</button>`
      + `<div class="intro-content"><div class="intro-logo"></div><div class="intro-brand"></div><div class="intro-rule"></div><div class="intro-title"></div><div class="intro-sub"></div></div>`
      + `<div class="intro-timeline" aria-hidden="true"><span class="intro-track intro-track-video"></span><span class="intro-track intro-track-sub"></span><span class="intro-track intro-track-audio"></span><i class="intro-playhead"></i></div>`;
    els.introOverlay.dataset.effect = state.effectLevel;
    els.introOverlay.classList.remove('intro-fading');
    els.introOverlay.querySelector('.intro-logo').hidden = !state.introLayers.logo;
    els.introOverlay.querySelector('.intro-brand').hidden = !state.introLayers.logo;
    els.introOverlay.querySelector('.intro-rule').hidden = !state.introLayers.logo;
    els.introOverlay.querySelector('.intro-title').hidden = !state.introLayers.title;
    els.introOverlay.querySelector('.intro-sub').hidden = !state.introLayers.title;
    els.introOverlay.querySelector('.intro-timeline').hidden = !state.introLayers.timeline;
    els.introOverlay.querySelector('.intro-black-overlay').hidden = !state.introLayers.background;
    // 有AI生圖用生圖當全屏背景，沒有就用canvas生成的暗色剪輯室，背景圖層關閉只留純色
    if (!state.introLayers.background) {
      els.introOverlay.style.backgroundImage = '';
      els.introOverlay.querySelector('.intro-bg-canvas').hidden = true;
    } else if (state.introImage) {
      els.introOverlay.style.backgroundImage = `url(${state.introImage.src})`;
      els.introOverlay.querySelector('.intro-bg-canvas').hidden = true;
    } else {
      els.introOverlay.style.backgroundImage = '';
      const bg = els.introOverlay.querySelector('.intro-bg-canvas');
      drawEditingRoom(bg.getContext('2d'), bg.width, bg.height, brandKit().accent);
    }
    const logoBox = els.introOverlay.querySelector('.intro-logo');
    if (state.assets.image?.src) {
      const img = document.createElement('img');
      img.className = 'intro-logo-img'; img.alt = ''; img.src = state.assets.image.src;
      logoBox.append(img);
    } else logoBox.innerHTML = logoSvg;
    els.introOverlay.querySelector('.intro-brand').textContent = brandKit().name;
    const titleBox = els.introOverlay.querySelector('.intro-title');
    lines.forEach((line, i) => {
      const row = document.createElement('div');
      row.className = 'intro-line'; row.style.setProperty('--i', i);
      const span = document.createElement('span'); span.textContent = line;
      row.append(span); titleBox.append(row);
    });
    els.introOverlay.querySelector('.intro-sub').textContent = sub;
    els.introOverlay.querySelector('.intro-skip').addEventListener('click', () => {
      clearTimers();
      if (isOutro) finish();
      else { show(io.outro, '', true); introPreviewTimers.push(setTimeout(finish, 2500)); }
    });
    // 每次預覽都重播2.5秒動畫
    els.introOverlay.classList.remove('playing');
    els.introOverlay.hidden = false;
    void els.introOverlay.offsetWidth;
    els.introOverlay.classList.add('playing');
  };
  clearTimers();
  els.introStatus.textContent = '預覽播放中，可跳過，按鈕也可先按';
  show(io.title, io.subtitle, false);
  // 片頭結尾淡出留白，避免撞正片第一句
  introPreviewTimers.push(setTimeout(() => els.introOverlay.classList.add('intro-fading'), 2100));
  introPreviewTimers.push(setTimeout(() => show(io.outro, '', true), 2500));
  introPreviewTimers.push(setTimeout(() => els.introOverlay.classList.add('intro-fading'), 4600));
  introPreviewTimers.push(setTimeout(finish, 5000));
});

function renderAssets() {
  const rows = [];
  if (state.assets.imageName) rows.push(`圖片 ${state.assets.imageName}`);
  if (state.assets.musicFile) rows.push(`音樂 ${state.assets.musicFile.name}`);
  state.assets.clips.forEach((clip, i) => rows.push(`片段${i + 1} ${clip.name}`));
  els.assetList.innerHTML = rows.map((row) => `<div></div>`).join('');
  [...els.assetList.children].forEach((el, i) => { el.textContent = rows[i]; });
}
function applyAssetOverlay() {
  const pos = els.assetPosition.value;
  const img = els.assetOverlay;
  img.style.width = `${els.assetSize.value}%`;
  img.style.top = pos.startsWith('top') ? '4%' : '';
  img.style.bottom = pos.startsWith('bottom') ? '10%' : '';
  img.style.left = pos.endsWith('left') ? '4%' : '';
  img.style.right = pos.endsWith('right') ? '4%' : '';
}
els.assetImage?.addEventListener('change', () => {
  const file = els.assetImage.files[0]; if (!file) return;
  const img = new Image();
  img.onload = () => {
    state.assets.image = img; state.assets.imageName = file.name;
    els.assetOverlay.src = img.src; els.assetOverlay.hidden = false;
    applyAssetOverlay(); renderAssets();
  };
  img.src = URL.createObjectURL(file);
});
els.assetPosition?.addEventListener('change', applyAssetOverlay);
els.assetSize?.addEventListener('input', applyAssetOverlay);
els.assetMusic?.addEventListener('change', () => {
  const file = els.assetMusic.files[0]; if (!file) return;
  state.assets.musicFile = file;
  if (state.assets.musicUrl) URL.revokeObjectURL(state.assets.musicUrl);
  state.assets.musicUrl = URL.createObjectURL(file);
  renderAssets();
});
els.assetClip?.addEventListener('change', () => {
  state.assets.clips.push(...els.assetClip.files);
  renderAssets();
});

// ---------- 完成一部片：一鍵辨識、整理、AI剪片、燒字幕、驗收、下載 ----------
async function completeFilm() {
  if (state.completingFilm || state.autoRunning || state.exportingVideo) return;
  if (!state.currentFile) { setProgress('先選影片', null); return; }
  state.completingFilm = true;
  updateBusyButtons();
  try {
    if (!state.cues.length) {
      setProgress('1/5 辨識繁體字幕', 0.05);
      await runAuto(0);
    }
    if (!state.cues.length) { setProgress('辨識失敗，沒有字幕', null); return; }
    setProgress('2/5 自然斷句去贅詞', 0.4);
    const processed = autoProcessCues(state.cues, glossary(), userRules());
    state.cues = processed.cues; state.issues = processed.issues;
    renderAll(); autosave();
    setProgress('3/5 AI剪片', 0.55);
    const plan = renderAiPlan();
    const qa = verifyAiEdit(plan);
    setProgress(exportPlan().burnSubtitles ? '4/5 燒字幕匯出' : '4/5 乾淨影片+SRT匯出', 0.65);
    const ok = await exportAiEditAll();
    if (!ok) { setProgress('匯出未完成', null); return; }
    setProgress(qa.ok ? '5/5 完成，驗收通過' : `5/5 完成，驗收待確認${qa.warnings.length}項`, 1);
    openStep('step-export'); setCurrentStep(4);
  } finally {
    state.completingFilm = false;
    updateBusyButtons();
  }
}

// ---------- 波形時間軸：拖字幕塊改時間、防重疊 ----------
function timelineDuration() {
  const cueEnd = state.cues.length ? Math.max(...state.cues.map((c) => c.end)) : 0;
  return Math.max(state.duration || 0, els.video.duration || 0, cueEnd, 1);
}
function waveView() {
  const duration = timelineDuration();
  const wanted = Number(els.waveWindow?.value) || 60;
  const span = Math.min(duration, Math.max(5, wanted));
  if (!state.waveDrag) {
    const t = els.video.currentTime || 0;
    if (t < state.waveStart || t > state.waveStart + span * 0.92) {
      state.waveStart = Math.max(0, Math.min(duration - span, t - span * 0.25));
    }
  }
  state.waveStart = Math.max(0, Math.min(Math.max(0, duration - span), state.waveStart));
  return { start: state.waveStart, span, duration };
}
async function ensureWaveform(file) {
  if (!file || state.peaksFor === file) { drawWaveform(); return; }
  // 大檔選完就整支解碼會吃爆手機記憶體、預覽變黑或消失，波形先跳過，辨識時才解碼
  if (file.size > 50 * 1024 * 1024) { drawWaveform(); return; }
  if (state.wavePromise && state.peaksFor === file) return state.wavePromise;
  state.peaksFor = file;
  state.wavePromise = (async () => {
    try {
      const { data, duration } = await decodeAudio(file);
      if (state.currentFile !== file) return;
      state.audioData = data;
      state.duration = duration || state.duration;
      state.peaks = waveformPeaks(data, 4000);
      state.silences = silenceCandidatesFromSamples(data, 16000);
      if (!(state.nextBlock > 0 && state.parts.length)) updateParts(state.duration, state.silences);
      else renderParts();
    } catch { if (state.currentFile === file) state.peaks = null; }
    drawWaveform();
  })();
  return state.wavePromise;
}
function drawWaveform() {
  const canvas = els.waveform;
  if (!canvas) return;
  const width = canvas.clientWidth || 600;
  const height = Math.max(96, Math.round(canvas.clientHeight || 132));
  const rulerH = 18, trackH = height - rulerH, videoH = trackH * 0.26, subH = trackH * 0.32, audioH = trackH - videoH - subH;
  const videoY = rulerH, subY = rulerH + videoH, audioY = subY + subH;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) { canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr); }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const { start, span, duration } = waveView();
  const xOf = (t) => (t - start) / span * width;
  // 軌道底色：尺規18、影片30、字幕38、聲音46
  const emptyTimeline = !duration && !state.cues.length;
  ctx.fillStyle = '#15151a'; ctx.fillRect(0, 0, width, 18);
  ctx.fillStyle = '#1d1d24'; ctx.fillRect(0, videoY, width, videoH);
  ctx.fillStyle = '#1e1e26'; ctx.fillRect(0, subY, width, subH);
  ctx.fillStyle = '#191d24'; ctx.fillRect(0, audioY, width, audioH);
  ctx.strokeStyle = '#34343e';
  [videoY, subY, audioY].forEach((y) => { ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(width, y + 0.5); ctx.stroke(); });
  // 尺規
  ctx.fillStyle = '#9a9aa5'; ctx.strokeStyle = '#454552'; ctx.font = '11px sans-serif';
  const tick = span <= 30 ? 5 : span <= 90 ? 10 : span <= 240 ? 30 : 60;
  for (let t = Math.ceil(start / tick) * tick; t <= start + span; t += tick) {
    const x = xOf(t);
    ctx.beginPath(); ctx.moveTo(x, 7); ctx.lineTo(x, 18); ctx.stroke();
    ctx.fillText(formatClock(t), x + 3, 13);
  }
  // 影片軌：整支素材塊
  if (duration > 0) {
    const vx = Math.max(0, xOf(0));
    const vw = Math.min(width, xOf(duration)) - vx;
    if (vw > 2) {
      const videoGrad = ctx.createLinearGradient(vx, videoY, vx + vw, videoY);
      videoGrad.addColorStop(0, '#34343e'); videoGrad.addColorStop(1, '#17171d');
      ctx.fillStyle = videoGrad; ctx.fillRect(vx, videoY + 4, vw, Math.max(16, videoH - 8));
      ctx.strokeStyle = '#5a5a68'; ctx.strokeRect(vx + 0.5, videoY + 4.5, Math.max(2, vw - 1), Math.max(15, videoH - 9));
      ctx.fillStyle = '#fff'; ctx.font = '11px sans-serif';
      const name = state.currentFile ? state.currentFile.name : '影片';
      if (vw > 60) ctx.fillText(name.slice(0, Math.floor(vw / 8)), vx + 6, videoY + videoH / 2 + 4);
    }
  }
  // 字幕軌字幕塊，可拖曳改時間
  const active = displayCueAt(state.cues, els.video.currentTime || 0);
  state.cues.forEach((cue, i) => {
    if (cue.end < start || cue.start > start + span) return;
    const x = Math.max(0, xOf(cue.start));
    const w = Math.max(3, Math.min(width, xOf(cue.end)) - x);
    const isActive = active && cue.id === active.id;
    const bx = x + 1, bw = Math.max(2, w - 2);
    ctx.fillStyle = isActive ? '#ffd21f' : (i % 2 ? 'rgba(255,210,31,.30)' : 'rgba(255,210,31,.18)');
    ctx.strokeStyle = isActive ? '#fff3b0' : 'rgba(255,210,31,.75)';
    ctx.fillRect(bx, subY + 5, bw, Math.max(18, subH - 10)); ctx.strokeRect(bx + 0.5, subY + 5.5, Math.max(2, bw - 1), Math.max(17, subH - 11));
    if (w > 26) {
      ctx.fillStyle = isActive ? '#191919' : '#fff3b0'; ctx.font = '11px sans-serif';
      const label = `${i + 1} ${cue.text || ''}`;
      ctx.fillText(label.slice(0, Math.max(2, Math.floor((w - 8) / 11))), bx + 4, subY + subH / 2 + 4);
    }
  });
  // 聲音軌波形，無音訊時只剩中線
  if (state.peaks && state.peaks.length) {
    ctx.strokeStyle = '#8fc7e8'; ctx.beginPath();
    for (let x = 0; x < width; x++) {
      const t = start + x / width * span;
      const idx = Math.min(state.peaks.length - 1, Math.max(0, Math.floor(t / duration * state.peaks.length)));
      const amp = Math.max(0.02, state.peaks[idx]) * Math.max(8, audioH / 2 - 3);
      ctx.moveTo(x + 0.5, audioY + audioH / 2 - amp); ctx.lineTo(x + 0.5, audioY + audioH / 2 + amp);
    }
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#3d4b5c'; ctx.beginPath(); ctx.moveTo(0, audioY + audioH / 2); ctx.lineTo(width, audioY + audioH / 2); ctx.stroke();
  }
  if (emptyTimeline) {
    ctx.save();
    ctx.setLineDash([6, 5]); ctx.strokeStyle = 'rgba(255,210,31,.42)'; ctx.fillStyle = 'rgba(255,255,255,.34)';
    ctx.font = '12px sans-serif';
    [[videoY, videoH, '影片軌'], [subY, subH, '字幕軌'], [audioY, audioH, '聲音軌']].forEach(([y, h, label]) => {
      ctx.strokeRect(14.5, y + 5.5, Math.max(80, width * 0.42), Math.max(14, h - 11));
      ctx.fillText(label, 24, y + h / 2 + 4);
    });
    ctx.setLineDash([]); ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.fillText('匯入影片後，素材會出現在這裡', Math.min(width - 190, width * 0.52), subY + subH / 2 + 4);
    ctx.restore();
  }
  // 自然切段線
  currentParts().slice(1).forEach((part) => {
    const x = xOf(part.start);
    if (x < 0 || x > width) return;
    ctx.strokeStyle = '#f5c542'; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#f5c542'; ctx.font = '11px sans-serif';
    ctx.fillText(`第${part.index}段`, x + 4, 32);
  });
  // AI推薦切點，中英泰照同一個切點
  const rec = state.cues.length ? currentRecommendation() : null;
  if (rec) {
    const rx = xOf(rec.cut);
    if (rx >= 0 && rx <= width) {
      ctx.strokeStyle = '#111'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(rx, 18); ctx.lineTo(rx, height); ctx.stroke();
      ctx.setLineDash([]); ctx.lineWidth = 1;
      ctx.fillStyle = '#111'; ctx.font = 'bold 11px sans-serif';
      ctx.fillText(`推薦切點 ${formatClock(rec.cut)}`, Math.min(width - 92, rx + 5), 32);
    }
  }
  // 時間註記Tacks：尺規下小釘，點清單跳播，拖字幕塊不受影響
  for (const tack of state.tacks || []) {
    const tx = xOf(tack.time);
    if (tx < 0 || tx > width) continue;
    ctx.strokeStyle = '#ffd21f'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(tx, 18); ctx.lineTo(tx, 30); ctx.stroke();
    ctx.fillStyle = '#ffd21f';
    ctx.beginPath(); ctx.arc(tx, 15, 3.5, 0, Math.PI * 2); ctx.fill();
  }
  // 播放頭
  const px = emptyTimeline && !matchMedia('(prefers-reduced-motion: reduce)').matches
    ? (performance.now() / 4200 % 1) * width : xOf(els.video.currentTime || 0);
  if (px >= 0 && px <= width) {
    ctx.save(); ctx.shadowColor = '#ffd21f'; ctx.shadowBlur = 12;
    ctx.strokeStyle = '#ffd21f'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, height); ctx.stroke();
    ctx.lineWidth = 1;
    ctx.fillStyle = '#ffd21f';
    ctx.beginPath(); ctx.moveTo(px - 6, 0); ctx.lineTo(px + 6, 0); ctx.lineTo(px, 9); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  els.waveTime.textContent = `${formatClock(els.video.currentTime || 0)} / ${formatClock(duration)}`;
}
function waveTimeAt(event) {
  const rect = els.waveform.getBoundingClientRect();
  const { start, span } = waveView();
  const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
  return { time: start + ratio * span, x: event.clientX - rect.left, y: event.clientY - rect.top, width: rect.width };
}
els.waveWindow.addEventListener('input', drawWaveform);
els.waveform.addEventListener('pointerdown', (event) => {
  const { time, x, y, width } = waveTimeAt(event);
  const { start, span } = waveView();
  let hit = null;
  if (y >= 48 && y < 86) {
    state.cues.forEach((cue, i) => {
      const x1 = (cue.start - start) / span * width;
      const x2 = (cue.end - start) / span * width;
      if (x >= x1 - 4 && x <= x2 + 4) {
        hit = { index: i, mode: Math.abs(x - x1) <= 8 ? 'start' : Math.abs(x - x2) <= 8 ? 'end' : 'move' };
      }
    });
  }
  els.waveform.setPointerCapture(event.pointerId);
  if (hit) {
    const cue = state.cues[hit.index];
    state.waveDrag = { ...hit, startTime: time, origStart: cue.start, origEnd: cue.end, moved: false, undoPushed: false };
  } else {
    state.waveDrag = { seek: true };
    if (els.video.src) els.video.currentTime = time;
    drawWaveform();
  }
});
els.waveform.addEventListener('pointermove', (event) => {
  const drag = state.waveDrag;
  if (!drag) return;
  const { time } = waveTimeAt(event);
  if (drag.seek) { if (els.video.src) els.video.currentTime = time; drawWaveform(); return; }
  const cue = state.cues[drag.index];
  if (!cue) return;
  const delta = time - drag.startTime;
  if (Math.abs(delta) > 0.02 && !drag.undoPushed) { pushUndo('拖時間'); drag.undoPushed = true; }
  if (Math.abs(delta) > 0.02) drag.moved = true;
  const draft = drag.mode === 'move'
    ? { start: drag.origStart + delta, end: drag.origEnd + delta }
    : drag.mode === 'start' ? { start: drag.origStart + delta, end: drag.origEnd }
    : { start: drag.origStart, end: drag.origEnd + delta };
  const clamped = clampCueDrag(state.cues, drag.index, drag.mode, draft, timelineDuration());
  if (clamped) { cue.start = clamped.start; cue.end = clamped.end; }
  els.currentLabel.textContent = `${drag.index + 1}，${formatClock(cue.start, true)}-${formatClock(cue.end, true)}`;
  drawWaveform();
});
function endWaveDrag() {
  const drag = state.waveDrag;
  state.waveDrag = null;
  if (!drag || drag.seek) return;
  const cue = state.cues[drag.index];
  if (!drag.moved && cue && els.video.src) { els.video.currentTime = cue.start; }
  if (drag.moved) { renderCues(); autosave(); }
  drawWaveform();
}
els.waveform.addEventListener('pointerup', endWaveDrag);
els.waveform.addEventListener('pointercancel', endWaveDrag);
window.addEventListener('resize', drawWaveform);

// ---------- 辨識與自動完成 ----------
function setProgress(text, ratio) {
  els.progressText.textContent = text;
  if (ratio != null) els.progressBar.style.width = `${Math.min(100, Math.max(0, ratio * 100))}%`;
  // 處理完成輕量回饋，只在真的完成時跳一次
  if (ratio >= 1 && /完成/.test(text) && setProgress.lastDone !== text) {
    setProgress.lastDone = text;
    showMicroToast(text);
    document.body.classList.add('just-finished');
    setTimeout(() => document.body.classList.remove('just-finished'), 1200);
  }
  if (ratio != null && ratio < 1) setProgress.lastDone = '';
}
function progressPhase(phase, ratio = null, block = null, totalBlocks = null) {
  const key = `${state.currentIndex}|${phase}`;
  if (key !== state.progressKey || (ratio != null && ratio <= 0.02)) {
    state.progressKey = key;
    state.progressStartedAt = Date.now();
  }
  const working = /中$/.test(phase) && ratio != null && ratio < 1;
  const etaSeconds = working
    ? estimateEtaSeconds({ done: ratio * 100, total: 100, elapsedMs: Date.now() - state.progressStartedAt })
    : undefined;
  const unit = phase.includes('翻譯') ? '句' : '段';
  const text = state.autoRunning
    ? formatAutoProgress({
      index: Math.max(0, state.currentIndex), total: state.files.length || 1,
      phase, percent: ratio == null ? null : ratio * 100, block, totalBlocks, etaSeconds, unit,
    })
    : formatAutoProgress({
      index: 0, total: 1, phase,
      percent: ratio == null ? null : ratio * 100, block, totalBlocks, etaSeconds, unit,
    });
  setProgress(text, ratio);
}
function updateBusyButtons() {
  const busy = state.autoRunning || state.transcribing || state.translating;
  els.btnAuto.disabled = busy || state.completingFilm || !(state.files.length || state.cues.length);
  if (els.btnAiEdit) els.btnAiEdit.disabled = busy || state.completingFilm || !state.cues.length;
  els.btnTranslate.disabled = busy || !state.cues.length || !translationTargets().length;
  $('btn-retranslate-all').disabled = busy || !state.cues.length || !translationTargets().length;
  $('btn-natural').disabled = busy || !state.cues.length;
  if (els.btnApplyStyle) els.btnApplyStyle.disabled = busy || !state.cues.length;
  els.btnTranscribe.disabled = busy || !state.currentFile;
  els.btnCancel.disabled = !busy;
  els.btnContinue.disabled = busy || !(state.autoPaused || state.translationPaused || (state.nextBlock > 0 && state.nextBlock < state.totalBlocks));
  els.fileInput.disabled = busy;
  els.importInput.disabled = busy;
  els.model.disabled = busy;
  els.langEn.disabled = busy;
  els.langTh.disabled = busy;
}
function resolveJob(outcome) {
  const resolve = state.jobResolve;
  state.jobResolve = null;
  state.transcribing = false;
  updateBusyButtons();
  if (resolve) resolve(outcome);
}
function partPhase(phase, blockIndex) {
  const block = state.blocks[blockIndex];
  return block && block.partCount > 1 ? `第${block.partIndex}段${phase}` : phase;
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
    if (!state.audioData && state.wavePromise) {
      progressPhase('讀取中', 0.02);
      await state.wavePromise.catch(() => {});
    }
    if (!state.audioData) {
      progressPhase('讀取中', 0.02);
      state.decoding = true;
      try {
        const { data, duration } = await decodeAudio(state.currentFile);
        state.audioData = data;
        state.duration = duration;
        state.peaks = waveformPeaks(data, 4000); state.peaksFor = state.currentFile;
        state.silences = silenceCandidatesFromSamples(data, 16000);
        drawWaveform();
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
  if (fromBlock > 0 && state.parts.length) state.blocks = transcriptionBlocks(state.parts, 120);
  else updateParts(state.duration || state.audioData.length / 16000, state.silences);
  state.totalBlocks = state.blocks.length;
  if (fromBlock > state.totalBlocks) fromBlock = state.totalBlocks;
  state.nextBlock = fromBlock;
  if (cloudBase()) {
    renderProcessingLocation('cloud');
    const cloud = await cloudTranscribe(fromBlock);
    if (cloud.ok) {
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
      return outcomePromise;
    }
    if (cloud.paused || state.cancelRequested) {
      progressPhase('已中斷', null);
      finishCues(false, '已中斷');
      resolveJob({ status: 'paused' });
      return outcomePromise;
    }
    fromBlock = cloud.nextBlock;
    state.nextBlock = fromBlock;
  }
  renderProcessingLocation(cloudBase() ? 'fallback-local' : 'local');
  const worker = startWorker();
  const audioCopy = state.audioData.slice();
  const [modelId, mode] = els.model.value.split('|');
  worker.postMessage({
    type: 'transcribe', model: modelId, wordTimestamps: mode === 'word',
    audio: audioCopy, blockSeconds: 120, startBlock: fromBlock, blocks: state.blocks,
  }, [audioCopy.buffer]);
  return outcomePromise;
}
els.btnTranscribe.addEventListener('click', () => { startTranscription(0); });
els.btnContinue.addEventListener('click', () => {
  if (state.autoPaused) runAuto(state.autoNextIndex);
  else if (state.translationPaused) translateCurrent();
  else startTranscription(state.nextBlock);
});
els.btnCancel.addEventListener('click', () => {
  state.cancelRequested = true;
  if (state.autoRunning) state.autoPauseRequested = true;
  if (state.decoding) {
    progressPhase('已中斷', null);
    return;
  }
  if (state.translating && state.translationWorker) {
    state.translationWorker.terminate();
    state.translationWorker = null;
    for (const pending of state.translationPending.values()) pending.reject(new Error('已中斷'));
    state.translationPending.clear();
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
    progressPhase(partPhase('辨識中', msg.block), msg.block / msg.totalBlocks, msg.block + 1, msg.totalBlocks);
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
    progressPhase(partPhase('辨識中', msg.block), (msg.block + 1) / msg.totalBlocks, msg.block + 1, msg.totalBlocks);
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
  const normalized = normalizeCues(state.cues);
  state.cues = naturalSegmentCues(normalized, glossary());
  state.issues = [
    ...detectIssues(state.cues, glossary()),
    ...translationCheckIssues(state.cues, translationTargets(), glossaryEntries()),
  ];
  if (complete || state.cues.length) {
    if (!state.originalCues.length || complete) {
      state.originalCues = JSON.parse(JSON.stringify(normalized));
    }
    els.btnRestore.disabled = false;
  }
  syncCurrentResult(status);
  renderAll();
  renderFileQueue();
  autosave();
  if (state.cues.length && !state.autoRunning) openWorkSteps();
}


// ---------- 免費雲端加速（Cloudflare Workers AI，失敗自動退回本機） ----------
function cloudBase() {
  return String(state.cloudUrl || '').trim().replace(/\/+$/, '');
}
async function cloudFetch(path, body) {
  const res = await fetch(`${cloudBase()}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `雲端${res.status}`);
    err.code = data.code || (res.status === 429 ? 'quota' : 'cloud');
    throw err;
  }
  return data;
}
function cloudFallbackNote(err) {
  renderProcessingLocation('fallback-local');
  setProgress(err?.code === 'quota' ? '雲端額度用完，改本機' : '雲端失敗，改本機', null);
}
els.cloudUrl.value = state.cloudUrl;
renderProcessingLocation();
els.btnSaveCloud.addEventListener('click', async () => {
  state.cloudUrl = els.cloudUrl.value.trim().replace(/\/+$/, '');
  try { localStorage.setItem('ai-subtitle:cloud-url', state.cloudUrl); } catch {}
  if (!state.cloudUrl) { els.cloudStatus.textContent = '已清空，用本機'; renderProcessingLocation('local'); return; }
  els.cloudStatus.textContent = '檢查中';
  try {
    const res = await fetch(`${cloudBase()}/health`);
    const data = await res.json().catch(() => ({}));
    els.cloudStatus.textContent = res.ok && data.ok ? '雲端可用' : '雲端無回應';
    renderProcessingLocation(res.ok && data.ok ? 'cloud' : 'fallback-local');
  } catch {
    els.cloudStatus.textContent = '雲端無回應';
    renderProcessingLocation('fallback-local');
  }
});

function encodeWavBase64(samples, rate = 16000) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeStr = (off, str) => { for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i)); };
  writeStr(0, 'RIFF'); view.setUint32(4, 36 + samples.length * 2, true); writeStr(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  writeStr(36, 'data'); view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

// 雲端逐段辨識，成功回true；失敗回false並保留已完成段落給本機接續
async function cloudTranscribe(fromBlock = 0) {
  const rate = 16000;
  if (!state.blocks.length) updateParts(state.duration || state.audioData.length / rate, state.silences);
  const blocks = state.blocks;
  const totalBlocks = blocks.length;
  state.totalBlocks = totalBlocks;
  for (let block = fromBlock; block < totalBlocks; block++) {
    if (state.cancelRequested) return { ok: false, paused: true, nextBlock: block };
    const seg = blocks[block];
    progressPhase(partPhase('雲端辨識中', block), block / totalBlocks, block + 1, totalBlocks);
    const from = Math.floor(seg.start * rate);
    const to = Math.min(state.audioData.length, Math.ceil(seg.end * rate));
    const slice = state.audioData.subarray(from, to);
    try {
      const data = await cloudFetch('/transcribe', { audio: encodeWavBase64(slice, rate) });
      const chunks = (data.segments || []).map((item) => ({
        start: Math.min(seg.end, seg.start + Math.max(0, item.start || 0)),
        end: Math.min(seg.end, seg.start + Math.max(item.end || 0, (item.start || 0) + 0.1)),
        text: toTraditional(item.text || ''),
      })).filter((c) => c.text && c.end > c.start);
      state.cues = normalizeCues([...state.cues, ...chunks]);
      state.completedBlocks = block + 1;
      state.nextBlock = block + 1;
      syncCurrentResult();
      renderCues();
      autosave();
      progressPhase(partPhase('雲端辨識中', block), (block + 1) / totalBlocks, block + 1, totalBlocks);
    } catch (err) {
      cloudFallbackNote(err);
      return { ok: false, nextBlock: block };
    }
  }
  return { ok: true, nextBlock: totalBlocks };
}

// ---------- 免費翻譯：雲端優先，Chrome內建次之，否則瀏覽器端模型 ----------
async function chromeTranslate(text, source, target) {
  if (!('Translator' in self) || !self.Translator?.availability || !self.Translator?.create) {
    throw new Error('Chrome Translator不可用');
  }
  const options = {
    sourceLanguage: source === 'zh' ? 'zh-Hant' : source,
    targetLanguage: target === 'zh' ? 'zh-Hant' : target,
  };
  const availability = await self.Translator.availability(options);
  if (availability === 'unavailable') throw new Error('Chrome不支援此語言');
  const key = `${options.sourceLanguage}>${options.targetLanguage}`;
  if (!state.chromeTranslators.has(key)) {
    const creating = self.Translator.create({
      ...options,
      monitor(monitor) {
        monitor.addEventListener('downloadprogress', (event) => {
          progressPhase('下載翻譯', Math.min(1, Math.max(0, event.loaded || 0)));
        });
      },
    });
    state.chromeTranslators.set(key, creating);
    creating.catch(() => state.chromeTranslators.delete(key));
  }
  const translator = await state.chromeTranslators.get(key);
  const translated = await translator.translate(text);
  if (!String(translated || '').trim()) throw new Error('譯文空白');
  return translated;
}

function ensureTranslationWorker() {
  if (state.translationWorker) return state.translationWorker;
  const worker = new Worker('translation-worker.js', { type: 'module' });
  worker.onmessage = (event) => {
    const msg = event.data;
    if (msg.type === 'model-progress') {
      progressPhase('下載翻譯', Math.min(1, Math.max(0, (msg.progress || 0) / 100)));
      return;
    }
    if (msg.type === 'model-ready') {
      progressPhase('翻譯中', null);
      return;
    }
    const pending = state.translationPending.get(msg.id);
    if (!pending) return;
    state.translationPending.delete(msg.id);
    if (msg.type === 'translated') pending.resolve(msg.text);
    else pending.reject(new Error(msg.message || '翻譯失敗'));
  };
  worker.onerror = (event) => {
    const error = new Error(event.message || '翻譯模型載入失敗');
    for (const pending of state.translationPending.values()) pending.reject(error);
    state.translationPending.clear();
    if (state.translationWorker) state.translationWorker.terminate();
    state.translationWorker = null;
  };
  state.translationWorker = worker;
  return worker;
}

function workerTranslate(text, source, target) {
  const worker = ensureTranslationWorker();
  const id = ++state.translationSeq;
  return new Promise((resolve, reject) => {
    state.translationPending.set(id, { resolve, reject });
    worker.postMessage({ type: 'translate', id, text, source, target });
  });
}

async function translateDirection(text, source, target) {
  if (cloudBase()) {
    try {
      const data = await cloudFetch('/translate', { texts: [text], source, target });
      if (data.texts?.[0]) return data.texts[0];
      throw new Error('雲端翻譯失敗');
    } catch (err) {
      cloudFallbackNote(err);
    }
  }
  try {
    return await chromeTranslate(text, source, target);
  } catch (chromeError) {
    if (state.cancelRequested) throw chromeError;
    return workerTranslate(text, source, target);
  }
}


function workerTranslateBatch(texts, source, target) {
  const worker = ensureTranslationWorker();
  const id = ++state.translationSeq;
  return new Promise((resolve, reject) => {
    state.translationPending.set(id, { resolve, reject });
    worker.postMessage({ type: 'translate-batch', id, texts, source, target });
  });
}
async function batchTranslateDirection(texts, source, target) {
  if (cloudBase()) {
    try {
      const data = await cloudFetch('/translate', { texts, source, target });
      if (Array.isArray(data.texts) && data.texts.length === texts.length) return data.texts;
      throw new Error('雲端翻譯失敗');
    } catch (err) {
      cloudFallbackNote(err);
    }
  }
  try {
    return await Promise.all(texts.map((text) => chromeTranslate(text, source, target)));
  } catch {
    return workerTranslateBatch(texts, source, target);
  }
}

async function translateCurrent(options = {}) {
  const targets = translationTargets();
  if (!targets.length || !state.cues.length) return { total: 0, translated: 0, failed: 0, checkCount: 0, paused: false };
  const wasTranslating = state.translating;
  state.translating = true;
  state.translationPaused = false;
  if (!options.inAuto) state.cancelRequested = false;
  if (!options.onlyCueId) {
    state.cues = naturalSegmentCues(state.cues, glossary());
    syncCurrentResult();
    renderCues();
  }
  updateBusyButtons();
  try {
    const result = await translateCues(
      state.cues,
      targets,
      (text, lang) => translateDirection(text, 'zh', lang),
      {
        glossary: glossaryEntries(),
        batchTranslator: (texts, lang) => batchTranslateDirection(texts, 'zh', lang),
        force: Boolean(options.force),
        onlyCueId: options.onlyCueId || null,
        backTranslator: (text, lang) => translateDirection(text, lang, 'zh'),
        shouldPause: () => state.cancelRequested,
        onProgress: ({ done, total, percent }) => {
          if (total) progressPhase('翻譯中', percent / 100, done, total);
        },
        onCue: () => { syncCurrentResult(); renderCues(); },
      },
    );
    state.cues = result.cues;
    state.translationPaused = result.paused;
    refreshTranslationIssues();
    syncCurrentResult();
    renderAll();
    renderFileQueue();
    autosave();
    if (result.paused) progressPhase('已中斷', null);
    else if (!options.inAuto) {
      const pending = state.issues.filter((i) => i.category === 'translation' && i.status === 'pending').length;
      setProgress(`翻譯完成，失敗${result.failed}，待確認${pending}`, 1);
      openStep('step-review');
      openStep('step-export');
    }
    return result;
  } finally {
    state.translating = wasTranslating && options.inAuto ? true : false;
    if (!options.inAuto) state.translating = false;
    updateBusyButtons();
  }
}

els.btnTranslate.addEventListener('click', () => translateCurrent());
$('btn-retranslate-all').addEventListener('click', () => translateCurrent({ force: true }));
$('btn-natural').addEventListener('click', () => {
  if (!state.cues.length) return;
  const beforeCount = state.cues.length;
  pushUndo('自然斷句');
  state.cues = naturalSegmentCues(state.cues, glossary(), { force: true });
  setCueStatus(batchChangeSummary({ label: '自然斷句完成，約10字一句、最多15字', beforeCount, afterCount: state.cues.length }));
  state.issues = [
    ...detectIssues(state.cues, glossary()),
    ...translationCheckIssues(state.cues, translationTargets(), glossaryEntries()),
  ];
  setProgress(`自然斷句${state.cues.length}句`, 1);
  syncCurrentResult();
  renderAll();
  autosave();
});


function resultNeedsTranslation(result) {
  const targets = translationTargets();
  if (!targets.length || !result?.cues?.length) return false;
  return result.cues.some((cue) => targets.some((lang) => {
    const status = cue.translationStatus?.[lang];
    return !cue.translations?.[lang] || status === 'failed' || status === 'stale';
  }));
}

async function runAuto(startIndex = 0) {
  if (state.autoRunning || state.transcribing || state.translating) return;
  // 匯入中文字幕：不用影片，套規則後直接翻譯
  if (!state.files.length) {
    if (!state.cues.length) return;
    state.autoRunning = true;
    state.autoPaused = false;
    state.autoPauseRequested = false;
    state.cancelRequested = false;
    updateBusyButtons();
    try {
      progressPhase('整理中', 0.05);
      const processed = autoProcessCues(state.cues, glossary(), userRules());
      // 保留已匯入或已完成的譯文，中文沒變的句子不重翻
      const oldByText = new Map(state.cues.map((cue) => [cue.text, cue]));
      state.cues = processed.cues.map((cue) => {
        const old = oldByText.get(cue.text);
        return old ? {
          ...cue,
          translations: { ...(old.translations || {}) },
          translationStatus: { ...(old.translationStatus || {}) },
          translationChecks: { ...(old.translationChecks || {}) },
          backTranslations: { ...(old.backTranslations || {}) },
        } : cue;
      });
      state.originalCues = processed.originalCues;
      state.preTrimCues = processed.preTrimCues;
      state.issues = processed.issues;
      els.btnRestore.disabled = false;
      renderAll();
      autosave();
      let translation = { failed: 0, checkCount: 0, paused: false };
      if (translationTargets().length) translation = await translateCurrent({ inAuto: true });
      if (translation.paused || state.autoPauseRequested) {
        state.autoPaused = true;
        progressPhase('已中斷', null);
        return;
      }
      const pending = state.issues.filter((i) => i.category === 'translation' && i.status === 'pending').length;
      setProgress(`完成，刪${processed.deletedCount}，替換${processed.replacedCount}，翻譯失敗${translation.failed}，待確認${pending}`, 1);
      openStep('step-review');
      openStep('step-export');
      setCurrentStep(4);
    } finally {
      state.autoRunning = false;
      state.autoPauseRequested = false;
      updateBusyButtons();
      renderExportList();
    }
    return;
  }
  if (startIndex === 0 && state.results.length
      && state.results.every((r) => r.status === '完成' && !resultNeedsTranslation(r))) {
    setProgress(`完成${state.files.length}/${state.files.length}支`, 1);
    openStep('step-review');
    openStep('step-export');
    setCurrentStep(4);
    return;
  }
  state.autoRunning = true;
  state.autoPaused = false;
  state.autoPauseRequested = false;
  state.cancelRequested = false;
  updateBusyButtons();
  renderFileQueue();

  const queue = await runAutoQueue(state.files, async (file, index) => {
    const result = state.results[index];
    if (result.status === '完成' && result.cues.length && !resultNeedsTranslation(result)) {
      return { status: 'complete', skipped: true };
    }
    selectFile(file, index);
    result.error = '';
    let processed = null;
    if (!(result.status === '完成' && result.cues.length)) {
      result.status = '辨識中';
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
      progressPhase('整理中', 0.95);
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (state.autoPauseRequested) {
        syncCurrentResult('已中斷');
        renderFileQueue();
        return { status: 'paused' };
      }
      processed = autoProcessCues(state.cues, glossary(), userRules());
      state.cues = processed.cues;
      state.originalCues = processed.originalCues;
      state.preTrimCues = processed.preTrimCues;
      state.issues = processed.issues;
      state.chapters = [];
      result.deletedCount = processed.deletedCount;
      result.replacedCount = processed.replacedCount;
      els.btnRestore.disabled = false;
      syncCurrentResult('整理中');
      renderAll();
      autosave();
    }
    let translation = { failed: 0, checkCount: 0, paused: false };
    if (translationTargets().length) {
      result.status = '翻譯中';
      renderFileQueue();
      translation = await translateCurrent({ inAuto: true });
      if (translation.paused || state.autoPauseRequested) {
        syncCurrentResult('已中斷');
        renderFileQueue();
        return { status: 'paused' };
      }
    }
    result.translationFailed = translation.failed;
    result.translationCheck = state.issues.filter((i) => i.category === 'translation' && i.status === 'pending').length;
    syncCurrentResult('完成');
    renderAll();
    renderFileQueue();
    autosave();
    progressPhase(`完成，刪${result.deletedCount || 0}，替換${result.replacedCount || 0}，翻譯失敗${translation.failed}，待確認${result.translationCheck}`, 1);
    return {
      status: 'complete', cueCount: state.cues.length, issueCount: state.issues.length,
      deletedCount: result.deletedCount || 0, replacedCount: result.replacedCount || 0,
      translationFailed: translation.failed, translationCheck: result.translationCheck,
    };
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
  const translationFailed = state.results.reduce((sum, r) => sum + (r.translationFailed || 0), 0);
  const translationCheck = state.results.reduce((sum, r) => sum + (r.translationCheck || 0), 0);
  setProgress(`完成${doneCount}/${state.files.length}支，刪${deletedCount}，替換${replacedCount}，翻譯失敗${translationFailed}，待確認${translationCheck}${failedCount ? `，失敗${failedCount}` : ''}`, 1);
  const current = currentResult();
  if ((!current || current.status !== '完成') && doneCount) {
    const firstDone = state.results.findIndex((r) => r.status === '完成');
    selectFile(state.files[firstDone], firstDone);
  }
  openStep('step-review');
  openStep('step-export');
  setCurrentStep(4);
}
els.btnAuto.addEventListener('click', () => completeFilm());

// ---------- 匯入字幕 ----------
els.importInput.addEventListener('change', async () => {
  const file = els.importInput.files[0];
  if (!file) return;
  const text = await file.text();
  pushUndo('匯入');
  const parsed = parseSubtitleFile(text, file.name);
  state.originalCues = JSON.parse(JSON.stringify(parsed));
  state.cues = naturalSegmentCues(parsed, glossary());
  state.preTrimCues = [];
  state.issues = detectIssues(state.cues, glossary());
  state.chapters = [];
  if (!state.currentFile) state.importedName = file.name;
  for (const cue of state.cues) {
    for (const lang of Object.keys(cue.translations || {})) {
      if (lang === 'en') els.langEn.checked = true;
      if (lang === 'th') els.langTh.checked = true;
    }
  }
  try { localStorage.setItem('ai-subtitle:translation-targets', JSON.stringify(translationTargets())); } catch {}
  refreshTranslationIssues();
  els.btnRestore.disabled = false;
  setProgress(`已匯入${state.cues.length}句`, 1);
  els.fileInfo.textContent = `${file.name}，${state.cues.length}句`;
  syncCurrentResult(state.cues.length ? '完成' : undefined);
  // 匯入字幕只更新字幕與分段，不動影片預覽
  if (!state.transcribing) updateParts(Math.max(state.duration || 0, cueEndSeconds()), state.silences);
  renderAll(); renderFileQueue(); updateBusyButtons(); autosave();
  if (state.cues.length) openWorkSteps();
});

// ---------- 字幕列表渲染 ----------
function highlightHtml(text) {
  // 只列標示重點，不把整句再抄一遍，列才不會又長又重複
  const seen = new Set();
  const chips = [];
  for (const seg of highlightSegments(text, glossary())) {
    if (!seg.mark) continue;
    const key = `${seg.mark}|${seg.text}|${seg.label}`;
    if (seen.has(key)) continue;
    seen.add(key);
    chips.push(`<mark class="${seg.mark}" title="${escapeHtml(seg.label)}">${escapeHtml(seg.label)} ${escapeHtml(seg.text)}</mark>`);
  }
  return chips.join(' ');
}
function setCueStatus(text) { if (els.cueStatus) els.cueStatus.textContent = text; }
function focusCueTextarea(index, cursor = null, play = false) {
  requestAnimationFrame(() => {
    const row = document.querySelectorAll('.cue-row')[index];
    const input = row?.querySelector('textarea[data-lang="zh"]');
    if (!input) return;
    input.focus({ preventScroll: true });
    const pos = cursor == null ? input.value.length : Math.max(0, Math.min(input.value.length, cursor));
    input.setSelectionRange(pos, pos);
    row.scrollIntoView({ block: 'nearest' });
    const cue = state.cues[index];
    if (play && cue && els.video.src) { els.video.currentTime = cue.start; els.video.play().catch(() => {}); }
  });
}
function commitZhAfterSkip(textarea, cue) {
  const nextText = cleanCueText(textarea.value);
  if (nextText !== cue.text) {
    pushUndo('改字');
    cue.text = nextText;
    markTranslationsStale([cue]);
    refreshTranslationIssues();
  }
}
function refreshFillerOneClick() {
  if (!els.btnFillerOneClick) return;
  const plan = state.cues.length ? userRulesPreview(state.cues, userRules(), glossary()) : null;
  const count = plan ? plan.deletedCount + plan.replacedCount : 0;
  els.btnFillerOneClick.disabled = !count;
  els.btnFillerOneClick.textContent = count ? `一鍵去贅詞（${count}）` : '一鍵去贅詞';
  els.btnFillerOneClick.title = count
    ? `刪${plan.deletedCount}個贅詞、替換${plan.replacedCount}處，改${plan.sentenceCount}句，好多好像這類詞組不刪，按了可復原`
    : '目前沒有可刪的贅詞，好多好像這類詞組本來就不刪';
}
function alignedCueFor(lang, cue, index) {
  const track = state.alignedTracks[lang]?.cues;
  if (!track?.length) return null;
  if (track.length === state.cues.length && track[index]) return { cue: track[index], index };
  let best = null;
  track.forEach((c, idx) => {
    const d = Math.abs(c.start - cue.start);
    if (d <= 1 && (!best || d < best.d)) best = { cue: c, index: idx, d };
  });
  return best;
}
els.btnTranscriptView?.addEventListener('click', () => {
  state.transcriptView = !state.transcriptView;
  els.btnTranscriptView.setAttribute('aria-pressed', String(state.transcriptView));
  els.btnTranscriptView.textContent = state.transcriptView ? '字幕視圖' : '逐字稿視圖';
  renderCues();
});
function renderCues() {
  convertAllTraditional();
  if (state.cues.some((cue) => [...String(cue.text || '')].length > 15)) {
    state.cues = segmentLongCues(state.cues, glossary(), { preserveAligned: ['en', 'th'].some((l) => state.alignedTracks[l]?.cues?.length) });
    autosave();
  }
  const has = state.cues.length > 0;
  refreshFillerOneClick();
  $('btn-export-srt').disabled = !has;
  for (const lang of ['en', 'th']) {
    $(`btn-export-${lang}-srt`).disabled = !has
      || !(translationTargets().includes(lang) || state.cues.some((cue) => cue.translations?.[lang]));
  }
  $('btn-export-original-srt').disabled = !(has || state.preTrimCues.length || state.originalCues.length);
  $('btn-export-vtt').disabled = !has;
  const assBtn = $('btn-export-ass'); if (assBtn) assBtn.disabled = !has;
  if (els.btnSyncShift) els.btnSyncShift.disabled = !has;
  if (els.btnSyncAuto) els.btnSyncAuto.disabled = !has;
  $('btn-export-txt').disabled = !has;
  els.btnExportVideo.disabled = !state.currentFile || state.exportingVideo || (exportPlan().burnSubtitles && !has);
  if (!has) {
    els.cueList.innerHTML = '<p class="empty">無字幕</p>';
    updateBusyButtons();
    drawWaveform();
    return;
  }
  els.cueList.innerHTML = '';
  if (state.transcriptView) {
    for (const para of transcriptParagraphs(state.cues)) {
      const row = document.createElement('div'); row.className = 'transcript-para';
      const btn = document.createElement('button'); btn.className = 'small'; btn.textContent = formatClock(para.start);
      btn.addEventListener('click', () => { els.video.currentTime = para.start; els.video.play(); });
      const span = document.createElement('span'); span.className = 'transcript-lines';
      for (const line of para.lines || [para.text]) {
        const lineEl = document.createElement('span'); lineEl.textContent = line; span.appendChild(lineEl);
      }
      row.append(btn, span); els.cueList.appendChild(row);
    }
    updateBusyButtons(); drawWaveform(); return;
  }
  state.cues.forEach((cue, i) => {
    const row = document.createElement('div');
    row.className = 'cue-row';
    row.dataset.cueId = cue.id;
    const langs = [...new Set([
      ...translationTargets(),
      ...Object.keys(cue.translations || {}).filter((lang) => TRANSLATION_LANGUAGES[lang]),
      ...['en', 'th'].filter((lang) => state.alignedTracks[lang]?.cues?.length),
    ])];
    const statusLabels = { ok: '', check: '待確認', failed: '未翻譯', stale: '待重翻' };
    const translationHtml = langs.map((lang) => {
      const aligned = alignedCueFor(lang, cue, i);
      const raw = cue.translations?.[lang] || aligned?.cue.text || '';
      const status = cue.translationStatus?.[lang] || (raw ? 'ok' : 'failed');
      const value = escapeHtml(raw);
      return `<div class="translation-field">
        <label>${TRANSLATION_LANGUAGES[lang].label}<span class="translation-status">${statusLabels[status] || ''}</span></label>
        <textarea rows="1" data-lang="${lang}" data-aligned-index="${aligned ? aligned.index : ''}" placeholder="${TRANSLATION_LANGUAGES[lang].label}">${value}</textarea>
      </div>`;
    }).join('');
    const cps = (cue.text || '').replace(/\s/g, '').length / Math.max(0.1, cue.end - cue.start);
    row.innerHTML = `
      <div class="cue-index" title="${cps.toFixed(0)}字/秒">${i + 1}${cps > 12 ? `<span class="cue-cps warn">${cps.toFixed(0)}字/秒</span>` : ''}</div>
      <div class="cue-times">
        <input aria-label="開始" value="${formatClock(cue.start, true)}">
        <input aria-label="結束" value="${formatClock(cue.end, true)}">
      </div>
      <div class="cue-main">
        <textarea rows="1" data-lang="zh" aria-label="中文第${i + 1}句，Enter在游標處拆句，句首Backspace合併上一句，Alt加上下鍵換句" title="Enter拆句，句首Backspace合併，Alt+↑↓換句">${escapeHtml(cue.text)}</textarea>
        <div class="cue-highlight">${highlightHtml(cue.text)}</div>
        ${translationHtml}
        ${state.pendingCorrection && state.pendingCorrection.cueId === cue.id
          ? `<div class="correction-row"><span class="note">${escapeHtml(state.pendingCorrection.rule.from)}→${escapeHtml(state.pendingCorrection.rule.to)}</span><button class="small" data-correction="remember">記住修正</button><button class="small" data-correction="dismiss">不用</button></div>`
          : ''}
        <div class="cue-actions">
          <button class="small" data-act="jump">跳播</button>
          <button class="small" data-act="loop">循環</button>
          ${langs.length ? '<button class="small" data-act="retranslate">重翻</button>' : ''}
          <button class="small" data-act="split" title="在游標處拆，沒放游標就從中間拆">拆句</button>
          <button class="small" data-act="merge-prev" title="或在句首按Backspace">合併上</button>
          <button class="small" data-act="merge-next">合併下</button>
          <button class="small" data-act="delete">刪除</button>
        </div>
      </div>`;
    const [startInput, endInput] = row.querySelectorAll('.cue-times input');
    const textarea = row.querySelector('textarea[data-lang="zh"]');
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
    const commitZh = () => {
      if (textarea.dataset.skipChange) return false;
      const before = textarea.dataset.before || cue.text;
      const nextText = cleanCueText(textarea.value);
      if (nextText === cue.text) return false;
      pushUndo('改字');
      cue.text = nextText;
      cue.keepLong = [...nextText].length > 15 ? cue.keepLong : false;
      const rule = correctionRule(before, cue.text);
      state.pendingCorrection = rule ? { cueId: cue.id, rule } : null;
      markTranslationsStale([cue]);
      refreshTranslationIssues();
      renderIssues();
      return true;
    };
    textarea.addEventListener('change', () => {
      if (commitZh()) { renderCues(); autosave(); }
    });
    // 鍵盤校對：Enter游標處拆句、句首Backspace合併上一句、Alt+上下換句並跳播、Ctrl+Enter下一句
    textarea.addEventListener('keydown', (event) => {
      if (event.isComposing) return;
      const atStart = textarea.selectionStart === 0 && textarea.selectionEnd === 0;
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        textarea.dataset.skipChange = '1';
        commitZhAfterSkip(textarea, cue);
        renderCues(); autosave();
        focusCueTextarea(Math.min(state.cues.length - 1, i + 1), 0, true);
      } else if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        const offset = textarea.selectionStart ?? textarea.value.length;
        if (offset <= 0 || offset >= textarea.value.length) {
          textarea.dataset.skipChange = '1';
          commitZhAfterSkip(textarea, cue);
          renderCues(); autosave();
          focusCueTextarea(Math.min(state.cues.length - 1, i + 1), 0, true);
          setCueStatus('游標放句中按Enter才拆句，已跳下一句');
          return;
        }
        pushUndo('拆句');
        cue.text = textarea.value;
        const result = splitCueAtOffset(state.cues, i, offset);
        if (!result) { state.undoStack.pop(); return; }
        textarea.dataset.skipChange = '1';
        state.cues = result.cues;
        markTranslationsStale([state.cues[i], state.cues[i + 1]]);
        setCueStatus(`已拆成兩句，Enter繼續拆，句首Backspace合併`);
        renderAll(); autosave();
        focusCueTextarea(result.focusIndex, result.cursor, true);
      } else if (event.key === 'Backspace' && atStart && i > 0) {
        event.preventDefault();
        pushUndo('合併上');
        cue.text = cleanCueText(textarea.value);
        const result = mergeCueWithPrevious(state.cues, i);
        if (!result) { state.undoStack.pop(); return; }
        textarea.dataset.skipChange = '1';
        state.cues = result.cues;
        setCueStatus('已合併上一句，可按復原');
        renderAll(); autosave();
        focusCueTextarea(result.focusIndex, result.cursor, false);
      } else if (event.altKey && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
        event.preventDefault();
        textarea.dataset.skipChange = '1';
        commitZhAfterSkip(textarea, cue);
        renderCues(); autosave();
        const target = Math.max(0, Math.min(state.cues.length - 1, i + (event.key === 'ArrowDown' ? 1 : -1)));
        focusCueTextarea(target, 0, true);
      } else if (event.key === 'Escape') {
        textarea.blur();
      }
    });
    row.querySelectorAll('textarea[data-lang]:not([data-lang="zh"])').forEach((input) => {
      input.addEventListener('keydown', (event) => {
        if (event.isComposing) return;
        if (event.key === 'Enter' && !event.shiftKey) {
          event.preventDefault();
          input.blur();
          focusCueTextarea(Math.min(state.cues.length - 1, i + 1), 0, true);
        }
      });
      input.addEventListener('change', () => {
        pushUndo('改譯文');
        const lang = input.dataset.lang;
        cue.translations = cue.translations || {};
        cue.translationStatus = cue.translationStatus || {};
        cue.translationChecks = cue.translationChecks || {};
        cue.translations[lang] = cleanTranslationText(input.value, lang);
        const alignedIndex = input.dataset.alignedIndex;
        if (alignedIndex !== '' && state.alignedTracks[lang]?.cues?.[Number(alignedIndex)]) {
          state.alignedTracks[lang].cues[Number(alignedIndex)].text = cue.translations[lang];
        }
        const checks = validateTranslation(cue.text, cue.translations[lang], lang, glossaryEntries());
        cue.translationChecks[lang] = checks;
        cue.translationStatus[lang] = !cue.translations[lang] ? 'failed' : (checks.length ? 'check' : 'ok');
        refreshTranslationIssues();
        renderAll();
        autosave();
      });
    });
    row.querySelectorAll('button[data-act]').forEach((btn) => {
      btn.addEventListener('click', () => cueAction(btn.dataset.act, cue, i));
    });
    row.querySelectorAll('button[data-correction]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.correction === 'remember' && state.pendingCorrection) {
          els.replaceRules.value = mergeCorrectionRule(els.replaceRules.value, state.pendingCorrection.rule);
          els.rulesStatus.textContent = '已記住';
          saveRules();
        }
        state.pendingCorrection = null;
        renderCues(); autosave();
      });
    });
    row.addEventListener('click', (event) => {
      if (event.target.closest('button,input,textarea,select,a')) return;
      if (els.video.src) { els.video.currentTime = cue.start; els.video.play().catch(() => {}); }
    });
    els.cueList.appendChild(row);
    const next = state.cues[i + 1];
    if (next) {
      const gap = detectCueGaps([cue, next])[0];
      if (gap && gap.seconds >= 0.3) {
        const gapRow = document.createElement('div');
        gapRow.className = `gap-row${gap.large ? ' gap-large' : ''}`;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = `空檔${gap.seconds.toFixed(1)}秒`;
        btn.addEventListener('click', () => {
          if (els.video.src) { els.video.currentTime = gap.start; els.video.play(); }
          document.querySelector(`[data-cue-id="${next.id}"]`)?.scrollIntoView({ block: 'center' });
        });
        gapRow.appendChild(btn);
        els.cueList.appendChild(gapRow);
      }
    }
  });
  updateBusyButtons();
  drawWaveform();
}
function cueAction(act, cue, i) {
  if (act === 'jump') { els.video.currentTime = cue.start; els.video.play(); }
  else if (act === 'retranslate') { translateCurrent({ force: true, onlyCueId: cue.id }); }
  else if (act === 'loop') { state.loopCueId = cue.id; els.video.currentTime = cue.start; els.video.play(); }
  else if (act === 'split') {
    const input = document.querySelectorAll('.cue-row')[i]?.querySelector('textarea[data-lang="zh"]');
    let offset = input && document.activeElement === input ? input.selectionStart : null;
    if (offset == null || offset <= 0 || offset >= cue.text.length) {
      offset = Math.floor(cue.text.length / 2);
      const punct = cue.text.lastIndexOf('，', offset + 4);
      if (punct > cue.text.length * 0.3) offset = punct + 1;
    }
    pushUndo('拆句');
    const result = splitCueAtOffset(state.cues, i, offset);
    if (!result) { state.undoStack.pop(); setCueStatus('這句太短，拆不了'); return; }
    state.cues = result.cues;
    setCueStatus('已拆成兩句，可按復原');
    renderAll(); autosave();
    focusCueTextarea(result.focusIndex, result.cursor, true);
  } else if (act === 'merge-prev' && i > 0) {
    pushUndo('合併上');
    const result = mergeCueWithPrevious(state.cues, i);
    if (!result) { state.undoStack.pop(); return; }
    state.cues = result.cues;
    setCueStatus('已合併上一句，可按復原');
    renderAll(); autosave();
    focusCueTextarea(result.focusIndex, result.cursor, false);
  } else if (act === 'merge-next' && i < state.cues.length - 1) {
    pushUndo('合併下');
    const result = mergeCueWithPrevious(state.cues, i + 1);
    if (!result) { state.undoStack.pop(); return; }
    state.cues = result.cues;
    setCueStatus('已合併下一句，可按復原');
    renderAll(); autosave();
    focusCueTextarea(result.focusIndex, result.cursor, false);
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

// 全域快捷鍵（打字時不觸發）：Space播放暫停、Ctrl+Z復原、Ctrl+S下載SRT、Alt+F一鍵去贅詞
document.addEventListener('keydown', (event) => {
  const target = event.target;
  const typing = target?.closest?.('input,textarea,select,[contenteditable="true"]');
  // Ctrl+K指令面板，打字中不誤觸，面板開啟時由面板輸入框處理上下與Enter
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    if (paletteOpen) { event.preventDefault(); closeCommandPalette(); return; }
    if (typing) return;
    event.preventDefault(); openCommandPalette(); return;
  }
  if (paletteOpen && event.key === 'Escape') { event.preventDefault(); closeCommandPalette(); return; }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !typing) {
    event.preventDefault(); els.btnUndo.click(); return;
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
    event.preventDefault();
    if (state.cues.length) { downloadWholeSrt(); setCueStatus('中文SRT已下載'); }
    return;
  }
  if (typing) return;
  if (event.altKey && event.key.toLowerCase() === 'f') {
    event.preventDefault(); els.btnFillerOneClick?.click(); return;
  }
  if (event.key === ' ' && els.video.src && !target?.closest?.('button,a,summary')) {
    event.preventDefault();
    if (els.video.paused) els.video.play().catch(() => {}); else els.video.pause();
  }
});

// ---------- 預覽同步與快速校對 ----------
function currentCue() {
  // 防閃爍：小空檔橋接上一句、最短顯示，SRT時間不變
  return displayCueAt(state.cues, els.video.currentTime);
}
function updateOverlay() {
  const cue = currentCue();
  const st = subtitleStyle();
  const text = cue
    ? [subtitleDisplayText(cue.text, st), ...translationTargets().map((lang) => cue.translations?.[lang]).filter(Boolean)].join('\n')
    : '';
  if (text !== state.lastOverlayText) {
    els.overlay.textContent = text;
    state.lastOverlayText = text;
  }
  els.currentLabel.textContent = cue ? `${state.cues.indexOf(cue) + 1}，${formatClock(cue.start)}-${formatClock(cue.end)}` : '';
  document.querySelectorAll('.cue-row').forEach((row) => {
    row.classList.toggle('current', Boolean(cue && row.dataset.cueId === cue.id));
  });
  if (cue && state.lastCurrentCueId !== cue.id) {
    state.lastCurrentCueId = cue.id;
    if (!els.video.paused) {
      document.querySelector(`[data-cue-id="${cue.id}"]`)?.scrollIntoView({ block: 'nearest' });
    }
  }
}
els.video.addEventListener('timeupdate', () => {
  updateOverlay();
  drawWaveform();
  if (state.loopCueId) {
    const loop = state.cues.find((c) => c.id === state.loopCueId);
    if (loop && els.video.currentTime >= loop.end) els.video.currentTime = loop.start;
  }
});
els.video.addEventListener('seeked', () => { updateOverlay(); drawWaveform(); });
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
    for (const cue of state.cues) {
      const next = cleanCueText(cue.text.split(from).join(to));
      if (next !== cue.text) { cue.text = next; markTranslationsStale([cue]); }
    }
    refreshTranslationIssues();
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
function applyFillerPlan(plan, statusEl) {
  pushUndo('去贅詞');
  if (!state.preTrimCues.length) state.preTrimCues = JSON.parse(JSON.stringify(state.cues));
  const beforeById = new Map(state.cues.map((cue) => [cue.id, cue]));
  state.cues = applyUserRules(state.cues, plan).map((cue) => {
    const old = beforeById.get(cue.id);
    if (!old) return cue;
    const merged = {
      ...cue,
      translations: { ...(old.translations || {}) },
      translationStatus: { ...(old.translationStatus || {}) },
      translationChecks: { ...(old.translationChecks || {}) },
      backTranslations: { ...(old.backTranslations || {}) },
    };
    if (merged.text !== old.text) markTranslationsStale([merged]);
    return merged;
  });
  refreshTranslationIssues();
  const msg = batchChangeSummary({ label: '去贅詞完成，好多好像沒刪', afterCount: state.cues.length, changedCount: plan.sentenceCount, deletedCount: plan.deletedCount, replacedCount: plan.replacedCount });
  if (statusEl) statusEl.innerHTML = `<p class="note">${msg}</p>`;
  setCueStatus(msg);
  state.fillerPlan = null;
  els.btnFillerApply.disabled = true;
  renderAll(); autosave();
}
els.btnFillerApply.addEventListener('click', () => {
  if (!state.fillerPlan) return;
  applyFillerPlan(state.fillerPlan, els.fillerPreview);
});
// 一鍵去贅詞：不用先預覽再套用，排除法保留好多好像，套完可復原
els.btnFillerOneClick?.addEventListener('click', () => {
  if (!state.cues.length) return;
  const plan = userRulesPreview(state.cues, userRules(), glossary());
  if (!plan.items.length) { setCueStatus('沒有可刪的贅詞，好多好像這類詞組本來就不刪'); return; }
  applyFillerPlan(plan, els.fillerPreview);
});

// ---------- 後段集中確認清單 ----------
const STATUS_LABELS = {
  pending: '未確認', keep: '已保留', applied: '已修改', custom: '已修改',
  teacher: '待老師', cut: '剪掉重錄',
};
$('btn-detect-issues').addEventListener('click', () => {
  setCurrentStep(3);
  if (!state.cues.length) { els.issuesSummary.textContent = '無字幕'; return; }
  const previous = new Map(state.issues.map((i) => [`${i.category}|${i.cueId}|${i.term}|${i.reason || ''}`, i.status]));
  state.issues = [
    ...detectIssues(state.cues, glossary()),
    ...translationCheckIssues(state.cues, translationTargets(), glossaryEntries()),
  ];
  for (const issue of state.issues) {
    const old = previous.get(`${issue.category}|${issue.cueId}|${issue.term}|${issue.reason || ''}`);
    if (old) issue.status = old;
  }
  renderIssues(); autosave();
});
function renderIssues() {
  convertAllTraditional();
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
      <p class="issue-original">${escapeHtml(cue ? cue.text : issue.original)}</p>
      ${issue.category === 'translation' ? `<p class="issue-meta">譯文：${escapeHtml(cue?.translations?.[issue.lang] || issue.translated || '未翻譯')}</p>` : ''}
      ${issue.backTranslation ? `<p class="issue-meta">回譯：${escapeHtml(issue.backTranslation)}</p>` : ''}
      ${issue.suggestion ? `<p class="issue-meta${issue.category === 'translation' ? ' issue-reflection' : ''}">${issue.category === 'translation' ? '反思建議，' : '→'}${escapeHtml(issue.suggestion)}</p>` : ''}
      <p class="issue-meta">${escapeHtml(issue.reason)}</p>
      <div class="issue-actions">
        <button class="small" data-act="keep">保留</button>
        ${issue.category === 'translation' ? '<button class="small" data-act="retranslate">重翻</button>' : ''}
        ${issue.suggestion || issue.action === 'delete-cue' ? `<button class="small" data-act="apply">${issue.action === 'delete-cue' ? '刪整句' : issue.category === 'translation' ? '套用反思建議' : '改建議'}</button>` : ''}
        <input type="text" placeholder="${issue.category === 'translation' ? '修改譯文' : '修改'}" value="">
        <button class="small" data-act="custom">套用</button>
        <button class="small" data-act="teacher">老師確認</button>
        ${issue.category === 'translation' ? '' : '<button class="small" data-act="cut">剪掉重錄</button>'}
      </div>`;
    item.querySelectorAll('button[data-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.act;
        if (act === 'jump') { els.video.currentTime = issue.start; els.video.play(); return; }
        if (act === 'retranslate' && cue) { translateCurrent({ force: true, onlyCueId: cue.id }); return; }
        if (act === 'keep') issue.status = 'keep';
        else if (act === 'teacher') issue.status = 'teacher';
        else if (act === 'cut') issue.status = 'cut';
        else if (act === 'apply' && cue && (issue.suggestion || issue.action === 'delete-cue')) {
          pushUndo('確認');
          if (!state.preTrimCues.length) state.preTrimCues = JSON.parse(JSON.stringify(state.cues));
          if (issue.action === 'delete-cue') state.cues = state.cues.filter((c) => c.id !== cue.id);
          else if (issue.category === 'translation') {
            cue.translations = cue.translations || {};
            cue.translationStatus = cue.translationStatus || {};
            cue.translationChecks = cue.translationChecks || {};
            cue.translations[issue.lang] = cleanTranslationText(issue.suggestion, issue.lang);
            const checks = validateTranslation(cue.text, cue.translations[issue.lang], issue.lang, glossaryEntries());
            cue.translationChecks[issue.lang] = checks;
            cue.translationStatus[issue.lang] = checks.length ? 'check' : 'ok';
            refreshTranslationIssues();
          } else { cue.text = cleanCueText(issue.suggestion); markTranslationsStale([cue]); refreshTranslationIssues(); }
          issue.status = 'applied';
          renderCues();
        } else if (act === 'custom' && cue) {
          const value = item.querySelector('input[type="text"]').value.trim();
          if (!value) return;
          pushUndo('確認');
          if (issue.category === 'translation') {
            cue.translations = cue.translations || {};
            cue.translationStatus = cue.translationStatus || {};
            cue.translationChecks = cue.translationChecks || {};
            cue.translations[issue.lang] = cleanTranslationText(value, issue.lang);
            const checks = validateTranslation(cue.text, cue.translations[issue.lang], issue.lang, glossaryEntries());
            cue.translationChecks[issue.lang] = checks;
            cue.translationStatus[issue.lang] = checks.length ? 'check' : 'ok';
            issue.status = checks.length ? 'pending' : 'custom';
            refreshTranslationIssues();
          } else {
            cue.text = cleanCueText(value);
            markTranslationsStale([cue]);
            refreshTranslationIssues();
            issue.status = 'custom';
          }
          renderCues();
        }
        renderIssues(); autosave();
      });
    });
    els.issueList.appendChild(item);
  }
}
els.btnExportIssues.addEventListener('click', () => {
  convertAllTraditional();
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
  convertAllTraditional();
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
els.btnSummary?.addEventListener('click', () => {
  if (!state.chapters.length) state.chapters = chapterCandidates(state.cues);
  renderChapters();
  const summary = summarizeCues(state.cues, state.chapters);
  els.summaryBox.textContent = summary.text || '先放字幕再產生摘要';
});
els.btnExportChapters.addEventListener('click', () => {
  convertAllTraditional();
  download(new Blob(['\ufeff' + chaptersToTxt(state.chapters)], { type: 'text/plain;charset=utf-8' }), `${baseName()}-章節時間戳.txt`);
});

// ---------- 匯出 ----------
function baseName(file = state.currentFile) {
  const name = file ? file.name : (state.importedName || '字幕');
  return name.replace(/\.[^.]+$/, '');
}
function exportWarning(lang = null) {
  const pending = state.issues.filter((issue) => issue.category === 'translation'
    && issue.status === 'pending' && (!lang || issue.lang === lang)).length;
  return pending ? `，翻譯待確認${pending}項` : '';
}
function downloadResultSrt(result, lang = null) {
  if (!result || !result.cues.length) return;
  convertAllTraditional();
  convertCuesTraditional(result.cues);
  const file = lang
    ? bilingualSrtDownload(result.cues, result.file.name, lang)
    : srtDownload(result.cues, result.file.name);
  download(new Blob([file.text], { type: 'text/plain;charset=utf-8' }), file.filename);
  els.exportNote.textContent = `已下載，${result.cues.length}句${exportWarning(lang)}`;
}
function renderExportList() {
  if (!els.exportList) return;
  els.exportList.innerHTML = '';
  state.results.forEach((result) => {
    if (result.status !== '完成' || !result.cues.length) return;
    const btn = document.createElement('button');
    btn.textContent = `${baseName(result.file)} 中文SRT`;
    btn.addEventListener('click', () => downloadResultSrt(result));
    els.exportList.appendChild(btn);
    for (const lang of ['en', 'th']) {
      if (!result.cues.some((cue) => cue.translations?.[lang])) continue;
      const bilingual = document.createElement('button');
      bilingual.textContent = `${baseName(result.file)} ${TRANSLATION_LANGUAGES[lang].pairLabel}SRT`;
      bilingual.addEventListener('click', () => downloadResultSrt(result, lang));
      els.exportList.appendChild(bilingual);
    }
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
  convertAllTraditional();
  setCurrentStep(4);
  // UTF-8 with BOM：開頭加 \ufeff，Windows與摩課師後台讀中文不亂碼
  const file = srtDownload(state.cues, state.currentFile?.name || state.importedName || '字幕');
  download(new Blob([file.text], { type: 'text/plain;charset=utf-8' }), file.filename);
  els.exportNote.textContent = `已下載，${state.cues.length}句`;
});
for (const lang of ['en', 'th']) {
  $(`btn-export-${lang}-srt`).addEventListener('click', () => {
    convertAllTraditional();
    setCurrentStep(4);
    const file = bilingualSrtDownload(state.cues, state.currentFile?.name || state.importedName || '字幕', lang);
    download(new Blob([file.text], { type: 'text/plain;charset=utf-8' }), file.filename);
    els.exportNote.textContent = `已下載，${state.cues.length}句${exportWarning(lang)}`;
  });
}
$('btn-export-original-srt').addEventListener('click', () => {
  convertAllTraditional();
  setCurrentStep(4);
  const source = state.preTrimCues.length ? state.preTrimCues : (state.originalCues.length ? state.originalCues : state.cues);
  const blob = new Blob(['\ufeff' + cuesToSrt(source)], { type: 'text/plain;charset=utf-8' });
  download(blob, `${baseName()}-原話.srt`);
  els.exportNote.textContent = `已下載，${source.length}句`;
});
$('btn-export-vtt').addEventListener('click', () => {
  convertAllTraditional();
  download(new Blob(['\ufeff' + cuesToVtt(state.cues)], { type: 'text/plain;charset=utf-8' }), `${baseName()}-字幕.vtt`);
});
$('btn-export-txt').addEventListener('click', () => {
  convertAllTraditional();
  download(new Blob(['\ufeff' + cuesToTxt(state.cues)], { type: 'text/plain;charset=utf-8' }), `${baseName()}-逐字稿.txt`);
});
$('btn-export-ass')?.addEventListener('click', () => {
  convertAllTraditional();
  const file = assDownload(state.cues, state.currentFile?.name || state.importedName || '字幕', subtitleStyle());
  download(new Blob([file.text], { type: file.mime }), file.filename);
  els.exportNote.textContent = `已下載ASS，${state.cues.length}句，樣式${SUBTITLE_STYLE_PRESETS[subtitleStyle().preset || 'clean'].label}`;
});
function applySyncShift(offset, label) {
  if (!state.cues.length || !offset) { if (els.syncStatus) els.syncStatus.textContent = offset ? '先產生或匯入字幕' : '平移0秒，不用改'; return; }
  pushUndo(label);
  state.cues = shiftCues(state.cues, offset);
  if (els.syncStatus) els.syncStatus.textContent = `已平移${offset > 0 ? '+' : ''}${offset.toFixed(1)}秒，${state.cues.length}句，可復原`;
  renderAll(); autosave();
}
els.btnSyncShift?.addEventListener('click', () => applySyncShift(Number(els.syncOffset?.value) || 0, '字幕平移'));
els.btnSyncAuto?.addEventListener('click', async () => {
  if (!state.cues.length) { els.syncStatus.textContent = '先產生或匯入字幕'; return; }
  if (!state.currentFile) { els.syncStatus.textContent = '先選影片，才能用聲音自動對齊，也可手動平移'; return; }
  els.syncStatus.textContent = '分析聲音中';
  try {
    if (!state.audioData) {
      const { data } = await decodeAudio(state.currentFile);
      state.audioData = data;
    }
    const result = estimateSyncOffsetFromSamples(state.cues, state.audioData, 16000);
    if (els.syncOffset) els.syncOffset.value = result.offsetSeconds;
    if (!result.offsetSeconds) { els.syncStatus.textContent = '字幕跟聲音已經對齊，不用平移'; return; }
    applySyncShift(result.offsetSeconds, '自動對齊');
    els.syncStatus.textContent += `，信心${Math.round(result.confidence * 100)}%，不對可復原再手動平移`;
  } catch (err) {
    els.syncStatus.textContent = `自動對齊失敗，${err.message || err}，可手動平移`;
  }
});


// ---------- 燒字幕匯出影片（即時錄製，約等於影片長度） ----------
function drawBurnedSubtitle(ctx, canvas, cue, st) {
  if (!cue) return;
  const scale = canvas.height / 720;
  const fontSize = Math.round(st.size * scale * 1.6);
  const lines = wrapChineseText(subtitleDisplayText(cue.text, st), glossary()).split('\n').filter(Boolean);
  for (const lang of translationTargets()) {
    const translated = cue.translations?.[lang];
    if (translated) lines.push(translated);
  }
  if (!lines.length) return;
  ctx.font = `700 ${fontSize}px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const lineHeight = fontSize * 1.35;
  let y = canvas.height * st.yRatio - (lines.length - 1) * lineHeight / 2;
  for (const line of lines) {
    ctx.strokeStyle = st.outline;
    ctx.lineWidth = Math.max(3, fontSize / 6);
    ctx.strokeText(line, canvas.width / 2, y, canvas.width * 0.92);
    ctx.fillStyle = st.fill;
    ctx.fillText(line, canvas.width / 2, y, canvas.width * 0.92);
    y += lineHeight;
  }
}
// 沒有AI生圖時，canvas生成暗色剪輯室：大螢幕時間軸、波形、桌子剪影、字幕黃光
function drawEditingRoom(ctx, W, H, accent = '#ffd21f') {
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#0a0c0f'); grad.addColorStop(0.55, '#14181e'); grad.addColorStop(1, '#050607');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  // 牆面光暈
  const glow = ctx.createRadialGradient(W * 0.68, H * 0.34, 10, W * 0.68, H * 0.34, W * 0.55);
  glow.addColorStop(0, 'rgba(255,210,31,0.16)'); glow.addColorStop(0.5, 'rgba(120,150,190,0.08)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  // 牆板細線
  ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = Math.max(1, H * 0.002);
  for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(W * i / 6, 0); ctx.lineTo(W * i / 6, H * 0.78); ctx.stroke(); }
  const monitor = (x, y, w, h, main) => {
    ctx.fillStyle = '#05070a'; ctx.fillRect(x - w * 0.012, y - h * 0.02, w * 1.024, h * 1.04);
    const screen = ctx.createLinearGradient(x, y, x, y + h);
    screen.addColorStop(0, main ? '#1d2733' : '#161d26'); screen.addColorStop(1, '#0c1118');
    ctx.fillStyle = screen; ctx.fillRect(x, y, w, h);
    // 預覽畫面區
    ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(x + w * 0.04, y + h * 0.05, w * 0.56, h * 0.5);
    ctx.fillStyle = accent; ctx.globalAlpha = 0.9;
    ctx.beginPath();
    const px = x + w * 0.3, py = y + h * 0.3, ps = h * 0.09;
    ctx.moveTo(px - ps * 0.6, py - ps); ctx.lineTo(px + ps, py); ctx.lineTo(px - ps * 0.6, py + ps); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1;
    // 右側字幕列
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i === 1 ? 'rgba(255,210,31,0.75)' : 'rgba(255,255,255,0.16)';
      ctx.fillRect(x + w * 0.65, y + h * (0.08 + i * 0.1), w * (0.2 + ((i * 37) % 10) / 90), h * 0.035);
    }
    // 時間軸軌道與字幕塊
    const tracks = [['rgba(255,255,255,0.22)', 0.62], ['rgba(255,210,31,0.8)', 0.72], ['rgba(140,180,220,0.45)', 0.82]];
    for (const [color, ty] of tracks) {
      ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(x + w * 0.04, y + h * ty, w * 0.92, h * 0.07);
      ctx.fillStyle = color;
      let bx = x + w * 0.05;
      for (let i = 0; i < 6 && bx < x + w * 0.92; i++) {
        const bw = w * (0.08 + ((i * 53 + Math.round(ty * 100)) % 9) / 70);
        ctx.fillRect(bx, y + h * (ty + 0.012), Math.min(bw, x + w * 0.96 - bx), h * 0.046);
        bx += bw + w * 0.018;
      }
    }
    // 波形
    ctx.strokeStyle = 'rgba(160,200,240,0.55)'; ctx.lineWidth = Math.max(1, H * 0.0022); ctx.beginPath();
    for (let i = 0; i <= 60; i++) {
      const wx = x + w * 0.05 + (w * 0.9 * i) / 60;
      const amp = Math.abs(Math.sin(i * 1.7) * 0.6 + Math.sin(i * 0.43) * 0.4) * h * 0.028;
      ctx.moveTo(wx, y + h * 0.855 - amp); ctx.lineTo(wx, y + h * 0.855 + amp);
    }
    ctx.stroke();
    // 螢幕腳
    ctx.fillStyle = '#05070a';
    ctx.fillRect(x + w * 0.46, y + h * 1.02, w * 0.08, h * 0.1);
    ctx.fillRect(x + w * 0.34, y + h * 1.12, w * 0.32, h * 0.025);
  };
  monitor(W * 0.4, H * 0.1, W * 0.5, H * 0.52, true);
  monitor(W * 0.06, H * 0.2, W * 0.26, H * 0.34, false);
  // 桌子與鍵盤剪影
  ctx.fillStyle = '#040506'; ctx.fillRect(0, H * 0.76, W, H * 0.24);
  ctx.fillStyle = 'rgba(255,210,31,0.35)'; ctx.fillRect(0, H * 0.76, W, Math.max(2, H * 0.004));
  ctx.fillStyle = '#0d1014'; ctx.fillRect(W * 0.42, H * 0.8, W * 0.34, H * 0.045);
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  for (let r = 0; r < 2; r++) for (let i = 0; i < 14; i++) ctx.fillRect(W * (0.435 + i * 0.022), H * (0.81 + r * 0.018), W * 0.016, H * 0.01);
}
function drawTitleCard(ctx, canvas, title, subtitle, progress = 1, options = {}) {
  const brand = brandKit();
  const layers = normalizeIntroLayers(options.layers || state.introLayers);
  const effectLevel = normalizeEffectLevel(options.effectLevel || state.effectLevel);
  const frame = titleCardFrame(progress, effectLevel);
  const W = canvas.width, H = canvas.height;
  const portrait = W < H;
  ctx.fillStyle = '#111111'; ctx.fillRect(0, 0, W, H);
  if (!layers.background) { /* 背景圖層關閉，只留純色底 */ }
  else if (state.introImage) {
    const img = state.introImage;
    const scale = Math.max(W / img.naturalWidth, H / img.naturalHeight) * frame.imageScale;
    const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
    ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
  } else {
    drawEditingRoom(ctx, W, H, brand.accent);
  }
  // 黑色遮罩，左下與底部更暗，標題才讀得清
  const shade = ctx.createLinearGradient(0, H * 0.25, 0, H);
  shade.addColorStop(0, 'rgba(0,0,0,0.32)'); shade.addColorStop(0.62, 'rgba(0,0,0,0.55)'); shade.addColorStop(1, 'rgba(0,0,0,0.88)');
  ctx.fillStyle = shade; ctx.fillRect(0, 0, W, H);
  if (!portrait) {
    const leftShade = ctx.createLinearGradient(0, 0, W * 0.72, 0);
    leftShade.addColorStop(0, 'rgba(0,0,0,0.62)'); leftShade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = leftShade; ctx.fillRect(0, 0, W, H);
  }
  const marginX = portrait ? W / 2 : W * 0.07;
  ctx.textAlign = portrait ? 'center' : 'left'; ctx.textBaseline = 'middle';
  // 標題先量測，決定左下內容塊位置
  const lines = wrapTitleLines(title || '');
  let fontSize = H * 0.075;
  const setFont = () => { ctx.font = `800 ${Math.round(fontSize)}px "Noto Sans TC", "PingFang TC", sans-serif`; };
  setFont();
  const maxTitleW = portrait ? W * 0.86 : W * 0.62;
  const widest = Math.max(1, ...lines.map((l) => ctx.measureText(l).width));
  if (widest > maxTitleW) { fontSize *= maxTitleW / widest; setFont(); }
  const lineH = fontSize * 1.3;
  const timelineY = H * 0.925;
  const subH = subtitle ? H * 0.055 : 0;
  const titleBottom = timelineY - H * 0.075 - subH;
  const titleTop = titleBottom - lineH * lines.length;
  // Logo：播放三角加字幕線，放在標題上方左下（直式置中）
  const logoW = H * 0.16 * frame.logoScale, logoH = logoW * 0.75;
  const logoCx = portrait ? W / 2 : marginX + (H * 0.16) / 2;
  const logoY = titleTop - H * 0.085;
  ctx.save();
  ctx.globalAlpha = layers.logo ? frame.logoRatio : 0;
  if (!layers.logo) { /* Logo圖層關閉 */ }
  else if (state.assets.image?.naturalWidth) {
    const img = state.assets.image;
    const iw = Math.min(H * 0.2, logoW * 1.4) * (frame.logoScale || 0.001);
    const ih = iw * img.naturalHeight / img.naturalWidth;
    ctx.drawImage(img, logoCx - iw / 2, logoY - ih / 2, iw, ih);
  } else if (logoW > 2) {
    ctx.strokeStyle = brand.accent; ctx.lineWidth = Math.max(3, H * 0.007);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(logoCx - logoW / 2, logoY - logoH / 2, logoW, logoH, logoH * 0.22);
    else ctx.rect(logoCx - logoW / 2, logoY - logoH / 2, logoW, logoH);
    ctx.stroke();
    const line = (y, len, ratio) => {
      if (ratio <= 0) return;
      ctx.beginPath();
      ctx.moveTo(logoCx - logoW * 0.28, y);
      ctx.lineTo(logoCx - logoW * 0.28 + logoW * len * ratio, y);
      ctx.stroke();
    };
    line(logoY - logoH * 0.12, 0.38, Math.min(1, frame.logoRatio * 1.6));
    line(logoY + logoH * 0.16, 0.54, Math.max(0, Math.min(1, frame.logoRatio * 1.6 - 0.35)));
    ctx.globalAlpha = frame.logoRatio * Math.max(0, frame.logoRatio * 1.8 - 0.6);
    ctx.fillStyle = brand.accent;
    ctx.beginPath();
    ctx.moveTo(logoCx + logoW * 0.2, logoY - logoH * 0.3);
    ctx.lineTo(logoCx + logoW * 0.36, logoY - logoH * 0.16);
    ctx.lineTo(logoCx + logoW * 0.2, logoY - logoH * 0.02);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // 品牌名在Logo右邊（直式在下方置中）
  ctx.globalAlpha = layers.logo ? frame.brandAlpha : 0;
  ctx.fillStyle = brand.accent;
  ctx.font = `900 ${Math.round(H * 0.03)}px "Noto Sans TC", "PingFang TC", sans-serif`;
  if (portrait) ctx.fillText(brand.name, W / 2, logoY + logoH / 2 + H * 0.035, W * 0.8);
  else ctx.fillText(brand.name, marginX + H * 0.185, logoY, W * 0.4);
  ctx.globalAlpha = 1;
  // 標題逐行由下揭開加黃色掃過，左對齊（直式置中）
  setFont();
  lines.forEach((line, i) => {
    if (!layers.title) return;
    const ratio = titleLineRatio(progress, i, lines.length);
    if (ratio <= 0) return;
    const y = titleTop + lineH * (i + 0.5);
    const tw = ctx.measureText(line).width;
    const x0 = portrait ? W / 2 - tw / 2 : marginX;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0 - 14, y - lineH / 2, (tw + 28) * ratio, lineH);
    ctx.clip();
    ctx.fillStyle = brand.accent;
    ctx.fillRect(x0 - 14, y - lineH / 2, (tw + 28) * Math.min(1, ratio * 1.15), lineH);
    ctx.fillStyle = brand.ink;
    ctx.fillText(line, portrait ? W / 2 : marginX, y + (1 - ratio) * lineH * 0.35 * frame.travel);
    ctx.restore();
  });
  if (subtitle && layers.title) {
    const subLines = wrapTitleLines(subtitle, 18);
    ctx.globalAlpha = frame.subAlpha;
    ctx.fillStyle = brand.paper;
    ctx.font = `700 ${Math.round(H * 0.032)}px "Noto Sans TC", "PingFang TC", sans-serif`;
    subLines.forEach((line, i) => {
      ctx.fillText(line, marginX, titleBottom + H * 0.04 + i * H * 0.045, maxTitleW);
    });
    ctx.globalAlpha = 1;
  }
  // 底部時間軸與2.5秒播放頭
  ctx.save();
  ctx.globalAlpha = layers.timeline ? frame.timelineAlpha : 0;
  const tx0 = W * 0.07, tx1 = W * 0.93, tw2 = tx1 - tx0;
  const trackColors = ['rgba(255,255,255,0.28)', brand.accent, 'rgba(140,180,220,0.5)'];
  trackColors.forEach((color, t) => {
    const y = timelineY + t * H * 0.018;
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(tx0, y, tw2, H * 0.011);
    ctx.fillStyle = color;
    let bx = tx0;
    for (let i = 0; i < 7 && bx < tx1; i++) {
      const bw = tw2 * (0.07 + ((i * 41 + t * 17) % 8) / 60);
      ctx.fillRect(bx, y, Math.min(bw, tx1 - bx), H * 0.011);
      bx += bw + tw2 * 0.015;
    }
  });
  const playX = tx0 + tw2 * frame.playheadRatio;
  ctx.strokeStyle = brand.accent; ctx.lineWidth = Math.max(2, H * 0.004);
  ctx.beginPath(); ctx.moveTo(playX, timelineY - H * 0.018); ctx.lineTo(playX, timelineY + H * 0.055); ctx.stroke();
  ctx.fillStyle = brand.accent;
  ctx.beginPath();
  ctx.moveTo(playX - H * 0.011, timelineY - H * 0.032);
  ctx.lineTo(playX + H * 0.011, timelineY - H * 0.032);
  ctx.lineTo(playX, timelineY - H * 0.016);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  // 片頭結尾淡出留白，匯出時才套，封面與即時預覽不淡出
  if (options.fadeOut) {
    const alpha = introFadeAlpha(progress);
    if (alpha < 1) { ctx.fillStyle = `rgba(0,0,0,${(1 - alpha).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
  }
}

function drawAssetOverlay(ctx, canvas) {
  const img = state.assets.image;
  if (!img) return;
  const w = canvas.width * (Number(els.assetSize?.value || 14) / 100);
  const h = w * (img.naturalHeight / Math.max(1, img.naturalWidth));
  const pos = els.assetPosition?.value || 'top-right';
  const x = pos.endsWith('left') ? canvas.width * 0.04 : canvas.width * 0.96 - w;
  const y = pos.startsWith('top') ? canvas.height * 0.04 : canvas.height * 0.9 - h;
  ctx.drawImage(img, x, y, w, h);
}
function drawVideoContain(ctx, canvas, video) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  const sw = video.videoWidth || canvas.width;
  const sh = video.videoHeight || canvas.height;
  const scale = Math.min(canvas.width / sw, canvas.height / sh);
  const w = Math.round(sw * scale);
  const h = Math.round(sh * scale);
  ctx.drawImage(video, Math.round((canvas.width - w) / 2), Math.round((canvas.height - h) / 2), w, h);
}
async function exportBurnedVideo(part = null, aiPart = null, options = {}) {
  const burnSubtitles = exportPlan().burnSubtitles;
  const burnCues = options.cues?.length ? options.cues : state.cues;
  if (state.exportingVideo || !state.currentFile || (burnSubtitles && !burnCues.length)) return false;
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) {
    els.videoExportStatus.textContent = '此瀏覽器不支援匯出影片，換Chrome試試';
    return false;
  }
  convertAllTraditional();
  const st = subtitleStyle();
  const planParts = state.aiEditPlan?.parts || [];
  const io = introOutroFor(part?.index || 1, Math.max(1, planParts.length));
  const useIntro = Boolean(aiPart && io.enabled);
  state.exportingVideo = true;
  state.cancelVideoExport = false;
  els.btnExportVideo.disabled = true;
  els.btnCancelVideo.disabled = false;
  if (els.btnAiExport) els.btnAiExport.disabled = true;
  els.videoExportStatus.textContent = part ? `${options.label || `第${part.index}段`}準備中` : '準備中';
  const sourceUrl = URL.createObjectURL(state.currentFile);
  const video = document.createElement('video');
  video.playsInline = true; video.preload = 'auto';
  let audioCtx = null; let music = null;
  const loadVideo = (src) => new Promise((resolve, reject) => {
    video.onloadedmetadata = resolve;
    video.onerror = () => reject(new Error('影片讀取失敗'));
    video.src = src; video.load();
  });
  const seekTo = (time) => new Promise((resolve) => {
    const done = () => { video.removeEventListener('seeked', done); resolve(); };
    video.addEventListener('seeked', done);
    video.currentTime = time;
    setTimeout(done, 3000);
  });
  try {
    await loadVideo(sourceUrl);
    const fullDuration = video.duration || timelineDuration();
    const segments = aiPart ? aiPart.keptSegments
      : [{ start: part ? Math.max(0, part.start) : 0, end: part ? Math.min(fullDuration, part.end) : fullDuration }];
    const mainDuration = segments.reduce((s, seg) => s + seg.end - seg.start, 0);
    // 額外片段先量長度，匯出時接在主片後、片尾前
    const clipDurations = [];
    if (aiPart) {
      for (const clip of state.assets.clips) {
        const url = URL.createObjectURL(clip);
        await loadVideo(url);
        clipDurations.push({ clip, url, duration: video.duration || 0 });
      }
      await loadVideo(sourceUrl);
    }
    const introSec = useIntro ? io.introSeconds : 0;
    const outroSec = useIntro ? io.outroSeconds : 0;
    const duration = introSec + mainDuration + clipDurations.reduce((s, c) => s + c.duration, 0) + outroSec;
    const canvas = document.createElement('canvas');
    canvas.width = EXPORT_VIDEO_SPEC.width;
    canvas.height = EXPORT_VIDEO_SPEC.height;
    const ctx = canvas.getContext('2d');
    const stream = canvas.captureStream(EXPORT_VIDEO_SPEC.fps);
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const dest = audioCtx.createMediaStreamDestination();
      audioCtx.createMediaElementSource(video).connect(dest);
      if (state.assets.musicUrl) {
        music = new Audio(state.assets.musicUrl);
        music.loop = true;
        const gain = audioCtx.createGain();
        gain.gain.value = Number(els.musicVolume?.value || 15) / 100;
        audioCtx.createMediaElementSource(music).connect(gain).connect(dest);
      }
      dest.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
      await audioCtx.resume();
    } catch { /* 無音軌時只錄畫面 */ }
    const mime = pickRecorderMime(RECORDER_MIME_CANDIDATES, (m) => window.MediaRecorder.isTypeSupported(m));
    const recorder = new MediaRecorder(stream, {
      ...(mime ? { mimeType: mime } : {}),
      videoBitsPerSecond: EXPORT_VIDEO_SPEC.videoBitsPerSecond,
      audioBitsPerSecond: EXPORT_VIDEO_SPEC.audioBitsPerSecond,
    });
    const isMp4 = mime.includes('mp4');
    const chunks = [];
    recorder.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const stopped = new Promise((resolve) => { recorder.onstop = resolve; });
    const startedAt = Date.now();
    // 階段：片頭、主片保留段（跳過停頓）、額外片段、片尾
    const phases = [];
    if (introSec) phases.push({ kind: 'intro', duration: introSec });
    segments.forEach((seg) => phases.push({ kind: 'main', ...seg, duration: seg.end - seg.start }));
    clipDurations.forEach((c) => phases.push({ kind: 'clip', ...c }));
    if (outroSec) phases.push({ kind: 'outro', duration: outroSec });
    let phaseIndex = 0; let phaseStartedAt = Date.now(); let editedBeforeMain = 0;
    let raf = 0; let switching = false;
    const editedMainTime = () => {
      let t = 0;
      for (const seg of segments) {
        if (video.currentTime >= seg.end) t += seg.end - seg.start;
        else if (video.currentTime > seg.start) { t += video.currentTime - seg.start; break; }
        else break;
      }
      return t;
    };
    const draw = () => {
      const phase = phases[phaseIndex];
      const phaseProgress = phase ? Math.min(1, (Date.now() - phaseStartedAt) / 1000 / Math.max(0.1, phase.duration)) : 1;
      if (phase?.kind === 'intro') drawTitleCard(ctx, canvas, io.title, io.subtitle, phaseProgress, { fadeOut: true, layers: io.layers, effectLevel: io.effectLevel });
      else if (phase?.kind === 'outro') drawTitleCard(ctx, canvas, io.outro, '', phaseProgress, { fadeOut: true, layers: io.layers, effectLevel: io.effectLevel });
      else {
        drawVideoContain(ctx, canvas, video);
        if (phase?.kind === 'main') {
          const cue = aiPart
            ? displayCueAt(aiPart.cues, editedMainTime())
            : displayCueAt(burnCues, video.currentTime);
          if (burnSubtitles) drawBurnedSubtitle(ctx, canvas, cue, st);
        }
        drawAssetOverlay(ctx, canvas);
      }
      const elapsed = Math.min(duration, (Date.now() - startedAt) / 1000);
      const pct = Math.min(100, Math.round(elapsed / Math.max(0.1, duration) * 100));
      els.videoExportStatus.textContent = `${part ? (options.label || `第${part.index}段`) : ''}匯出中 ${pct}% ${formatEta(Math.max(0, duration - elapsed))}，即時錄製`;
      if (phaseIndex < phases.length && !state.cancelVideoExport) raf = requestAnimationFrame(draw);
    };
    const advance = async () => {
      phaseIndex++; phaseStartedAt = Date.now(); switching = true;
      const phase = phases[phaseIndex];
      try {
        if (!phase || phase.kind === 'outro') video.pause();
        else if (phase.kind === 'main') { await seekTo(phase.start); await video.play(); }
        else if (phase.kind === 'clip') { await loadVideo(phase.url); await seekTo(0); await video.play(); }
      } catch { /* 切段失敗就繼續錄 */ }
      switching = false;
    };
    recorder.start(1000);
    if (music) music.play().catch(() => {});
    if (phases[0]?.kind === 'main') { await seekTo(phases[0].start); await video.play(); }
    draw();
    await new Promise((resolve) => {
      const check = setInterval(() => {
        if (state.cancelVideoExport || phaseIndex >= phases.length) { clearInterval(check); resolve(); return; }
        if (switching) return;
        const phase = phases[phaseIndex];
        const phaseElapsed = (Date.now() - phaseStartedAt) / 1000;
        const done = phase.kind === 'intro' || phase.kind === 'outro'
          ? phaseElapsed >= phase.duration
          : video.ended || video.currentTime >= phase.end - 0.05;
        if (done) advance();
      }, 120);
    });
    cancelAnimationFrame(raf);
    video.pause(); if (music) music.pause();
    if (recorder.state !== 'inactive') recorder.stop();
    await stopped;
    clipDurations.forEach((c) => URL.revokeObjectURL(c.url));
    if (state.cancelVideoExport) { els.videoExportStatus.textContent = '已取消'; return false; }
    const type = recorder.mimeType || mime || 'video/webm';
    const ext = type.includes('mp4') ? 'mp4' : 'webm';
    const blob = new Blob(chunks, { type });
    const url = URL.createObjectURL(blob);
    const suffix = exportPlan().videoSuffix;
    const filename = options.filenameStem ? `${options.filenameStem}.${ext}`
      : aiPart ? `${baseName()}-AI剪片第${part.index}段-${suffix}.${ext}`
      : part ? `${baseName()}-第${part.index}段-${suffix}.${ext}` : `${baseName()}-${suffix}.${ext}`;
    const preview = document.createElement('video');
    preview.controls = true; preview.playsInline = true; preview.src = url;
    const link = document.createElement('a');
    link.href = url; link.download = filename;
    link.textContent = `下載${filename}（${(blob.size / 1024 / 1024).toFixed(1)}MB）`;
    els.videoExportResult.append(preview, link);
    link.click();
    els.videoExportStatus.textContent = isMp4
      ? `完成，${EXPORT_VIDEO_SPEC.label}，${Math.round((Date.now() - startedAt) / 1000)}秒`
      : `完成，瀏覽器不支援MP4 H.264，已改WebM 1920×1080 29.97fps 8000Kbps，${Math.round((Date.now() - startedAt) / 1000)}秒`;
    return true;
  } catch (err) {
    els.videoExportStatus.textContent = `匯出失敗，${err.message || err}`;
    return false;
  } finally {
    state.exportingVideo = false;
    els.btnCancelVideo.disabled = true;
    els.btnExportVideo.disabled = !(state.currentFile && (state.cues.length || !exportPlan().burnSubtitles));
    if (els.btnAiExport) els.btnAiExport.disabled = !state.currentFile;
    renderParts();
    URL.revokeObjectURL(sourceUrl);
    if (audioCtx) audioCtx.close().catch(() => {});
  }
}
els.btnExportVideo.addEventListener('click', () => exportBurnedVideo());
els.btnCancelVideo.addEventListener('click', () => { state.cancelVideoExport = true; });

function renderAll() {
  renderStyleCard();
  renderTacks();
  renderParts();
  renderCues();
  renderIssues();
  renderChapters();
  renderExportList();
  els.btnRestore.disabled = state.originalCues.length === 0;
  updateBusyButtons();
  syncEditorEmptyState();
}
applyExportMode();
renderAll();
applyOverlayStyle();
drawWaveform();

// ---------- 範例庫、片頭圖層參數、特效強度與授權清單 ----------
// 案例庫分類與可複製設定、圖層只改一層、微互動回饋，皆只借概念未複製第三方程式碼素材
let templateCategory = 'teaching';
function saveIntroPrefs() {
  try {
    localStorage.setItem('ai-subtitle:intro-layers', serializeIntroLayers(state.introLayers));
    localStorage.setItem('ai-subtitle:effect-level', state.effectLevel);
    localStorage.setItem('ai-subtitle:template-id', state.templateId || '');
  } catch {}
}
function syncIntroLayerControls() {
  document.querySelectorAll('[data-intro-layer]').forEach((input) => {
    input.checked = state.introLayers[input.dataset.introLayer] !== false;
  });
  document.querySelectorAll('[data-effect-level]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.effectLevel === state.effectLevel));
  });
}
function renderIntroLayerPreview() {
  const canvas = els.introLayerPreview;
  if (!canvas) return;
  const io = introOutroFor();
  drawTitleCard(canvas.getContext('2d'), canvas, io.title, io.subtitle, 1,
    { layers: state.introLayers, effectLevel: state.effectLevel });
}
document.querySelectorAll('[data-intro-layer]').forEach((input) => {
  input.addEventListener('change', () => {
    state.introLayers = normalizeIntroLayers({ ...state.introLayers, [input.dataset.introLayer]: input.checked });
    saveIntroPrefs();
    renderIntroLayerPreview();
    if (els.introStatus) els.introStatus.textContent = '圖層改好了，預覽與匯出和封面都照這個';
  });
});
document.querySelectorAll('[data-effect-level]').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.effectLevel = normalizeEffectLevel(btn.dataset.effectLevel);
    saveIntroPrefs(); syncIntroLayerControls(); renderIntroLayerPreview();
    if (els.introStatus) els.introStatus.textContent = `特效強度${effectMotion(state.effectLevel).label}，片頭動畫幅度照這個`;
    showMicroToast(`特效強度${effectMotion(state.effectLevel).label}`);
  });
});
for (const input of [els.introTitle, els.introSubtitle, els.brandName, els.outroText]) {
  input?.addEventListener('input', renderIntroLayerPreview);
}
syncIntroLayerControls();

function applyTemplate(templateId) {
  const settings = normalizeTemplateSettings(templateId);
  if (!settings) return false;
  const changed = [];
  if (settings.subtitle) {
    if (els.subPreset && settings.subtitle.preset) els.subPreset.value = settings.subtitle.preset;
    if (els.subSize) els.subSize.value = settings.subtitle.size;
    if (els.subPosition) els.subPosition.value = settings.subtitle.position;
    if (els.subColor) els.subColor.value = settings.subtitle.color;
    if (els.subNoPunct) els.subNoPunct.checked = settings.subtitle.noPunctuation;
    applyOverlayStyle();
    changed.push('字幕樣式');
  }
  if (settings.languages?.length) {
    if (els.langEn) els.langEn.checked = settings.languages.includes('en');
    if (els.langTh) els.langTh.checked = settings.languages.includes('th');
    changed.push('翻譯語言');
  }
  if (settings.exportMode) { setExportMode(settings.exportMode); changed.push('匯出模式'); }
  if (settings.trimSilences !== undefined && els.aiTrim) { els.aiTrim.checked = settings.trimSilences; changed.push('剪停頓'); }
  if (settings.intro) {
    if (els.introEnabled) els.introEnabled.checked = settings.intro.enabled;
    state.introLayers = normalizeIntroLayers(settings.intro.layers);
    state.effectLevel = normalizeEffectLevel(settings.intro.effectLevel);
    syncIntroLayerControls(); renderIntroLayerPreview();
    changed.push('片頭圖層與特效');
  }
  state.templateId = settings.id;
  saveIntroPrefs();
  const msg = `已套用${settings.name}，${changed.join('、')}都改好了`;
  if (els.templateStatus) els.templateStatus.textContent = msg;
  showMicroToast(msg);
  renderTemplateLibrary();
  syncWizard();
  return true;
}
function renderTemplateLibrary() {
  if (!els.templateChips || !els.templateGrid) return;
  els.templateChips.innerHTML = '';
  for (const cat of TEMPLATE_CATEGORIES) {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.textContent = cat.label; btn.dataset.templateCategory = cat.id;
    btn.setAttribute('aria-pressed', String(cat.id === templateCategory));
    btn.addEventListener('click', () => { templateCategory = cat.id; renderTemplateLibrary(); });
    els.templateChips.appendChild(btn);
  }
  els.templateGrid.innerHTML = '';
  for (const template of filterTemplates(templateCategory)) {
    const card = document.createElement('article');
    card.className = 'template-card' + (state.templateId === template.id ? ' is-applied' : '');
    const preview = document.createElement('div');
    preview.className = `template-preview preview-${template.category}`;
    const sample = document.createElement('span');
    sample.textContent = template.preview;
    preview.appendChild(sample);
    const name = document.createElement('h4'); name.textContent = template.name;
    const desc = document.createElement('p'); desc.textContent = template.desc;
    const actions = document.createElement('div'); actions.className = 'template-actions';
    const applyBtn = document.createElement('button');
    applyBtn.type = 'button'; applyBtn.className = 'primary';
    applyBtn.textContent = state.templateId === template.id ? '已套用' : '一鍵套用';
    applyBtn.addEventListener('click', () => applyTemplate(template.id));
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button'; copyBtn.textContent = '複製設定';
    copyBtn.addEventListener('click', async () => {
      const ok = await copyTextWithFeedback(templateSettingsText(template.id), `已複製${template.name}設定`);
      if (els.templateStatus) els.templateStatus.textContent = ok
        ? `已複製${template.name}設定，貼給隊友或AI都看得懂`
        : '複製失敗，瀏覽器擋住剪貼簿，請再試一次或手動抄設定';
    });
    actions.append(applyBtn, copyBtn);
    card.append(preview, name, desc, actions);
    els.templateGrid.appendChild(card);
  }
}
renderTemplateLibrary();
renderIntroLayerPreview();

els.btnDownloadCredits?.addEventListener('click', () => {
  const file = creditsDownload({
    fileName: state.currentFile?.name || state.importedName || '影片',
    templateId: state.templateId,
    assetImageName: state.assets.imageName || '',
    assetMusicName: state.assets.musicFile?.name || '',
  });
  download(new Blob([file.text], { type: 'text/plain;charset=utf-8' }), file.filename);
  const msg = `授權清單已下載，${file.filename}，交付時一起附上`;
  if (els.creditsStatus) els.creditsStatus.textContent = msg;
  showMicroToast('授權清單下載好了');
});

// ---------- 三步驟精靈 ----------
const wizardEls = {
  root: $('wizard'), toggle: $('btn-toggle-editor'), finish: $('wizard-finish'),
  videoStatus: $('wizard-video-status'), subStatus: $('wizard-sub-status'),
  cutHint: $('wizard-cut-hint'), progressText: $('wizard-progress-text'),
  progressBar: $('wizard-progress-bar'), result: $('wizard-result'),
  preview: $('wizard-preview'), empty: $('wizard-empty'),
  modeTogether: $('wizard-mode-together'), modeSeparate: $('wizard-mode-separate'),
};
const previewWrap = document.querySelector('.preview-wrap');
const previewStage = document.querySelector('.preview-stage');
function placePreview() {
  if (!previewWrap) return;
  if (document.body.classList.contains('wizard-mode')) {
    if (state.currentFile) { wizardEls.empty?.remove(); wizardEls.preview?.appendChild(previewWrap); }
  } else if (previewStage && previewWrap.parentElement !== previewStage) {
    previewStage.appendChild(previewWrap);
  }
}
wizardEls.toggle?.addEventListener('click', () => {
  const toEditor = document.body.classList.contains('wizard-mode');
  document.body.classList.toggle('wizard-mode', !toEditor);
  wizardEls.toggle.textContent = toEditor ? '回到步驟' : '編輯';
  placePreview();
  if (toEditor) { drawWaveform(); syncEditorEmptyState(); }
  window.scrollTo({ top: 0 });
});
let wizardBlock = 'caption';
const blockDesc = { caption: '放影片，AI產生繁體字幕，也可以套用現有中英泰字幕', slice: '放中英泰字幕，影片可不放，自然切上下集' };
function selectEntry(entry) {
  wizardBlock = entry === 'slice' ? 'slice' : 'caption';
  wizardEls.root.dataset.block = wizardBlock;
  document.querySelectorAll('[data-entry]').forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.entry === wizardBlock)));
  const desc = $('block-desc'); if (desc) desc.textContent = blockDesc[wizardBlock];
  syncWizard(); renderCutRecommend();
}
document.querySelectorAll('[data-entry]').forEach((btn) => btn.addEventListener('click', () => selectEntry(btn.dataset.entry)));
const demoRange = $('demo-range'); const demoTrack = $('demo-track');
function setDemoPlayhead(value, options = {}) {
  let pct = Math.max(0, Math.min(100, Number(value) || 0));
  // 拖曳靠近候選切點自動吸附，沒有字幕時吸附示範切點52%
  if (options.snap) {
    const zh = typeof currentZhCues === 'function' ? currentZhCues() : [];
    const candidates = zh?.length ? cutCandidates(zh, Math.max(timelineDuration(), ...zh.map((c) => c.end)), { silences: state.silences }) : [];
    const points = candidates.length ? candidates.map((c) => c.cut / c.total * 100) : [52];
    const snapped = snapToCut(pct, points, 2.5);
    if (snapped.snapped) {
      pct = snapped.value;
      demoTrack?.classList.add('is-snapped');
      const hint = document.querySelector('[data-i18n="demoHint"]');
      if (hint) hint.textContent = candidates.length ? '已吸附候選切點' : '已吸附示範切點';
    } else demoTrack?.classList.remove('is-snapped');
  }
  if (demoRange) demoRange.value = pct;
  const head = $('demo-playhead'); if (head) head.style.left = `${pct}%`;
  demoTrack?.setAttribute('aria-valuenow', String(Math.round(pct)));
  const sec = Math.round(739 * pct / 100);
  const time = $('demo-time'); if (time) time.textContent = formatClock(sec);
}
demoRange?.addEventListener('input', () => setDemoPlayhead(demoRange.value, { snap: true }));
demoTrack?.addEventListener('pointerdown', (e) => {
  const move = (ev) => { const r = demoTrack.getBoundingClientRect(); setDemoPlayhead((ev.clientX - r.left) / r.width * 100, { snap: true }); };
  move(e); demoTrack.setPointerCapture?.(e.pointerId);
  const up = () => { demoTrack.removeEventListener('pointermove', move); demoTrack.removeEventListener('pointerup', up); };
  demoTrack.addEventListener('pointermove', move); demoTrack.addEventListener('pointerup', up);
});
demoTrack?.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setDemoPlayhead(Number(demoRange?.value || 52) + (e.key === 'ArrowRight' ? 2 : -2), { snap: true }); } });
setDemoPlayhead(52);
// 電影感示範：播放頭自動來回掃，使用者一拖就停，減少動態不自動播
let demoAuto = !matchMedia('(prefers-reduced-motion: reduce)').matches;
const stopDemoAuto = () => { demoAuto = false; };
demoRange?.addEventListener('pointerdown', stopDemoAuto);
demoTrack?.addEventListener('pointerdown', stopDemoAuto);
demoTrack?.addEventListener('keydown', stopDemoAuto);
if (demoAuto) {
  let demoT0 = performance.now();
  const demoSweep = (now) => {
    if (!demoAuto) return;
    const t = ((now - demoT0) / 9000) % 2;
    const k = t < 1 ? t : 2 - t;
    setDemoPlayhead(6 + k * 88);
    requestAnimationFrame(demoSweep);
  };
  requestAnimationFrame(demoSweep);
}
// HyperFrames式捲動敘事：區塊進畫面才浮現，Hero輕微視差
const revealEls = document.querySelectorAll('.wizard-head,.entry-nav,.wizard-card,.wizard-foot');
revealEls.forEach((el) => el.classList.add('reveal'));
if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-inview'); io.unobserve(e.target); } }), { threshold: 0.12 });
  revealEls.forEach((el) => io.observe(el));
} else revealEls.forEach((el) => el.classList.add('is-inview'));
addEventListener('scroll', () => document.documentElement.style.setProperty('--scroll', String(Math.min(scrollY, 600))), { passive: true });
const uiText = {
  zh: { heroSub: '中英泰自動對照，切點先推薦給你看', demoHint: '拖曳時間軸試試', entryCaption: '上字幕', entryCaptionDesc: '放影片，AI產生或套用現有字幕', entrySlice: '切片', entrySliceDesc: '中英泰對照，自然切上下集', assistant: 'AI助手', assistantNote: '問切點、狀態或怎麼改' },
  en: { heroSub: 'Chinese, English and Thai stay aligned, with a recommended cut first', demoHint: 'Drag the timeline', entryCaption: 'Caption', entryCaptionDesc: 'Add video, generate or apply subtitles', entrySlice: 'Slice', entrySliceDesc: 'Align zh/en/th and split naturally', assistant: 'AI assistant', assistantNote: 'Ask about cuts, status or fixes' },
  th: { heroSub: 'จีน อังกฤษ และไทยตรงกัน พร้อมจุดตัดที่แนะนำ', demoHint: 'ลากเส้นเวลา', entryCaption: 'ใส่ซับ', entryCaptionDesc: 'ใส่วิดีโอ สร้างหรือใช้ซับที่มี', entrySlice: 'ตัดคลิป', entrySliceDesc: 'เทียบ zh/en/th และแบ่งตามธรรมชาติ', assistant: 'ผู้ช่วย AI', assistantNote: 'ถามจุดตัด สถานะ หรือวิธีแก้' },
};
function setUiLang(lang) {
  const dict = uiText[lang] || uiText.zh;
  document.documentElement.lang = lang === 'en' ? 'en' : lang === 'th' ? 'th' : 'zh-Hant';
  document.querySelectorAll('[data-i18n]').forEach((el) => { if (dict[el.dataset.i18n]) el.textContent = dict[el.dataset.i18n]; });
  document.querySelectorAll('[data-ui-lang]').forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.uiLang === lang)));
  try { localStorage.setItem('ai-subtitle-ui-lang', lang); } catch {}
}
document.querySelectorAll('[data-ui-lang]').forEach((btn) => btn.addEventListener('click', () => setUiLang(btn.dataset.uiLang)));
try { setUiLang(localStorage.getItem('ai-subtitle-ui-lang') || 'zh'); } catch { setUiLang('zh'); }
function wizardHasSubs() {
  return ['zh', 'en', 'th'].some((l) => state.alignedTracks[l]?.cues?.length) || state.cues.length > 0;
}
function syncWizard() {
  if (!wizardEls.root) return;
  const hasVideo = !!state.currentFile;
  const hasSubs = wizardHasSubs();
  const busy = state.autoRunning || state.transcribing || state.exportingVideo || state.completingFilm;
  $('wizard-step-1')?.classList.toggle('is-done', hasVideo);
  $('wizard-step-2')?.classList.toggle('is-done', hasSubs);
  $('wizard-step-1')?.classList.toggle('is-current', !hasVideo && !hasSubs);
  $('wizard-step-2')?.classList.toggle('is-current', !hasSubs);
  $('wizard-step-3')?.classList.toggle('is-current', hasVideo || hasSubs);
  wizardEls.videoStatus.textContent = hasVideo
    ? `${state.currentFile.name}${state.duration ? `，${formatClock(state.duration)}` : ''}`
    : '影片可不放，只放字幕也可以';
  for (const lang of ['zh', 'en', 'th']) {
    const li = $(`wizard-lang-${lang}`);
    const track = state.alignedTracks[lang];
    const fromCues = lang === 'zh' && state.cues.length;
    const has = !!(track?.cues?.length || fromCues);
    li?.classList.toggle('has', has);
    const em = li?.querySelector('em');
    if (em) em.textContent = has ? `已放，${track?.cues?.length || state.cues.length}句` : '未放';
  }
  wizardEls.subStatus.textContent = hasSubs ? '字幕放好了，切點自動對照' : wizardBlock === 'slice' ? '切片要放中英泰字幕，影片可不放' : '沒有字幕也可以，AI會自己產生';
  const cut = typeof detectAlignedCut === 'function' ? detectAlignedCut() : null;
  wizardEls.cutHint.textContent = cut != null
    ? `推薦切${formatClock(cut)}，中英泰照這個切，下集從00:00開始`
    : '切點自動找，教學邏輯優先';
  const progress = els.progressText?.textContent?.trim();
  const report = els.alignedReport?.textContent?.trim();
  wizardEls.progressText.textContent = busy
    ? (progress || '處理中')
    : (report || (wizardBlock === 'slice' ? (hasSubs ? '可以切片了，中英泰照同一個切點' : '放中英泰字幕，影片可不放') : (hasVideo ? '可以上字幕了' : '放影片，字幕AI自己產生')));
  wizardEls.progressBar.style.width = els.progressBar?.style.width || (hasVideo || hasSubs ? '66%' : '0');
  wizardEls.finish.disabled = busy || (wizardBlock === 'slice' ? !hasSubs : !hasVideo);
  wizardEls.finish.textContent = busy ? '處理中' : wizardBlock === 'slice' ? '切成上下集' : '完成上字幕';
  if (wizardEls.modeTogether) wizardEls.modeTogether.disabled = !hasVideo;
  if (wizardEls.modeSeparate) wizardEls.modeSeparate.disabled = !hasVideo;
  const separate = state.exportMode === 'separate';
  wizardEls.modeTogether?.setAttribute('aria-pressed', String(!separate));
  wizardEls.modeSeparate?.setAttribute('aria-pressed', String(separate));
  placePreview();
}
wizardEls.modeTogether?.addEventListener('click', () => { els.btnModeTogether?.click(); syncWizard(); });
wizardEls.modeSeparate?.addEventListener('click', () => { els.btnModeSeparate?.click(); syncWizard(); });
wizardEls.finish?.addEventListener('click', async () => {
  wizardEls.result.textContent = '';
  if (wizardBlock === 'caption') els.btnAuto?.click();
  else if (wizardHasSubs() && els.btnAlignedSplit && !els.btnAlignedSplit.disabled) els.btnAlignedSplit.click();
  syncWizard();
});
// 拖放：影片與字幕一起拖進來自動分
for (const eventName of ['dragenter', 'dragover']) {
  wizardEls.root?.addEventListener(eventName, (e) => { e.preventDefault(); wizardEls.root.classList.add('dragging'); });
}
for (const eventName of ['dragleave', 'drop']) {
  wizardEls.root?.addEventListener(eventName, (e) => { e.preventDefault(); wizardEls.root.classList.remove('dragging'); });
}
wizardEls.root?.addEventListener('drop', (e) => {
  const files = [...(e.dataTransfer?.files || [])];
  const media = files.filter((f) => /^(video|audio)\//.test(f.type) || /\.(mp4|mov|webm|mkv|mp3|wav|m4a)$/i.test(f.name));
  const subs = files.filter((f) => /\.srt$/i.test(f.name));
  const assign = (input, list) => {
    if (!input || !list.length) return;
    const dt = new DataTransfer();
    list.forEach((f) => dt.items.add(f));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };
  assign(els.fileInput, media);
  assign(els.alignedInput, subs);
  if (media.length || subs.length) {
    wizardEls.root.classList.add('drop-success');
    setTimeout(() => wizardEls.root.classList.remove('drop-success'), 900);
    showMicroToast(`放好了，影片${media.length}支、字幕${subs.length}份`);
  } else showMicroToast('這個檔案格式不支援，放影片或SRT字幕');
  setTimeout(syncWizard, 300);
});
els.fileInput?.addEventListener('change', () => setTimeout(syncWizard, 100));
els.alignedInput?.addEventListener('change', () => setTimeout(syncWizard, 300));
els.video?.addEventListener('loadedmetadata', syncWizard);

// ---------- 推薦切點與AI助手 ----------
let wizardCutManual = false;
function currentZhCues() {
  return state.alignedTracks.zh?.cues?.length ? state.alignedTracks.zh.cues : state.cues;
}
function currentRecommendation() {
  const zh = currentZhCues();
  if (!zh?.length) return null;
  const dur = Math.max(timelineDuration(), ...zh.map((c) => c.end));
  return recommendCut(zh, dur, { silences: state.silences });
}
function applyCut(cut, manual = false) {
  if (cut == null) return;
  wizardCutManual = manual;
  if (els.alignedCut) els.alignedCut.value = formatClock(cut);
  const input = $('cut-manual-input');
  if (input) input.value = formatClock(cut);
  renderCutRecommend();
  syncWizard();
}
function renderCutRecommend() {
  const box = $('cut-recommend');
  if (!box) return null;
  const rec = currentRecommendation();
  const show = Boolean(rec && wizardHasSubs() && (wizardBlock === 'slice' || wizardHasSubs()));
  box.hidden = !show;
  if (!show) return rec;
  // 預設就用推薦切點，使用者改過才保留手填
  if (!wizardCutManual && els.alignedCut && !els.alignedCut.value) els.alignedCut.value = formatClock(rec.cut);
  const chosen = els.alignedCut?.value ? parseClock(els.alignedCut.value) : rec.cut;
  $('cut-recommend-time').textContent = formatClock(chosen ?? rec.cut);
  $('cut-recommend-reason').textContent = wizardCutManual ? '這是妳自己改的切點' : rec.reason;
  $('cut-recommend-upper').textContent = rec.upperSummary;
  $('cut-recommend-lower').textContent = rec.lowerSummary;
  $('cut-recommend-lengths').textContent = `上集${formatClock(rec.upperDuration)}，${rec.upperCount}句，下集${formatClock(rec.lowerDuration)}，${rec.lowerCount}句，中英泰照同一個切點`;
  $('btn-use-cut').textContent = `用這個切點 ${formatClock(rec.cut)}`;
  // 候選切點清單，點了套用，也可自己改時間
  const listBox = $('cut-candidates');
  if (listBox) {
    listBox.innerHTML = '';
    const zh = currentZhCues();
    const candidates = cutCandidates(zh, rec.total, { silences: state.silences });
    const heading = document.createElement('p');
    heading.className = 'cut-candidates-head';
    heading.textContent = `候選切點${candidates.length}個，點一個套用，不滿意可自己改`;
    listBox.appendChild(heading);
    for (const cand of candidates) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cut-candidate' + (Math.abs((chosen ?? rec.cut) - cand.cut) < 1 ? ' is-chosen' : '');
      btn.setAttribute('aria-pressed', String(Math.abs((chosen ?? rec.cut) - cand.cut) < 1));
      const title = document.createElement('strong');
      title.textContent = `${cand.rank === 1 ? '最推薦 ' : ''}${formatClock(cand.cut)}`;
      const detail = document.createElement('span');
      detail.textContent = `上集${formatClock(cand.upperDuration)}，下集${formatClock(cand.lowerDuration)}，${cand.reason}`;
      btn.append(title, detail);
      btn.addEventListener('click', () => { applyCut(cand.cut, false); showMicroToast(`切點改成${formatClock(cand.cut)}`); });
      listBox.appendChild(btn);
    }
  }
  return rec;
}
$('btn-use-cut')?.addEventListener('click', () => {
  const rec = currentRecommendation();
  if (rec) applyCut(rec.cut, false);
  $('cut-manual-wrap').hidden = true;
});
$('btn-edit-cut')?.addEventListener('click', () => {
  const wrap = $('cut-manual-wrap');
  wrap.hidden = false;
  const rec = currentRecommendation();
  const input = $('cut-manual-input');
  if (input && !input.value && rec) input.value = formatClock(rec.cut);
  input?.focus(); input?.select();
});
$('cut-manual-input')?.addEventListener('change', (e) => {
  const cut = parseClock(e.target.value.trim());
  if (cut != null) applyCut(cut, true);
});
let assistantHistory = [];
let assistantLastTopic = '';
function assistantContext() {
  const rec = currentRecommendation();
  return {
    block: wizardBlock, hasVideo: Boolean(state.currentFile),
    tracks: state.alignedTracks, cueCount: state.cues.length,
    recommendation: rec, busy: state.autoRunning || state.transcribing || state.exportingVideo || state.completingFilm,
    error: els.alignedReport?.textContent?.includes('找不到') ? els.alignedReport.textContent.trim() : '',
    exportMode: state.exportMode, trimSilences: els.aiTrim?.checked !== false,
    fileName: state.currentFile?.name || state.importedName || '',
    duration: state.duration || timelineDuration(),
    introEnabled: els.introEnabled?.checked !== false,
    hasIntroImage: Boolean(state.introImage),
    assets: { image: Boolean(state.assets.image), music: Boolean(state.assets.musicFile), clips: state.assets.clips.length },
    issueCount: state.issues.length, chapterCount: state.chapters.length,
    progress: els.progressText?.textContent?.trim() || '',
    editorOpen: !document.body.classList.contains('wizard-mode'),
    tab: document.body.dataset.tab || '',
    lastTopic: assistantLastTopic, history: assistantHistory,
  };
}
function assistantSay(text, who = 'assistant') {
  const log = $('assistant-log');
  if (!log) return null;
  const p = document.createElement('p');
  p.className = `ai-assistant-msg ${who}`;
  p.textContent = text;
  log.appendChild(p);
  while (log.children.length > 24) log.firstChild.remove();
  p.scrollIntoView({ block: 'nearest' });
  return p;
}
function openEditorTab(tab) {
  if (document.body.classList.contains('wizard-mode')) wizardEls.toggle?.click();
  if (tab) setMobileTab(tab);
}

// ---------- 剪輯風格Skill：風格卡、套用、下載SKILL.md ----------
function renderStyleCard() {
  if (!els.styleCard) return;
  const profile = editingStyleProfile(state.cues);
  const lines = editingStyleSummary(profile);
  els.styleCard.innerHTML = '';
  const title = document.createElement('p');
  title.textContent = profile.learned ? `${profile.name}，已從參考字幕學好` : `${profile.name}，載入中`;
  els.styleCard.appendChild(title);
  const stats = document.createElement('div');
  stats.className = 'style-stats';
  const stat = (value, label) => {
    const span = document.createElement('span');
    const strong = document.createElement('strong'); strong.textContent = value;
    span.append(strong, ` ${label}`); stats.appendChild(span);
  };
  stat(`${profile.segmentation.avgChars}字`, '平均一句');
  stat(`${profile.segmentation.preferredMin}-${profile.segmentation.preferredMax}字`, '優先長度');
  stat(`${profile.glossaryCount}個`, '專有名詞');
  stat(`${profile.translationMemoryCount}句`, '翻譯記憶');
  els.styleCard.appendChild(stats);
  for (const line of lines.slice(1)) {
    const p = document.createElement('p'); p.textContent = line; els.styleCard.appendChild(p);
  }
  if (els.btnApplyStyle) els.btnApplyStyle.disabled = !state.cues.length || state.autoRunning || state.transcribing || state.translating;
}
function applyStyleProfile() {
  if (!state.cues.length) { if (els.styleStatus) els.styleStatus.textContent = '先放影片產生字幕，或匯入字幕再套用風格'; return null; }
  pushUndo('套用剪輯風格');
  const result = applyEditingStyle(state.cues, glossary(), userRules());
  state.cues = result.cues;
  state.issues = [
    ...detectIssues(state.cues, glossary()),
    ...translationCheckIssues(state.cues, translationTargets(), glossaryEntries()),
  ];
  if (els.styleStatus) els.styleStatus.textContent = result.summary;
  setCueStatus(result.summary);
  setProgress(result.summary, 1);
  syncCurrentResult();
  renderAll();
  autosave();
  return result;
}
function downloadStyleSkill() {
  const file = editingStyleSkillMarkdown(editingStyleProfile(state.cues));
  download(new Blob([file.text], { type: 'text/markdown;charset=utf-8' }), file.filename);
  if (els.styleStatus) els.styleStatus.textContent = `已下載${file.filename}，給其他AI看就能照這個風格剪`;
  return file;
}
els.btnApplyStyle?.addEventListener('click', () => applyStyleProfile());
els.btnDownloadSkill?.addEventListener('click', () => downloadStyleSkill());

function downloadPowerDirectorMcpFile() {
  const rec = currentRecommendation();
  const cut = els.alignedCut?.value ? parseClock(els.alignedCut.value) : rec?.cut;
  const file = powerDirectorMcpInstructionFile({
    fileName: state.currentFile?.name || state.importedName || '影片',
    cut, exportMode: state.exportMode,
  });
  download(new Blob([file.text], { type: 'text/markdown;charset=utf-8' }), file.filename);
  return file;
}
function applyAssistantAction(action, quiet = false) {
  if (!action) return;
  const clickIfReady = (el, tab, missingText) => {
    openEditorTab(tab);
    if (el && !el.disabled) el.click();
    else if (!quiet) assistantSay(missingText);
  };
  if (action.id === 'use-cut') applyCut(action.cut ?? currentRecommendation()?.cut, false);
  else if (action.id === 'edit-cut') $('btn-edit-cut')?.click();
  else if (action.id === 'trim-off' || action.id === 'trim-on') {
    if (els.aiTrim) els.aiTrim.checked = action.id === 'trim-on';
    if (state.aiEditPlan) renderAiPlan();
    if (!quiet) assistantSay(action.id === 'trim-on' ? '已改成剪停頓' : '已改成不要剪停頓');
  } else if (action.id === 'separate') els.btnModeSeparate?.click();
  else if (action.id === 'together') els.btnModeTogether?.click();
  else if (action.id === 'intro-off' || action.id === 'intro-on') {
    if (els.introEnabled) els.introEnabled.checked = action.id === 'intro-on';
  } else if (['block-caption','block-slice','block-subtitle','block-both'].includes(action.id)) selectEntry(action.id === 'block-caption' ? 'caption' : 'slice');
  else if (action.id === 'pick-subs') els.alignedInput?.click();
  else if (action.id === 'pick-video') els.fileInput?.click();
  else if (action.id === 'finish') wizardEls.finish?.click();
  else if (action.id === 'ask') askAssistant(action.q);
  else if (action.id === 'ask-cut') askAssistant('切哪裡好');
  else if (action.id === 'ask-status') askAssistant('現在怎麼了');
  else if (action.id === 'ask-how') askAssistant('怎麼操作');
  else if (action.id === 'apply-style') { openEditorTab('material'); const r = applyStyleProfile(); if (!quiet) assistantSay(r ? r.summary : '先放影片或字幕，我再幫妳套用風格'); }
  else if (action.id === 'download-skill') { downloadStyleSkill(); if (!quiet) assistantSay('Skill下載好了，裡面有斷句、去贅詞、詞庫、切段與匯出規格'); }
  else if (action.id === 'open-editor') openEditorTab(action.tab);
  else if (action.id === 'ai-edit') { openEditorTab('material'); renderAiPlan(); }
  else if (action.id === 'ai-intro') clickIfReady(els.btnAiIntro, 'material', '片頭區在素材裡，點AI產生片頭片尾就好');
  else if (action.id === 'preview-intro') clickIfReady(els.btnPreviewIntro, 'material', '片頭區在素材裡，點預覽就好');
  else if (action.id === 'thumbnail') clickIfReady(els.btnThumbnail, 'material', '封面按鈕在素材的片頭片尾區');
  else if (action.id === 'translate') clickIfReady(els.btnTranslate, 'material', '先放中文SRT或產生中文子幕，再勾中英或中泰就能翻譯');
  else if (action.id === 'natural') clickIfReady($('btn-natural'), 'proof', '先放字幕或產生字幕，才能自然斷句');
  else if (action.id === 'issues') clickIfReady($('btn-detect-issues'), 'review', '先放字幕，再產生確認清單');
  else if (action.id === 'chapters') clickIfReady($('btn-chapters'), 'review', '先放字幕，再產生章節');
  else if (action.id === 'summary') clickIfReady(els.btnSummary, 'review', '先放字幕，再產生摘要');
  else if (action.id === 'sync-auto') clickIfReady(els.btnSyncAuto, 'export', '先放影片和字幕，才能自動對齊聲音');
  else if (action.id === 'export-srt') clickIfReady($('btn-export-srt'), 'export', '還沒有字幕可下載，先放字幕或產生字幕');
  else if (action.id === 'pd-mcp-download') {
    const file = downloadPowerDirectorMcpFile();
    if (!quiet) assistantSay(`指令檔下載好了，${file.filename}，帶到裝有威力導演和MCP server的Windows電腦，貼給支援MCP的AI工具照著做`);
  }
  syncWizard();
}
async function askAssistant(question) {
  const q = String(question || '').trim();
  if (!q) return;
  assistantSay(q, 'user');
  const zh = currentZhCues();
  const dur = zh?.length ? Math.max(timelineDuration(), ...zh.map((c) => c.end)) : timelineDuration();
  // 規則與功能知識優先，答不出來的一般聊天才問雲端
  const reply = assistantReply(q, zh, dur, assistantContext());
  assistantSay(reply.text);
  assistantHistory.push({ role: 'user', text: q }, { role: 'assistant', text: reply.text });
  assistantHistory = assistantHistory.slice(-8);
  if (reply.topic && reply.topic !== 'unknown') assistantLastTopic = reply.topic;
  // 明確指令直接套用，不用再按一次同名按鈕
  if (reply.action === 'set-cut') applyCut(reply.actions.find((a) => a.id === 'use-cut')?.cut, true);
  else if (['trim-off', 'trim-on', 'separate', 'together', 'intro-off', 'intro-on'].includes(reply.action)) {
    applyAssistantAction({ id: reply.action }, true);
  }
  const box = $('assistant-actions');
  if (box) {
    box.innerHTML = '';
    for (const action of reply.actions || []) {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.textContent = action.label;
      btn.addEventListener('click', () => applyAssistantAction(action));
      box.appendChild(btn);
    }
  }
  if (reply.needsCloud && cloudBase()) {
    const typing = assistantSay('我想一下', 'assistant typing');
    try {
      const data = await cloudFetch('/generate', {
        prompt: q, state: scanPageState(assistantContext()), history: assistantHistory.slice(0, -2),
      });
      const extra = String(data?.text || data?.answer || '').trim();
      if (typing) typing.remove();
      if (extra) {
        const clean = basicSimplifiedToTraditional(extra);
        assistantSay(clean);
        assistantHistory.push({ role: 'assistant', text: clean });
        assistantHistory = assistantHistory.slice(-8);
      }
    } catch {
      // 雲端沒部署或額度用完就保留規則回答，不假裝雲端有回
      if (typing) typing.remove();
    }
  }
  renderCutRecommend();
}
document.querySelectorAll('[data-assistant-q]').forEach((btn) => {
  btn.addEventListener('click', () => askAssistant(btn.dataset.assistantQ));
});
$('assistant-form')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('assistant-input');
  askAssistant(input.value);
  input.value = '';
});
// 威力導演MCP區，網站不能直接控制本機威力導演，只產生指令檔
if ($('pd-mcp-guide')) $('pd-mcp-guide').textContent = powerDirectorMcpGuide();
$('btn-pd-mcp-download')?.addEventListener('click', () => {
  const file = downloadPowerDirectorMcpFile();
  const note = $('pd-mcp-status');
  if (note) note.textContent = `已下載${file.filename}，帶到裝有威力導演和MCP server的Windows電腦使用`;
});
$('btn-pd-mcp-ask')?.addEventListener('click', () => {
  const box = document.querySelector('.ai-assistant');
  if (box) box.open = true;
  askAssistant('威力導演MCP怎麼裝');
});

selectEntry('caption');
setInterval(() => { syncWizard(); renderCutRecommend(); }, 700);
syncWizard();

/* 可拖分隔線：預覽／逐字稿寬度、時間軸高度，記在瀏覽器 */
const LAYOUT_KEY = 'ai-subtitle:layout';
const LAYOUT_DEFAULT = { inspector: 420, timeline: 184 };
function clampLayout(v) {
  return {
    inspector: Math.round(Math.min(640, Math.max(300, Number(v?.inspector) || LAYOUT_DEFAULT.inspector))),
    timeline: Math.round(Math.min(360, Math.max(128, Number(v?.timeline) || LAYOUT_DEFAULT.timeline))),
  };
}
let layout = (() => { try { return clampLayout(JSON.parse(localStorage.getItem(LAYOUT_KEY) || 'null')); } catch { return { ...LAYOUT_DEFAULT }; } })();
function applyLayout(save = false) {
  layout = clampLayout(layout);
  document.documentElement.style.setProperty('--inspector-w', `${layout.inspector}px`);
  document.documentElement.style.setProperty('--timeline-h', `${layout.timeline}px`);
  $('splitter-v')?.setAttribute('aria-valuenow', String(layout.inspector));
  $('splitter-h')?.setAttribute('aria-valuenow', String(layout.timeline));
  if (save) { try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout)); } catch {} }
  drawWaveform();
}
function resetLayout() {
  layout = { ...LAYOUT_DEFAULT };
  try { localStorage.removeItem(LAYOUT_KEY); } catch {}
  applyLayout();
}
function bindSplitter(id, axis) {
  const el = $(id);
  if (!el) return;
  el.addEventListener('pointerdown', (e) => {
    if (window.innerWidth <= 900) return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    el.classList.add('dragging');
    document.body.classList.add('layout-dragging');
    const startX = e.clientX, startY = e.clientY, start = { ...layout };
    const move = (ev) => {
      if (axis === 'v') layout.inspector = start.inspector - (ev.clientX - startX);
      else layout.timeline = start.timeline - (ev.clientY - startY);
      applyLayout();
    };
    const up = () => {
      el.classList.remove('dragging');
      document.body.classList.remove('layout-dragging');
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      applyLayout(true);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  });
  el.addEventListener('dblclick', resetLayout);
  el.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 24 : 8;
    if (axis === 'v' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { layout.inspector += e.key === 'ArrowLeft' ? step : -step; }
    else if (axis === 'h' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { layout.timeline += e.key === 'ArrowUp' ? step : -step; }
    else return;
    e.preventDefault();
    applyLayout(true);
  });
}
bindSplitter('splitter-v', 'v');
bindSplitter('splitter-h', 'h');
$('btn-reset-layout')?.addEventListener('click', resetLayout);
applyLayout();

// ---------- 指令面板、時間註記、專案檔（借WeftCut、Concat、Orkas-VideoStudio概念） ----------
let paletteOpen = false;
let paletteItems = [];
let paletteActive = 0;
function seekToTime(time, play = true) {
  if (els.video.src) {
    els.video.currentTime = Math.max(0, Number(time) || 0);
    if (play) els.video.play().catch(() => {});
  }
  drawWaveform();
}
function saveTacks() {
  try { localStorage.setItem('ai-subtitle:tacks', JSON.stringify(state.tacks)); } catch {}
}
function renderTacks() {
  if (!els.tackList) return;
  els.tackList.innerHTML = '';
  if (!state.tacks.length) {
    const p = document.createElement('p');
    p.className = 'note';
    p.textContent = '還沒有註記，播到要提醒的地方按加註記';
    els.tackList.appendChild(p);
    return;
  }
  for (const tack of state.tacks) {
    const row = document.createElement('div');
    row.className = 'tack-row';
    const jump = document.createElement('button');
    jump.type = 'button'; jump.className = 'tack-jump';
    const time = document.createElement('span');
    time.className = 'tack-time'; time.textContent = formatClock(tack.time);
    const label = document.createElement('span');
    label.textContent = tack.text;
    jump.append(time, label);
    jump.addEventListener('click', () => seekToTime(tack.time));
    const del = document.createElement('button');
    del.type = 'button'; del.className = 'tack-delete'; del.textContent = '刪除';
    del.setAttribute('aria-label', `刪除註記${tack.text}`);
    del.addEventListener('click', () => {
      state.tacks = removeTack(state.tacks, tack.id);
      saveTacks(); renderTacks(); drawWaveform();
      if (els.tackStatus) els.tackStatus.textContent = `註記已刪除，還剩${state.tacks.length}個`;
    });
    row.append(jump, del);
    els.tackList.appendChild(row);
  }
}
function addTackAtCurrent() {
  const cue = currentCue();
  const result = addTack(state.tacks, {
    time: els.video.currentTime || cue?.start || 0,
    text: els.tackText?.value || '',
    cueText: cue?.text || '',
  });
  if (!result.tack) {
    if (els.tackStatus) els.tackStatus.textContent = '先打註記文字，或播到有字幕的地方再加';
    els.tackText?.focus();
    return null;
  }
  state.tacks = result.tacks;
  saveTacks(); renderTacks(); drawWaveform();
  if (els.tackText) els.tackText.value = '';
  if (els.tackStatus) els.tackStatus.textContent = `已在${formatClock(result.tack.time)}加註記，共${state.tacks.length}個，點註記可跳播`;
  return result.tack;
}
els.btnAddTack?.addEventListener('click', addTackAtCurrent);
els.tackText?.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') { event.preventDefault(); addTackAtCurrent(); }
});
function openTackEditor() {
  openEditorTab('proof');
  const timeline = document.querySelector('.workspace-timeline');
  if (timeline) timeline.open = true;
  const cue = currentCue();
  if (els.tackText && !els.tackText.value && cue?.text) els.tackText.value = cue.text;
  els.tackText?.focus();
  els.tackText?.select();
  drawWaveform();
}
function currentProjectInput() {
  const rec = currentRecommendation();
  const cut = els.alignedCut?.value ? parseClock(els.alignedCut.value) : rec?.cut;
  return {
    fileName: state.currentFile?.name || state.importedName || '字幕',
    cues: state.cues, originalCues: state.originalCues, tacks: state.tacks,
    subtitleStyle: {
      preset: els.subPreset?.value, size: Number(els.subSize?.value),
      position: els.subPosition?.value, color: els.subColor?.value,
      noPunctuation: els.subNoPunct?.checked,
    },
    exportMode: state.exportMode, cut,
    intro: {
      enabled: els.introEnabled?.checked !== false,
      title: els.introTitle?.value || '', subtitle: els.introSubtitle?.value || '',
      outro: els.outroText?.value || '', brand: els.brandName?.value || 'AI字幕',
      layers: state.introLayers, effectLevel: state.effectLevel, templateId: state.templateId,
    },
    rules: {
      glossary: els.glossary.value, deleteWords: els.deleteWords.value,
      replaceRules: els.replaceRules.value,
    },
  };
}
function exportProjectFile() {
  const file = projectFileDownload(currentProjectInput());
  download(new Blob([file.text], { type: 'application/json;charset=utf-8' }), file.filename);
  const msg = `專案檔已下載，${file.project.cues.length}句字幕、${file.project.tacks.length}個註記，可交給AI接手`;
  if (els.projectStatus) els.projectStatus.textContent = msg;
  setCueStatus(msg);
  return file;
}
async function importProjectFile(file) {
  if (!file) return;
  const parsed = parseProjectFile(await file.text());
  if (!parsed.ok) {
    if (els.projectStatus) els.projectStatus.textContent = parsed.error;
    setCueStatus(parsed.error);
    return;
  }
  const project = parsed.project;
  pushUndo('匯入專案檔');
  state.cues = project.cues;
  state.originalCues = project.originalCues;
  state.tacks = project.tacks;
  saveTacks();
  if (project.subtitleStyle.preset && els.subPreset) els.subPreset.value = project.subtitleStyle.preset;
  if (els.subSize) els.subSize.value = project.subtitleStyle.size;
  if (els.subPosition) els.subPosition.value = project.subtitleStyle.position;
  if (els.subColor) els.subColor.value = project.subtitleStyle.color;
  if (els.subNoPunct) els.subNoPunct.checked = project.subtitleStyle.noPunctuation;
  setExportMode(project.exportMode);
  if (project.cut && els.alignedCut) els.alignedCut.value = formatClock(project.cut);
  if (els.introEnabled) els.introEnabled.checked = project.intro.enabled;
  if (els.introTitle) els.introTitle.value = project.intro.title;
  if (els.introSubtitle) els.introSubtitle.value = project.intro.subtitle;
  if (els.outroText) els.outroText.value = project.intro.outro;
  if (els.brandName) els.brandName.value = project.intro.brand;
  state.introLayers = normalizeIntroLayers(project.intro.layers);
  state.effectLevel = normalizeEffectLevel(project.intro.effectLevel);
  state.templateId = project.intro.templateId || '';
  saveIntroPrefs(); syncIntroLayerControls(); renderIntroLayerPreview(); renderTemplateLibrary();
  if (project.rules.glossary) els.glossary.value = project.rules.glossary;
  if (project.rules.deleteWords) els.deleteWords.value = project.rules.deleteWords;
  if (project.rules.replaceRules) els.replaceRules.value = project.rules.replaceRules;
  state.importedName = project.fileName;
  refreshTranslationIssues();
  openEditorTab('proof');
  renderAll(); applyOverlayStyle(); drawWaveform(); autosave(); syncWizard();
  const msg = `專案檔已還原，${project.cues.length}句字幕、${project.tacks.length}個註記，可按復原回到匯入前`;
  if (els.projectStatus) els.projectStatus.textContent = msg;
  setCueStatus(msg);
}
els.btnExportProject?.addEventListener('click', exportProjectFile);
els.projectInput?.addEventListener('change', () => {
  importProjectFile(els.projectInput.files?.[0]);
  els.projectInput.value = '';
});
function runPaletteCommand(id) {
  const clickReady = (el, tab, missing) => {
    openEditorTab(tab);
    if (el && !el.disabled) el.click();
    else setCueStatus(missing);
  };
  if (id === 'complete-film') {
    if (els.btnAuto && !els.btnAuto.disabled) els.btnAuto.click();
    else { openEditorTab('material'); setCueStatus('先放影片或字幕，才能完成一部片'); }
  } else if (id === 'natural') clickReady($('btn-natural'), 'proof', '先放字幕或產生字幕，才能自然斷句');
  else if (id === 'filler') clickReady(els.btnFillerOneClick, 'proof', '沒有可刪的贅詞，或還沒有字幕');
  else if (id === 'issues') clickReady($('btn-detect-issues'), 'review', '先放字幕，再產生確認清單');
  else if (id === 'chapters') clickReady($('btn-chapters'), 'review', '先放字幕，再產生章節');
  else if (id === 'summary') clickReady(els.btnSummary, 'review', '先放字幕，再產生摘要');
  else if (id === 'apply-style') { openEditorTab('material'); applyStyleProfile(); }
  else if (id === 'download-skill') downloadStyleSkill();
  else if (id === 'export-srt') clickReady($('btn-export-srt'), 'export', '還沒有字幕可下載，先放字幕或產生字幕');
  else if (id === 'export-tab') openEditorTab('export');
  else if (id === 'ai-intro') clickReady(els.btnAiIntro, 'material', '片頭區在素材裡，點AI產生片頭片尾就好');
  else if (id === 'preview-intro') clickReady(els.btnPreviewIntro, 'material', '片頭區在素材裡，點預覽就好');
  else if (id === 'thumbnail') clickReady(els.btnThumbnail, 'material', '封面按鈕在素材的片頭片尾區');
  else if (id === 'add-tack') openTackEditor();
  else if (id === 'export-project') { openEditorTab('export'); exportProjectFile(); }
  else if (id === 'import-project') { openEditorTab('export'); els.projectInput?.click(); }
  else if (id === 'translate') clickReady(els.btnTranslate, 'material', '先放中文SRT或產生中文字幕，再勾中英或中泰');
  else if (id === 'ai-edit') { openEditorTab('material'); renderAiPlan(); }
  else if (id === 'undo') els.btnUndo?.click();
}
function renderCommandPalette() {
  if (!els.commandPaletteList) return;
  paletteItems = searchCommandPalette(els.commandPaletteInput?.value || '', state.cues, state.tacks);
  paletteActive = Math.min(paletteActive, Math.max(0, paletteItems.length - 1));
  els.commandPaletteList.innerHTML = '';
  if (!paletteItems.length) {
    const p = document.createElement('p');
    p.className = 'note command-palette-empty';
    p.textContent = '找不到，換個字試試，或搜字幕裡的詞';
    els.commandPaletteList.appendChild(p);
    return;
  }
  paletteItems.forEach((item, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `command-palette-item${i === paletteActive ? ' active' : ''}`;
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', String(i === paletteActive));
    const label = document.createElement('strong');
    label.textContent = item.label;
    const hint = document.createElement('span');
    hint.textContent = item.hint;
    btn.append(label, hint);
    btn.addEventListener('mouseenter', () => { paletteActive = i; renderCommandPalette(); });
    btn.addEventListener('click', () => choosePaletteItem(item));
    els.commandPaletteList.appendChild(btn);
  });
  els.commandPaletteList.children[paletteActive]?.scrollIntoView({ block: 'nearest' });
}
function choosePaletteItem(item) {
  if (!item) return;
  closeCommandPalette();
  if (item.kind === 'cue') {
    openEditorTab('proof');
    seekToTime(item.start);
    focusCueTextarea(item.index, null, false);
  } else if (item.kind === 'tack') {
    openEditorTab('proof');
    const timeline = document.querySelector('.workspace-timeline');
    if (timeline) timeline.open = true;
    seekToTime(item.start);
  } else runPaletteCommand(item.id);
}
function openCommandPalette() {
  if (!els.commandPalette) return;
  paletteOpen = true;
  paletteActive = 0;
  els.commandPalette.hidden = false;
  if (els.commandPaletteInput) els.commandPaletteInput.value = '';
  renderCommandPalette();
  els.commandPaletteInput?.focus();
}
function closeCommandPalette() {
  paletteOpen = false;
  if (els.commandPalette) els.commandPalette.hidden = true;
}
els.btnCommandPalette?.addEventListener('click', openCommandPalette);
els.commandPalette?.addEventListener('click', (event) => {
  if (event.target === els.commandPalette) closeCommandPalette();
});
els.commandPaletteInput?.addEventListener('input', () => { paletteActive = 0; renderCommandPalette(); });
els.commandPaletteInput?.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    if (!paletteItems.length) return;
    paletteActive = (paletteActive + (event.key === 'ArrowDown' ? 1 : -1) + paletteItems.length) % paletteItems.length;
    renderCommandPalette();
  } else if (event.key === 'Enter') {
    event.preventDefault();
    choosePaletteItem(paletteItems[paletteActive]);
  } else if (event.key === 'Escape') {
    event.preventDefault();
    closeCommandPalette();
  }
});
renderTacks();
