document.addEventListener("DOMContentLoaded", () => {
  const shell = document.querySelector(".image-tool-shell");
  if (!shell) return;

  const input = document.getElementById("image-file-input");
  const dropzone = document.getElementById("image-dropzone");
  const previewCard = document.getElementById("image-preview-card");
  const preview = document.getElementById("image-preview");
  const fileName = document.getElementById("image-file-name");
  const fileDetails = document.getElementById("image-file-details");
  const removeButton = document.getElementById("image-remove-button");
  const fullscreenButton = document.getElementById("image-fullscreen-button");
  const downloadButton = document.getElementById("image-download-button");
  const downloadLabel = document.getElementById("download-button-label");
  const status = document.getElementById("image-status");
  const outputSummary = document.getElementById("output-summary");
  const outputSize = document.getElementById("output-size");
  const widthInput = document.getElementById("resize-width");
  const heightInput = document.getElementById("resize-height");
  const lockRatio = document.getElementById("lock-ratio");

  let sourceFile = null;
  let sourceImage = null;
  let sourceUrl = null;
  let activeTool = "resize";
  let aspectRatio = 1;

  const formatBytes = bytes => bytes < 1024
    ? `${bytes} B`
    : bytes < 1048576
      ? `${(bytes / 1024).toFixed(1)} KB`
      : `${(bytes / 1048576).toFixed(2)} MB`;

  function setStatus(message) { status.textContent = message; }

  function currentFormat() {
    if (activeTool === "convert") return document.getElementById("output-format").value;
    if (activeTool === "compress" && ["image/jpeg", "image/webp"].includes(sourceFile?.type)) {
      return sourceFile.type;
    }
    if (activeTool === "compress") return "image/jpeg";
    if (sourceFile?.type === "image/png") return "image/png";
    return "image/jpeg";
  }

  function outputExtension(format) {
    return format === "image/png" ? "png" : format === "image/webp" ? "webp" : "jpg";
  }

  function baseName(name) {
    return name.replace(/\.[^.]+$/, "") || "image";
  }

  async function loadFile(file) {
    if (!file || !file.type.startsWith("image/")) {
      setStatus("Please choose a valid image file.");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setStatus("Please choose an image smaller than 25 MB.");
      return;
    }

    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    sourceUrl = URL.createObjectURL(file);
    sourceFile = file;

    const image = new Image();
    image.onload = () => {
      sourceImage = image;
      aspectRatio = image.naturalWidth / image.naturalHeight;
      widthInput.value = image.naturalWidth;
      heightInput.value = image.naturalHeight;
      preview.src = sourceUrl;
      previewCard.hidden = false;
      dropzone.hidden = true;
      fileName.textContent = file.name;
      fileDetails.textContent = `${image.naturalWidth} × ${image.naturalHeight} · ${formatBytes(file.size)}`;
      downloadButton.disabled = false;
      outputSummary.hidden = false;
      setStatus("Image ready. Choose an option, then download.");
      updatePreviewFilter();
      estimateOutput();
    };
    image.onerror = () => setStatus("This image could not be opened by your browser.");
    image.src = sourceUrl;
  }

  function clearImage() {
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    sourceUrl = null;
    sourceFile = null;
    sourceImage = null;
    input.value = "";
    preview.removeAttribute("src");
    previewCard.hidden = true;
    dropzone.hidden = false;
    downloadButton.disabled = true;
    outputSummary.hidden = true;
    setStatus("Select an image to begin.");
  }

  input.addEventListener("change", () => loadFile(input.files[0]));
  removeButton.addEventListener("click", clearImage);

  fullscreenButton?.addEventListener("click", async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (previewCard.requestFullscreen) {
        await previewCard.requestFullscreen();
      }
    } catch {
      setStatus("Fullscreen is not available in this browser.");
    }
  });

  document.addEventListener("fullscreenchange", () => {
    const active = document.fullscreenElement === previewCard;
    if (fullscreenButton) {
      fullscreenButton.textContent = active ? "×" : "⛶";
      fullscreenButton.title = active ? "Exit fullscreen" : "View fullscreen";
      fullscreenButton.setAttribute("aria-label", active ? "Exit fullscreen" : "View image fullscreen");
    }
  });

  ["dragenter", "dragover"].forEach(name => dropzone.addEventListener(name, event => {
    event.preventDefault();
    dropzone.classList.add("drag-over");
  }));
  ["dragleave", "drop"].forEach(name => dropzone.addEventListener(name, event => {
    event.preventDefault();
    dropzone.classList.remove("drag-over");
  }));
  dropzone.addEventListener("drop", event => loadFile(event.dataTransfer.files[0]));

  document.querySelectorAll(".image-tool-tab").forEach(tab => {
    tab.addEventListener("click", () => {
      activeTool = tab.dataset.tool;
      document.querySelectorAll(".image-tool-tab").forEach(item => {
        const selected = item === tab;
        item.classList.toggle("active", selected);
        item.setAttribute("aria-selected", String(selected));
      });
      document.querySelectorAll(".tool-panel").forEach(panel => {
        const selected = panel.id === `${activeTool}-panel`;
        panel.hidden = !selected;
        panel.classList.toggle("active", selected);
      });

      const labels = {
        resize: "Download resized image",
        compress: "Download compressed image",
        convert: "Download converted image",
        effects: "Download filtered image"
      };
      downloadLabel.textContent = labels[activeTool];
      estimateOutput();
    });
  });

  widthInput.addEventListener("input", () => {
    if (lockRatio.checked && widthInput.value) {
      heightInput.value = Math.max(1, Math.round(Number(widthInput.value) / aspectRatio));
    }
  });
  heightInput.addEventListener("input", () => {
    if (lockRatio.checked && heightInput.value) {
      widthInput.value = Math.max(1, Math.round(Number(heightInput.value) * aspectRatio));
    }
  });

  const qualityRange = document.getElementById("quality-range");
  qualityRange.addEventListener("input", () => {
    document.getElementById("quality-value").textContent = `${qualityRange.value}%`;
  });

  function updatePreviewFilter() {
    if (!preview) return;
    const brightness = document.getElementById("brightness-range").value;
    const contrast = document.getElementById("contrast-range").value;
    const grayscale = document.getElementById("grayscale-check").checked ? " grayscale(1)" : "";
    const sepia = document.getElementById("sepia-check").checked ? " sepia(1)" : "";
    preview.style.filter = `brightness(${brightness}%) contrast(${contrast}%)${grayscale}${sepia}`;
  }

  ["brightness-range", "contrast-range", "grayscale-check", "sepia-check"].forEach(id => {
    document.getElementById(id).addEventListener("input", () => {
      document.getElementById("brightness-value").textContent = `${document.getElementById("brightness-range").value}%`;
      document.getElementById("contrast-value").textContent = `${document.getElementById("contrast-range").value}%`;
      updatePreviewFilter();
    });
  });

  shell.querySelectorAll("input, select").forEach(control => {
    control.addEventListener("change", estimateOutput);
  });

  function getDimensions() {
    let width = Number(widthInput.value) || sourceImage.naturalWidth;
    let height = Number(heightInput.value) || sourceImage.naturalHeight;
    width = Math.min(10000, Math.max(1, width));
    height = Math.min(10000, Math.max(1, height));
    return { width, height };
  }

  function canvasFilter() {
    const brightness = document.getElementById("brightness-range").value;
    const contrast = document.getElementById("contrast-range").value;
    const parts = [`brightness(${brightness}%)`, `contrast(${contrast}%)`];
    if (document.getElementById("grayscale-check").checked) parts.push("grayscale(100%)");
    if (document.getElementById("sepia-check").checked) parts.push("sepia(100%)");
    return parts.join(" ");
  }

  async function renderCanvas() {
    if (!sourceImage) return null;

    const mode = document.getElementById("resize-mode").value;
    let width = sourceImage.naturalWidth;
    let height = sourceImage.naturalHeight;

    if (activeTool !== "convert" && activeTool !== "compress") {
      ({ width, height } = getDimensions());
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { alpha: true });

    const format = currentFormat();
    if (format === "image/jpeg") {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
    }

    context.filter = activeTool === "effects" ? canvasFilter() : "none";

    if (activeTool === "resize" && mode === "crop") {
      const sourceRatio = sourceImage.naturalWidth / sourceImage.naturalHeight;
      const targetRatio = width / height;
      let sx = 0;
      let sy = 0;
      let sw = sourceImage.naturalWidth;
      let sh = sourceImage.naturalHeight;

      if (sourceRatio > targetRatio) {
        sw = sourceImage.naturalHeight * targetRatio;
        sx = (sourceImage.naturalWidth - sw) / 2;
      } else {
        sh = sourceImage.naturalWidth / targetRatio;
        sy = (sourceImage.naturalHeight - sh) / 2;
      }
      context.drawImage(sourceImage, sx, sy, sw, sh, 0, 0, width, height);
    } else {
      context.drawImage(sourceImage, 0, 0, width, height);
    }

    return canvas;
  }

  async function estimateOutput() {
    if (!sourceImage) return;
    try {
      const canvas = await renderCanvas();
      const format = currentFormat();
      const quality = activeTool === "compress" ? Number(qualityRange.value) / 100 : 0.92;
      const blob = await new Promise(resolve => canvas.toBlob(resolve, format, quality));
      outputSize.textContent = blob ? formatBytes(blob.size) : "Unavailable";
    } catch {
      outputSize.textContent = "Unavailable";
    }
  }

  downloadButton.addEventListener("click", async () => {
    if (!sourceImage) return;
    downloadButton.disabled = true;
    setStatus("Processing image…");

    try {
      const canvas = await renderCanvas();
      const format = currentFormat();
      const quality = activeTool === "compress" ? Number(qualityRange.value) / 100 : 0.92;
      const blob = await new Promise(resolve => canvas.toBlob(resolve, format, quality));
      if (!blob) throw new Error("Could not export this format.");

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${baseName(sourceFile.name)}-${activeTool}.${outputExtension(format)}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setStatus(`Done — downloaded ${formatBytes(blob.size)} ${outputExtension(format).toUpperCase()} image.`);
    } catch (error) {
      setStatus(error.message || "Unable to process this image.");
    } finally {
      downloadButton.disabled = false;
    }
  });

  let isFullscreen = false;

  function openFullscreen() {
    if (previewCard.requestFullscreen) {
      previewCard.requestFullscreen();
    } else if (previewCard.mozRequestFullScreen) { // Firefox
      previewCard.mozRequestFullScreen();
    } else if (previewCard.webkitRequestFullscreen) { // Chrome, Safari and Opera
      previewCard.webkitRequestFullscreen();
    } else if (previewCard.msRequestFullscreen) { // IE/Edge
      previewCard.msRequestFullscreen();
    }
    isFullscreen = true;
    fullscreenButton.querySelector("svg").innerHTML = `
      <symbol id="icon-exit-fullscreen" viewBox="0 0 24 24">
        <path d="M9 3H4a1 1 0 0 0-1 1v5h2V5h5V3zm11 0h-5v2h4v4h2V4a1 1 0 0 0-1-1zM3 14v5a1 1 0 0 0 1 1h5v-2H4v-4H3zm18 0h-2v4h-4v2h5a1 1 0 0 0 1-1v-5z"/>
      </symbol>
      <svg class="icon" aria-hidden="true">
        <use xlink:href="#icon-exit-fullscreen"></use>
      </svg>
    `;
  }

  function closeFullscreen() {
    if (document.exitFullscreen) {
      document.exitFullscreen();
    } else if (document.mozCancelFullScreen) { // Firefox
      document.mozCancelFullScreen();
    } else if (document.webkitExitFullscreen) { // Chrome, Safari and Opera
      document.webkitExitFullscreen();
    } else if (document.msExitFullscreen) { // IE/Edge
      document.msExitFullscreen();
    }
    isFullscreen = false;
    fullscreenButton.querySelector("svg").innerHTML = `
      <symbol id="icon-enter-fullscreen" viewBox="0 0 24 24">
        <path d="M3 3v8h2V5h6V3H3zm18 0h-8v2h6v6h2V3zM3 13h8v-2H3v8h2v-6H3zm18 0v8h-8v2h6a1 1 0 0 0 1-1v-8h-2z"/>
      </symbol>
      <svg class="icon" aria-hidden="true">
        <use xlink:href="#icon-enter-fullscreen"></use>
      </svg>
    `;
  }

  fullscreenButton.addEventListener("click", () => {
    if (isFullscreen) {
      closeFullscreen();
    } else {
      openFullscreen();
    }
  });

  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement) {
      isFullscreen = false;
      fullscreenButton.querySelector("svg").innerHTML = `
        <symbol id="icon-enter-fullscreen" viewBox="0 0 24 24">
          <path d="M3 3v8h2V5h6V3H3zm18 0h-8v2h6v6h2V3zM3 13h8v-2H3v8h2v-6H3zm18 0v8h-8v2h6a1 1 0 0 0 1-1v-8h-2z"/>
        </symbol>
        <svg class="icon" aria-hidden="true">
          <use xlink:href="#icon-enter-fullscreen"></use>
        </svg>
      `;
    }
  });
});
