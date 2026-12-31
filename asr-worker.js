// 語音辨識 Web Worker：瀏覽器本機執行Whisper，影片與音檔不離開這台電腦
// 加速：優先Transformers.js v3 WebGPU，失敗退WASM，再失敗退v2量化版
// 模型第一次下載後存瀏覽器快取，之後不重下載

let transcriber = null;
let loadedModel = '';
let loadedDevice = '';

async function loadModel(model, onProgress) {
  if (transcriber && loadedModel === model) return loadedDevice;
  const attempts = [];
  if (typeof navigator !== 'undefined' && navigator.gpu) attempts.push({ version: 3, device: 'webgpu' });
  attempts.push({ version: 3, device: 'wasm' }, { version: 2, device: 'wasm' });
  let lastError = null;
  for (const attempt of attempts) {
    try {
      if (attempt.version === 3) {
        const { pipeline, env } = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.2');
        env.allowLocalModels = false;
        env.useBrowserCache = true;
        transcriber = await pipeline('automatic-speech-recognition', model, {
          device: attempt.device,
          dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' },
          progress_callback: onProgress,
        });
      } else {
        const { pipeline, env } = await import('https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2');
        env.allowLocalModels = false;
        env.useBrowserCache = true;
        transcriber = await pipeline('automatic-speech-recognition', model, {
          quantized: true,
          progress_callback: onProgress,
        });
      }
      loadedModel = model;
      loadedDevice = attempt.device;
      return loadedDevice;
    } catch (err) {
      lastError = err;
      transcriber = null;
    }
  }
  throw lastError || new Error('模型載入失敗');
}

self.onmessage = async (event) => {
  const msg = event.data;
  if (msg.type !== 'transcribe') return;
  const { model, audio, blockSeconds = 120, startBlock = 0, wordTimestamps = false, blocks: givenBlocks = null } = msg;
  try {
    self.postMessage({ type: 'status', text: '載入模型' });
    await loadModel(model, (p) => {
      if (p.status === 'progress' && p.file && p.file.endsWith('.onnx')) {
        self.postMessage({ type: 'model-progress', file: p.file, progress: p.progress || 0, loaded: p.loaded || 0, total: p.total || 0 });
      } else if (p.status === 'ready') {
        self.postMessage({ type: 'model-ready', device: loadedDevice });
      }
    });
    const rate = 16000;
    const blocks = Array.isArray(givenBlocks) && givenBlocks.length
      ? givenBlocks
      : Array.from({ length: Math.ceil(audio.length / (blockSeconds * rate)) }, (_, i) => ({
        start: i * blockSeconds, end: Math.min(audio.length / rate, (i + 1) * blockSeconds),
      }));
    const totalBlocks = blocks.length;
    for (let block = startBlock; block < totalBlocks; block++) {
      const seg = blocks[block];
      const from = Math.floor(seg.start * rate);
      const slice = audio.subarray(from, Math.min(audio.length, Math.ceil(seg.end * rate)));
      self.postMessage({
        type: 'block-start', block, totalBlocks,
        fromSec: seg.start, toSec: seg.end, partIndex: seg.partIndex, partCount: seg.partCount,
      });
      const out = await transcriber(slice, {
        language: 'chinese',
        task: 'transcribe',
        return_timestamps: wordTimestamps ? 'word' : true,
        chunk_length_s: 30,
        stride_length_s: 5,
      });
      const chunks = (out.chunks || []).map((c) => ({
        start: Math.min(seg.end, seg.start + Math.max(0, c.timestamp?.[0] ?? 0)),
        end: Math.min(seg.end, seg.start + Math.max(c.timestamp?.[1] ?? slice.length / rate, (c.timestamp?.[0] ?? 0) + 0.1)),
        text: (c.text || '').trim(),
      })).filter((c) => c.text);
      self.postMessage({ type: 'block-done', block, totalBlocks, chunks });
    }
    self.postMessage({ type: 'done', totalBlocks });
  } catch (err) {
    self.postMessage({ type: 'error', message: String(err && err.message ? err.message : err) });
  }
};
