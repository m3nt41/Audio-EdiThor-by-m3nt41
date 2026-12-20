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
- [ ] Añadir fades, normalización y ganancia en dB. Mantener el volumen de escucha independiente del audio exportado.
- [ ] Recuperar el loop, los bordes ajustables de selección, la regla de tiempo y el zoom con desplazamiento.

## Hito 3 · Compatibilidad y publicación

- [ ] Exportar MP3 a 128, 192 y 320 kbps con progreso.
- [ ] Verificar formatos de entrada, gestos en móvil y navegación con teclado.
- [ ] Medir la respuesta con audios largos después de agregar el historial y preparar el despliegue estático.
- [x] Recuperar la estética 8-bit y reutilizar el icono original con el nombre AudioEdiThor.
- [ ] Adaptar la imagen de vista previa del editor anterior al nombre AudioEdiThor.
- [ ] Publicar la web estática en el subdominio HTTPS.

## Hito 4 · App instalable

- [ ] Habilitar la instalación como PWA desde la misma web.
- [ ] Guardar localmente los recursos de la app para abrir y editar audio sin conexión después de la primera carga. Incluir Wasm, fuentes y el codificador MP3 en esa verificación.

La edición portable para abrir con doble clic queda como opción posterior.

## Seguimiento

- **Hito 1 verificado.** Compilación Wasm y dos pruebas del motor Rust. En Chrome se comprobó selección, reproducción, pausa, recorte y descarga. Un WAV mono de 4 s produjo un recorte de 1 s y uno estéreo de 120 s produjo un recorte de 30 s. Ambos archivos conservaron los canales y la exportación PCM de 16 bits. La interfaz se probó a 375 px de ancho.
- **Edición y diseño.** Pasaron cuatro pruebas del motor Rust y la compilación Wasm. En Chrome se verificó la reproducción después de eliminar una selección, la restauración exacta de las muestras estéreo y el límite de 20 pasos con un WAV de dos minutos. Se revisó el diseño a 1220 y 375 px de ancho.
- **Siguiente entrega.** Implementar fades, normalización y ganancia en dB. Verificar los efectos sobre la selección y mantener el volumen de escucha independiente de la exportación.

Actualizar las casillas y las verificaciones de este archivo en cada entrega.
