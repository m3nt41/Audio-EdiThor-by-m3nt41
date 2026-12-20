const ui = Object.fromEntries(
  Array.from(document.querySelectorAll("[id]"), element => [element.id, element]),
);
const canvas = ui.wave;
const painter = canvas.getContext("2d");
const dropZone = ui["drop-zone"];
const palette = getComputedStyle(document.documentElement);
const waveColor = palette.getPropertyValue("--green").trim();
const cursorColor = palette.getPropertyValue("--pink").trim();

let AudioClip;
let context;
let monitorGain;
let clip;
let sampleRate;
let channelCount;
let playbackBuffer;
let filename;
let position = 0;
let selection;
let drag;
let playback;
let animation;
let loadRequest = 0;
const volumeKey = "audioedithor-listening-volume";
const effectControls = [ui["fade-in"], ui["fade-out"], ui.normalize, ui["gain-db"], ui["gain-submit"]];

function status(message, error = false) {
  ui.status.textContent = message;
  ui.status.classList.toggle("error", error);
}

function formatTime(frames) {
  const hundredths = Math.floor(frames / sampleRate * 100);
  const seconds = (hundredths % 6000 / 100).toFixed(2);
  return `${Math.floor(hundredths / 6000)}:${seconds.padStart(5, "0")}`;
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
  ui.time.textContent = `${formatTime(position)} / ${formatTime(clip.frames)}`;
  ui.selection.textContent = selection
    ? `${formatTime(selection.start)} – ${formatTime(selection.end)}`
    : "Sin selección";
  ui.trim.disabled = !selection;
  ui.delete.disabled = !selection || selection.end - selection.start === clip.frames;
  ui.undo.disabled = !clip.can_undo;
}

let peaks;

function draw() {
  if (!clip) return;
  const bounds = canvas.getBoundingClientRect();
  const width = Math.round(bounds.width * window.devicePixelRatio);
  const height = Math.round(bounds.height * window.devicePixelRatio);
  if (!width || !height) return;

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  if (!peaks || peaks.length !== width * 2) peaks = clip.peaks(width);

  painter.clearRect(0, 0, width, height);
  painter.fillStyle = "#242638";
  painter.fillRect(0, Math.floor(height / 2), width, 1);
  if (selection) {
    painter.fillStyle = "#70dcff30";
    const left = width * selection.start / clip.frames;
    const right = width * selection.end / clip.frames;
    painter.fillRect(left, 0, right - left, height);
  }
  painter.fillStyle = waveColor;
  for (let x = 0; x < width; x++) {
    const min = Math.max(-1, Math.min(1, peaks[x * 2]));
    const max = Math.max(-1, Math.min(1, peaks[x * 2 + 1]));
    const top = height * (0.5 - max * 0.45);
    painter.fillRect(x, top, 1, Math.max(1, height * (max - min) * 0.45));
  }
  painter.fillStyle = cursorColor;
  painter.fillRect(Math.min(width - 1, Math.round(width * position / clip.frames)), 0, 1, height);
}

function update() {
  updateTimeline();
  draw();
}

function playbackPosition() {
  if (!playback) return position;
  const elapsed = Math.floor((context.currentTime - playback.startedAt) * sampleRate);
  return Math.min(playback.end, playback.start + Math.max(0, elapsed));
}

function stopPlayback() {
  if (playback) {
    position = playbackPosition();
    const { source } = playback;
    playback = undefined;
    source.stop();
    source.disconnect();
  }
  cancelAnimationFrame(animation);
  ui.play.textContent = "Reproducir";
  ui.stop.disabled = !clip || position === 0;
}

async function togglePlayback() {
  if (!clip) return;
  if (playback) {
    stopPlayback();
    update();
    return;
  }

  const playingClip = clip;
  try {
    await context.resume();
    if (clip !== playingClip || playback) return;

    if (!playbackBuffer) {
      const buffer = context.createBuffer(channelCount, clip.frames, sampleRate);
      for (let index = 0; index < channelCount; index++) {
        clip.copy_channel_to(index, buffer.getChannelData(index));
      }
      playbackBuffer = buffer;
    }

    const end = selection?.end ?? clip.frames;
    const start = selection
      ? (position >= selection.start && position < end ? position : selection.start)
      : (position < end ? position : 0);
    const source = context.createBufferSource();
    source.buffer = playbackBuffer;
    source.connect(monitorGain);
    source.onended = () => {
      if (playback?.source !== source) return;
      playback = undefined;
      source.disconnect();
      stopPlayback();
      position = end;
      ui.stop.disabled = false;
      update();
    };
    source.start(0, start / sampleRate, (end - start) / sampleRate);
    playback = { source, start, end, startedAt: context.currentTime };
    ui.play.textContent = "Pausar";
    ui.stop.disabled = false;

    function tick() {
      position = playbackPosition();
      update();
      animation = requestAnimationFrame(tick);
    }
    tick();
  } catch (error) {
    status(`No se pudo reproducir el audio. ${error.message}`, true);
  }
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
    channelCount = decoded.numberOfChannels;
    playbackBuffer = decoded;
    filename = file.name;
    peaks = selection = drag = undefined;
    position = 0;
    ui.filename.textContent = filename;
    ui.filename.title = filename;
    ui["file-info"].hidden = false;
    const channels = channelCount === 1 ? "Mono" : channelCount === 2 ? "Estéreo" : `${channelCount} canales`;
    ui.format.textContent = `${sampleRate} Hz · ${channels}`;
    ui.empty.hidden = true;
    dropZone.classList.add("loaded");
    ui.play.disabled = ui.export.disabled = ui.position.disabled = false;
    for (const control of effectControls) control.disabled = false;
    ui.stop.disabled = true;
    status("Arrastra sobre la onda para seleccionar un tramo.");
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
  return Math.round(fraction * clip.frames);
}

function updateSelection(event) {
  const frame = frameAt(event);
  const moved = Math.abs(event.clientX - drag.x) >= 3;
  selection = moved && frame !== drag.frame
    ? { start: Math.min(frame, drag.frame), end: Math.max(frame, drag.frame) }
    : undefined;
  position = selection?.start ?? frame;
  ui.stop.disabled = position === 0;
  update();
}

canvas.addEventListener("pointerdown", event => {
  if (!clip || !event.isPrimary || event.button !== 0) return;
  stopPlayback();
  drag = { id: event.pointerId, frame: frameAt(event), x: event.clientX };
  canvas.setPointerCapture(event.pointerId);
  updateSelection(event);
});
canvas.addEventListener("pointermove", event => {
  if (drag?.id === event.pointerId) updateSelection(event);
});
canvas.addEventListener("pointerup", event => {
  if (drag?.id !== event.pointerId) return;
  updateSelection(event);
  drag = undefined;
});
canvas.addEventListener("lostpointercapture", () => { drag = undefined; });

ui.open.addEventListener("click", () => ui.file.click());
ui.file.addEventListener("change", () => {
  void loadFile(ui.file.files[0]);
  ui.file.value = "";
});
document.addEventListener("dragover", event => {
  if (!event.dataTransfer.types.includes("Files")) return;
  event.preventDefault();
  dropZone.classList.add("dragging");
});
document.addEventListener("dragleave", event => {
  if (!event.relatedTarget) dropZone.classList.remove("dragging");
});
document.addEventListener("drop", event => {
  if (!event.dataTransfer.files.length) return;
  event.preventDefault();
  dropZone.classList.remove("dragging");
  void loadFile(event.dataTransfer.files[0]);
});

ui.position.addEventListener("input", () => {
  stopPlayback();
  position = Number(ui.position.value);
  ui.stop.disabled = position === 0;
  update();
});
ui.play.addEventListener("click", () => void togglePlayback());
ui.stop.addEventListener("click", () => {
  stopPlayback();
  position = 0;
  ui.stop.disabled = true;
  update();
});
document.addEventListener("keydown", event => {
  if (!clip || event.repeat) return;
  if (event.code === "Space" && !event.target.closest("button, input")) {
    event.preventDefault();
    void togglePlayback();
  }
  if (event.key === "Escape" && selection) {
    selection = undefined;
    update();
  }
  if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey &&
      event.key.toLowerCase() === "z" && !event.target.closest("input[type=number]") &&
      !ui.undo.disabled) {
    event.preventDefault();
    ui.undo.click();
  }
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
    if (!keepSelection) selection = undefined;
    position = Math.min(keepSelection ? position : nextPosition, clip.frames);
    ui.stop.disabled = position === 0;
    status(message);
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
ui.gain.addEventListener("submit", event => {
  event.preventDefault();
  if (!clip) return;
  const db = ui["gain-db"].valueAsNumber;
  const label = `Ganancia ${db > 0 ? "+" : ""}${db} dB`;
  applyEdit(() => {
    const clipped = clip.gain(selection?.start ?? 0, selection?.end ?? clip.frames, db);
    return clipped
      ? `${label}: ${clipped} muestras saturadas.`
      : `${label} aplicada.`;
  }, { keepSelection: true });
});

ui.export.addEventListener("click", () => {
  try {
    const url = URL.createObjectURL(new Blob([clip.wav()], { type: "audio/wav" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${filename.replace(/\.[^.]+$/, "")}-editado.wav`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
    status("WAV generado.");
  } catch (error) {
    status(`No se pudo exportar el audio. ${error.message}`, true);
  }
});

new ResizeObserver(draw).observe(canvas);

try {
  const wasm = await import("./pkg/audio_edithor.js");
  await wasm.default();
  AudioClip = wasm.AudioClip;
  ui.open.disabled = false;
  status("Abre un audio para empezar.");
} catch (error) {
  status(`No se pudo iniciar el motor WebAssembly. ${error.message}`, true);
}
