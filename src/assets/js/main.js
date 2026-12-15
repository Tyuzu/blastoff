const stagingDbName = "pixelette-file-staging";
const stagingStoreName = "pending-files";

function openStagingDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(stagingDbName, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(stagingStoreName)) db.createObjectStore(stagingStoreName);
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

window.PixeletteStaging = {
  async store(files) {
    const db = await openStagingDb();
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(stagingStoreName, "readwrite");
      const store = transaction.objectStore(stagingStoreName);
      store.clear();
      store.put(Array.from(files), "pending");
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
    });
    db.close();
  },
  async consume() {
    const db = await openStagingDb();
    const files = await new Promise((resolve, reject) => {
      const transaction = db.transaction(stagingStoreName, "readonly");
      const request = transaction.objectStore(stagingStoreName).get("pending");
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(stagingStoreName, "readwrite");
      transaction.objectStore(stagingStoreName).clear();
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
    });
    db.close();
    return files;
  }
};

document.addEventListener("DOMContentLoaded", () => {
  const uploadArea = document.getElementById("hero-upload-area");
  const fileInput = document.getElementById("hero-file-input");
  const uploadStatus = document.getElementById("hero-upload-status");
  const uploadTitle = document.getElementById("hero-upload-title");
  const uploadHelp = document.getElementById("hero-upload-help");

  async function openMatchingTool(files) {
    const selected = Array.from(files);
    if (!selected.length) return;

    let destination;
    if (selected.some(file => file.type === "application/pdf")) destination = "/pdf-tools/";
    else if (selected.every(file => file.type.startsWith("video/"))) destination = "/video-tools/";
    else if (selected.every(file => file.type.startsWith("image/"))) destination = "/image-tools/";
    else {
      uploadStatus.textContent = "Unsupported file type";
      uploadTitle.textContent = "Please choose an image, video, or PDF";
      uploadHelp.textContent = "Your file was not uploaded or sent anywhere";
      return;
    }

    await window.PixeletteStaging.store(selected);
    uploadStatus.textContent = `Opening ${selected.length === 1 ? selected[0].name : `${selected.length} files`}…`;
    window.location.assign(destination);
  }

  if (uploadArea && fileInput) {
    fileInput.addEventListener("change", () => openMatchingTool(fileInput.files));
    ["dragenter", "dragover"].forEach(name => uploadArea.addEventListener(name, event => {
      event.preventDefault();
      uploadArea.classList.add("drag-over");
    }));
    ["dragleave", "drop"].forEach(name => uploadArea.addEventListener(name, event => {
      event.preventDefault();
      uploadArea.classList.remove("drag-over");
    }));
    uploadArea.addEventListener("drop", event => openMatchingTool(event.dataTransfer.files));
  } else {
    window.PixeletteStaging.consume().then(files => {
      if (files.length) window.dispatchEvent(new CustomEvent("pixelette:staged-files", { detail: files }));
    });
  }
});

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
  let rotationAngle = 0;
  let flipHorizontal = false;
  let flipVertical = false;
  let cropRatio = null;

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
      preview.style.transform = "none";
      rotationAngle = 0;
      flipHorizontal = false;
      flipVertical = false;
      cropRatio = null;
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

  window.addEventListener("pixelette:staged-files", event => {
    if (event.detail?.[0]) loadFile(event.detail[0]);
  });

  function clearImage() {
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    sourceUrl = null;
    sourceFile = null;
    sourceImage = null;
    input.value = "";
    preview.removeAttribute("src");
    preview.style.transform = "none";
    preview.style.filter = "none";
    rotationAngle = 0;
    flipHorizontal = false;
    flipVertical = false;
    cropRatio = null;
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
      } else if (shell.requestFullscreen) {
        await shell.requestFullscreen();
      }
    } catch {
      setStatus("Fullscreen is not available in this browser.");
    }
  });

  document.addEventListener("fullscreenchange", () => {
    const active = document.fullscreenElement === shell;
    if (fullscreenButton) {
      fullscreenButton.textContent = active ? "×" : "⛶";
      fullscreenButton.title = active ? "Exit fullscreen" : "View editor fullscreen";
      fullscreenButton.setAttribute("aria-label", active ? "Exit editor fullscreen" : "View editor fullscreen");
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
        item.setAttribute("tabindex", selected ? "0" : "-1");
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
        adjust: "Download adjusted image",
        tone: "Download tonal edit",
        effects: "Download creative image",
        presets: "Download with preset",
        crop: "Download cropped image",
        rotate: "Download rotated image"
      };
      downloadLabel.textContent = labels[activeTool];
      estimateOutput();
    });

    tab.setAttribute("tabindex", tab.classList.contains("active") ? "0" : "-1");
    tab.addEventListener("keydown", event => {
      const tabs = Array.from(document.querySelectorAll(".image-tool-tab"));
      const currentIndex = tabs.indexOf(tab);
      let nextIndex = null;

      if (event.key === "ArrowRight" || event.key === "ArrowDown") nextIndex = (currentIndex + 1) % tabs.length;
      if (event.key === "ArrowLeft" || event.key === "ArrowUp") nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
      if (event.key === "Home") nextIndex = 0;
      if (event.key === "End") nextIndex = tabs.length - 1;

      if (nextIndex !== null) {
        event.preventDefault();
        tabs[nextIndex].focus();
        tabs[nextIndex].click();
      }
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
    const value = id => document.getElementById(id).value;
    const brightness = value("brightness-range");
    const contrast = value("contrast-range");
    const saturation = value("saturation-range");
    const hue = value("hue-range");
    const blur = value("blur-range");
    const sharpen = Number(value("sharpen-range"));
    const exposure = Number(value("exposure-range"));
    const warmth = Number(value("warmth-range"));
    const tint = Number(value("tint-range"));
    const fade = Number(value("fade-range"));
    const brightnessTotal = Math.max(0, Number(brightness) + exposure);
    const sepia = document.getElementById("sepia-check").checked ? " sepia(1)" : "";
    const grayscale = document.getElementById("grayscale-check").checked ? " grayscale(1)" : "";
    const invert = document.getElementById("invert-check").checked ? " invert(1)" : "";
    const warmthFilter = warmth >= 0 ? ` sepia(${Math.abs(warmth) * 0.35}%)` : ` hue-rotate(${Math.abs(warmth) * 0.35}deg)`;
    const tintFilter = tint ? ` hue-rotate(${tint * 0.2}deg)` : "";
    preview.style.filter = `brightness(${brightnessTotal}% ) contrast(${Number(contrast) + sharpen * 0.35}% ) saturate(${saturation}% ) hue-rotate(${hue + (warmth * 0.15)}deg) blur(${blur}px)${warmthFilter}${tintFilter}${grayscale}${sepia}${invert}`;
    preview.style.opacity = String(1 - (fade / 250));
    preview.style.boxShadow = `0 ${Number(value("glow-range")) * 0.08}px ${Number(value("glow-range")) * 0.45}px rgba(255,255,255,${Number(value("glow-range")) / 220}), 0 8px 24px rgba(0,0,0,.12)`;
    previewCard.style.setProperty("--vignette", String(Number(value("vignette-range")) / 100));
  }

  const liveAdjustmentIds = [
    "brightness-range", "contrast-range", "exposure-range", "saturation-range", "hue-range", "sharpen-range", "blur-range",
    "highlights-range", "shadows-range", "whites-range", "blacks-range", "warmth-range", "tint-range",
    "vignette-range", "fade-range", "grain-range", "glow-range", "grayscale-check", "sepia-check", "invert-check", "posterize-check"
  ];

  liveAdjustmentIds.forEach(id => {
    document.getElementById(id)?.addEventListener("input", () => {
      const labels = {
        "exposure-value": ["exposure-range", ""], "saturation-value": ["saturation-range", "%"], "hue-value": ["hue-range", "°"],
        "sharpen-value": ["sharpen-range", ""], "blur-value": ["blur-range", "px"], "highlights-value": ["highlights-range", ""],
        "shadows-value": ["shadows-range", ""], "whites-value": ["whites-range", ""], "blacks-value": ["blacks-range", ""],
        "warmth-value": ["warmth-range", ""], "tint-value": ["tint-range", ""], "brightness-value": ["brightness-range", "%"],
        "contrast-value": ["contrast-range", "%"], "vignette-value": ["vignette-range", "%"], "fade-value": ["fade-range", "%"],
        "grain-value": ["grain-range", "%"], "glow-value": ["glow-range", "%"]
      };
      Object.entries(labels).forEach(([labelId, [rangeId, suffix]]) => {
        const label = document.getElementById(labelId);
        const range = document.getElementById(rangeId);
        if (label && range) label.textContent = `${range.value}${suffix}`;
      });
      updatePreviewFilter();
      estimateOutput();
    });
  });

  document.getElementById("reset-adjustments-button")?.addEventListener("click", () => {
    ["exposure-range", "saturation-range", "hue-range", "sharpen-range", "blur-range"].forEach(id => {
      document.getElementById(id).value = id === "saturation-range" ? 100 : 0;
    });
    ["exposure-value", "sharpen-value", "blur-value"].forEach((id, index) => {
      document.getElementById(id).textContent = index === 2 ? "0px" : "0";
    });
    document.getElementById("saturation-value").textContent = "100%";
    document.getElementById("hue-value").textContent = "0°";
    updatePreviewFilter();
    estimateOutput();
  });

  document.getElementById("reset-effects-button")?.addEventListener("click", () => {
    ["brightness-range", "contrast-range", "vignette-range", "fade-range", "grain-range", "glow-range"].forEach(id => {
      document.getElementById(id).value = id === "brightness-range" || id === "contrast-range" ? 100 : 0;
    });
    ["grayscale-check", "sepia-check", "invert-check", "posterize-check"].forEach(id => document.getElementById(id).checked = false);
    updatePreviewFilter();
    estimateOutput();
  });

  const presets = {
    original: { brightness: 100, contrast: 100, saturation: 100, hue: 0, warmth: 0, vignette: 0, fade: 0, sepia: false, grayscale: false },
    vivid: { brightness: 105, contrast: 118, saturation: 145, hue: 0, warmth: 8, vignette: 8, fade: 0, sepia: false, grayscale: false },
    cinematic: { brightness: 94, contrast: 125, saturation: 82, hue: -4, warmth: 12, vignette: 38, fade: 8, sepia: false, grayscale: false },
    vintage: { brightness: 104, contrast: 88, saturation: 78, hue: -8, warmth: 38, vignette: 28, fade: 18, sepia: true, grayscale: false },
    warm: { brightness: 102, contrast: 106, saturation: 112, hue: 4, warmth: 55, vignette: 12, fade: 4, sepia: false, grayscale: false },
    cool: { brightness: 101, contrast: 108, saturation: 92, hue: -12, warmth: -55, vignette: 14, fade: 2, sepia: false, grayscale: false },
    bright: { brightness: 118, contrast: 96, saturation: 108, hue: 0, warmth: 10, vignette: 0, fade: 0, sepia: false, grayscale: false },
    moody: { brightness: 88, contrast: 132, saturation: 72, hue: -6, warmth: -12, vignette: 55, fade: 12, sepia: false, grayscale: false },
    matte: { brightness: 104, contrast: 82, saturation: 88, hue: 0, warmth: 12, vignette: 8, fade: 35, sepia: false, grayscale: false },
    mono: { brightness: 105, contrast: 118, saturation: 0, hue: 0, warmth: 0, vignette: 18, fade: 0, sepia: false, grayscale: true },
    sepia: { brightness: 102, contrast: 96, saturation: 78, hue: -8, warmth: 45, vignette: 22, fade: 10, sepia: true, grayscale: false },
    fade: { brightness: 112, contrast: 72, saturation: 72, hue: 2, warmth: 18, vignette: 5, fade: 55, sepia: false, grayscale: false }
  };

  document.querySelectorAll(".filter-preset").forEach(button => button.addEventListener("click", () => {
    const preset = presets[button.dataset.preset];
    if (!preset) return;
    document.getElementById("brightness-range").value = preset.brightness;
    document.getElementById("contrast-range").value = preset.contrast;
    document.getElementById("saturation-range").value = preset.saturation;
    document.getElementById("hue-range").value = preset.hue;
    document.getElementById("warmth-range").value = preset.warmth;
    document.getElementById("vignette-range").value = preset.vignette;
    document.getElementById("fade-range").value = preset.fade;
    document.getElementById("sepia-check").checked = preset.sepia;
    document.getElementById("grayscale-check").checked = preset.grayscale;
    ["brightness-range", "contrast-range", "saturation-range", "hue-range", "warmth-range", "vignette-range", "fade-range"].forEach(id => {
      document.getElementById(id).dispatchEvent(new Event("input"));
    });
    setStatus(`${button.textContent} preset applied.`);
    updatePreviewFilter();
    estimateOutput();
  }));

  document.querySelectorAll(".crop-ratio").forEach(button => button.addEventListener("click", () => {
    document.querySelectorAll(".crop-ratio").forEach(item => item.classList.toggle("active", item === button));
    cropRatio = button.dataset.ratio === "free" ? null : Number(button.dataset.ratio);
    if (cropRatio) {
      heightInput.value = Math.max(1, Math.round(Number(widthInput.value) / cropRatio));
    }
    setStatus(cropRatio ? `Crop ratio set to ${button.textContent}.` : "Free crop enabled.");
    estimateOutput();
  }));

  document.getElementById("reset-crop-button")?.addEventListener("click", () => {
    cropRatio = null;
    document.querySelectorAll(".crop-ratio").forEach(item => item.classList.toggle("active", item.dataset.ratio === "free"));
    if (sourceImage) {
      widthInput.value = sourceImage.naturalWidth;
      heightInput.value = sourceImage.naturalHeight;
    }
    estimateOutput();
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
    const value = id => document.getElementById(id).value;
    const exposure = Number(value("exposure-range"));
    const brightness = Math.max(0, Number(value("brightness-range")) + exposure);
    const contrast = Math.max(0, Number(value("contrast-range")) + Number(value("sharpen-range")) * 0.35);
    const parts = [
      `brightness(${brightness}%)`,
      `contrast(${contrast}% )`,
      `saturate(${value("saturation-range")}% )`,
      `hue-rotate(${Number(value("hue-range")) + Number(value("warmth-range")) * 0.15}deg)`,
      `blur(${value("blur-range")}px)`
    ];
    if (document.getElementById("grayscale-check").checked) parts.push("grayscale(100%)");
    if (document.getElementById("sepia-check").checked) parts.push("sepia(100%)");
    if (document.getElementById("invert-check").checked) parts.push("invert(100%)");
    return parts.join(" ");
  }

  function applyPixelEffects(canvas) {
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const vignette = Number(document.getElementById("vignette-range").value) / 100;
    const fade = Number(document.getElementById("fade-range").value) / 100;
    const grain = Number(document.getElementById("grain-range").value) / 100;
    const warmth = Number(document.getElementById("warmth-range").value);
    const tint = Number(document.getElementById("tint-range").value);
    const highlights = Number(document.getElementById("highlights-range").value);
    const shadows = Number(document.getElementById("shadows-range").value);
    const whites = Number(document.getElementById("whites-range").value);
    const blacks = Number(document.getElementById("blacks-range").value);
    const posterize = document.getElementById("posterize-check").checked;

    if (!vignette && !fade && !grain && !warmth && !tint && !highlights && !shadows && !whites && !blacks && !posterize) return canvas;

    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    const data = image.data;
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const maxDistance = Math.sqrt(cx * cx + cy * cy);

    for (let i = 0; i < data.length; i += 4) {
      let r = data[i], g = data[i + 1], b = data[i + 2];
      const luminance = (r * 299 + g * 587 + b * 114) / 1000;
      const highlightAdjust = ((luminance - 128) / 127) * highlights * 0.45;
      const shadowAdjust = ((128 - luminance) / 128) * shadows * 0.45;
      const toneAdjust = highlightAdjust + shadowAdjust + whites * (luminance / 255) * 0.35 - blacks * ((255 - luminance) / 255) * 0.35;
      r += toneAdjust;
      g += toneAdjust;
      b += toneAdjust;

      r += warmth * 0.55 + tint * 0.15;
      g += tint * 0.25;
      b -= warmth * 0.35 - tint * 0.15;

      if (fade) {
        r = r * (1 - fade * 0.28) + 235 * fade * 0.28;
        g = g * (1 - fade * 0.28) + 235 * fade * 0.28;
        b = b * (1 - fade * 0.28) + 225 * fade * 0.28;
      }

      if (posterize) {
        r = Math.round(r / 32) * 32;
        g = Math.round(g / 32) * 32;
        b = Math.round(b / 32) * 32;
      }

      if (grain) {
        const noise = (Math.random() - 0.5) * grain * 70;
        r += noise; g += noise; b += noise;
      }

      if (vignette) {
        const pixel = i / 4;
        const x = pixel % canvas.width;
        const y = Math.floor(pixel / canvas.width);
        const distance = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2) / maxDistance;
        const amount = Math.max(0, (distance - 0.45) * vignette * 1.25);
        r *= 1 - amount; g *= 1 - amount; b *= 1 - amount;
      }

      data[i] = Math.max(0, Math.min(255, r));
      data[i + 1] = Math.max(0, Math.min(255, g));
      data[i + 2] = Math.max(0, Math.min(255, b));
    }
    context.putImageData(image, 0, 0);
    return canvas;
  }

  async function renderCanvas() {
    if (!sourceImage) return null;

    const mode = document.getElementById("resize-mode").value;
    let baseWidth = sourceImage.naturalWidth;
    let baseHeight = sourceImage.naturalHeight;

    if (activeTool !== "convert" && activeTool !== "compress") {
      ({ width: baseWidth, height: baseHeight } = getDimensions());
    }

    const swapsDimensions = rotationAngle === 90 || rotationAngle === 270;
    const canvas = document.createElement("canvas");
    canvas.width = swapsDimensions ? baseHeight : baseWidth;
    canvas.height = swapsDimensions ? baseWidth : baseHeight;
    const context = canvas.getContext("2d", { alpha: true });

    const format = currentFormat();
    if (format === "image/jpeg") {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
    }

    context.filter = canvasFilter();
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate(rotationAngle * Math.PI / 180);
    context.scale(flipHorizontal ? -1 : 1, flipVertical ? -1 : 1);

    if (activeTool === "resize" && mode === "crop") {
      const sourceRatio = sourceImage.naturalWidth / sourceImage.naturalHeight;
      const targetRatio = baseWidth / baseHeight;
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
      context.drawImage(sourceImage, sx, sy, sw, sh, -baseWidth / 2, -baseHeight / 2, baseWidth, baseHeight);
    } else {
      context.drawImage(sourceImage, -baseWidth / 2, -baseHeight / 2, baseWidth, baseHeight);
    }

    context.setTransform(1, 0, 0, 1, 0, 0);
    context.filter = "none";

    if (cropRatio) {
      const cropCanvas = document.createElement("canvas");
      const sourceRatio = canvas.width / canvas.height;
      let sx = 0, sy = 0, sw = canvas.width, sh = canvas.height;
      if (sourceRatio > cropRatio) {
        sw = canvas.height * cropRatio;
        sx = (canvas.width - sw) / 2;
      } else {
        sh = canvas.width / cropRatio;
        sy = (canvas.height - sh) / 2;
      }
      cropCanvas.width = Math.max(1, Math.round(sw));
      cropCanvas.height = Math.max(1, Math.round(sh));
      cropCanvas.getContext("2d").drawImage(canvas, sx, sy, sw, sh, 0, 0, cropCanvas.width, cropCanvas.height);
      return applyPixelEffects(cropCanvas);
    }

    return applyPixelEffects(canvas);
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
    if (shell.requestFullscreen) shell.requestFullscreen();
    isFullscreen = true;
  }

  function closeFullscreen() {
    if (document.exitFullscreen) document.exitFullscreen();
    isFullscreen = false;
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
    }
  });
});
