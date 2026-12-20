(() => {
  function showError(message) {
    const status = document.getElementById("status");
    status.textContent = message;
    status.classList.add("is-error");
  }

  if (location.protocol === "file:") {
    const script = document.createElement("script");
    script.src = "./portable/audioedithor.js";
    script.addEventListener("error", () => {
      showError("Falta el paquete portátil. Abre index.html junto a la carpeta portable.");
    });
    document.head.append(script);
  } else {
    import("./app.js")
      .then(app => app.initialize(async () => {
        const wasm = await import("./pkg/audio_edithor.js");
        await wasm.default();
        return wasm.AudioClip;
      }))
      .catch(error => showError(`No se pudo iniciar AudioEdiThor. ${error.message}`));
  }
})();
