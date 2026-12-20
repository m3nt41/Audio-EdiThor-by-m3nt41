# AudioEdiThor

Editor de audio 8-bit para recortar archivos, aplicar efectos y exportar a WAV de 16 bits o MP3 a 128, 192 y 320 kbps. El audio se procesa en tu dispositivo.

## Formas de usarlo

### Doble clic · edición portátil

Descarga o clona el repositorio, extrae el ZIP si corresponde y haz doble clic en `index.html` dentro de la carpeta. Mantén los archivos juntos. El motor, la fuente y el codificador MP3 ya están incluidos en `portable/`, así que puedes editar y exportar sin conexión desde la primera apertura.

### Navegador · sitio web o dominio propio

Cuando el editor esté publicado, abre su URL y guárdala como marcador si quieres volver desde el navegador. Se puede alojar en un dominio o subdominio propio. Para publicar tu propia copia, consulta [Publicar el sitio](#publicar-el-sitio).

### App instalable · PWA

Desde la página publicada, busca la opción de instalar o añadir a la pantalla de inicio en el menú de tu navegador. Podrás abrir el editor desde su icono. Una vez que termine la primera carga, puedes volver a abrirlo y editar sin conexión.

## Editar un audio

Arrastra un archivo al editor o pulsa **Elegir archivo**. Marca un tramo en la onda y elige **Conservar** o **Eliminar**. Puedes deshacer hasta 20 pasos, escuchar el resultado y descargarlo desde **Exportar**. Los formatos de entrada dependen de lo que pueda decodificar el navegador.

Los fades y la ganancia se aplican a la selección cuando hay una. Sin selección, los fades usan hasta dos segundos y la ganancia afecta a todo el audio. **Normalizar** ajusta el pico del archivo completo. El volumen de escucha no modifica el WAV exportado.

**Atajos.** Espacio reproduce o pausa, Esc limpia la selección y Ctrl o ⌘ + Z deshace. En el control de posición, las flechas mueven el cursor y Mayús + flecha ajusta la selección. Ctrl + rueda acerca o aleja la onda. Para repetir un tramo, selecciónalo y activa **Loop**.

## Desarrollo · modificar o probar tu copia

Clona el repositorio con acceso a GitHub. Si tienes permisos para crear un fork, puedes trabajar allí y proponer los cambios mediante un pull request. Necesitas Rust instalado con rustup, Node.js con npm y, para el servidor local del ejemplo, Python.

```sh
rustup target add wasm32-unknown-unknown
npm ci
npm run build
python -m http.server 5500 --bind 127.0.0.1 --directory dist
```

Abre [localhost:5500](http://127.0.0.1:5500). `npm run build` genera `dist/` para la web y actualiza `portable/audioedithor.js` para el doble clic. Si cambias el editor, vuelve a compilar antes de probar las dos formas de abrirlo. Para comprobar el motor, ejecuta `cargo test --locked`.

- [index.html](index.html), [style.css](style.css) y [app.js](app.js) contienen la interfaz, los controles y la reproducción con Web Audio.
- [src/audio.rs](src/audio.rs) contiene operaciones como el recorte, los efectos y la exportación WAV. [src/lib.rs](src/lib.rs) conecta el motor Rust con WebAssembly.
- [mp3-worker.js](mp3-worker.js) codifica MP3 en segundo plano. [sw.js](sw.js) se encarga de los recursos que usa la app sin conexión.

## Publicar el sitio

El contenido de `dist/` se puede servir en un alojamiento estático con HTTPS. En Vercel, importa el repositorio y usa el [vercel.json](vercel.json) incluido, que instala las dependencias, ejecuta el build y publica esa carpeta.

Al conectar el dominio definitivo, configura `SITE_URL` en el entorno de producción con la raíz HTTPS, por ejemplo `https://audio.tudominio.com/`. El build usa esa dirección para generar la URL canónica y los metadatos de la imagen al compartir.

## Créditos

- Tipografía [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P).
- Codificación MP3 con [lamejs](https://github.com/zhuker/lamejs), basado en [LAME](https://lame.sourceforge.io/).

Los [créditos y avisos de terceros](licenses/CREDITOS.txt) acompañan la distribución. El avance del proyecto está en [PLAN.md](PLAN.md).
