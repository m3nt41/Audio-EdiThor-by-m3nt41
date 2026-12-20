# Plan de Audio EdiThor

La referencia de comportamiento es la versión anterior del editor. La web sigue siendo estática y el audio se procesa en el navegador. Web Audio gestiona la decodificación y la reproducción. Rust gestiona los datos editables, los picos de la onda y la exportación WAV. La licencia queda pendiente.

## Hito 1 · Recortar y exportar en la web

- [x] Abrir o arrastrar audio y mostrar forma de onda y duración.
- [x] Seleccionar y reproducir un tramo. Desplazarse por el audio, pausar y detener.
- [x] Conservar el tramo en Rust y exportarlo como WAV PCM de 16 bits.
- [x] Compilar WebAssembly y verificar en Rust los recortes y las muestras exportadas.
- [x] Verificar el flujo en navegador con WAV mono y estéreo y comprobar un archivo largo.

## Hito 2 · Edición y transporte

- [ ] Eliminar selección, deshacer y definir un límite de memoria para el historial.
- [ ] Añadir fades, normalización y ganancia en dB. Mantener el volumen de escucha independiente del audio exportado.
- [ ] Recuperar el loop, los bordes ajustables de selección, la regla de tiempo y el zoom con desplazamiento.

## Hito 3 · Compatibilidad y publicación

- [ ] Exportar MP3 a 128, 192 y 320 kbps con progreso.
- [ ] Verificar formatos de entrada, gestos en móvil y navegación con teclado.
- [ ] Medir la respuesta con audios largos después de agregar el historial y preparar el despliegue estático.

## Seguimiento

- **Hito 1 verificado.** Compilación Wasm y dos pruebas del motor Rust. En Chrome se comprobó selección, reproducción, pausa, recorte y descarga. Un WAV mono de 4 s produjo un recorte de 1 s y uno estéreo de 120 s produjo un recorte de 30 s. Ambos archivos conservaron los canales y la exportación PCM de 16 bits. La interfaz se probó a 375 px de ancho.
- **Siguiente entrega.** Implementar eliminar selección y deshacer. Verificar que se recuperan muestras, duración y canales, y comprobar cuánto historial se puede conservar con audios largos.

Actualizar las casillas y las verificaciones de este archivo en cada entrega.
