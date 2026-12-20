const ui = Object.fromEntries(
  Array.from(document.querySelectorAll("[id]"), element => [element.id, element]),
);
const canvas = ui.wave;
const painter = canvas.getContext("2d");
const dropZone = ui["drop-zone"];
const palette = getComputedStyle(document.documentElement);
const waveColor = palette.getPropertyValue("--neon-green").trim();
const borderColor = palette.getPropertyValue("--border").trim();
const mutedColor = palette.getPropertyValue("--muted").trim();
const textColor = palette.getPropertyValue("--text").trim();

let AudioClip;
let context;
let monitorGain;
let clip;
let sampleRate;
let originalFrames;
let channelCount;
let playbackBuffer;
let filename;
let position = 0;
let selection;
let drag;
const touchPointers = new Map();
let pinch;
let keyboardSelection;
let viewStart = 0;
let viewLength = 0;
let manualViewUntil = 0;
let playback;
let animation;
let loadRequest = 0;
let playbackRequest = 0;
let exportingMp3 = false;
let portableEncoder;
const volumeKey = "audioedithor-listening-volume";
const effectControls = [ui["fade-in"], ui["fade-out"], ui.normalize, ui["gain-db"], ui["gain-submit"]];

function status(message, error = false) {
  ui.status.textContent = message;
  ui.status.classList.toggle("is-error", error);
}

function formatTime(frames, decimals = 2) {
  const unitsPerSecond = 10 ** decimals;
  const unitsPerMinute = 60 * unitsPerSecond;
  const units = Math.floor(frames * unitsPerSecond / sampleRate);
  const minutes = String(Math.floor(units / unitsPerMinute)).padStart(2, "0");
  const seconds = (units % unitsPerMinute / unitsPerSecond).toFixed(decimals);
  return `${minutes}:${seconds.padStart(decimals + 3, "0")}`;
}

function formatDuration(frames) {
  return frames > 0 && frames * 1000 < sampleRate ? "<0.001 s" : formatTime(frames, 3);
}

function updateDurationInfo() {
  ui["info-duration"].textContent = formatDuration(clip.frames);
  ui["original-info"].hidden = clip.frames === originalFrames;
}

function updateVolume() {
  const percent = Number(ui.volume.value);
  ui["volume-value"].textContent = `${percent}%`;
  if (monitorGain) {
    monitorGain.gain.setTargetAtTime((percent / 100) ** 2, context.currentTime, .015);
  }
}

try {
  const savedVolume = localStorage.getItem(volumeKey);
  if (savedVolume !== null) ui.volume.value = savedVolume;
} catch { /* El volumen sigue disponible durante la sesión. */ }
updateVolume();

ui.volume.addEventListener("input", () => {
  updateVolume();
  try {
    localStorage.setItem(volumeKey, ui.volume.value);
  } catch { /* El volumen sigue disponible durante la sesión. */ }
});

function updateTimeline() {
  ui.position.max = clip.frames;
  ui.position.value = position;
  const decimals = clip.frames < sampleRate ? 3 : 2;
  const duration = decimals === 3 ? formatDuration(clip.frames) : formatTime(clip.frames);
  ui.time.textContent = `${formatTime(position, decimals)} / ${duration}`;
  ui.selection.textContent = selection
    ? `SELECCION ${formatDuration(selection.end - selection.start)} · ${formatTime(selection.start, 3)} – ${formatTime(selection.end, 3)}`
    : "Arrastra sobre la onda para seleccionar";
  const overlay = ui["selection-overlay"];
  overlay.hidden = !selection;
  if (selection) {
    overlay.style.setProperty("--sel-start", (selection.start - viewStart) / viewLength * 100);
    overlay.style.setProperty("--sel-end", (selection.end - viewStart) / viewLength * 100);
  }
  ui.playhead.style.setProperty("--pos", (position - viewStart) / viewLength * 100);
  ui.trim.disabled = !selection;
  ui.delete.disabled = !selection || selection.end - selection.start === clip.frames;
  ui.undo.disabled = !clip.can_undo;
  ui["play-selection"].disabled = ui["clear-selection"].disabled = !selection;
  const zoomed = viewLength < clip.frames;
  ui["zoom-in"].disabled = viewLength <= minimumView();
  ui["zoom-out"].disabled = ui["zoom-reset"].disabled = !zoomed;
  ui["zoom-selection"].disabled = !selection;
  ui["zoom-level"].textContent = `ZOOM x${(clip.frames / viewLength).toFixed(1)}`;
  ui.pan.disabled = !zoomed;
  ui.pan.value = zoomed ? Math.round(viewStart / (clip.frames - viewLength) * 1000) : 0;
}

let peaks;

function minimumView() {
  return Math.min(clip.frames, Math.ceil(sampleRate * .02));
}

function setViewport(start, length) {
  const nextLength = Math.max(minimumView(), Math.min(clip.frames, Math.round(length)));
  const nextStart = Math.max(0, Math.min(clip.frames - nextLength, Math.round(start)));
  if (nextStart !== viewStart || nextLength !== viewLength) peaks = undefined;
  viewLength = nextLength;
  viewStart = nextStart;
}

function zoom(factor, anchor = .5) {
  if (!clip) return;
  const length = Math.max(minimumView(), Math.min(clip.frames, Math.round(viewLength * factor)));
  setViewport(viewStart + anchor * (viewLength - length), length);
  manualViewUntil = performance.now() + 1400;
  update();
}

const ruler = ui.ruler.getContext("2d");
const tickSteps = [.01, .02, .05, .1, .2, .5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600];

function timelineTicks(width, dpr) {
  const start = viewStart / sampleRate;
  const seconds = viewLength / sampleRate;
  const units = width / seconds;
  const step = tickSteps.find(value => value * units >= 110 * dpr) ?? 3600;
  const minor = step / 5;
  const decimals = step >= 1 ? 0 : step >= .1 ? 1 : 2;
  const ticks = [];
  for (let tick = Math.ceil(start / minor - 1e-9); tick * minor <= start + seconds + 1e-9; tick++) {
    const time = tick * minor;
    const x = Math.round((time - start) * units);
    const minutes = Math.floor(time / 60);
    const withinMinute = (time - minutes * 60).toFixed(decimals).padStart(decimals ? decimals + 3 : 2, "0");
    ticks.push({ x, label: tick % 5 === 0 ? `${minutes}:${withinMinute}` : null });
  }
  return ticks;
}

function drawRuler(ticks, width, dpr) {
  const height = Math.round(ui.ruler.clientHeight * dpr);
  if (ui.ruler.width !== width || ui.ruler.height !== height) {
    ui.ruler.width = width;
    ui.ruler.height = height;
  }
  ruler.fillStyle = "#0a0a1c";
  ruler.fillRect(0, 0, width, height);
  ruler.font = `${Math.round(7 * dpr)}px "Press Start 2P", monospace`;
  ruler.textBaseline = "top";
  for (const { x, label } of ticks) {
    const tickHeight = label !== null ? height : Math.round(height * .3);
    ruler.fillStyle = label !== null ? mutedColor : borderColor;
    ruler.fillRect(x, height - tickHeight, Math.max(1, Math.round(dpr)), tickHeight);
    if (label !== null) {
      ruler.fillStyle = textColor;
      ruler.fillText(label, x + Math.round(4 * dpr), Math.round(3 * dpr));
    }
  }
}

function draw() {
  if (!clip) return;
  const bounds = canvas.getBoundingClientRect();
  const width = Math.round(bounds.width * window.devicePixelRatio);
  const height = Math.round(bounds.height * window.devicePixelRatio);
  if (!width || !height) return;

  const resized = canvas.width !== width || canvas.height !== height;
  if (resized) {
    canvas.width = width;
    canvas.height = height;
  }
  if (!resized && peaks?.length === width * 2) return;
  peaks = clip.peaks(width, viewStart, viewStart + viewLength);

  const dpr = window.devicePixelRatio;
  const ticks = timelineTicks(width, dpr);
  drawRuler(ticks, width, dpr);
  const mid = height / 2;
  const line = Math.max(1, Math.round(dpr));
  painter.fillStyle = "#000";
  painter.fillRect(0, 0, width, height);
  painter.fillStyle = "rgba(255, 255, 255, 0.07)";
  for (const { x, label } of ticks) {
    if (label !== null) painter.fillRect(x, 0, line, height);
  }
  painter.fillRect(0, Math.round(mid / 2), width, line);
  painter.fillRect(0, Math.round(mid * 1.5), width, line);
  painter.fillStyle = borderColor;
  painter.fillRect(0, Math.floor(mid), width, line);
  painter.fillStyle = waveColor;
  for (let x = 0; x < width; x++) {
    const top = Math.round(mid - peaks[x * 2 + 1] * mid);
    const bottom = Math.round(mid - peaks[x * 2] * mid);
    painter.fillRect(x, top, 1, Math.max(1, bottom - top));
  }
}

function update() {
  updateTimeline();
  draw();
}

function playbackPosition() {
  if (!playback) return position;
  const elapsed = Math.floor((context.currentTime - playback.startedAt) * sampleRate);
  const frame = playback.start + Math.max(0, elapsed);
  if (playback.looping && frame >= playback.end) {
    return playback.rangeStart + (frame - playback.rangeStart) % (playback.end - playback.rangeStart);
  }
  return Math.min(playback.end, frame);
}

function stopPlayback() {
  playbackRequest++;
  if (playback) {
    position = playbackPosition();
    const { source } = playback;
    playback = undefined;
    source.stop();
    source.disconnect();
  }
  cancelAnimationFrame(animation);
  ui.play.dataset.playing = "false";
  ui.play.setAttribute("aria-label", "Reproducir");
  ui.stop.disabled = !clip || position === 0;
}

async function startPlayback({ fromSelection = false, continueOutside = false } = {}) {
  if (!clip || playback) return;
  const playingClip = clip;
  const request = ++playbackRequest;
  try {
    await context.resume();
    if (clip !== playingClip || playback || request !== playbackRequest) return;

    if (!playbackBuffer) {
      const buffer = context.createBuffer(channelCount, clip.frames, sampleRate);
      for (let index = 0; index < channelCount; index++) {
        clip.copy_channel_to(index, buffer.getChannelData(index));
      }
      playbackBuffer = buffer;
    }

    const inside = selection && position >= selection.start && position < selection.end;
    const range = continueOutside && !inside ? undefined : selection;
    const end = range?.end ?? clip.frames;
    const start = range && (fromSelection || !inside) ? range.start : position < end ? position : 0;
    const looping = Boolean(range && ui.loop.checked);
    const source = context.createBufferSource();
    source.buffer = playbackBuffer;
    source.connect(monitorGain);
    if (looping) {
      source.loop = true;
      source.loopStart = range.start / sampleRate;
      source.loopEnd = end / sampleRate;
    }
    source.onended = () => {
      if (playback?.source !== source) return;
      playback = undefined;
      source.disconnect();
      stopPlayback();
      position = range?.start ?? 0;
      ui.stop.disabled = position === 0;
      update();
    };
    if (looping) source.start(0, start / sampleRate);
    else source.start(0, start / sampleRate, (end - start) / sampleRate);
    playback = { source, start, end, looping, rangeStart: range?.start, startedAt: context.currentTime };
    ui.play.dataset.playing = "true";
    ui.play.setAttribute("aria-label", "Pausar");
    ui.stop.disabled = false;

    function tick() {
      position = playbackPosition();
      if (performance.now() >= manualViewUntil && (position < viewStart || position >= viewStart + viewLength)) {
        setViewport(position - viewLength * .15, viewLength);
      }
      update();
      animation = requestAnimationFrame(tick);
    }
    tick();
  } catch (error) {
    status(`No se pudo reproducir el audio. ${error.message}`, true);
  }
}

function togglePlayback() {
  if (playback) {
    stopPlayback();
    update();
  } else {
    void startPlayback();
  }
}

function seekTo(frame) {
  keyboardSelection = undefined;
  const wasPlaying = Boolean(playback);
  stopPlayback();
  position = frame;
  if (position < viewStart || position > viewStart + viewLength) {
    setViewport(position - viewLength / 2, viewLength);
  }
  ui.stop.disabled = position === 0;
  update();
  if (wasPlaying) void startPlayback({ continueOutside: true });
}

function refreshSelectionPlayback() {
  if (playback && (playback.rangeStart !== undefined || (selection && ui.loop.checked))) {
    stopPlayback();
    void startPlayback();
  }
}

function clearSelection() {
  keyboardSelection = undefined;
  selection = undefined;
  refreshSelectionPlayback();
  update();
}

async function loadFile(file) {
  if (!file || !AudioClip) return;
  const request = ++loadRequest;
  status("Abriendo audio…");
  let nextClip;

  try {
    if (!context) {
      context = new AudioContext();
      monitorGain = context.createGain();
      monitorGain.gain.value = (Number(ui.volume.value) / 100) ** 2;
      monitorGain.connect(context.destination);
    }
    const decoded = await context.decodeAudioData(await file.arrayBuffer());
    if (request !== loadRequest) return;
    nextClip = new AudioClip(decoded.sampleRate, decoded.length, decoded.numberOfChannels);
    for (let index = 0; index < decoded.numberOfChannels; index++) {
      nextClip.set_channel(index, decoded.getChannelData(index));
    }

    stopPlayback();
    clip?.free();
    clip = nextClip;
    nextClip = undefined;
    sampleRate = decoded.sampleRate;
    originalFrames = decoded.length;
    ui["original-duration"].textContent = formatDuration(originalFrames);
    channelCount = decoded.numberOfChannels;
    playbackBuffer = decoded;
    filename = file.name;
    peaks = selection = drag = pinch = keyboardSelection = undefined;
    touchPointers.clear();
    position = 0;
    manualViewUntil = 0;
    setViewport(0, clip.frames);
    ui.filename.textContent = filename;
    ui.filename.title = filename;
    ui["file-info"].hidden = false;
    const channels = channelCount === 1 ? "Mono" : channelCount === 2 ? "Estereo" : channelCount;
    ui["info-rate"].textContent = `${sampleRate} Hz`;
    ui["info-channels"].textContent = channels;
    document.body.classList.add("has-audio");
    ui.play.disabled = ui.position.disabled = false;
    updateExportControls();
    for (const control of effectControls) control.disabled = false;
    ui.stop.disabled = true;
    status("Audio cargado OK");
    updateDurationInfo();
    update();
  } catch (error) {
    if (request === loadRequest) status(`No se pudo abrir el audio. ${error.message}`, true);
  } finally {
    nextClip?.free();
  }
}

function frameAt(event) {
  const bounds = canvas.getBoundingClientRect();
  const fraction = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
  return Math.round(viewStart + fraction * viewLength);
}

function selectionEdge(event) {
  if (!selection) return;
  const bounds = canvas.getBoundingClientRect();
  const reach = event.pointerType === "touch" ? 15 : 7;
  function distance(frame) {
    if (frame < viewStart || frame > viewStart + viewLength) return Infinity;
    return Math.abs(event.clientX - bounds.left - bounds.width * (frame - viewStart) / viewLength);
  }
  const toStart = distance(selection.start);
  const toEnd = distance(selection.end);
  if (Math.min(toStart, toEnd) <= reach) return toStart <= toEnd ? "start" : "end";
}

function updateSelection(event) {
  drag.moved ||= Math.abs(event.clientX - drag.x) >= 3;
  if (!drag.moved) return;
  const frame = frameAt(event);
  selection = frame !== drag.frame
    ? { start: Math.min(frame, drag.frame), end: Math.max(frame, drag.frame) }
    : undefined;
  if (!playback) position = selection?.start ?? frame;
  ui.stop.disabled = position === 0;
  update();
}

dropZone.addEventListener("pointerdown", event => {
  if (!clip || event.button !== 0) return;
  if (event.pointerType === "touch") {
    touchPointers.set(event.pointerId, event.clientX);
    dropZone.setPointerCapture(event.pointerId);
    if (touchPointers.size === 2) {
      const [left, right] = touchPointers.values();
      const bounds = canvas.getBoundingClientRect();
      const anchor = ((left + right) / 2 - bounds.left) / bounds.width;
      pinch = { length: viewLength, frame: viewStart + anchor * viewLength, gap: Math.max(1, Math.abs(right - left)) };
      drag = undefined;
    }
  }
  if (!event.isPrimary) return;
  keyboardSelection = undefined;
  const edge = selectionEdge(event);
  const frame = edge === "start" ? selection.end : edge === "end" ? selection.start : frameAt(event);
  drag = { id: event.pointerId, frame, x: event.clientX, moved: false };
  dropZone.setPointerCapture(event.pointerId);
});
dropZone.addEventListener("pointermove", event => {
  if (touchPointers.has(event.pointerId)) touchPointers.set(event.pointerId, event.clientX);
  if (pinch && touchPointers.size === 2) {
    const [left, right] = touchPointers.values();
    const bounds = canvas.getBoundingClientRect();
    const anchor = ((left + right) / 2 - bounds.left) / bounds.width;
    const length = Math.max(minimumView(), Math.min(clip.frames, pinch.length * pinch.gap / Math.max(1, Math.abs(right - left))));
    setViewport(pinch.frame - anchor * length, length);
    manualViewUntil = performance.now() + 1400;
    update();
    return;
  }
  if (drag?.id === event.pointerId) updateSelection(event);
  else if (!drag) dropZone.classList.toggle("resize-edge", Boolean(selectionEdge(event)));
});
dropZone.addEventListener("pointerup", event => {
  if (drag?.id !== event.pointerId) return;
  updateSelection(event);
  if (drag.moved) refreshSelectionPlayback();
  else seekTo(frameAt(event));
  drag = undefined;
});
dropZone.addEventListener("lostpointercapture", event => {
  touchPointers.delete(event.pointerId);
  if (touchPointers.size < 2) pinch = undefined;
  if (drag?.id === event.pointerId) drag = undefined;
});

ui.open.addEventListener("click", () => ui.file.click());
ui["btn-open-empty"].addEventListener("click", () => ui.file.click());
ui.file.addEventListener("change", () => {
  void loadFile(ui.file.files[0]);
  ui.file.value = "";
});
let dragDepth = 0;
document.addEventListener("dragenter", event => {
  if (!event.dataTransfer?.types.includes("Files")) return;
  event.preventDefault();
  dragDepth++;
  document.body.classList.add("is-dragover");
});
document.addEventListener("dragover", event => {
  if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
});
document.addEventListener("dragleave", event => {
  if (!event.dataTransfer?.types.includes("Files")) return;
  dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth) document.body.classList.remove("is-dragover");
});
document.addEventListener("drop", event => {
  if (!event.dataTransfer?.files.length) return;
  event.preventDefault();
  dragDepth = 0;
  document.body.classList.remove("is-dragover");
  void loadFile(event.dataTransfer.files[0]);
});

ui.position.addEventListener("input", () => {
  seekTo(Number(ui.position.value));
});
ui.position.addEventListener("keydown", event => {
  if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
  event.preventDefault();
  const direction = event.key === "ArrowLeft" ? -1 : 1;
  const step = direction * Math.round(sampleRate / 10);
  if (!event.shiftKey) {
    seekTo(Math.max(0, Math.min(clip.frames, position + step)));
    return;
  }
  keyboardSelection ??= { anchor: selection?.start ?? position, edge: selection?.end ?? position };
  const { anchor, edge } = keyboardSelection;
  const next = Math.max(0, Math.min(clip.frames, edge + step));
  keyboardSelection.edge = next;
  selection = anchor === next ? undefined : { start: Math.min(anchor, next), end: Math.max(anchor, next) };
  refreshSelectionPlayback();
  update();
});
ui.play.addEventListener("click", togglePlayback);
ui["play-selection"].addEventListener("click", () => {
  stopPlayback();
  void startPlayback({ fromSelection: true });
});
ui["clear-selection"].addEventListener("click", clearSelection);
ui.loop.addEventListener("change", () => {
  if (!ui.loop.matches(":focus-visible")) ui.loop.blur();
  refreshSelectionPlayback();
});
ui["zoom-in"].addEventListener("click", () => zoom(.5));
ui["zoom-out"].addEventListener("click", () => zoom(2));
ui["zoom-reset"].addEventListener("click", () => zoom(clip.frames / viewLength));
ui["zoom-selection"].addEventListener("click", () => {
  setViewport((selection.start + selection.end - Math.max(minimumView(), selection.end - selection.start)) / 2, selection.end - selection.start);
  manualViewUntil = performance.now() + 1400;
  update();
});
ui.pan.addEventListener("input", () => {
  setViewport(Number(ui.pan.value) / 1000 * (clip.frames - viewLength), viewLength);
  manualViewUntil = performance.now() + 1400;
  update();
});
dropZone.addEventListener("wheel", event => {
  if (!clip || !event.ctrlKey) return;
  event.preventDefault();
  const bounds = canvas.getBoundingClientRect();
  const anchor = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
  zoom(Math.exp(Math.max(-100, Math.min(100, event.deltaY)) * .009), anchor);
}, { passive: false });
ui.stop.addEventListener("click", () => {
  stopPlayback();
  position = 0;
  if (viewStart > 0) setViewport(0, viewLength);
  ui.stop.disabled = true;
  update();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && ui["export-menu"].open) {
    ui["export-menu"].open = false;
    ui["export-menu"].querySelector("summary").focus();
    return;
  }
  if (!clip || event.repeat) return;
  const focusedControl = event.target.closest("input:not([type=range]), select, :is(button, summary):focus-visible");
  if (event.code === "Space" && !focusedControl) {
    event.preventDefault();
    togglePlayback();
  }
  if (event.key === "Escape" && selection) {
    clearSelection();
  }
  if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey &&
      event.key.toLowerCase() === "z" && !event.target.closest("input[type=number]") &&
      !ui.undo.disabled) {
    event.preventDefault();
    ui.undo.click();
  }
});

document.addEventListener("pointerdown", event => {
  if (!ui["export-menu"].contains(event.target)) ui["export-menu"].open = false;
});

function applyEdit(edit, { nextPosition = 0, keepSelection = false } = {}) {
  try {
    const message = edit();
    if (message === false) {
      status("El audio ya está normalizado.");
      return;
    }
    stopPlayback();
    playbackBuffer = peaks = undefined;
    if (!keepSelection) selection = keyboardSelection = undefined;
    if (!keepSelection) setViewport(0, clip.frames);
    position = Math.min(keepSelection ? position : nextPosition, clip.frames);
    ui.stop.disabled = position === 0;
    status(message);
    updateDurationInfo();
    update();
  } catch (error) {
    status(`No se pudo editar el audio. ${error.message}`, true);
  }
}

ui.trim.addEventListener("click", () => {
  if (!selection) return;
  applyEdit(() => {
    clip.trim(selection.start, selection.end);
    return "Se conservó el tramo seleccionado.";
  });
});
ui.delete.addEventListener("click", () => {
  if (!selection) return;
  applyEdit(() => {
    clip.delete_selection(selection.start, selection.end);
    return "Se eliminó el tramo seleccionado.";
  }, { nextPosition: selection.start });
});
ui.undo.addEventListener("click", () => {
  if (!clip?.can_undo) return;
  applyEdit(() => {
    clip.undo();
    return "Se deshizo la última edición.";
  });
});

function applyFade(fadeIn) {
  const length = Math.min(clip.frames, sampleRate * 2);
  const start = selection?.start ?? (fadeIn ? 0 : clip.frames - length);
  const end = selection?.end ?? (fadeIn ? length : clip.frames);
  const label = fadeIn ? "Fade in" : "Fade out";
  applyEdit(() => {
    clip.fade(start, end, fadeIn);
    return `${label} aplicado.`;
  }, { keepSelection: true });
}

ui["fade-in"].addEventListener("click", () => applyFade(true));
ui["fade-out"].addEventListener("click", () => applyFade(false));
ui.normalize.addEventListener("click", () => {
  applyEdit(() => clip.normalize() && "Se normalizó el audio completo.", { keepSelection: true });
});
function applyGain() {
  if (!clip) return;
  const db = ui["gain-db"].valueAsNumber;
  const label = `Ganancia ${db > 0 ? "+" : ""}${db} dB`;
  applyEdit(() => {
    const clipped = clip.gain(selection?.start ?? 0, selection?.end ?? clip.frames, db);
    return clipped
      ? `${label}: ${clipped} muestras saturadas.`
      : `${label} aplicada.`;
  }, { keepSelection: true });
}

ui["gain-submit"].addEventListener("click", applyGain);
ui["gain-db"].addEventListener("keydown", event => {
  if (event.key === "Enter") applyGain();
});

function downloadAudio(blob, extension, sourceName = filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${sourceName.replace(/\.[^.]+$/, "") || sourceName}-editado.${extension}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

function updateExportControls() {
  ui.export.disabled = ui["export-mp3"].disabled = ui.bitrate.disabled = !clip || exportingMp3;
  ui["export-progress"].hidden = !exportingMp3;
}

ui.export.addEventListener("click", () => {
  try {
    downloadAudio(new Blob([clip.wav()], { type: "audio/wav" }), "wav");
    ui["export-menu"].open = false;
    status("WAV generado.");
  } catch (error) {
    status(`No se pudo exportar el audio. ${error.message}`, true);
  }
});

async function mp3Channels() {
  const count = Math.min(2, channelCount);
  if ([32000, 44100, 48000].includes(sampleRate)) {
    const channels = Array.from({ length: count }, (_, index) => {
      const samples = new Float32Array(clip.frames);
      clip.copy_channel_to(index, samples);
      return samples;
    });
    return { channels, sampleRate };
  }

  const offline = new OfflineAudioContext(count, Math.ceil(clip.frames / sampleRate * 44100), 44100);
  const source = offline.createBufferSource();
  source.buffer = offline.createBuffer(count, clip.frames, sampleRate);
  for (let index = 0; index < count; index++) {
    clip.copy_channel_to(index, source.buffer.getChannelData(index));
  }
  source.connect(offline.destination);
  source.start();
  const resampled = await offline.startRendering();
  const channels = Array.from({ length: count }, (_, index) => resampled.getChannelData(index));
  return { channels, sampleRate: resampled.sampleRate };
}

ui["export-mp3"].addEventListener("click", async () => {
  if (!clip || exportingMp3) return;
  const sourceName = filename;
  const bitrate = Number(ui.bitrate.value);
  exportingMp3 = true;
  ui["export-menu"].open = false;
  ui["export-progress"].value = 0;
  updateExportControls();
  status(`Codificando MP3 a ${bitrate} kbps…`);
  let worker;
  let workerUrl;
  try {
    const audio = await mp3Channels();
    if (portableEncoder) {
      workerUrl = URL.createObjectURL(new Blob([portableEncoder], { type: "text/javascript" }));
    }
    worker = new Worker(workerUrl ?? "./mp3-worker.js");
    const blob = await new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => {
        if (data.blob) resolve(data.blob);
        else if (data.error) reject(new Error(data.error));
        else ui["export-progress"].value = data.progress;
      };
      worker.onerror = error => reject(new Error(error.message || "No se pudo iniciar el codificador."));
      worker.onmessageerror = () => reject(new Error("No se pudo recibir el MP3."));
      worker.postMessage({ ...audio, bitrate }, audio.channels.map(channel => channel.buffer));
    });
    ui["export-progress"].value = 100;
    downloadAudio(blob, "mp3", sourceName);
    status(`MP3 generado a ${bitrate} kbps.`);
  } catch (error) {
    status(`No se pudo exportar el MP3. ${error.message}`, true);
  } finally {
    worker?.terminate();
    if (workerUrl) URL.revokeObjectURL(workerUrl);
    exportingMp3 = false;
    updateExportControls();
  }
});

if (location.protocol !== "file:" && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(error => console.warn("No se pudo activar el modo sin conexión.", error));
}

new ResizeObserver(draw).observe(canvas);
document.fonts?.ready.then(() => {
  peaks = undefined;
  draw();
});

export async function initialize(load, bundledEncoder) {
  try {
    AudioClip = await load();
    portableEncoder = bundledEncoder;
    ui.open.disabled = false;
    ui["btn-open-empty"].disabled = false;
    status("");
  } catch (error) {
    status(`No se pudo iniciar el motor WebAssembly. ${error.message}`, true);
  }
}
