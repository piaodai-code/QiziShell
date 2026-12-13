/**
 * Mac Apple Silicon local STT via Qwen3-ASR 1.7B (mlx-audio).
 * Installs to userData/stt/ (venv, models, optional ffmpeg).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const https = require('https');
const http = require('http');

const STT_ENGINE = 'qwen3-asr-1.7b';
const STT_MODEL = 'mlx-community/Qwen3-ASR-1.7B-8bit';
const MIN_PYTHON_MINOR = 11;
const READY_FILENAME = 'READY.json';
const DEFAULT_STT_CLOUD_URL = 'https://api.openai.com/v1';
const DEFAULT_STT_CLOUD_MODEL = 'gpt-4o-mini-transcribe';

function ffmpegReleaseUrl(arch = process.arch) {
  const cpu = arch === 'x64' ? 'amd64' : 'arm64';
  return `https://ffmpeg.martin-riedl.de/redirect/latest/macos/${cpu}/release/ffmpeg.zip`;
}

function resolveHttpLocation(currentUrl, location) {
  return new URL(location, currentUrl).href;
}

function normalizeSttProvider(value) {
  return value === 'cloud' ? 'cloud' : 'local';
}

function normalizeSttCloudUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    parsed.hash = '';
    return parsed.toString().replace(/\/$/, '');
  } catch {
    return '';
  }
}

function normalizeSttCloudModel(value) {
  const model = String(value || '').trim();
  if (!model || model.length > 120) return '';
  if (!/^[\w.@:/-]+$/.test(model)) return '';
  return model;
}

function cloudTranscriptionEndpoint(value) {
  const plan = cloudRequestPlan(value);
  return plan?.endpoint || '';
}

function cloudRequestPlan(value) {
  const url = normalizeSttCloudUrl(value);
  if (!url) return null;
  let pathname = '';
  try {
    pathname = new URL(url).pathname.replace(/\/$/, '');
  } catch {
    return null;
  }
  if (/\/multimodal-generation\/generation$/i.test(pathname)) {
    return { kind: 'dashscope-asr', endpoint: url };
  }
  if (/\/audio\/transcriptions$/i.test(pathname)) {
    return { kind: 'openai', endpoint: url };
  }
  return { kind: 'openai', endpoint: `${url}/audio/transcriptions` };
}

function audioFormatForFile(filePath) {
  const ext = path.extname(String(filePath || '')).replace(/^\./, '').toLowerCase();
  if (ext === 'mp3') return 'mp3';
  if (ext === 'wav') return 'wav';
  if (ext === 'mp4' || ext === 'm4a') return 'm4a';
  if (ext === 'opus' || ext === 'ogg' || ext === 'webm') return 'opus';
  return ext || 'wav';
}

/** @type {import('electron').App | null} */
let electronApp = null;
/** @type {boolean} */
let installInProgress = false;
/** @type {null | { proc: import('child_process').ChildProcess, buf: string, pending: Array<{ resolve: Function, reject: Function }>, ready: Promise<void>, resolveReady: Function | null, rejectReady: Function | null, settled: boolean }} */
let asrWorker = null;

const INSTALL_COMPONENTS = [
  {
    id: 'python-deps',
    label: 'mlx-audio 运行库（Qwen3-ASR）',
    sizeLabel: '约 400 MB – 800 MB',
  },
  {
    id: 'model',
    label: 'Qwen3-ASR 1.7B（8-bit，中英混说、带标点）',
    sizeLabel: '约 2.5 GB',
  },
  {
    id: 'ffmpeg',
    label: 'ffmpeg 音频工具（系统未安装时自动下载）',
    sizeLabel: '约 45 MB',
  },
];

function initSttManager(app) {
  electronApp = app;
}

function getSttRoot() {
  if (!electronApp) throw new Error('STT manager not initialized');
  return path.join(electronApp.getPath('userData'), 'stt');
}

function getReadyPath() {
  return path.join(getSttRoot(), READY_FILENAME);
}

function readReadyMeta() {
  try {
    return JSON.parse(fs.readFileSync(getReadyPath(), 'utf8'));
  } catch {
    return null;
  }
}

function getPlatformSupport() {
  if (process.platform !== 'darwin') {
    return { supported: false, reason: 'not-mac', message: '语音识别目前仅支持 macOS。' };
  }
  if (process.arch !== 'arm64') {
    return {
      supported: false,
      reason: 'intel-mac',
      message: 'Intel 芯片 Mac 不支持本地语音识别（需 Apple Silicon M 系列）。',
    };
  }
  const release = os.release();
  const darwinMajor = Number.parseInt(release.split('.')[0], 10);
  if (Number.isFinite(darwinMajor) && darwinMajor < 23) {
    return {
      supported: false,
      reason: 'macos-old',
      message: '需要 macOS 14 Sonoma 或更高版本。',
    };
  }
  return { supported: true, reason: null, message: null };
}

function getVenvPython() {
  return path.join(getSttRoot(), 'venv', 'bin', 'python3');
}

function getVenvPip() {
  return path.join(getSttRoot(), 'venv', 'bin', 'pip3');
}

function getBundledFfmpeg() {
  return path.join(getSttRoot(), 'bin', 'ffmpeg');
}

function trimProcessOutput(text, maxLen = 12000) {
  const raw = String(text || '');
  if (raw.length <= maxLen) return raw;
  return raw.slice(-maxLen);
}

function formatProcessError(stderr, stdout, fallback) {
  const combined = trimProcessOutput(`${stderr || ''}\n${stdout || ''}`).trim();
  if (!combined) return fallback;
  const lines = combined.split('\n').map((l) => l.trim()).filter(Boolean);
  const hfLine = lines.find((l) => /RepositoryNotFoundError|401 Client Error|404 Client Error/i.test(l));
  if (hfLine) return hfLine;
  const errLine = [...lines].reverse().find((l) => /Error|Exception|failed|invalid/i.test(l));
  if (errLine) return errLine;
  return lines.slice(-3).join('\n');
}

function runProcess(cmd, args, options = {}) {
  return new Promise((resolve, reject) => {
    const proc = spawn(cmd, args, {
      ...options,
      env: { ...process.env, ...(options.env || {}) },
    });
    let stdout = '';
    let stderr = '';
    proc.stdout?.on('data', (chunk) => {
      stdout += chunk.toString();
      if (options.onStdout) options.onStdout(chunk.toString());
    });
    proc.stderr?.on('data', (chunk) => {
      stderr += chunk.toString();
      if (options.onStderr) options.onStderr(chunk.toString());
    });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve({ stdout, stderr });
      else {
        reject(new Error(formatProcessError(stderr, stdout, `${cmd} exited with code ${code}`)));
      }
    });
  });
}

function commandExists(cmd) {
  return new Promise((resolve) => {
    const proc = spawn('which', [cmd]);
    proc.on('close', (code) => resolve(code === 0));
    proc.on('error', () => resolve(false));
  });
}

function pythonMeetsMinimum(text) {
  const match = String(text || '').match(/Python\s+(\d+)\.(\d+)/i);
  if (!match) return false;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  return major > 3 || (major === 3 && minor >= MIN_PYTHON_MINOR);
}

async function findSystemPython3() {
  const names = ['python3.13', 'python3.12', 'python3.11', 'python3'];
  const prefixes = ['', '/opt/homebrew/bin/', '/usr/local/bin/', '/usr/bin/'];
  const candidates = [];
  for (const name of names) {
    for (const prefix of prefixes) candidates.push(`${prefix}${name}`);
  }
  for (const cmd of candidates) {
    try {
      const result = await runProcess(cmd, ['--version']);
      if (pythonMeetsMinimum(`${result.stdout}\n${result.stderr}`)) return cmd;
    } catch {
      // try next
    }
  }
  return null;
}

function downloadFile(url, destPath, onProgress, redirectsLeft = 5) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(destPath);
    const request = (url.startsWith('https') ? https : http).get(url, {
      headers: { 'User-Agent': 'QiziShell' },
    }, (response) => {
      const status = response.statusCode || 0;
      if (status >= 300 && status < 400 && response.headers.location) {
        response.resume();
        file.close();
        fs.unlink(destPath, () => {});
        if (redirectsLeft <= 0) {
          reject(new Error('下载失败，重定向次数过多'));
          return;
        }
        const nextUrl = resolveHttpLocation(url, response.headers.location);
        downloadFile(nextUrl, destPath, onProgress, redirectsLeft - 1).then(resolve).catch(reject);
        return;
      }
      if (status !== 200) {
        response.resume();
        file.close();
        fs.unlink(destPath, () => {});
        reject(new Error(`下载失败 HTTP ${status}`));
        return;
      }
      const total = Number.parseInt(response.headers['content-length'] || '0', 10);
      let received = 0;
      response.on('data', (chunk) => {
        received += chunk.length;
        if (onProgress && total > 0) onProgress(received / total);
      });
      response.pipe(file);
      file.on('finish', () => file.close(() => resolve(destPath)));
    });
    request.on('error', reject);
    file.on('error', reject);
  });
}

async function ensureFfmpeg(progress) {
  const bundled = getBundledFfmpeg();
  if (fs.existsSync(bundled)) {
    try {
      fs.chmodSync(bundled, 0o755);
    } catch {
      // ignore
    }
    return bundled;
  }
  if (await commandExists('ffmpeg')) {
    return 'ffmpeg';
  }

  progress?.({ stage: 'ffmpeg', message: '正在下载 ffmpeg…', percent: 50 });
  const binDir = path.join(getSttRoot(), 'bin');
  fs.mkdirSync(binDir, { recursive: true });
  const zipPath = path.join(binDir, 'ffmpeg.zip');

  await downloadFile(ffmpegReleaseUrl(), zipPath, (ratio) => {
    progress?.({ stage: 'ffmpeg', message: '正在下载 ffmpeg…', percent: Math.round(ratio * 100) });
  });

  await runProcess('unzip', ['-o', '-j', zipPath, '-d', binDir]);
  const extracted = path.join(binDir, 'ffmpeg');
  if (!fs.existsSync(extracted)) {
    throw new Error('ffmpeg 解压失败');
  }
  fs.chmodSync(extracted, 0o755);
  try {
    fs.unlinkSync(zipPath);
  } catch {
    // ignore
  }
  return extracted;
}

function buildSttEnv(ffmpegPath) {
  const sttRoot = getSttRoot();
  const env = {
    ...process.env,
    HF_HOME: path.join(sttRoot, 'hf-cache'),
    HF_HUB_CACHE: path.join(sttRoot, 'hf-cache'),
    XDG_CACHE_HOME: path.join(sttRoot, 'cache'),
    PIP_DISABLE_PIP_VERSION_CHECK: '1',
  };
  if (ffmpegPath && ffmpegPath !== 'ffmpeg') {
    env.PATH = `${path.dirname(ffmpegPath)}${path.delimiter}${env.PATH || ''}`;
  }
  return env;
}

async function installStt(progress) {
  if (installInProgress) {
    return { ok: false, error: '正在安装中，请稍候…' };
  }

  const support = getPlatformSupport();
  if (!support.supported) {
    return { ok: false, error: support.message };
  }

  installInProgress = true;
  const sttRoot = getSttRoot();
  fs.mkdirSync(sttRoot, { recursive: true });
  let heartbeatTimer = null;
  let lastProgressAt = Date.now();
  let lastPercent = 15;

  const reportProgress = (payload) => {
    lastProgressAt = Date.now();
    if (typeof payload?.percent === 'number') lastPercent = payload.percent;
    progress?.(payload);
  };

  heartbeatTimer = setInterval(() => {
    if (Date.now() - lastProgressAt > 8000) {
      reportProgress({
        stage: 'working',
        message: '仍在安装中，请耐心等待（依赖包较大）…',
        percent: lastPercent,
      });
      lastProgressAt = Date.now();
    }
  }, 8000);

  try {
    reportProgress({ stage: 'check', message: '正在检测 Python 3…', percent: 5 });
    const systemPython = await findSystemPython3();
    if (!systemPython) {
      return {
        ok: false,
        error: '未检测到 Python 3.11。请从 https://www.python.org/downloads/ 安装 Python 3.11 或更高版本后重试。',
        needsPython: true,
      };
    }

    reportProgress({ stage: 'venv', message: '正在创建 Python 虚拟环境…', percent: 10 });
    await ensureSttVenv(systemPython);

    const python = getVenvPython();

    reportProgress({ stage: 'pip', message: '正在安装 mlx-audio（体积较大，请耐心等待）…', percent: 15 });
    await runProcess(python, ['-m', 'pip', 'install', '--upgrade', 'pip'], { env: buildSttEnv() });
    await runProcess(
      python,
      ['-m', 'pip', 'install', 'mlx-audio'],
      {
        env: buildSttEnv(),
        onStderr: (text) => {
          const line = text.trim().split('\n').pop();
          if (line && /Downloading|Installing|Collecting|Successfully/i.test(line)) {
            reportProgress({ stage: 'pip', message: line.slice(0, 140), percent: 35 });
          }
        },
        onStdout: (text) => {
          const line = text.trim().split('\n').pop();
          if (line && /Downloading|Installing|Collecting|Successfully/i.test(line)) {
            reportProgress({ stage: 'pip', message: line.slice(0, 140), percent: 35 });
          }
        },
      },
    );

    reportProgress({ stage: 'ffmpeg', message: '正在配置 ffmpeg…', percent: 55 });
    const ffmpegPath = await ensureFfmpeg(reportProgress);

    reportProgress({ stage: 'model', message: '正在下载 Qwen3-ASR 1.7B…', percent: 65 });
    const env = buildSttEnv(ffmpegPath);
    const prefetchScript = `
import os
from huggingface_hub import snapshot_download
cache = os.environ.get("HF_HUB_CACHE") or os.environ.get("HF_HOME")
snapshot_download(repo_id=${JSON.stringify(STT_MODEL)}, cache_dir=cache)
print("OK")
`;
    await runProcess(python, ['-c', prefetchScript], {
      env,
      onStderr: (text) => {
        if (/Fetching|Downloading|snapshot/i.test(text)) {
          reportProgress({ stage: 'model', message: '正在下载模型…', percent: 80 });
        }
      },
      onStdout: (text) => {
        if (/Fetching|Downloading/i.test(text)) {
          reportProgress({ stage: 'model', message: '正在下载模型…', percent: 80 });
        }
      },
    });

    reportProgress({ stage: 'verify', message: '正在验证安装…', percent: 92 });
    await runProcess(python, ['-c', 'from mlx_audio.stt import load; print("OK")'], { env });

    const meta = {
      engine: STT_ENGINE,
      model: STT_MODEL,
      installedAt: new Date().toISOString(),
      pythonPath: python,
      ffmpegPath,
    };
    fs.writeFileSync(getReadyPath(), JSON.stringify(meta, null, 2), 'utf8');

    reportProgress({ stage: 'done', message: '语音识别已就绪', percent: 100 });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message || '安装失败' };
  } finally {
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    installInProgress = false;
  }
}

function stopAsrWorker() {
  const worker = asrWorker;
  asrWorker = null;
  if (!worker) return;
  worker.settled = true;
  try {
    worker.proc.stdin.end();
  } catch {
    // ignore
  }
  try {
    worker.proc.kill();
  } catch {
    // ignore
  }
  const err = new Error('语音识别已停止');
  worker.rejectReady?.(err);
  const pending = worker.pending.splice(0);
  pending.forEach((item) => item.reject(err));
}

async function ensureSttVenv(systemPython) {
  stopAsrWorker();
  const venvDir = path.join(getSttRoot(), 'venv');
  const python = getVenvPython();
  let recreate = !fs.existsSync(python);
  if (!recreate) {
    try {
      const result = await runProcess(python, ['--version']);
      if (!pythonMeetsMinimum(`${result.stdout}\n${result.stderr}`)) recreate = true;
    } catch {
      recreate = true;
    }
  }
  const meta = readReadyMeta();
  if (meta && (meta.engine !== STT_ENGINE || meta.model !== STT_MODEL)) recreate = true;
  if (recreate && fs.existsSync(venvDir)) {
    fs.rmSync(venvDir, { recursive: true, force: true });
  }
  if (!fs.existsSync(python)) {
    await runProcess(systemPython, ['-m', 'venv', venvDir]);
  }
}

async function uninstallStt() {
  if (installInProgress) {
    return { ok: false, error: '正在安装中，请稍候再卸载。' };
  }
  stopAsrWorker();
  const sttRoot = getSttRoot();
  try {
    if (fs.existsSync(sttRoot)) {
      fs.rmSync(sttRoot, { recursive: true, force: true });
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message || '卸载失败' };
  }
}

function isSttReady() {
  const support = getPlatformSupport();
  if (!support.supported) return false;
  const meta = readReadyMeta();
  if (!meta || meta.engine !== STT_ENGINE || meta.model !== STT_MODEL) return false;
  const python = getVenvPython();
  return fs.existsSync(python) && fs.existsSync(getReadyPath());
}

function getSttStatus() {
  const support = getPlatformSupport();
  const ready = isSttReady();
  const meta = readReadyMeta();
  return {
    supported: support.supported,
    reason: support.reason,
    message: support.message,
    ready,
    installing: installInProgress,
    engine: ready ? STT_ENGINE : null,
    model: ready ? STT_MODEL : null,
    installedAt: meta?.installedAt || null,
    components: INSTALL_COMPONENTS,
    totalSizeLabel: '合计约 3 – 3.5 GB（视网络与系统是否已有 ffmpeg 略有浮动）',
  };
}

function cloudErrorText(parsed, status) {
  const message = parsed?.error?.message || parsed?.message || parsed?.code || `云端识别失败 HTTP ${status}`;
  return String(message).slice(0, 300);
}

async function transcribeDashscopeAsr(audioPath, { endpoint, model, apiKey }) {
  const bytes = fs.readFileSync(audioPath);
  const format = audioFormatForFile(audioPath);
  const mime = format === 'mp3' ? 'audio/mpeg' : (format === 'wav' ? 'audio/wav' : (format === 'm4a' ? 'audio/mp4' : 'audio/ogg'));
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      input: {
        messages: [{
          role: 'user',
          content: [{
            type: 'input_audio',
            input_audio: { data: `data:${mime};base64,${bytes.toString('base64')}` },
          }],
        }],
      },
      parameters: { format },
    }),
  });
  const raw = await response.text();
  let parsed = null;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }
  if (!response.ok) return { ok: false, error: cloudErrorText(parsed, response.status) };
  const text = parsed?.text || parsed?.output?.text || parsed?.output?.sentence?.text || '';
  return { ok: true, text: String(text).trim() };
}

async function transcribeOpenAiAudio(audioPath, { endpoint, model, apiKey }) {
  const form = new FormData();
  form.append('model', model);
  form.append('file', new Blob([fs.readFileSync(audioPath)]), path.basename(audioPath) || 'audio.webm');
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });
  const raw = await response.text();
  let parsed = null;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }
  if (!response.ok) return { ok: false, error: cloudErrorText(parsed, response.status) };
  return { ok: true, text: String(parsed?.text || parsed?.transcript || '').trim() };
}

async function transcribeWithCloud(audioPath, config) {
  const plan = cloudRequestPlan(config?.url);
  const model = normalizeSttCloudModel(config?.model);
  const apiKey = String(config?.apiKey || '').trim();
  if (!plan || !model || !apiKey) {
    return { ok: false, error: '请先填写云端接口、模型和 API Key' };
  }
  if (!audioPath || !fs.existsSync(audioPath)) {
    return { ok: false, error: '音频文件不存在' };
  }
  try {
    if (plan.kind === 'dashscope-asr') {
      return await transcribeDashscopeAsr(audioPath, { endpoint: plan.endpoint, model, apiKey });
    }
    return await transcribeOpenAiAudio(audioPath, { endpoint: plan.endpoint, model, apiKey });
  } catch {
    return { ok: false, error: '云端识别连不上' };
  }
}

async function transcribeSpeech(audioPath, options = {}) {
  if (normalizeSttProvider(options.provider) === 'cloud') {
    return transcribeWithCloud(audioPath, options);
  }
  return transcribeAudioFile(audioPath);
}

function sttWorkerSource() {
  return `
import json, sys
from mlx_audio.stt import load

def emit(payload):
    sys.stdout.write(json.dumps(payload, ensure_ascii=False) + "\\n")
    sys.stdout.flush()

try:
    model = load(${JSON.stringify(STT_MODEL)})
except Exception as exc:
    emit({"ready": False, "error": str(exc)})
    raise SystemExit(1)
emit({"ready": True})

for raw in sys.stdin:
    raw = raw.strip()
    if not raw:
        continue
    try:
        req = json.loads(raw)
        result = model.generate(req["path"])
        text = getattr(result, "text", "") or ""
        marker = "<asr_text>"
        if marker in text:
            text = text.split(marker, 1)[1]
        emit({"ok": True, "text": text.strip()})
    except Exception as exc:
        emit({"ok": False, "error": str(exc)})
`;
}

function startAsrWorker() {
  if (asrWorker) return asrWorker;
  const meta = readReadyMeta();
  const python = meta?.pythonPath || getVenvPython();
  const ffmpegPath = meta?.ffmpegPath || getBundledFfmpeg();
  const env = buildSttEnv(fs.existsSync(ffmpegPath) ? ffmpegPath : 'ffmpeg');
  const proc = spawn(python, ['-u', '-c', sttWorkerSource()], { env });
  const worker = {
    proc,
    buf: '',
    pending: [],
    ready: null,
    resolveReady: null,
    rejectReady: null,
    settled: false,
  };
  worker.ready = new Promise((resolve, reject) => {
    worker.resolveReady = resolve;
    worker.rejectReady = reject;
  });
  const fail = (err) => {
    if (asrWorker === worker) asrWorker = null;
    if (!worker.readyDone) {
      worker.readyDone = true;
      worker.rejectReady?.(err);
    }
    const pending = worker.pending.splice(0);
    pending.forEach((item) => item.reject(err));
  };
  proc.stdout.on('data', (chunk) => {
    worker.buf += chunk.toString();
    let nl = worker.buf.indexOf('\n');
    while (nl >= 0) {
      const line = worker.buf.slice(0, nl).trim();
      worker.buf = worker.buf.slice(nl + 1);
      nl = worker.buf.indexOf('\n');
      if (!line) continue;
      let msg = null;
      try {
        msg = JSON.parse(line);
      } catch {
        continue;
      }
      if (msg.ready === true) {
        worker.readyDone = true;
        worker.resolveReady?.();
        continue;
      }
      if (msg.ready === false) {
        fail(new Error(msg.error || '识别模型加载失败'));
        continue;
      }
      const pending = worker.pending.shift();
      if (pending) pending.resolve(msg);
    }
  });
  proc.stderr.on('data', () => {});
  proc.on('error', fail);
  proc.on('close', () => {
    fail(new Error('语音识别进程已退出'));
  });
  asrWorker = worker;
  return worker;
}

function resolveFfmpegBin() {
  const meta = readReadyMeta();
  if (meta?.ffmpegPath && meta.ffmpegPath !== 'ffmpeg' && fs.existsSync(meta.ffmpegPath)) {
    return meta.ffmpegPath;
  }
  if (fs.existsSync(getBundledFfmpeg())) return getBundledFfmpeg();
  return 'ffmpeg';
}

async function transcodeToWav(audioPath) {
  const wavPath = path.join(os.tmpdir(), `qizi-stt-${process.pid}-${Date.now()}.wav`);
  await runProcess(resolveFfmpegBin(), [
    '-y',
    '-i',
    audioPath,
    '-ac',
    '1',
    '-ar',
    '16000',
    '-c:a',
    'pcm_s16le',
    wavPath,
  ]);
  return wavPath;
}

function requestAsr(worker, audioPath) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let timer = null;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };
    timer = setTimeout(() => {
      finish(reject, new Error('识别超时'));
      stopAsrWorker();
    }, 180000);
    worker.pending.push({
      resolve: (msg) => finish(resolve, msg),
      reject: (err) => finish(reject, err),
    });
    try {
      worker.proc.stdin.write(`${JSON.stringify({ path: audioPath })}\n`);
    } catch (err) {
      finish(reject, err);
    }
  });
}

async function transcribeAudioFile(audioPath) {
  if (!isSttReady()) {
    return { ok: false, error: '语音识别未安装或未就绪' };
  }
  if (!audioPath || !fs.existsSync(audioPath)) {
    return { ok: false, error: '音频文件不存在' };
  }

  let wavPath = '';
  try {
    wavPath = await transcodeToWav(audioPath);
    const worker = startAsrWorker();
    await worker.ready;
    const parsed = await requestAsr(worker, wavPath);
    if (!parsed?.ok) return { ok: false, error: parsed?.error || '识别失败' };
    return { ok: true, text: String(parsed.text || '').trim() };
  } catch (err) {
    return { ok: false, error: err.message || '识别失败' };
  } finally {
    if (wavPath) {
      fs.unlink(wavPath, () => {});
    }
  }
}

module.exports = {
  initSttManager,
  getSttStatus,
  installStt,
  uninstallStt,
  transcribeAudioFile,
  transcribeSpeech,
  isSttReady,
  INSTALL_COMPONENTS,
  DEFAULT_STT_CLOUD_URL,
  DEFAULT_STT_CLOUD_MODEL,
  ffmpegReleaseUrl,
  resolveHttpLocation,
  normalizeSttProvider,
  normalizeSttCloudUrl,
  normalizeSttCloudModel,
  cloudTranscriptionEndpoint,
  cloudRequestPlan,
};
