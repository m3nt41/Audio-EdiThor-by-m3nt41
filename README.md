# AudioEdiThor

Editor de audio en el navegador. El motor Rust compilado a WebAssembly calcula la forma de onda, aplica las ediciones y genera WAV PCM de 16 bits. Web Audio abre y reproduce archivos localmente. La exportación MP3 ofrece 128, 192 y 320 kbps.

## Abrir con doble clic

Abre `index.html` desde la carpeta del proyecto. El paquete de `portable/` incorpora el motor, la fuente y el codificador MP3 para trabajar directamente en el navegador sin servidor ni conexión. Mantén los archivos de la carpeta juntos.

## Compilar y probar la versión web

Con Rust, Node.js y Python disponibles, ejecuta estos comandos desde la raíz.

```sh
rustup target add wasm32-unknown-unknown
npm ci
npm run build
python -m http.server 5500 --bind 127.0.0.1 --directory dist
```

`npm run build` regenera la carpeta `dist/` y el paquete de `portable/`.

Abre [localhost:5500](http://127.0.0.1:5500). Arrastra un audio, marca un tramo en la onda y elige **Conservar selección** o **Eliminar selección**. Puedes volver hasta 20 pasos con **Deshacer** (`Ctrl+Z` o `⌘Z`), escuchar el resultado y descargarlo con **Exportar WAV**.

Los fades y la ganancia se aplican a la selección cuando hay una. Sin selección, los fades usan hasta dos segundos y la ganancia afecta a todo el audio. **Normalizar** ajusta el pico del archivo completo. El volumen de escucha no modifica el WAV exportado.

Usa Espacio para reproducir o pausar, Esc para limpiar la selección y Ctrl o ⌘ + Z para deshacer. Desde el control de posición, las flechas desplazan el cursor y Mayús + flecha ajusta una selección. También puedes arrastrar los bordes en la onda, activar el loop o usar Ctrl + rueda, los botones de zoom y la barra de desplazamiento.

Para verificar el motor por separado, ejecuta `cargo test --locked`.

## Web y app

La misma compilación estática sirve para el navegador y para la app instalable. Cuando el navegador lo permita, instala AudioEdiThor desde la barra de direcciones o el menú del navegador. Una vez completada la primera carga, la app puede abrir y editar sin conexión. El navegador solo admite los formatos de entrada que pueda decodificar.

Vercel usa la configuración de `vercel.json` para compilar y publicar `dist/`. Define `SITE_URL` con la raíz HTTPS definitiva en el entorno de producción para generar el canonical y los metadatos de la imagen al compartir.

## Créditos

La estética y el icono pixel art vienen del editor 8-bit original. La interfaz usa [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P). El codificador de MP3 es [lamejs](https://github.com/zhuker/lamejs), una implementación en JavaScript de [LAME](https://lame.sourceforge.io/). La distribución incluye el codificador separado y los avisos de la fuente y del codificador en `vendor/`.

El avance y el siguiente paso están en [PLAN.md](PLAN.md).
