# Audio EdiThor

Editor de audio en el navegador. El motor Rust compilado a WebAssembly calcula la forma de onda, recorta el audio y genera WAV PCM de 16 bits. Web Audio abre y reproduce archivos localmente.

## Probar en local

Con Rust, [wasm-pack](https://github.com/wasm-bindgen/wasm-pack) y Python disponibles, ejecuta estos comandos desde la raíz.

```sh
rustup target add wasm32-unknown-unknown
wasm-pack build --target web --no-opt
python -m http.server 5500 --bind 127.0.0.1
```

Abre [localhost:5500](http://127.0.0.1:5500). Arrastra un audio, marca un tramo en la onda y pulsa **Conservar selección**. Puedes escuchar el resultado y descargarlo con **Exportar WAV**.

Para verificar el motor por separado, ejecuta `cargo test --locked`.

El avance y el siguiente paso están en [PLAN.md](PLAN.md).
