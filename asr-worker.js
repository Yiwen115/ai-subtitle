// 語音辨識 Web Worker：在瀏覽器本機執行 Whisper，影片與音檔不離開這台電腦
// 第一次使用會從 Hugging Face 下載模型並存進瀏覽器快取，之後不用重抓
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2';

env.allowLocalModels = false;
env.useBrowserCache = true;

let transcriber = null;
let loadedModel = '';

async function loadModel(model) {
  if (transcriber && loadedModel === model) return;
  transcriber = await pipeline('automatic-speech-recognition', model, {
    quantized: true,
    progress_callback: (p) => {
      if (p.status === 'progress' && p.file && p.file.endsWith('.onnx')) {
        self.postMessage({ type: 'model-progress', file: p.file, progress: p.progress || 0, loaded: p.loaded || 0, total: p.total || 0 });
      } else if (p.status === 'ready') {
        self.postMessage({ type: 'model-ready' });
      }
    },
  });
  loadedModel = model;
}

self.onmessage = async (event) => {
  const msg = event.data;
  if (msg.type !== 'transcribe') return;
  const { model, audio, blockSeconds = 120, startBlock = 0, wordTimestamps = false } = msg;
  try {
    self.postMessage({ type: 'status', text: '載入辨識模型中，第一次會下載模型並存進瀏覽器快取' });
    await loadModel(model);
    const rate = 16000;
    const totalBlocks = Math.ceil(audio.length / (blockSeconds * rate));
    for (let block = startBlock; block < totalBlocks; block++) {
      const from = block * blockSeconds * rate;
      const slice = audio.subarray(from, Math.min(audio.length, from + blockSeconds * rate));
      self.postMessage({
        type: 'block-start', block, totalBlocks,
        fromSec: from / rate, toSec: (from + slice.length) / rate,
      });
      const out = await transcriber(slice, {
        language: 'chinese',
        task: 'transcribe',
        return_timestamps: wordTimestamps ? 'word' : true,
        chunk_length_s: 30,
        stride_length_s: 5,
      });
      const chunks = (out.chunks || []).map((c) => ({
        start: (c.timestamp?.[0] ?? 0) + from / rate,
        end: (c.timestamp?.[1] ?? slice.length / rate) + from / rate,
        text: (c.text || '').trim(),
      })).filter((c) => c.text);
      self.postMessage({ type: 'block-done', block, totalBlocks, chunks });
    }
    self.postMessage({ type: 'done', totalBlocks });
  } catch (err) {
    self.postMessage({ type: 'error', message: String(err && err.message ? err.message : err) });
  }
};
