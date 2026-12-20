# Plan de AudioEdiThor

AudioEdiThor comparte la familia de nombres con WebEdiThor. La versión anterior del editor es la referencia de diseño y comportamiento. La web sigue siendo estática y el audio se procesa en el navegador. Web Audio gestiona la decodificación y la reproducción. Rust gestiona los datos editables, los picos de la onda y la exportación WAV. La licencia queda pendiente.

## Hito 1 · Recortar y exportar en la web

- [x] Abrir o arrastrar audio y mostrar forma de onda y duración.
- [x] Seleccionar y reproducir un tramo. Desplazarse por el audio, pausar y detener.
- [x] Conservar el tramo en Rust y exportarlo como WAV PCM de 16 bits.
- [x] Compilar WebAssembly y verificar en Rust los recortes y las muestras exportadas.
- [x] Verificar el flujo en navegador con WAV mono y estéreo y comprobar un archivo largo.

## Hito 2 · Edición y transporte

- [x] Eliminar selección y deshacer hasta 20 pasos. Para los recortes, el historial guarda rangos y comparte las muestras del archivo original.
- [x] Añadir fades, normalización y ganancia en dB. Mantener el volumen de escucha independiente del audio exportado.
- [x] Recuperar el loop, los bordes ajustables de selección, la regla de tiempo y el zoom con desplazamiento, rueda y gesto de dos dedos.

## Hito 3 · Compatibilidad y publicación

- [x] Exportar MP3 a 128, 192 y 320 kbps con progreso.
- [x] Verificar en Chrome los formatos de entrada, los gestos en una pantalla móvil emulada y la navegación con teclado.
- [x] Medir la respuesta con audios largos después de agregar el historial y preparar el despliegue estático con `vercel.json`.
- [x] Reutilizar la maqueta, el CSS y el icono originales con el nombre AudioEdiThor. Mantener el botón de apertura en el centro de la onda vacía y el menú Exportar en la esquina superior derecha.
- [x] Adaptar la imagen de vista previa del editor anterior al nombre AudioEdiThor.
- [ ] Publicar la web estática en Vercel al completar el editor. Subdominio tentativo `audioedithor.m3nt41.com`. Confirmar el nombre, conectar el repo, configurar DNS y comprobar HTTPS. [Dominios personalizados de Vercel](https://vercel.com/docs/domains/working-with-domains/add-a-domain)

### SEO para la versión web

- [x] Título descriptivo, descripción, Open Graph básico y texto en el HTML que explica qué hace el editor y dónde se procesa el audio.
- [x] Generar canonical, URL de Open Graph e imagen absoluta cuando el build de producción recibe `SITE_URL`.
- [ ] Definir `SITE_URL` en Vercel con el dominio definitivo y verificar los metadatos servidos.
- [ ] Verificar que la portada de producción responde con HTTP 200, permite el rastreo y no lleva `noindex`. Mantener las vistas previas fuera del índice y redirigir las URLs de producción alternativas al dominio principal. [Cabeceras de Vercel](https://vercel.com/docs/headers/response-headers)
- [ ] Verificar la propiedad en Google Search Console e inspeccionar y solicitar la indexación de la portada. Añadir sitemap si hay más páginas públicas que descubrir. Revisar después el estado de indexación. [Guía de Google Search Central](https://developers.google.com/search/docs/fundamentals/seo-starter-guide)

## Hito 4 · App instalable

- [x] Habilitar la instalación como PWA desde la misma web.
- [x] Guardar localmente Wasm, fuente, codificador y recursos de la app. Se verificó una recarga sin conexión seguida de recorte y exportación a WAV y MP3.

- [x] Abrir el `index.html` directamente mediante `file://`, con el motor, la fuente y el codificador MP3 incorporados en el paquete portátil.

## Seguimiento

- **Hito 1 verificado.** Compilación Wasm y dos pruebas del motor Rust. En Chrome se comprobó selección, reproducción, pausa, recorte y descarga. Un WAV mono de 4 s produjo un recorte de 1 s y uno estéreo de 120 s produjo un recorte de 30 s. Ambos archivos conservaron los canales y la exportación PCM de 16 bits. La interfaz se probó a 375 px de ancho.
- **Edición y diseño.** Pasaron cuatro pruebas del motor Rust y la compilación Wasm. En Chrome se verificó la reproducción después de eliminar una selección, la restauración exacta de las muestras estéreo y el límite de 20 pasos con un WAV de dos minutos. Se revisó el diseño a 1220 y 375 px de ancho.
- **Efectos y escucha.** Pasaron cinco pruebas del motor Rust y la compilación Wasm. En Chrome se comprobaron los fades, la saturación al aplicar ganancia, la normalización a 0,99 de pico y la restauración con Deshacer. El WAV exportado fue idéntico con el volumen de escucha al 0 %. El historial de efectos conserva hasta 128 MiB de muestras anteriores, con espacio para el último efecto si supera ese tamaño.
- **Build de publicación.** Pasaron cinco pruebas Rust, la compilación Wasm y `npm ci` + `npm run build`. En Chrome se verificaron WAV, MP3, FLAC, Ogg Vorbis, M4A/AAC y Opus como entradas, la salida MP3 en las tres calidades, el loop, los bordes, el zoom y los atajos. A 375 px, la selección táctil y el gesto de dos dedos funcionaron sin desbordamiento horizontal. Chrome no reportó impedimentos de instalación en un perfil normal.
- **Audio largo.** En la prueba final, un WAV estéreo de 120 s tardó aproximadamente 4,2 s en cargar, incluida su transferencia a Chrome. Aplicar un fade tardó aproximadamente 0,15 s y se pudo deshacer.
- **Paridad visual.** En Chrome, las capturas del editor original y de AudioEdiThor coincidieron debajo de la cabecera a 1534 y 375 px de ancho, con la onda vacía y con el mismo WAV cargado. La cabecera muestra el nombre AudioEdiThor.
- **Apertura por doble clic.** Se abrió el `index.html` por `file://` en Firefox y Chrome con la red bloqueada. Se verificaron la fuente, la apertura desde el botón central, el recorte, la reproducción y la exportación WAV y MP3. En Firefox se repitió la comparación visual contra el original en escritorio y móvil, con coincidencia debajo de la cabecera.
- **Duraciones.** La cabecera distingue el audio actual del original cuando cambian de duración. La selección muestra su longitud y sus límites con milisegundos. En Firefox se comprobó un recorte de 0,400 s contra la duración del WAV exportado y se verificaron Eliminar, Deshacer y abrir otro archivo.
- **Pendiente de publicación.** Vercel CLI requiere volver a iniciar sesión. Confirmar el subdominio antes de asignarlo, realizar el despliegue y completar las comprobaciones de DNS, HTTPS e indexación.

Actualizar las casillas y las verificaciones de este archivo en cada entrega.
