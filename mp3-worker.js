// El codificador se distribuye como una dependencia separada de AudioEdiThor.
if (typeof lamejs === "undefined") importScripts("./vendor/lame.all.js");

const blockSize = 1152;

function toPcm(source, target, index, length) {
  for (let i = 0; i < length; i++) {
    const sample = Math.max(-1, Math.min(1, source[index + i]));
    target[i] = sample * (sample < 0 ? 32768 : 32767);
  }
}

self.addEventListener("message", event => {
  try {
    const { channels, sampleRate, bitrate } = event.data;
    const encoder = new lamejs.Mp3Encoder(channels.length, sampleRate, bitrate);
    const [left, right] = channels;
    const leftBlock = new Int16Array(blockSize);
    const rightBlock = right ? new Int16Array(blockSize) : undefined;
    const parts = [];
    let lastProgress = performance.now();

    for (let i = 0; i < left.length; i += blockSize) {
      const length = Math.min(blockSize, left.length - i);
      toPcm(left, leftBlock, i, length);
      if (right) toPcm(right, rightBlock, i, length);
      const l = length === blockSize ? leftBlock : leftBlock.subarray(0, length);
      const r = length === blockSize ? rightBlock : rightBlock?.subarray(0, length);
      const part = right ? encoder.encodeBuffer(l, r) : encoder.encodeBuffer(l);
      if (part.length) parts.push(part);

      if (performance.now() - lastProgress >= 80) {
        self.postMessage({ progress: Math.round(i / left.length * 100) });
        lastProgress = performance.now();
      }
    }

    const tail = encoder.flush();
    if (tail.length) parts.push(tail);
    self.postMessage({ blob: new Blob(parts, { type: "audio/mpeg" }) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
});
