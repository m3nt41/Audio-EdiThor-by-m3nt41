# AudioEdiThor

Editor de audio en el navegador. El motor Rust compilado a WebAssembly calcula la forma de onda, recorta el audio y genera WAV PCM de 16 bits. Web Audio abre y reproduce archivos localmente.

## Probar en local

Con Rust, [wasm-pack](https://github.com/wasm-bindgen/wasm-pack) y Python disponibles, ejecuta estos comandos desde la raíz.

```sh
rustup target add wasm32-unknown-unknown
wasm-pack build --target web --no-opt
python -m http.server 5500 --bind 127.0.0.1
```

Abre [localhost:5500](http://127.0.0.1:5500). Arrastra un audio, marca un tramo en la onda y elige **Conservar selección** o **Eliminar selección**. Puedes volver hasta 20 pasos con **Deshacer** (`Ctrl+Z` o `⌘Z`), escuchar el resultado y descargarlo con **Exportar WAV**.

Los fades y la ganancia se aplican a la selección cuando hay una. Sin selección, los fades usan hasta dos segundos y la ganancia afecta a todo el audio. **Normalizar** ajusta el pico del archivo completo. El volumen de escucha no modifica el WAV exportado.

Para verificar el motor por separado, ejecuta `cargo test --locked`.

La estética y el icono pixel art vienen del editor 8-bit original. La interfaz usa [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P).

El avance y el siguiente paso están en [PLAN.md](PLAN.md).
