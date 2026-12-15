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
  let videoRotation = 0;
  let videoFlipX = false;
  let videoFlipY = false;
  let videoCropRatio = null;
  let videoSpeed = 1;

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
    preview.style.filter = "none";
    preview.style.transform = "none";
    videoRotation = 0;
    videoFlipX = false;
    videoFlipY = false;
    videoCropRatio = null;
    videoSpeed = 1;
    setStatus("Select a video to begin.");
  }

  input.addEventListener("change", () => loadFile(input.files[0]));
  removeButton.addEventListener("click", clearVideo);

  fullscreenButton?.addEventListener("click", async () => {
    try {
      const fullscreenElement = document.fullscreenElement || document.webkitFullscreenElement;
      if (fullscreenElement) {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (document.webkitExitFullscreen) {
          document.webkitExitFullscreen();
        }
      } else if (shell.requestFullscreen) {
        await shell.requestFullscreen();
      } else if (shell.webkitRequestFullscreen) {
        shell.webkitRequestFullscreen();
      } else {
        setStatus("Fullscreen is not available in this browser.");
        return;
      }
    } catch {
      setStatus("Fullscreen is not available in this browser.");
    }
  });

  function syncFullscreenButton() {
    const active = document.fullscreenElement === shell || document.webkitFullscreenElement === shell;
    if (fullscreenButton) {
      fullscreenButton.textContent = active ? "×" : "⛶";
      fullscreenButton.title = active ? "Exit fullscreen" : "View editor fullscreen";
      fullscreenButton.setAttribute("aria-label", active ? "Exit video editor fullscreen" : "View video editor fullscreen");
    }
  }

  document.addEventListener("fullscreenchange", syncFullscreenButton);
  document.addEventListener("webkitfullscreenchange", syncFullscreenButton);

  ["dragenter", "dragover"].forEach(name => dropzone.addEventListener(name, event => {
    event.preventDefault();
    dropzone.classList.add("drag-over");
  }));
  ["dragleave", "drop"].forEach(name => dropzone.addEventListener(name, event => {
    event.preventDefault();
    dropzone.classList.remove("drag-over");
  }));
  dropzone.addEventListener("drop", event => loadFile(event.dataTransfer.files[0]));

  const videoTabs = Array.from(document.querySelectorAll(".video-tool-tab"));
  videoTabs.forEach(tab => {
    tab.addEventListener("click", () => {
      activeTool = tab.dataset.tool;
      document.querySelectorAll(".video-tool-tab").forEach(item => {
        const selected = item === tab;
        item.classList.toggle("active", selected);
        item.setAttribute("aria-selected", String(selected));
        item.setAttribute("tabindex", selected ? "0" : "-1");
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
        mute: i18n ? i18n.t("video.mute") : "Export video without audio",
        adjust: "Export adjusted video",
        rotate: "Export rotated video",
        crop: "Export cropped video",
        speed: "Export with new speed",
        audio: "Export with audio edits"
      };
      exportLabel.textContent = labels[activeTool];
    });

    tab.setAttribute("tabindex", tab.classList.contains("active") ? "0" : "-1");
    tab.addEventListener("keydown", event => {
      const currentIndex = videoTabs.indexOf(tab);
      let nextIndex = null;
      if (event.key === "ArrowRight" || event.key === "ArrowDown") nextIndex = (currentIndex + 1) % videoTabs.length;
      if (event.key === "ArrowLeft" || event.key === "ArrowUp") nextIndex = (currentIndex - 1 + videoTabs.length) % videoTabs.length;
      if (event.key === "Home") nextIndex = 0;
      if (event.key === "End") nextIndex = videoTabs.length - 1;
      if (nextIndex !== null) {
        event.preventDefault();
        videoTabs[nextIndex].focus();
        videoTabs[nextIndex].click();
      }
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
    let width = preview.videoWidth;
    let height = preview.videoHeight;

    if (activeTool === "compress") {
      const resolution = document.getElementById("compression-resolution").value;
      if (resolution !== "source") {
        const targetHeight = Number(resolution);
        if (height > targetHeight) {
          width = Math.round(width * (targetHeight / height));
          height = targetHeight;
        }
      }
    }

    if (videoRotation === 90 || videoRotation === 270) {
      [width, height] = [height, width];
    }

    if (videoCropRatio) {
      if (width / height > videoCropRatio) {
        width = Math.round(height * videoCropRatio);
      } else {
        height = Math.round(width / videoCropRatio);
      }
    }

    return { width: width - (width % 2), height: height - (height % 2) };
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

      if (activeTool !== "mute" && !document.getElementById("video-mute-check").checked) {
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
      preview.muted = activeTool === "mute" || document.getElementById("video-mute-check").checked;
      preview.currentTime = start;
      preview.playbackRate = videoSpeed;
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
          context.save();
          context.clearRect(0, 0, width, height);
          context.filter = preview.style.filter || "none";
          context.translate(width / 2, height / 2);
          context.rotate(videoRotation * Math.PI / 180);
          context.scale(videoFlipX ? -1 : 1, videoFlipY ? -1 : 1);

          const zoom = Number(document.getElementById("video-crop-zoom").value) / 100;
          const drawWidth = width * zoom;
          const drawHeight = height * zoom;

          if (videoCropRatio) {
            const sourceRatio = preview.videoWidth / preview.videoHeight;
            let sx = 0, sy = 0, sw = preview.videoWidth, sh = preview.videoHeight;
            if (sourceRatio > videoCropRatio) {
              sw = preview.videoHeight * videoCropRatio;
              sx = (preview.videoWidth - sw) / 2;
            } else {
              sh = preview.videoWidth / videoCropRatio;
              sy = (preview.videoHeight - sh) / 2;
            }
            context.drawImage(preview, sx, sy, sw, sh, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
          } else {
            context.drawImage(preview, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
          }
          context.restore();
          if (document.getElementById("video-fade-in").checked && preview.currentTime < start + 2) {
            preview.volume = Math.min(Number(document.getElementById("video-volume").value) / 100, Math.max(0, (preview.currentTime - start) / 2));
          } else if (document.getElementById("video-fade-out").checked && preview.currentTime > end - 2) {
            preview.volume = Math.max(0, (end - preview.currentTime) / 2);
          } else {
            preview.volume = document.getElementById("video-mute-check").checked ? 0 : Number(document.getElementById("video-volume").value) / 100;
          }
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

  function updateVideoPreview() {
    const brightness = document.getElementById("video-brightness").value;
    const contrast = document.getElementById("video-contrast").value;
    const saturation = document.getElementById("video-saturation").value;
    const hue = document.getElementById("video-hue").value;
    const parts = [`brightness(${brightness}%)`, `contrast(${contrast}%)`, `saturate(${saturation}%)`, `hue-rotate(${hue}deg)`];
    if (document.getElementById("video-grayscale").checked) parts.push("grayscale(100%)");
    if (document.getElementById("video-sepia").checked) parts.push("sepia(100%)");
    if (document.getElementById("video-invert").checked) parts.push("invert(100%)");
    preview.style.filter = parts.join(" ");
    preview.style.transform = `rotate(${videoRotation}deg) scale(${videoFlipX ? -1 : 1},${videoFlipY ? -1 : 1})`;
    preview.volume = Math.min(1, Number(document.getElementById("video-volume").value) / 100);
    preview.muted = document.getElementById("video-mute-check").checked;
  }

  ["video-brightness", "video-contrast", "video-saturation", "video-hue", "video-grayscale", "video-sepia", "video-invert", "video-volume", "video-mute-check", "video-fade-in", "video-fade-out"].forEach(id => {
    document.getElementById(id)?.addEventListener("input", () => {
      document.getElementById("video-brightness-value").textContent = `${document.getElementById("video-brightness").value}%`;
      document.getElementById("video-contrast-value").textContent = `${document.getElementById("video-contrast").value}%`;
      document.getElementById("video-saturation-value").textContent = `${document.getElementById("video-saturation").value}%`;
      document.getElementById("video-hue-value").textContent = `${document.getElementById("video-hue").value}°`;
      document.getElementById("video-volume-value").textContent = `${document.getElementById("video-volume").value}%`;
      updateVideoPreview();
    });
  });

  document.getElementById("reset-video-adjustments")?.addEventListener("click", () => {
    ["video-brightness", "video-contrast", "video-saturation"].forEach(id => document.getElementById(id).value = 100);
    document.getElementById("video-hue").value = 0;
    ["video-grayscale", "video-sepia", "video-invert"].forEach(id => document.getElementById(id).checked = false);
    updateVideoPreview();
  });

  document.querySelectorAll("[data-video-rotate]").forEach(button => button.addEventListener("click", () => {
    videoRotation = (videoRotation + Number(button.dataset.videoRotate) + 360) % 360;
    updateVideoPreview();
    setStatus(`Video rotated to ${videoRotation}°.`);
  }));

  document.querySelectorAll("[data-video-flip]").forEach(button => button.addEventListener("click", () => {
    if (button.dataset.videoFlip === "horizontal") videoFlipX = !videoFlipX;
    if (button.dataset.videoFlip === "vertical") videoFlipY = !videoFlipY;
    updateVideoPreview();
  }));

  document.querySelectorAll(".video-crop-ratio").forEach(button => button.addEventListener("click", () => {
    document.querySelectorAll(".video-crop-ratio").forEach(item => item.classList.toggle("active", item === button));
    videoCropRatio = button.dataset.videoRatio === "free" ? null : Number(button.dataset.videoRatio);
  }));

  document.querySelectorAll(".video-speed-option").forEach(button => button.addEventListener("click", () => {
    document.querySelectorAll(".video-speed-option").forEach(item => item.classList.toggle("active", item === button));
    videoSpeed = Number(button.dataset.speed);
    preview.playbackRate = videoSpeed;
  }));

  window.addEventListener("pixelette:staged-files", event => {
    if (event.detail?.[0]) loadFile(event.detail[0]);
  });
});
