"use strict";

const { QrCode } = qrcodegen;
const ui = {
  link: document.querySelector("#linkInput"),
  linkError: document.querySelector("#linkError"),
  preview: document.querySelector("#qrPreview"),
  destination: document.querySelector("#previewDestination"),
  version: document.querySelector("#qrVersion"),
  ink: document.querySelector("#inkColor"),
  paper: document.querySelector("#paperColor"),
  moduleValue: document.querySelector("#moduleValue"),
  eyeValue: document.querySelector("#eyeValue"),
  size: document.querySelector("#sizeInput"),
  previewSize: document.querySelector("#previewSize"),
  stickerInput: document.querySelector("#stickerInput"),
  stickerPreview: document.querySelector("#stickerPreview"),
  stickerName: document.querySelector("#stickerName"),
  removeSticker: document.querySelector("#removeSticker"),
  imageHelp: document.querySelector("#imageHelp"),
  imageStrength: document.querySelector("#imageStrength"),
  imageStrengthValue: document.querySelector("#imageStrengthValue"),
  imageStrengthControl: document.querySelector("#imageStrengthControl"),
  scanNote: document.querySelector("#scanNote"),
};

const state = { module: "square", eye: "square", imageMode: "sticker", sticker: null, stickerUrl: "", artImage: null, qr: null };
const svgNs = "http://www.w3.org/2000/svg";

function safeDestination(value) {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url;
  } catch {
    return null;
  }
}

function colorLuminance(hex) {
  const channels = hex.match(/[a-f\d]{2}/gi).map((value) => parseInt(value, 16) / 255).map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function colorContrast(first, second) {
  const values = [colorLuminance(first), colorLuminance(second)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

function imageModuleColor(data, x, y, dark) {
  const offset = (y * data.width + x) * 4;
  const source = [data.data[offset], data.data[offset + 1], data.data[offset + 2]];
  const anchor = (dark ? ui.ink.value : ui.paper.value).match(/[a-f\d]{2}/gi).map((value) => parseInt(value, 16));
  const imageWeight = Number(ui.imageStrength.value) / 100;
  return `#${source.map((channel, index) => Math.round(anchor[index] * (1 - imageWeight) + channel * imageWeight).toString(16).padStart(2, "0")).join("")}`;
}

function sampleImage(size) {
  if (!state.artImage) return null;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const scale = Math.max(size / state.artImage.naturalWidth, size / state.artImage.naturalHeight);
  const width = state.artImage.naturalWidth * scale;
  const height = state.artImage.naturalHeight * scale;
  context.drawImage(state.artImage, (size - width) / 2, (size - height) / 2, width, height);
  return context.getImageData(0, 0, size, size);
}

function el(name, attrs = {}) {
  const node = document.createElementNS(svgNs, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

function inFinderArea(x, y, size) {
  return (x < 7 && y < 7) || (x >= size - 7 && y < 7) || (x < 7 && y >= size - 7);
}

function addFinder(svg, x, y, round) {
  const radius = round ? 1.35 : 0;
  const outer = el("rect", { x: x + 0.2, y: y + 0.2, width: 6.6, height: 6.6, rx: radius, fill: ui.ink.value });
  const gap = el("rect", { x: x + 1.2, y: y + 1.2, width: 4.6, height: 4.6, rx: round ? 0.9 : 0, fill: ui.paper.value });
  const inner = el("rect", { x: x + 2.2, y: y + 2.2, width: 2.6, height: 2.6, rx: round ? 0.65 : 0, fill: ui.ink.value });
  svg.append(outer, gap, inner);
}

function render() {
  ui.imageStrengthControl.hidden = state.imageMode !== "art" || !state.artImage;
  const url = safeDestination(ui.link.value);
  if (!url) {
    state.qr = null;
    ui.linkError.textContent = ui.link.value.trim() ? "Enter a complete link starting with http:// or https://" : "Enter a link to make a QR code.";
    ui.preview.replaceChildren();
    ui.destination.textContent = "Waiting for a link";
    ui.version.textContent = "NO LINK";
    return;
  }

  try {
    const qr = QrCode.encodeText(url.href, QrCode.Ecc.HIGH);
    const size = qr.size;
    state.qr = qr;
    const imageData = state.imageMode === "art" ? sampleImage(size) : null;
    ui.preview.setAttribute("viewBox", `-4 -4 ${size + 8} ${size + 8}`);
    ui.preview.setAttribute("aria-label", `QR code for ${url.href}`);
    ui.preview.replaceChildren(el("rect", { x: -4, y: -4, width: size + 8, height: size + 8, fill: ui.paper.value }));

    const modules = el("g", { fill: ui.ink.value });
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (inFinderArea(x, y, size)) continue;
        const dark = qr.getModule(x, y);
        if (!dark && !imageData) continue;
        const fill = imageData ? imageModuleColor(imageData, x, y, dark) : ui.ink.value;
        modules.append(state.module === "dot"
          ? el("circle", { cx: x + 0.5, cy: y + 0.5, r: 0.44, fill })
          : el("rect", { x, y, width: 1, height: 1, fill }));
      }
    }
    ui.preview.append(modules);
    addFinder(ui.preview, 0, 0, state.eye === "round");
    addFinder(ui.preview, size - 7, 0, state.eye === "round");
    addFinder(ui.preview, 0, size - 7, state.eye === "round");

    if (state.stickerUrl && state.imageMode === "sticker") {
      const stickerSize = Math.max(5, Math.round(size * 0.19));
      const stickerX = (size - stickerSize) / 2;
      ui.preview.append(el("rect", { x: stickerX - 0.8, y: stickerX - 0.8, width: stickerSize + 1.6, height: stickerSize + 1.6, rx: 1.5, fill: ui.paper.value }));
      const image = el("image", { x: stickerX, y: stickerX, width: stickerSize, height: stickerSize, href: state.stickerUrl, preserveAspectRatio: "xMidYMid meet" });
      ui.preview.append(image);
    }

    ui.linkError.textContent = "";
    ui.destination.textContent = url.hostname;
    ui.version.textContent = `VERSION ${qr.version}`;
    if (colorContrast(ui.ink.value, ui.paper.value) < 4.5) {
      ui.scanNote.textContent = "These colors have low contrast. Choose distinct colors and test the saved code before printing.";
    } else if (state.imageMode === "art" && state.artImage) {
      ui.scanNote.textContent = Number(ui.imageStrength.value) > 30
        ? "Higher image strength can make this QR harder to scan. Test the saved image with a phone."
        : "Your picture colors fill the QR modules. Test the saved image with a phone before printing.";
    } else if (state.imageMode === "art") {
      ui.scanNote.textContent = "Add a picture to fill the QR modules with its colors.";
    } else {
      ui.scanNote.textContent = state.sticker ? "High error correction is on for sticker support. Test the saved code before printing." : "High error correction is on. Test the saved code before printing.";
    }
  } catch {
    state.qr = null;
    ui.linkError.textContent = "This link is too long to fit in a QR code.";
    ui.preview.replaceChildren();
    ui.destination.textContent = url.hostname;
    ui.version.textContent = "LINK TOO LONG";
  }
}

function svgMarkup() {
  const copy = ui.preview.cloneNode(true);
  copy.setAttribute("xmlns", svgNs);
  copy.setAttribute("width", ui.size.value);
  copy.setAttribute("height", ui.size.value);
  const embeddedSticker = copy.querySelector("image");
  if (embeddedSticker && state.stickerDataUrl) embeddedSticker.setAttribute("href", state.stickerDataUrl);
  return new XMLSerializer().serializeToString(copy);
}

function saveBlob(blob, filename) {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

async function downloadSvg() {
  if (!state.qr) return;
  if (state.stickerDataPromise) state.stickerDataUrl = await state.stickerDataPromise;
  saveBlob(new Blob([svgMarkup()], { type: "image/svg+xml;charset=utf-8" }), "myqr.svg");
}

async function downloadPng() {
  if (!state.qr) return;
  if (state.stickerDataPromise) state.stickerDataUrl = await state.stickerDataPromise;
  const size = Number(ui.size.value);
  const svg = new Blob([svgMarkup()], { type: "image/svg+xml;charset=utf-8" });
  const objectUrl = URL.createObjectURL(svg);
  const image = new Image();
  image.onload = () => {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d");
    context.imageSmoothingEnabled = false;
    context.drawImage(image, 0, 0, size, size);
    URL.revokeObjectURL(objectUrl);
    canvas.toBlob((blob) => blob && saveBlob(blob, "myqr.png"), "image/png");
  };
  image.onerror = () => {
    URL.revokeObjectURL(objectUrl);
    ui.scanNote.textContent = "Could not export this image. Try the SVG download.";
  };
  image.src = objectUrl;
}

ui.link.addEventListener("input", render);
document.querySelector("#clearLink").addEventListener("click", () => { ui.link.value = ""; ui.link.focus(); render(); });
ui.ink.addEventListener("input", render);
ui.paper.addEventListener("input", render);
document.querySelector("#swapColors").addEventListener("click", () => {
  const ink = ui.ink.value;
  ui.ink.value = ui.paper.value;
  ui.paper.value = ink;
  render();
});

document.querySelectorAll("[data-module]").forEach((button) => button.addEventListener("click", () => {
  state.module = button.dataset.module;
  document.querySelectorAll("[data-module]").forEach((item) => { item.classList.toggle("is-selected", item === button); item.setAttribute("aria-pressed", String(item === button)); });
  ui.moduleValue.textContent = state.module === "dot" ? "Circle" : "Square";
  render();
}));

document.querySelectorAll("[data-eye]").forEach((button) => button.addEventListener("click", () => {
  state.eye = button.dataset.eye;
  document.querySelectorAll("[data-eye]").forEach((item) => { item.classList.toggle("is-selected", item === button); item.setAttribute("aria-pressed", String(item === button)); });
  ui.eyeValue.textContent = state.eye === "round" ? "Round" : "Square";
  render();
}));

document.querySelectorAll("[data-image-mode]").forEach((button) => button.addEventListener("click", () => {
  state.imageMode = button.dataset.imageMode;
  document.querySelectorAll("[data-image-mode]").forEach((item) => { item.classList.toggle("is-selected", item === button); item.setAttribute("aria-pressed", String(item === button)); });
  ui.imageHelp.textContent = state.imageMode === "art" ? "Image colors spread across the QR" : "PNG, JPG or WebP";
  render();
}));

ui.imageStrength.addEventListener("input", () => {
  ui.imageStrengthValue.value = `${ui.imageStrength.value}%`;
  ui.imageStrengthValue.textContent = `${ui.imageStrength.value}%`;
  ui.imageStrength.style.setProperty("--strength", `${Number(ui.imageStrength.value) * 2}%`);
  render();
});

ui.size.addEventListener("change", () => { ui.previewSize.textContent = `${ui.size.value} × ${ui.size.value}`; });
ui.stickerInput.addEventListener("change", () => {
  const file = ui.stickerInput.files?.[0];
  if (!file) return;
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
    ui.scanNote.textContent = "Choose an image under 5 MB.";
    ui.stickerInput.value = "";
    return;
  }
  if (state.stickerUrl) URL.revokeObjectURL(state.stickerUrl);
  state.sticker = file;
  state.stickerUrl = URL.createObjectURL(file);
  state.stickerDataPromise = new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(String(reader.result || "")), { once: true });
    reader.addEventListener("error", reject, { once: true });
    reader.readAsDataURL(file);
  });
  const image = document.createElement("img");
  image.src = state.stickerUrl;
  image.alt = "";
  image.addEventListener("load", () => {
    state.artImage = image;
    render();
  }, { once: true });
  ui.stickerPreview.replaceChildren(image);
  ui.stickerName.textContent = file.name;
  ui.removeSticker.hidden = false;
  render();
});
ui.removeSticker.addEventListener("click", () => {
  if (state.stickerUrl) URL.revokeObjectURL(state.stickerUrl);
  state.sticker = null;
  state.stickerUrl = "";
  state.stickerDataUrl = "";
  state.stickerDataPromise = null;
  state.artImage = null;
  ui.stickerInput.value = "";
  ui.stickerPreview.textContent = "+";
  ui.stickerName.textContent = "Add an image";
  ui.removeSticker.hidden = true;
  render();
});
document.querySelector("#downloadPng").addEventListener("click", downloadPng);
document.querySelector("#downloadSvg").addEventListener("click", downloadSvg);

render();
