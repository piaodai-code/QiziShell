/* 待发附件、截屏、剪贴板图片和语音录音。 */
(function initComposerAttachments(global) {
  function createComposerAttachments(host) {
function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function pendingAttachmentCount() {
  return host.pendingImages.length + host.pendingFiles.length;
}

function formatFileSize(bytes) {
  if (bytes == null || Number.isNaN(Number(bytes))) return '';
  const n = Number(bytes);
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}

async function addPendingImageDataUrl(dataUrl) {
  if (!dataUrl) return false;
  if (pendingAttachmentCount() >= host.MAX_PENDING_ATTACHMENTS) {
    console.warn(`[qizi] 最多 ${host.MAX_PENDING_ATTACHMENTS} 个附件，已忽略`);
    return false;
  }
  if (host.pendingImages.length >= host.MAX_PENDING_IMAGES) {
    console.warn(`[qizi] 最多 ${host.MAX_PENDING_IMAGES} 张图片，已忽略`);
    return false;
  }
  try {
    const displayUrl = await normalizeImageForUi(dataUrl);
    host.pendingImages.push(displayUrl);
    renderPendingAttachments();
    return true;
  } catch (err) {
    console.error('[qizi] 读图失败', err);
    return false;
  }
}

function addPendingFileEntry(entry) {
  if (!entry?.dataUrl) return false;
  if (pendingAttachmentCount() >= host.MAX_PENDING_ATTACHMENTS) {
    console.warn(`[qizi] 最多 ${host.MAX_PENDING_ATTACHMENTS} 个附件，已忽略`);
    return false;
  }
  if (host.pendingFiles.length >= host.MAX_PENDING_FILES) {
    console.warn(`[qizi] 最多 ${host.MAX_PENDING_FILES} 个文件，已忽略`);
    return false;
  }
  host.pendingFiles.push({
    dataUrl: entry.dataUrl,
    name: entry.name || '未命名文件',
    mimeType: entry.mimeType || 'application/octet-stream',
    size: entry.size || 0,
  });
  renderPendingAttachments();
  return true;
}

function isImageDropFile(file) {
  const mime = (file?.type || '').toLowerCase();
  const name = file?.name || '';
  return Boolean((mime && host.ALLOWED_IMAGE_MIMES.includes(mime)) || host.IMAGE_FILE_EXTENSIONS.test(name));
}

function filesFromDataTransfer(dataTransfer) {
  const items = Array.from(dataTransfer?.items || []);
  const files = [];
  let directories = 0;
  if (items.some((item) => item.kind === 'file')) {
    for (const item of items) {
      if (item.kind !== 'file') continue;
      const entry = item.webkitGetAsEntry?.();
      if (entry?.isDirectory) {
        directories += 1;
        continue;
      }
      const file = item.getAsFile();
      if (file) files.push(file);
    }
    return { files, directories };
  }
  return { files: Array.from(dataTransfer?.files || []), directories };
}

async function addDroppedFile(file) {
  if (!file) return 'skip';
  if (isImageDropFile(file)) {
    return (await addPendingImage(file)) ? 'image' : 'skip';
  }
  if (file.size > host.MAX_DROPPED_FILE_BYTES) return 'large';
  try {
    const dataUrl = await readFileAsDataUrl(file);
    const ok = addPendingFileEntry({
      dataUrl,
      name: file.name || '未命名文件',
      mimeType: file.type || 'application/octet-stream',
      size: file.size || 0,
    });
    return ok ? 'file' : 'skip';
  } catch (err) {
    console.error('[qizi] 读文件失败', err);
    return 'skip';
  }
}

async function addPendingImage(file) {
  if (!file) return false;
  const mime = (file.type || '').toLowerCase();
  const name = file.name || '';
  const mimeOk = mime && host.ALLOWED_IMAGE_MIMES.includes(mime);
  const extOk = host.IMAGE_FILE_EXTENSIONS.test(name);
  if (!mimeOk && !extOk) {
    return false;
  }
  try {
    const dataUrl = await readFileAsDataUrl(file);
    return addPendingImageDataUrl(dataUrl);
  } catch (err) {
    console.error('[qizi] 读图失败', err);
    return false;
  }
}

function renderPendingAttachments() {
  if (!host.composerPendingEl) return;
  host.composerPendingEl.innerHTML = '';
  if (host.pendingImages.length === 0 && host.pendingFiles.length === 0) {
    host.composerPendingEl.hidden = true;
    return;
  }
  host.composerPendingEl.hidden = false;
  host.pendingImages.forEach((dataUrl, idx) => {
    const thumb = document.createElement('div');
    thumb.className = 'pending-thumb';
    const img = document.createElement('img');
    img.src = dataUrl;
    img.alt = `待发图片 ${idx + 1}`;
    const removeBtn = document.createElement('button');
    removeBtn.className = 'pending-thumb-remove';
    removeBtn.type = 'button';
    removeBtn.textContent = '×';
    removeBtn.title = '移除';
    removeBtn.addEventListener('click', () => {
      host.pendingImages.splice(idx, 1);
      renderPendingAttachments();
    });
    thumb.appendChild(img);
    thumb.appendChild(removeBtn);
    host.composerPendingEl.appendChild(thumb);
  });
  host.pendingFiles.forEach((file, idx) => {
    const chip = document.createElement('div');
    chip.className = 'pending-file';
    const nameEl = document.createElement('span');
    nameEl.className = 'pending-file-name';
    nameEl.textContent = file.name;
    nameEl.title = file.name;
    const sizeEl = document.createElement('span');
    sizeEl.className = 'pending-file-size';
    sizeEl.textContent = formatFileSize(file.size);
    const removeBtn = document.createElement('button');
    removeBtn.className = 'pending-file-remove';
    removeBtn.type = 'button';
    removeBtn.textContent = '×';
    removeBtn.title = '移除';
    removeBtn.addEventListener('click', () => {
      host.pendingFiles.splice(idx, 1);
      renderPendingAttachments();
    });
    chip.appendChild(removeBtn);
    chip.appendChild(nameEl);
    chip.appendChild(sizeEl);
    host.composerPendingEl.appendChild(chip);
  });
  host.updateComposerSendBtn();
}

async function normalizeImageForUi(dataUrl) {
  if (!window.qizi.normalizeImage) return dataUrl;
  const result = await window.qizi.normalizeImage(dataUrl);
  if (!result?.ok) {
    throw new Error(result?.error || '无法读取图片');
  }
  return result.dataUrl;
}

async function normalizeImageListForUi(urls) {
  const normalized = [];
  for (const url of urls) {
    normalized.push(await normalizeImageForUi(url));
  }
  return normalized;
}

function isFileDrag(e) {
  if (!e.dataTransfer) return false;
  return Array.from(e.dataTransfer.types || []).includes('Files');
}

async function ingestDroppedFiles(dataTransfer) {
  const { files, directories } = filesFromDataTransfer(dataTransfer);
  let images = 0;
  let attached = 0;
  let skipped = directories;
  let oversized = 0;
  for (const file of files) {
    const result = await addDroppedFile(file);
    if (result === 'image') images += 1;
    else if (result === 'file') attached += 1;
    else if (result === 'large') oversized += 1;
    else skipped += 1;
  }
  const added = images + attached;
  if (added > 0) host.inputEl.focus();
  const parts = [];
  if (images) parts.push(`${images} 张图片`);
  if (attached) parts.push(`${attached} 个文件`);
  if (added > 0 && oversized > 0) {
    host.setStatus(`已加入 ${parts.join('、')}，另有文件超过 20MB 未加入`, 'error');
  } else if (added > 0) {
    host.setStatus(`已加入 ${parts.join('、')}`, 'ok');
  } else if (oversized > 0) {
    host.setStatus('有文件超过 20MB，未加入', 'error');
  } else if (skipped > 0) {
    host.setStatus('这些内容不能作为附件加入', 'error');
  }
}

function bindFileDrop(doc) {
  if (!doc || doc.__qiziFileDropBound) return;
  doc.__qiziFileDropBound = true;
  let dragCounter = 0;
  doc.addEventListener('dragenter', (e) => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    dragCounter += 1;
    doc.body.classList.add('drag-over');
  });
  doc.addEventListener('dragleave', (e) => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    dragCounter -= 1;
    if (dragCounter <= 0) {
      dragCounter = 0;
      doc.body.classList.remove('drag-over');
    }
  });
  doc.addEventListener('dragover', (e) => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  });
  doc.addEventListener('drop', (e) => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    dragCounter = 0;
    doc.body.classList.remove('drag-over');
    if (e.target?.closest?.('.composer-md')) return;
    void ingestDroppedFiles(e.dataTransfer);
  });
}

function sttInputReady() {
  return host.sttProvider === 'cloud' ? host.sttCloudReady : host.sttReady;
}

function updateMicButtonState() {
  if (!host.micBtn) return;
  host.micBtn.classList.remove('is-recording');
  host.micBtn.disabled = false;
  if (sttInputReady()) {
    host.micBtn.classList.remove('is-disabled');
    host.micBtn.title = host.sttProvider === 'cloud' ? '语音输入（云端识别）' : '语音输入';
    host.micBtn.setAttribute('aria-disabled', 'false');
  } else {
    host.micBtn.classList.add('is-disabled');
    host.micBtn.title = host.sttProvider === 'cloud'
      ? '请先在设置中填写云端语音识别'
      : '请先在设置中安装语音识别';
    host.micBtn.setAttribute('aria-disabled', 'true');
  }
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      if (typeof dataUrl !== 'string') {
        reject(new Error('读取音频失败'));
        return;
      }
      resolve(dataUrl.split(',')[1] || '');
    };
    reader.onerror = () => reject(reader.error || new Error('读取音频失败'));
    reader.readAsDataURL(blob);
  });
}

function pickAudioMimeType(preferMp4) {
  const candidates = preferMp4
    ? ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm']
    : ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

function formatRecordTimer(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function formatComposerRecordTimer(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function clearSttRecordTimer() {
  if (host.sttRecordTimer) {
    clearInterval(host.sttRecordTimer);
    host.sttRecordTimer = null;
  }
}

function stopSttWaveform() {
  if (host.sttWaveformRaf) {
    cancelAnimationFrame(host.sttWaveformRaf);
    host.sttWaveformRaf = null;
  }
  if (host.sttAudioContext) {
    host.sttAudioContext.close().catch(() => {});
    host.sttAudioContext = null;
  }
  host.sttAnalyser = null;
}

function getSttWaveformSize(canvas) {
  const wrap = canvas?.parentElement || host.sttRecordingWaveWrap;
  const cssWidth = Math.max(80, Math.round(canvas?.clientWidth || wrap?.clientWidth || 320));
  const cssHeight = Math.max(24, Math.round(canvas?.clientHeight || wrap?.clientHeight || 56));
  return { cssWidth, cssHeight };
}

function startSttWaveform(stream) {
  const canvas = host.sttRecordingMode === 'composer' ? host.composerSttWaveCanvas : host.sttRecordingWaveCanvas;
  const bars = host.sttRecordingMode === 'composer';
  if (!canvas || !stream) return;
  stopSttWaveform();

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = window.devicePixelRatio || 1;
  let viewW = 0;
  let viewH = 0;
  const syncCanvasSize = () => {
    const next = getSttWaveformSize(canvas);
    if (next.cssWidth === viewW && next.cssHeight === viewH) return false;
    viewW = next.cssWidth;
    viewH = next.cssHeight;
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    if (!bars) {
      canvas.style.width = `${viewW}px`;
      canvas.style.height = `${viewH}px`;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return true;
  };
  syncCanvasSize();

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  host.sttAudioContext = new AudioCtx();
  if (host.sttAudioContext.state === 'suspended') {
    host.sttAudioContext.resume().catch(() => {});
  }
  const source = host.sttAudioContext.createMediaStreamSource(stream);
  host.sttAnalyser = host.sttAudioContext.createAnalyser();
  host.sttAnalyser.fftSize = 2048;
  host.sttAnalyser.smoothingTimeConstant = 0.72;
  source.connect(host.sttAnalyser);

  const bufferLength = host.sttAnalyser.fftSize;
  const timeData = new Uint8Array(bufferLength);
  const pointCount = host.STT_WAVEFORM_POINTS;
  const sampleStep = Math.max(1, Math.floor(bufferLength / pointCount));
  const bucketSamples = new Float32Array(pointCount);
  let displayPeak = host.STT_WAVEFORM_PEAK_FLOOR;
  let lastDrawAt = 0;
  const barWidth = 2;
  const barGap = 3;
  let barSlots = Math.max(12, Math.floor(viewW / (barWidth + barGap)));
  let barHistory = bars ? new Array(barSlots).fill(0.08) : null;

  const draw = (now) => {
    if (!host.sttAnalyser) return;
    host.sttWaveformRaf = requestAnimationFrame(draw);
    if (now - lastDrawAt < host.STT_WAVEFORM_DRAW_MS) return;
    lastDrawAt = now;

    if (syncCanvasSize() && bars && barHistory) {
      const slots = Math.max(12, Math.floor(viewW / (barWidth + barGap)));
      if (slots !== barSlots) {
        const kept = barHistory.slice(-slots);
        barHistory = new Array(slots).fill(0.08);
        barHistory.splice(slots - kept.length, kept.length, ...kept);
        barSlots = slots;
      }
    }
    const cssWidth = viewW;
    const cssHeight = viewH;
    const midY = cssHeight / 2;

    host.sttAnalyser.getByteTimeDomainData(timeData);
    ctx.clearRect(0, 0, cssWidth, cssHeight);

    let sumSq = 0;
    for (let i = 0; i < bufferLength; i += 1) {
      const s = timeData[i] / 128 - 1;
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / bufferLength);

    if (bars && barHistory) {
      const level = rms < host.STT_WAVEFORM_SILENCE_RMS ? 0.08 : Math.min(1, rms / 0.22);
      barHistory.push(level);
      if (barHistory.length > barSlots) barHistory.shift();
      ctx.fillStyle = '#3c4043';
      const step = barWidth + barGap;
      const startX = cssWidth - barHistory.length * step;
      for (let i = 0; i < barHistory.length; i += 1) {
        const h = Math.max(2, barHistory[i] * (cssHeight - 4));
        const x = startX + i * step;
        ctx.fillRect(x, midY - h / 2, barWidth, h);
      }
      return;
    }

    ctx.strokeStyle = 'rgba(0, 0, 0, 0.1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(cssWidth, midY);
    ctx.stroke();

    ctx.strokeStyle = '#1976d2';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, midY);

    if (rms < host.STT_WAVEFORM_SILENCE_RMS) {
      displayPeak = host.STT_WAVEFORM_PEAK_FLOOR;
      ctx.lineTo(cssWidth, midY);
      ctx.stroke();
      return;
    }

    let framePeak = host.STT_WAVEFORM_PEAK_FLOOR;
    for (let p = 0; p < pointCount; p += 1) {
      const start = p * sampleStep;
      const end = Math.min(start + sampleStep, bufferLength);
      let pick = 0;
      for (let i = start; i < end; i += 1) {
        const s = timeData[i] / 128 - 1;
        if (Math.abs(s) >= Math.abs(pick)) pick = s;
      }
      bucketSamples[p] = pick;
      framePeak = Math.max(framePeak, Math.abs(pick));
    }
    displayPeak = Math.max(framePeak, displayPeak * host.STT_WAVEFORM_PEAK_DECAY);
    const gain = (cssHeight * host.STT_WAVEFORM_AMP) / (2 * Math.max(displayPeak, host.STT_WAVEFORM_PEAK_FLOOR));

    const gap = cssWidth / (pointCount - 1);
    for (let p = 0; p < pointCount; p += 1) {
      const x = p * gap;
      const y = midY + bucketSamples[p] * gain;
      if (p === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  };

  draw(0);
}

function showSttRecordingOverlay(mode) {
  if (mode === 'composer') {
    if (host.sttRecordingOverlay) {
      host.sttRecordingOverlay.hidden = true;
      host.sttRecordingOverlay.classList.remove('is-modal');
    }
    host.composerInputWrapEl?.classList.add('is-stt-recording');
    if (host.composerSttBarEl) host.composerSttBarEl.hidden = false;
    if (host.composerSttTimerEl) host.composerSttTimerEl.textContent = '0:00';
    requestAnimationFrame(() => startSttWaveform(host.sttMediaStream));
    return;
  }
  if (!host.sttRecordingOverlay) return;
  host.sttRecordingOverlay.classList.add('is-modal');
  host.sttRecordingOverlay.hidden = false;
  requestAnimationFrame(() => startSttWaveform(host.sttMediaStream));
}

function hideSttRecordingOverlay() {
  stopSttWaveform();
  if (host.sttRecordingOverlay) {
    host.sttRecordingOverlay.hidden = true;
    host.sttRecordingOverlay.classList.remove('is-modal');
  }
  host.composerInputWrapEl?.classList.remove('is-stt-recording');
  if (host.composerSttBarEl) host.composerSttBarEl.hidden = true;
}

function updateSttRecordTimerDisplay() {
  const elapsed = (Date.now() - host.sttRecordStartedAt) / 1000;
  if (host.settingsSttTimerEl && host.sttRecordingMode === 'test') {
    host.settingsSttTimerEl.textContent = formatRecordTimer(elapsed);
  }
  if (host.composerSttTimerEl && host.sttRecordingMode === 'composer') {
    host.composerSttTimerEl.textContent = formatComposerRecordTimer(elapsed);
  }
  if (elapsed >= host.sttRecordMaxSec) {
    stopSttRecording();
  }
}

async function stopSttMedia() {
  if (host.sttMediaRecorder && host.sttMediaRecorder.state !== 'inactive') {
    try {
      host.sttMediaRecorder.stop();
    } catch {
      // ignore
    }
  }
  if (host.sttMediaStream) {
    host.sttMediaStream.getTracks().forEach((t) => t.stop());
    host.sttMediaStream = null;
  }
}

function captureComposerSttInsertRange() {
  if (!host.inputEl) {
    host.sttInsertRange = null;
    return;
  }
  const length = host.inputEl.value.length;
  const start = Math.min(host.inputEl.selectionStart ?? length, length);
  const end = Math.min(host.inputEl.selectionEnd ?? start, length);
  host.sttInsertRange = { start, end: Math.max(end, start) };
}

async function startSttRecording(mode) {
  if (host.sttRecording) return;
  if (mode !== 'test' && !sttInputReady()) return;
  if (mode === 'composer') captureComposerSttInsertRange();
  if (!navigator.mediaDevices?.getUserMedia) {
    host.setStatus('当前环境无法访问麦克风', 'error');
    return;
  }
  try {
    host.sttMediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err) {
    const msg = err?.name === 'NotAllowedError'
      ? '未授予麦克风权限，请在系统设置中允许 QiziShell 使用麦克风'
      : (err.message || '无法打开麦克风');
    if (mode === 'test') host.setSttRecordTestResult('failure');
    else host.setStatus(msg, 'error');
    if (mode === 'composer') host.sttInsertRange = null;
    return;
  }

  host.sttAudioChunks = [];
  const cloudRecording = mode === 'test' ? host.selectedSttProvider() === 'cloud' : host.sttProvider === 'cloud';
  const mimeType = pickAudioMimeType(cloudRecording);
  host.sttMediaRecorder = mimeType
    ? new MediaRecorder(host.sttMediaStream, { mimeType })
    : new MediaRecorder(host.sttMediaStream);
  host.sttMediaRecorder.ondataavailable = (e) => {
    if (e.data?.size > 0) host.sttAudioChunks.push(e.data);
  };
  host.sttMediaRecorder.onstop = () => {
    if (mode === 'composer' && !host.sttRecordingDiscard) {
      showComposerSttPending(true);
    } else if (mode === 'test' && !host.sttRecordingDiscard) {
      showSettingsSttTestPending(true);
    }
    finalizeSttRecording(mode, host.sttMediaRecorder.mimeType || mimeType || 'webm');
  };
  host.sttMediaRecorder.start(250);
  host.sttRecording = true;
  host.sttRecordingMode = mode;
  host.sttRecordStartedAt = Date.now();
  host.sttRecordMaxSec = mode === 'test' ? 30 : 300;
  clearSttRecordTimer();
  host.sttRecordTimer = setInterval(updateSttRecordTimerDisplay, 200);

  showSttRecordingOverlay(mode);

  if (mode === 'test') {
    if (host.settingsSttRecordBtn) host.settingsSttRecordBtn.disabled = true;
    if (host.settingsSttResultEl) host.settingsSttResultEl.value = '';
    if (host.settingsSttTimerEl) host.settingsSttTimerEl.textContent = '00:00';
    host.setSttRecordTestResult('');
    host.setSttSettingsStatus('', '');
  } else {
    host.setStatus('', '');
  }
  updateMicButtonState();
}

function stopSttRecording() {
  if (!host.sttRecording) return;
  clearSttRecordTimer();
  host.sttRecording = false;
  hideSttRecordingOverlay();
  if (host.settingsSttRecordBtn) {
    host.settingsSttRecordBtn.disabled = false;
    host.settingsSttRecordBtn.textContent = '开始录音';
  }
  if (host.sttMediaRecorder && host.sttMediaRecorder.state !== 'inactive') {
    host.sttMediaRecorder.stop();
  } else {
    stopSttMedia();
    host.sttRecordingMode = null;
    host.sttRecordingDiscard = false;
    updateMicButtonState();
  }
}

function cancelSttRecording() {
  if (!host.sttRecording) return;
  host.sttRecordingDiscard = true;
  stopSttRecording();
}

function showComposerSttPending(active) {
  if (!host.inputEl) return;
  host.sttComposerPendingActive = active;
  if (active) {
    host.inputEl.disabled = true;
    host.inputEl.classList.add('is-stt-pending');
  } else {
    host.inputEl.disabled = false;
    host.inputEl.classList.remove('is-stt-pending');
  }
  host.updateComposerSendBtn();
}

function showSettingsSttTestPending(active) {
  if (!host.settingsSttResultEl) return;
  if (active) {
    host.settingsSttResultEl.value = '';
    host.settingsSttResultEl.placeholder = host.STT_RECOGNIZING_HINT;
    host.settingsSttResultEl.classList.add('is-stt-pending');
  } else {
    host.settingsSttResultEl.placeholder = host.SETTINGS_STT_RESULT_PLACEHOLDER;
    host.settingsSttResultEl.classList.remove('is-stt-pending');
  }
}

async function finalizeSttRecording(mode, mimeType) {
  const discard = host.sttRecordingDiscard;
  host.sttRecordingDiscard = false;
  const chunks = discard ? [] : host.sttAudioChunks;
  host.sttAudioChunks = [];
  await stopSttMedia();
  host.sttMediaRecorder = null;
  host.sttRecordingMode = null;
  updateMicButtonState();

  if (discard) {
    host.sttInsertRange = null;
    if (mode === 'test') {
      showSettingsSttTestPending(false);
      host.setSttSettingsStatus('', '');
    } else showComposerSttPending(false);
    return;
  }

  if (!chunks.length) {
    if (mode === 'test') {
      showSettingsSttTestPending(false);
      host.setSttRecordTestResult('failure');
    } else {
      host.sttInsertRange = null;
      showComposerSttPending(false);
    }
    return;
  }

  const blob = new Blob(chunks, { type: mimeType || 'audio/webm' });
  const ext = (mimeType || '').includes('mp4') ? 'mp4' : 'webm';

  if (mode === 'test') {
    showSettingsSttTestPending(true);
    if (host.settingsSttRecordBtn) host.settingsSttRecordBtn.disabled = true;
  } else if (host.micBtn) {
    host.micBtn.disabled = true;
  }

  try {
    const data = await blobToBase64(blob);
    const request = { data, ext };
    if (mode === 'test') {
      request.provider = host.selectedSttProvider();
      request.cloudUrl = host.settingsSttCloudUrl?.value || '';
      request.cloudModel = host.settingsSttCloudModel?.value || '';
      request.cloudKey = host.settingsSttCloudKey?.value || '';
    }
    const result = await window.qizi.transcribeStt(request);
    if (!result?.ok) {
      const err = result?.error || '识别失败';
      if (mode === 'test') {
        showSettingsSttTestPending(false);
        host.setSttRecordTestResult('failure', err);
      } else {
        host.sttInsertRange = null;
        showComposerSttPending(false);
        host.setStatus(err, 'error');
      }
      return;
    }
    const text = String(result.text || '').trim();
    if (mode === 'test') {
      showSettingsSttTestPending(false);
      if (host.settingsSttResultEl) host.settingsSttResultEl.value = text;
      host.setSttRecordTestResult(text ? 'success' : 'failure');
    } else if (text) {
      showComposerSttPending(false);
      insertTextAtInputCursor(text);
    } else {
      host.sttInsertRange = null;
      showComposerSttPending(false);
      host.setStatus('未识别到文字', 'error');
    }
  } catch (err) {
    const errText = err.message || '识别失败';
    if (mode === 'test') {
      showSettingsSttTestPending(false);
      host.setSttRecordTestResult('failure', errText);
    } else {
      host.sttInsertRange = null;
      showComposerSttPending(false);
      host.setStatus(errText, 'error');
    }
  } finally {
    if (host.settingsSttRecordBtn) host.settingsSttRecordBtn.disabled = false;
    if (host.sttComposerPendingActive) showComposerSttPending(false);
    if (host.settingsSttResultEl?.classList.contains('is-stt-pending')) {
      showSettingsSttTestPending(false);
    }
    updateMicButtonState();
  }
}

function insertTextAtInputCursor(text) {
  if (!host.inputEl || !text) return;
  const length = host.inputEl.value.length;
  const start = Math.min(host.sttInsertRange?.start ?? host.inputEl.selectionStart ?? length, length);
  const end = Math.min(Math.max(host.sttInsertRange?.end ?? host.inputEl.selectionEnd ?? start, start), length);
  host.sttInsertRange = null;
  const before = host.inputEl.value.slice(0, start);
  const after = host.inputEl.value.slice(end);
  const lead = before && !/[\s\n]$/.test(before) ? ' ' : '';
  const trail = after && !/^[\s\n]/.test(after) ? ' ' : '';
  const inserted = lead + text + trail;
  host.inputEl.value = before + inserted + after;
  const pos = (before + inserted).length;
  host.inputEl.setSelectionRange(pos, pos);
  host.inputEl.focus();
  host.inputEl.dispatchEvent(new Event('input', { bubbles: true }));
  host.updateComposerSendBtn();
}

function claimAttachItemActivate() {
  const t = Date.now();
  if (t - host.attachItemActivatedAt < 450) return false;
  host.attachItemActivatedAt = t;
  return true;
}

const screenshotBtn = document.getElementById('screenshot-btn');
if (screenshotBtn) {
  screenshotBtn.addEventListener('click', async () => {
    if (!claimAttachItemActivate()) return;
    screenshotBtn.disabled = true;
    const oldTitle = screenshotBtn.title;
    screenshotBtn.title = '选个区域...';
    try {
      const result = await window.qizi.captureScreenshot();
      if (!result.ok) {
        if (result.canceled) return; // 用户按 Esc
        host.setStatus(`截屏失败: ${result.error || ''}`, 'error');
        return;
      }
      // 把 dataUrl 存到 pendingImages，预览区显示缩略图
      const ok = await addPendingImageDataUrl(result.dataUrl);
      if (!ok) {
        host.setStatus('截屏图片处理失败', 'error');
        return;
      }
      host.inputEl.focus();
      host.setStatus('截屏完成，可发送', 'ok');
    } finally {
      screenshotBtn.disabled = false;
      screenshotBtn.title = oldTitle;
    }
  });
}

const pickImageBtn = document.getElementById('pick-image-btn');
if (pickImageBtn) {
  pickImageBtn.addEventListener('click', async () => {
    if (!claimAttachItemActivate()) return;
    pickImageBtn.disabled = true;
    const oldTitle = pickImageBtn.title;
    pickImageBtn.title = '选图中…';
    try {
      const result = await window.qizi.pickImages();
      if (!result?.ok) {
        if (result?.canceled) return;
        host.setStatus(`选图失败: ${result?.error || ''}`, 'error');
        return;
      }
      let added = 0;
      let skipped = 0;
      for (const img of result.images || []) {
        const ok = await addPendingImageDataUrl(img.dataUrl);
        if (ok) added++;
        else skipped++;
      }
      if (added > 0) {
        host.inputEl.focus();
        host.setStatus(`已选 ${added} 张图，可发送`, 'ok');
      } else if (skipped > 0) {
        host.setStatus('图片未能加入（格式不支持或已达上限）', 'error');
      }
    } finally {
      pickImageBtn.disabled = false;
      pickImageBtn.title = oldTitle;
    }
  });
}

const pickFileBtn = document.getElementById('pick-file-btn');
if (pickFileBtn) {
  pickFileBtn.addEventListener('click', async () => {
    if (!claimAttachItemActivate()) return;
    pickFileBtn.disabled = true;
    const oldTitle = pickFileBtn.title;
    pickFileBtn.title = '选文件中…';
    try {
      const result = await window.qizi.pickFiles();
      if (!result?.ok) {
        if (result?.canceled) return;
        host.setStatus(`选文件失败: ${result?.error || ''}`, 'error');
        return;
      }
      let added = 0;
      let skipped = 0;
      for (const file of result.files || []) {
        const ok = addPendingFileEntry(file);
        if (ok) added++;
        else skipped++;
      }
      if (added > 0) {
        host.inputEl.focus();
        host.setStatus(`已选 ${added} 个文件，可发送`, 'ok');
      } else if (skipped > 0) {
        host.setStatus('文件未能加入（已达上限）', 'error');
      }
    } finally {
      pickFileBtn.disabled = false;
      pickFileBtn.title = oldTitle;
    }
  });
}

bindFileDrop(document);

// ===== Cmd+V 黏贴剪贴板图片 =====
host.inputEl.addEventListener('paste', async (e) => {
  if (!e.clipboardData) return;
  const items = Array.from(e.clipboardData.items || []);
  const imageItems = items.filter((it) => {
    if (it.kind !== 'file') return false;
    const type = (it.type || '').toLowerCase();
    return type && host.ALLOWED_IMAGE_MIMES.includes(type);
  });
  if (imageItems.length === 0) return; // 让默认行为接管（纯文字粘贴）
  e.preventDefault();
  let added = 0;
  for (const item of imageItems) {
    const file = item.getAsFile();
    if (!file) continue;
    const ok = await addPendingImage(file);
    if (ok) added++;
  }
  if (added > 0) host.inputEl.focus();
});

if (host.sttRecordingStopBtn) {
  host.sttRecordingStopBtn.addEventListener('click', () => stopSttRecording());
}
if (host.sttRecordingCancelBtn) {
  host.sttRecordingCancelBtn.addEventListener('click', () => cancelSttRecording());
}
if (host.composerSttStopBtn) {
  host.composerSttStopBtn.addEventListener('click', () => stopSttRecording());
}
if (host.composerSttCancelBtn) {
  host.composerSttCancelBtn.addEventListener('click', () => cancelSttRecording());
}
if (host.micBtn) {
  host.micBtn.addEventListener('click', () => {
    if (host.sttRecording) return;
    if (!sttInputReady()) {
      host.setStatus(host.sttProvider === 'cloud' ? '请先在设置中填写云端语音识别' : '请先在设置中安装语音识别', 'pending');
      return;
    }
    startSttRecording('composer');
  });
}
    return {
      readFileAsDataUrl,
      pendingAttachmentCount,
      formatFileSize,
      addPendingImageDataUrl,
      addPendingFileEntry,
      isImageDropFile,
      filesFromDataTransfer,
      addDroppedFile,
      addPendingImage,
      renderPendingAttachments,
      normalizeImageForUi,
      normalizeImageListForUi,
      isFileDrag,
      ingestDroppedFiles,
      bindFileDrop,
      sttInputReady,
      updateMicButtonState,
      blobToBase64,
      pickAudioMimeType,
      formatRecordTimer,
      formatComposerRecordTimer,
      clearSttRecordTimer,
      stopSttWaveform,
      getSttWaveformSize,
      startSttWaveform,
      showSttRecordingOverlay,
      hideSttRecordingOverlay,
      updateSttRecordTimerDisplay,
      stopSttMedia,
      captureComposerSttInsertRange,
      startSttRecording,
      stopSttRecording,
      cancelSttRecording,
      showComposerSttPending,
      showSettingsSttTestPending,
      finalizeSttRecording,
      insertTextAtInputCursor,
      claimAttachItemActivate,
    };
  }
  global.ComposerAttachments = { create: createComposerAttachments };
}(window));
