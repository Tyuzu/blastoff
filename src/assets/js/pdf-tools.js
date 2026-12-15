document.addEventListener("DOMContentLoaded", () => {
  const shell = document.querySelector(".pdf-tool-shell");
  if (!shell) return;

  const input = document.getElementById("pdf-file-input");
  const dropzone = document.getElementById("pdf-dropzone");
  const fileList = document.getElementById("pdf-file-list");
  const actionButton = document.getElementById("pdf-action-button");
  const actionLabel = document.getElementById("pdf-action-label");
  const status = document.getElementById("pdf-status");
  const summary = document.getElementById("pdf-output-summary");
  const summaryValue = document.getElementById("pdf-summary-value");
  const dropTitle = document.getElementById("pdf-drop-title");
  const dropHelp = document.getElementById("pdf-drop-help");

  let activeTool = "merge";
  let selectedFiles = [];

  const formatBytes = bytes => bytes < 1024
    ? `${bytes} B`
    : bytes < 1048576
      ? `${(bytes / 1024).toFixed(1)} KB`
      : `${(bytes / 1048576).toFixed(2)} MB`;

  const setStatus = message => { status.textContent = message; };

  function extensionName(name) {
    return name.replace(/\.[^.]+$/, "") || "document";
  }

  function isPdf(file) {
    return file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  }

  function isImage(file) {
    return file.type === "image/jpeg" || file.type === "image/png";
  }

  function renderFiles() {
    fileList.replaceChildren();

    selectedFiles.forEach((file, index) => {
      const row = document.createElement("div");
      row.className = "pdf-file-item";

      const icon = document.createElement("span");
      icon.className = "pdf-file-icon";
      icon.textContent = isPdf(file) ? "PDF" : "IMG";

      const info = document.createElement("div");
      info.className = "pdf-file-info";
      const name = document.createElement("strong");
      name.textContent = file.name;
      const details = document.createElement("small");
      details.textContent = formatBytes(file.size);
      info.append(name, details);

      const moveControls = document.createElement("div");
      moveControls.className = "pdf-file-order";

      if (activeTool === "merge" && selectedFiles.length > 1) {
        const up = document.createElement("button");
        up.type = "button";
        up.textContent = "↑";
        up.title = "Move up";
        up.disabled = index === 0;
        up.addEventListener("click", () => {
          [selectedFiles[index - 1], selectedFiles[index]] = [selectedFiles[index], selectedFiles[index - 1]];
          renderFiles();
        });

        const down = document.createElement("button");
        down.type = "button";
        down.textContent = "↓";
        down.title = "Move down";
        down.disabled = index === selectedFiles.length - 1;
        down.addEventListener("click", () => {
          [selectedFiles[index + 1], selectedFiles[index]] = [selectedFiles[index], selectedFiles[index + 1]];
          renderFiles();
        });
        moveControls.append(up, down);
      }

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "pdf-remove-button";
      remove.textContent = "Remove";
      remove.addEventListener("click", () => {
        selectedFiles.splice(index, 1);
        renderFiles();
      });

      row.append(icon, info, moveControls, remove);
      fileList.append(row);
    });

    const ready = selectedFiles.length > 0;
    dropzone.hidden = ready;
    actionButton.disabled = !ready;
    summary.hidden = !ready;
    summaryValue.textContent = selectedFiles.length;

    if (!ready) setStatus("Select PDF files to begin.");
  }

  function addFiles(files) {
    const accepted = Array.from(files).filter(file => {
      if (activeTool === "images") return isImage(file);
      return isPdf(file);
    });

    for (const file of accepted) {
      if (file.size > 50 * 1024 * 1024) {
        setStatus(`${file.name} exceeds the 50 MB limit.`);
        continue;
      }
      if (!selectedFiles.some(item => item.name === file.name && item.size === file.size && item.lastModified === file.lastModified)) {
        selectedFiles.push(file);
      }
    }

    if (!accepted.length) {
      setStatus(activeTool === "images" ? "Choose JPG or PNG images." : "Choose PDF files.");
    } else {
      setStatus(`${selectedFiles.length} file${selectedFiles.length === 1 ? "" : "s"} selected.`);
    }
    renderFiles();
  }

  input.addEventListener("change", () => {
    addFiles(input.files);
    input.value = "";
  });

  ["dragenter", "dragover"].forEach(name => dropzone.addEventListener(name, event => {
    event.preventDefault();
    dropzone.classList.add("drag-over");
  }));
  ["dragleave", "drop"].forEach(name => dropzone.addEventListener(name, event => {
    event.preventDefault();
    dropzone.classList.remove("drag-over");
  }));
  dropzone.addEventListener("drop", event => addFiles(event.dataTransfer.files));

  function configureTool(tool) {
    activeTool = tool;
    selectedFiles = [];
    input.value = "";

    document.querySelectorAll(".pdf-tool-tab").forEach(tab => {
      const selected = tab.dataset.tool === tool;
      tab.classList.toggle("active", selected);
      tab.setAttribute("aria-selected", String(selected));
      tab.setAttribute("tabindex", selected ? "0" : "-1");
    });

    document.querySelectorAll(".pdf-panel").forEach(panel => {
      const selected = panel.id === `${tool}-panel`;
      panel.hidden = !selected;
      panel.classList.toggle("active", selected);
    });

    const labels = {
      merge: "Merge PDF files",
      split: "Extract selected pages",
      optimize: "Optimize PDF",
      images: "Create PDF from images"
    };
    actionLabel.textContent = labels[tool];

    if (tool === "images") {
      dropTitle.textContent = "Drop JPG or PNG images here";
      dropHelp.textContent = "JPG or PNG files · up to 50 MB each";
      input.accept = "image/jpeg,image/png";
      setStatus("Select JPG or PNG images to begin.");
    } else {
      dropTitle.textContent = "Drop PDF files here";
      dropHelp.textContent = "PDF files · up to 50 MB each";
      input.accept = "application/pdf";
      setStatus("Select PDF files to begin.");
    }

    renderFiles();
  }

  const pdfTabs = Array.from(document.querySelectorAll(".pdf-tool-tab"));
  pdfTabs.forEach(tab => {
    tab.setAttribute("tabindex", tab.classList.contains("active") ? "0" : "-1");
    tab.addEventListener("click", () => configureTool(tab.dataset.tool));
    tab.addEventListener("keydown", event => {
      const currentIndex = pdfTabs.indexOf(tab);
      let nextIndex = null;
      if (event.key === "ArrowRight" || event.key === "ArrowDown") nextIndex = (currentIndex + 1) % pdfTabs.length;
      if (event.key === "ArrowLeft" || event.key === "ArrowUp") nextIndex = (currentIndex - 1 + pdfTabs.length) % pdfTabs.length;
      if (event.key === "Home") nextIndex = 0;
      if (event.key === "End") nextIndex = pdfTabs.length - 1;
      if (nextIndex !== null) {
        event.preventDefault();
        pdfTabs[nextIndex].focus();
        pdfTabs[nextIndex].click();
      }
    });
  });

  async function downloadPdf(pdf, name) {
    const bytes = await pdf.save({ useObjectStreams: true, addDefaultPage: false });
    const blob = new Blob([bytes], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function parsePageExpression(expression, pageCount) {
    const pages = new Set();
    const parts = expression.split(",").map(part => part.trim()).filter(Boolean);

    for (const part of parts) {
      if (/^\d+$/.test(part)) {
        const page = Number(part);
        if (page >= 1 && page <= pageCount) pages.add(page - 1);
        continue;
      }

      const match = part.match(/^(\d+)\s*-\s*(\d+)$/);
      if (match) {
        let start = Number(match[1]);
        let end = Number(match[2]);
        if (start > end) [start, end] = [end, start];
        for (let page = start; page <= end; page++) {
          if (page >= 1 && page <= pageCount) pages.add(page - 1);
        }
      }
    }

    return Array.from(pages).sort((a, b) => a - b);
  }

  async function mergePdfs() {
    if (!window.PDFLib) throw new Error("The PDF library could not be loaded. Check your connection and try again.");
    if (selectedFiles.some(file => !isPdf(file))) throw new Error("Choose only PDF files for merging.");

    const output = await PDFLib.PDFDocument.create();
    for (const file of selectedFiles) {
      const source = await PDFLib.PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false });
      const copiedPages = await output.copyPages(source, source.getPageIndices());
      copiedPages.forEach(page => output.addPage(page));
    }

    await downloadPdf(output, "merged-document.pdf");
  }

  async function splitPdf() {
    if (selectedFiles.length !== 1) throw new Error("Choose exactly one PDF to split.");
    const source = await PDFLib.PDFDocument.load(await selectedFiles[0].arrayBuffer(), { updateMetadata: false });
    const expression = document.getElementById("split-pages").value.trim();
    if (!expression) throw new Error("Enter one or more page numbers or ranges.");

    const pageIndices = parsePageExpression(expression, source.getPageCount());
    if (!pageIndices.length) throw new Error(`Enter valid pages between 1 and ${source.getPageCount()}.`);

    const output = await PDFLib.PDFDocument.create();
    const pages = await output.copyPages(source, pageIndices);
    pages.forEach(page => output.addPage(page));
    await downloadPdf(output, `${extensionName(selectedFiles[0].name)}-pages.pdf`);
  }

  async function optimizePdf() {
    if (selectedFiles.length !== 1) throw new Error("Choose exactly one PDF to optimize.");
    const source = await PDFLib.PDFDocument.load(await selectedFiles[0].arrayBuffer(), { updateMetadata: false });

    source.setTitle("");
    source.setAuthor("");
    source.setSubject("");
    source.setKeywords([]);
    source.setProducer("PixelPilot");
    source.setCreator("PixelPilot");

    await downloadPdf(source, `${extensionName(selectedFiles[0].name)}-optimized.pdf`);
  }

  async function imagesToPdf() {
    if (!selectedFiles.length) throw new Error("Choose at least one JPG or PNG image.");
    const output = await PDFLib.PDFDocument.create();
    const pageSize = document.getElementById("image-page-size").value;

    for (const file of selectedFiles) {
      const bytes = await file.arrayBuffer();
      const image = file.type === "image/png"
        ? await output.embedPng(bytes)
        : await output.embedJpg(bytes);

      let width = image.width;
      let height = image.height;
      let page;

      if (pageSize === "a4") {
        page = output.addPage([595.28, 841.89]);
      } else if (pageSize === "letter") {
        page = output.addPage([612, 792]);
      } else {
        const maxPixels = 1440;
        const scale = Math.min(1, maxPixels / Math.max(width, height));
        width *= scale;
        height *= scale;
        page = output.addPage([width, height]);
      }

      if (pageSize !== "fit") {
        const pageWidth = page.getWidth();
        const pageHeight = page.getHeight();
        const scale = Math.min((pageWidth - 72) / image.width, (pageHeight - 72) / image.height);
        width = image.width * scale;
        height = image.height * scale;
      }

      page.drawImage(image, {
        x: (page.getWidth() - width) / 2,
        y: (page.getHeight() - height) / 2,
        width,
        height
      });
    }

    await downloadPdf(output, "images.pdf");
  }

  actionButton.addEventListener("click", async () => {
    if (!selectedFiles.length) return;
    actionButton.disabled = true;
    setStatus("Processing PDF…");

    try {
      if (activeTool === "merge") await mergePdfs();
      if (activeTool === "split") await splitPdf();
      if (activeTool === "optimize") await optimizePdf();
      if (activeTool === "images") await imagesToPdf();
      setStatus("Done — your PDF is ready.");
    } catch (error) {
      setStatus(error.message || "Unable to process this PDF.");
    } finally {
      actionButton.disabled = false;
    }
  });

  configureTool("merge");
});

window.addEventListener("pixelette:staged-files", event => {
    if (event.detail?.length) addFiles(event.detail);
  });
