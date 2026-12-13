document.addEventListener("DOMContentLoaded", () => {
  const shell = document.querySelector(".video-tool-shell");
  if (!shell) return;

  const input = document.getElementById("video-file-input");
  const dropzone = document.getElementById("video-dropzone");
  const previewCard = document.getElementById("video-preview-card");
  const preview = document.getElementById("video-preview");
  const fileName = document.getElementById("video-file-name");
  const fileDetails = document.getElementById("video-file-details");
  const removeButton = document.getElementById("video-remove-button");
  const fullscreenButton = document.getElementById("video-fullscreen-button");
  const exportButton = document.getElementById("video-export-button");
  const exportLabel = document.getElementById("video-export-label");
  const status = document.getElementById("video-status");
  const summary = document.getElementById("video-output-summary");
  const originalSize = document.getElementById("video-original-size");
  const startInput = document.getElementById("trim-start");
  const endInput = document.getElementById("trim-end");
  const previewRangeButton = document.getElementById("preview-range-button");

  let sourceFile = null;
  let sourceUrl = null;
  let activeTool = "trim";

  const formatBytes = bytes => bytes < 1024
    ? `${bytes} B`
    : bytes < 1048576
      ? `${(bytes / 1024).toFixed(1)} KB`
      : `${(bytes / 1048576).toFixed(2)} MB`;

  function formatTime(seconds) {
    if (!Number.isFinite(seconds)) return "0:00";
    const minutes = Math.floor(seconds / 60);
    const remaining = Math.floor(seconds % 60);
    return `${minutes}:${String(remaining).padStart(2, "0")}`;
  }

  function setStatus(message) {
    const i18n = window.PixelPilotI18n;
    if (i18n) {
      const translations = {
        "Please choose a valid video file.": "video.invalid",
        "Video ready. Choose an editing option, then export.": "video.ready",
        "Select a video to begin.": "video.status",
        "Processing video… Keep this tab open.": "video.processing",
        "Unable to process this video.": "video.unable"
      };
      const key = translations[message];
      if (key) message = i18n.t(key);
    }
    status.textContent = message;
  }

  function baseName(name) {
    return name.replace(/\.[^.]+$/, "") || "video";
  }

  async function loadFile(file) {
    if (!file || !file.type.startsWith("video/")) {
      setStatus("Please choose a valid video file.");
      return;
    }
    if (file.size > 200 * 1024 * 1024) {
      setStatus("Please choose a video smaller than 200 MB.");
      return;
    }

    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    sourceFile = file;
    sourceUrl = URL.createObjectURL(file);
    preview.src = sourceUrl;

    preview.onloadedmetadata = () => {
      startInput.value = "0";
      endInput.value = preview.duration.toFixed(1);
      startInput.max = preview.duration.toFixed(1);
      endInput.max = preview.duration.toFixed(1);
      previewCard.hidden = false;
      dropzone.hidden = true;
      fileName.textContent = file.name;
      fileDetails.textContent = `${formatTime(preview.duration)} · ${formatBytes(file.size)} · ${preview.videoWidth} × ${preview.videoHeight}`;
      originalSize.textContent = formatBytes(file.size);
      summary.hidden = false;
      exportButton.disabled = false;
      setStatus("Video ready. Choose an editing option, then export.");
    };

    preview.onerror = () => setStatus("This video could not be opened by your browser.");
  }

  function clearVideo() {
    preview.pause();
    preview.removeAttribute("src");
    preview.load();
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    sourceUrl = null;
    sourceFile = null;
    input.value = "";
    previewCard.hidden = true;
    dropzone.hidden = false;
    summary.hidden = true;
    exportButton.disabled = true;
    setStatus("Select a video to begin.");
  }

  input.addEventListener("change", () => loadFile(input.files[0]));
  removeButton.addEventListener("click", clearVideo);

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
      fullscreenButton.setAttribute("aria-label", active ? "Exit fullscreen" : "View video fullscreen");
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

  document.querySelectorAll(".video-tool-tab").forEach(tab => {
    tab.addEventListener("click", () => {
      activeTool = tab.dataset.tool;
      document.querySelectorAll(".video-tool-tab").forEach(item => {
        const selected = item === tab;
        item.classList.toggle("active", selected);
        item.setAttribute("aria-selected", String(selected));
      });
      document.querySelectorAll(".video-panel").forEach(panel => {
        const selected = panel.id === `${activeTool}-panel`;
        panel.hidden = !selected;
        panel.classList.toggle("active", selected);
      });
      const i18n = window.PixelPilotI18n;
      const labels = {
        trim: i18n ? i18n.t("video.exportTrim") : "Export trimmed video",
        compress: i18n ? i18n.t("video.compress") : "Export compressed video",
        convert: i18n ? i18n.t("video.convert") : "Convert to WebM",
        mute: i18n ? i18n.t("video.mute") : "Export video without audio"
      };
      exportLabel.textContent = labels[activeTool];
    });
  });

  previewRangeButton.addEventListener("click", async () => {
    if (!sourceFile) return;
    const start = Math.max(0, Number(startInput.value) || 0);
    const end = Math.min(preview.duration, Number(endInput.value) || preview.duration);
    if (start >= end) {
      setStatus("Start time must be earlier than end time.");
      return;
    }
    preview.currentTime = start;
    preview.play().catch(() => {});
    setStatus(`Previewing ${formatTime(start)} to ${formatTime(end)}.`);
    const stopPreview = () => {
      if (preview.currentTime >= end) {
        preview.pause();
        preview.removeEventListener("timeupdate", stopPreview);
      }
    };
    preview.addEventListener("timeupdate", stopPreview);
  });

  function getMimeType() {
    const candidates = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm"
    ];
    return candidates.find(type => window.MediaRecorder && MediaRecorder.isTypeSupported(type)) || "video/webm";
  }

  function getOutputDimensions() {
    if (activeTool !== "compress") {
      return { width: preview.videoWidth, height: preview.videoHeight };
    }
    const resolution = document.getElementById("compression-resolution").value;
    if (resolution === "source") return { width: preview.videoWidth, height: preview.videoHeight };

    const targetHeight = Number(resolution);
    if (preview.videoHeight <= targetHeight) {
      return { width: preview.videoWidth, height: preview.videoHeight };
    }
    const width = Math.round(preview.videoWidth * (targetHeight / preview.videoHeight));
    return { width: width - (width % 2), height: targetHeight - (targetHeight % 2) };
  }

  async function seekVideo(time) {
    if (Math.abs(preview.currentTime - time) < 0.02) return;
    preview.currentTime = time;
    await new Promise(resolve => {
      preview.addEventListener("seeked", resolve, { once: true });
    });
  }

  exportButton.addEventListener("click", async () => {
    if (!sourceFile || !preview.duration) return;

    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) {
      setStatus("This browser cannot export video locally. Please try Chrome or Edge.");
      return;
    }

    const start = activeTool === "trim"
      ? Math.max(0, Number(startInput.value) || 0)
      : 0;
    const end = activeTool === "trim"
      ? Math.min(preview.duration, Number(endInput.value) || preview.duration)
      : preview.duration;

    if (start >= end) {
      setStatus("Start time must be earlier than end time.");
      return;
    }

    exportButton.disabled = true;
    preview.pause();

    try {
      const { width, height } = getOutputDimensions();
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d", { alpha: false });

      const stream = canvas.captureStream(30);

      if (activeTool !== "mute") {
        const capture = preview.captureStream || preview.mozCaptureStream;
        if (typeof capture === "function") {
          const sourceStream = capture.call(preview);
          sourceStream.getAudioTracks().forEach(track => stream.addTrack(track));
        }
      }

      const mimeType = getMimeType();
      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: activeTool === "compress" ? 1800000 : 3500000
      });

      const chunks = [];
      recorder.addEventListener("dataavailable", event => {
        if (event.data.size) chunks.push(event.data);
      });

      const stopped = new Promise(resolve => recorder.addEventListener("stop", resolve, { once: true }));
      await seekVideo(start);
      recorder.start(1000);
      preview.muted = activeTool === "mute";
      preview.currentTime = start;
      preview.playbackRate = 1;
      await preview.play();

      setStatus("Processing video… Keep this tab open.");

      let stoppedEarly = false;
      await new Promise(resolve => {
        function draw() {
          if (preview.ended || preview.currentTime >= end || stoppedEarly) {
            preview.pause();
            resolve();
            return;
          }
          context.drawImage(preview, 0, 0, width, height);
          requestAnimationFrame(draw);
        }
        draw();
      });

      preview.pause();
      recorder.stop();
      await stopped;

      const blob = new Blob(chunks, { type: "video/webm" });
      if (!blob.size) throw new Error("The browser returned an empty video file.");

      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = `${baseName(sourceFile.name)}-${activeTool}.webm`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);

      preview.muted = false;
      setStatus(window.PixelPilotI18n
        ? window.PixelPilotI18n.t("video.done", { size: formatBytes(blob.size) })
        : `Done — exported ${formatBytes(blob.size)} WebM video.`);
    } catch (error) {
      preview.muted = false;
      setStatus(error.message || "Unable to process this video.");
    } finally {
      preview.pause();
      preview.currentTime = 0;
      exportButton.disabled = false;
    }
  });

  let isFullscreen = false;
  function toggleFullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      previewCard.requestFullscreen().catch(err => {
        console.error("Error attempting to enable fullscreen mode:", err);
      });
    }
  }

  fullscreenButton.addEventListener("click", () => {
    isFullscreen = !isFullscreen;
    toggleFullscreen();
  });

  document.addEventListener("fullscreenchange", () => {
    isFullscreen = !!document.fullscreenElement;
    fullscreenButton.classList.toggle("active", isFullscreen);
  });
});
