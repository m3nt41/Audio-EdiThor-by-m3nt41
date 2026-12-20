import { initialize } from "../app.js";
import { AudioClip, initSync } from "../pkg/audio_edithor.js";
import wasm from "../pkg/audio_edithor_bg.wasm";
import font from "../node_modules/@fontsource/press-start-2p/files/press-start-2p-latin-400-normal.woff2";
import encoder from "../node_modules/lamejs/lame.min.js?portable";
import worker from "../mp3-worker.js?portable";

void initialize(async () => {
  const face = new FontFace("Press Start 2P", font);
  document.fonts.add(await face.load());
  initSync({ module: wasm });
  return AudioClip;
}, `${encoder}\n${worker}`);
