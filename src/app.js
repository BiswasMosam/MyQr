"use strict";

const { QrCode } = qrcodegen;
const ui = {
  link: document.querySelector("#linkInput"),
  linkError: document.querySelector("#linkError"),
  preview: document.querySelector("#qrPreview"),
  stage: document.querySelector("#qrStage"),
  destination: document.querySelector("#previewDestination"),
  version: document.querySelector("#qrVersion"),
  ink: document.querySelector("#inkColor"),
  paper: document.querySelector("#paperColor"),
  inkHex: document.querySelector("#inkHex"),
  paperHex: document.querySelector("#paperHex"),
  moduleValue: document.querySelector("#moduleValue"),
  eyeValue: document.querySelector("#eyeValue"),
  size: document.querySelector("#sizeInput"),
  previewSize: document.querySelector("#previewSize"),
  stickerDrop: document.querySelector("#stickerDrop"),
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

const state = {
  module: "square", eye: "square", imageMode: "sticker",
  sticker: null, stickerUrl: "", stickerDataUrl: "", stickerDataPromise: null,
  artImage: null, qr: null, host: "",
};
const svgNs = "http://www.w3.org/2000/svg";

// Image QR keeps this much perceptual lightness (CIE L*, 0 to 100) between the
// lightest dark module and the darkest light module, whatever the picture does.
// The first version blended picture and ink in plain RGB, so at 50% a dark module
// over a white sky came out lighter than a light module over a black hill, and
// the checker test image stopped scanning at 35%. 42 was measured on 32 designs
// at 60 and 100% strength: with a gap of 30, ZXing missed 10 of 96 views; with 42
// it read all 96 (see docs/projects/MyQr.md, "Scan tests").
const IMAGE_LIGHTNESS_GAP = 42;

// A bare domain like "mosambiswas.com/work" is what people paste most, so it is
// read as https. Anything with a scheme other than http or https is refused.
function safeDestination(value) {
  let text = value.trim();
  let assumed = false;
  if (!/^[a-z][a-z\d+.-]*:/i.test(text) && /^[^\s/?#:@]+\.[a-z]{2,}(?:[:/?#]\S*)?$/i.test(text)) {
    text = `https://${text}`;
    assumed = true;
  }
  try {
    const url = new URL(text);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return { url, assumed };
  } catch {
    return null;
  }
}

function hexChannels(hex) {
  return hex.match(/[a-f\d]{2}/gi).map((value) => parseInt(value, 16));
}

const toLinear = (channel) => {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};
const fromLinear = (value) => {
  const v = Math.min(1, Math.max(0, value));
  return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
};
const luminanceOf = (rgb) => toLinear(rgb[0]) * 0.2126 + toLinear(rgb[1]) * 0.7152 + toLinear(rgb[2]) * 0.0722;
const lightnessOf = (y) => (y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y);
const luminanceAt = (l) => (l > 8 ? ((l + 16) / 116) ** 3 : l / 903.3);

function colorLuminance(hex) {
  return luminanceOf(hexChannels(hex));
}

function colorContrast(first, second) {
  const values = [colorLuminance(first), colorLuminance(second)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

const toHex = (rgb) => `#${rgb.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;

// The lightness bands Image QR may use. Dark modules live at or below darkMax,
// light modules at or above lightMin. Strength opens the bands from the ink and
// paper lightness toward each other, never closer than IMAGE_LIGHTNESS_GAP. If
// ink is lighter than paper (an inverted code) the roles swap.
function lightnessBands(strength) {
  const ink = lightnessOf(colorLuminance(ui.ink.value));
  const paper = lightnessOf(colorLuminance(ui.paper.value));
  const low = Math.min(ink, paper);
  const high = Math.max(ink, paper);
  const room = Math.max(0, (high - low - IMAGE_LIGHTNESS_GAP) / 2) * strength;
  return { inverted: ink > paper, darkMax: low + room, lightMin: high - room };
}

// Picture colour for one module: blend ink or paper toward the picture by the
// strength, then move it into its band. Darkening scales linear RGB, lightening
// mixes toward white in linear RGB; both keep the hue, so the picture still reads.
function imageModuleColor(data, x, y, dark, strength, bands) {
  const offset = (y * data.width + x) * 4;
  const source = [data.data[offset], data.data[offset + 1], data.data[offset + 2]];
  const anchor = hexChannels(dark ? ui.ink.value : ui.paper.value);
  const mixed = source.map((channel, index) => anchor[index] * (1 - strength) + channel * strength);
  const linear = mixed.map(toLinear);
  const y0 = luminanceOf(mixed);
  const lightness = lightnessOf(y0);
  const wantsLow = dark !== bands.inverted;
  if (wantsLow && lightness > bands.darkMax) {
    const factor = luminanceAt(bands.darkMax) / y0;
    return toHex(linear.map((value) => fromLinear(value * factor)));
  }
  if (!wantsLow && lightness < bands.lightMin) {
    const target = luminanceAt(bands.lightMin);
    const t = (target - y0) / (1 - y0);
    return toHex(linear.map((value) => fromLinear(value + t * (1 - value))));
  }
  return toHex(mixed.map(Math.round));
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

// Centres of the alignment patterns, the small 5x5 targets a scanner uses to
// correct perspective. The vendored encoder (qrcodegen 1.8.0) already knows the
// positions; the three that would sit on a finder eye do not exist.
function alignmentCentres(qr) {
  const positions = qr.getAlignmentPatternPositions();
  const last = positions.length - 1;
  const centres = [];
  positions.forEach((cy, row) => positions.forEach((cx, col) => {
    if ((row === 0 && col === 0) || (row === 0 && col === last) || (row === last && col === 0)) return;
    centres.push([cx, cy]);
  }));
  return centres;
}

function inFinderArea(x, y, size) {
  return (x < 7 && y < 7) || (x >= size - 7 && y < 7) || (x < 7 && y >= size - 7);
}

function inAlignmentArea(x, y, centres) {
  return centres.some(([cx, cy]) => Math.abs(x - cx) <= 2 && Math.abs(y - cy) <= 2);
}

// Finder eyes and alignment patterns are drawn whole, in pure ink and paper, on
// the exact module grid (7 = 1:1:3:1:1, 5 = 1:1:1:1:1). The first version inset
// the eye by 0.2 of a module and drew a 2.6 wide centre; module shapes and
// pictures never touch these. Round corners stay modest (1.2 on the eye): a
// radius of 2 read in noticeably fewer test views, OpenCV especially.
// Each target is path data, not stacked rects: the paper ring is a hole cut by
// winding the other way, so a target can share one path with the modules and
// leave no antialiased seam where they meet.
function roundedRect(x, y, w, h, r, clockwise) {
  if (!r) return clockwise ? `M${x} ${y}h${w}v${h}h${-w}z` : `M${x} ${y}v${h}h${w}v${-h}z`;
  return clockwise
    ? `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}z`
    : `M${x + r} ${y}A${r} ${r} 0 0 0 ${x} ${y + r}V${y + h - r}A${r} ${r} 0 0 0 ${x + r} ${y + h}H${x + w - r}A${r} ${r} 0 0 0 ${x + w} ${y + h - r}V${y + r}A${r} ${r} 0 0 0 ${x + w - r} ${y}z`;
}

function targetPath(x, y, span, round) {
  const [outer, gap, core] = (span === 7 ? [1.2, 0.8, 0.6] : [1, 0.6, 0.4]).map((r) => (round ? r : 0));
  return roundedRect(x, y, span, span, outer, true)
    + roundedRect(x + 1, y + 1, span - 2, span - 2, gap, false)
    + roundedRect(x + 2, y + 2, span - 4, span - 4, core, true);
}

// Full size dots that touch at their edges. 0.44 left gaps that, with round
// eyes on a 61 module code, made ZXing miss at phone size; 0.5 read everywhere.
const DOT_RADIUS = 0.5;
function modulePath(x, y) {
  if (state.module === "dot") {
    const r = DOT_RADIUS;
    return `M${x + 0.5 - r} ${y + 0.5}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
  }
  return `M${x} ${y}h1v1h-1z`;
}

function render() {
  ui.imageStrengthControl.hidden = state.imageMode !== "art" || !state.artImage;
  ui.inkHex.textContent = ui.ink.value.toUpperCase();
  ui.paperHex.textContent = ui.paper.value.toUpperCase();
  ui.stage.style.setProperty("--qr-paper", ui.paper.value);
  const destination = safeDestination(ui.link.value);
  ui.linkError.classList.remove("is-hint");
  if (!destination) {
    state.qr = null;
    ui.linkError.textContent = ui.link.value.trim() ? "Enter a complete link, like https://example.com" : "Enter a link to make a QR code.";
    ui.preview.replaceChildren();
    ui.destination.textContent = "Waiting for a link";
    ui.version.textContent = "NO LINK";
    return;
  }
  const { url, assumed } = destination;

  // Only the encoder may throw here: a link past QR version 40 is an ordinary
  // state, said plainly. A drawing bug must not be reported as a long link.
  let qr;
  try {
    qr = QrCode.encodeText(url.href, QrCode.Ecc.HIGH);
  } catch {
    state.qr = null;
    ui.linkError.textContent = "This link is too long to fit in a QR code.";
    ui.preview.replaceChildren();
    ui.destination.textContent = url.hostname;
    ui.version.textContent = "LINK TOO LONG";
    return;
  }
  const size = qr.size;
  state.qr = qr;
  state.host = url.hostname;
  const imageData = state.imageMode === "art" ? sampleImage(size) : null;
  const strength = Number(ui.imageStrength.value) / 100;
  const bands = imageData ? lightnessBands(strength) : null;
  const centres = alignmentCentres(qr);
  ui.preview.setAttribute("viewBox", `-4 -4 ${size + 8} ${size + 8}`);
  ui.preview.setAttribute("aria-label", `QR code for ${url.href}`);
  ui.preview.replaceChildren(el("rect", { x: -4, y: -4, width: size + 8, height: size + 8, fill: ui.paper.value }));

  // Plain modules are one path. Separate squares leave hairline seams at every
  // shared edge once the browser antialiases them, and those seams alone made
  // ZXing miss a plain 61 module code. Picture modules each carry a colour, so
  // they are separate squares grown by 0.04 to overlap their neighbours.
  let solid = "";
  const coloured = el("g");
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (inFinderArea(x, y, size) || inAlignmentArea(x, y, centres)) continue;
      const dark = qr.getModule(x, y);
      if (!imageData) {
        if (dark) solid += modulePath(x, y);
        continue;
      }
      const fill = imageModuleColor(imageData, x, y, dark, strength, bands);
      coloured.append(state.module === "dot"
        ? el("circle", { cx: x + 0.5, cy: y + 0.5, r: DOT_RADIUS, fill })
        : el("rect", { x, y, width: 1.04, height: 1.04, fill }));
    }
  }
  const round = state.eye === "round";
  let targets = targetPath(0, 0, 7, round) + targetPath(size - 7, 0, 7, round) + targetPath(0, size - 7, 7, round);
  for (const [cx, cy] of centres) targets += targetPath(cx - 2, cy - 2, 5, round);
  if (imageData) {
    // Picture modules are separate shapes, so here a hairline stroke closes the seam.
    ui.preview.append(coloured, el("path", { d: targets, fill: ui.ink.value, stroke: ui.ink.value, "stroke-width": 0.04 }));
  } else {
    ui.preview.append(el("path", { d: solid + targets, fill: ui.ink.value }));
  }

  if (state.stickerUrl && state.imageMode === "sticker") {
    const stickerSize = Math.max(5, Math.round(size * 0.19));
    const stickerX = (size - stickerSize) / 2;
    ui.preview.append(el("rect", { x: stickerX - 0.8, y: stickerX - 0.8, width: stickerSize + 1.6, height: stickerSize + 1.6, rx: 1.5, fill: ui.paper.value }));
    const image = el("image", { x: stickerX, y: stickerX, width: stickerSize, height: stickerSize, href: state.stickerUrl, preserveAspectRatio: "xMidYMid meet" });
    ui.preview.append(image);
  }

  ui.linkError.textContent = assumed ? `Saved as ${url.href}` : "";
  ui.linkError.classList.toggle("is-hint", assumed);
  ui.destination.textContent = url.hostname;
  ui.version.textContent = `VERSION ${qr.version}`;
  if (colorContrast(ui.ink.value, ui.paper.value) < 4.5) {
    ui.scanNote.textContent = "These colors have low contrast. Choose distinct colors and test the saved code before printing.";
  } else if (colorLuminance(ui.ink.value) > colorLuminance(ui.paper.value)) {
    ui.scanNote.textContent = "Light ink on dark paper makes an inverted code. Some scanner apps cannot read it, so test with more than one phone.";
  } else if (state.imageMode === "art" && state.artImage) {
    ui.scanNote.textContent = strength > 0.7
      ? "A strong image shows more of your picture and asks more of the scanner. Test the saved image with a phone."
      : "Your picture colors fill the QR modules. Test the saved image with a phone before printing.";
  } else if (state.imageMode === "art") {
    ui.scanNote.textContent = "Add a picture to fill the QR modules with its colors.";
  } else {
    ui.scanNote.textContent = state.sticker ? "High error correction is on for sticker support. Test the saved code before printing." : "High error correction is on. Test the saved code before printing.";
  }
}

function svgMarkup() {
  const copy = ui.preview.cloneNode(true);
  copy.removeAttribute("id");
  copy.setAttribute("xmlns", svgNs);
  copy.setAttribute("width", ui.size.value);
  copy.setAttribute("height", ui.size.value);
  const embeddedSticker = copy.querySelector("image");
  if (embeddedSticker && state.stickerDataUrl) embeddedSticker.setAttribute("href", state.stickerDataUrl);
  return new XMLSerializer().serializeToString(copy);
}

function exportName(extension) {
  const host = state.host.replace(/^www\./, "").replace(/[^a-z\d.-]/gi, "");
  return `myqr-${host || "code"}.${extension}`;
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
  saveBlob(new Blob([svgMarkup()], { type: "image/svg+xml;charset=utf-8" }), exportName("svg"));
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
    context.drawImage(image, 0, 0, size, size);
    URL.revokeObjectURL(objectUrl);
    canvas.toBlob((blob) => blob && saveBlob(blob, exportName("png")), "image/png");
  };
  image.onerror = () => {
    URL.revokeObjectURL(objectUrl);
    ui.scanNote.textContent = "Could not export this image. Try the SVG download.";
  };
  image.src = objectUrl;
}

function useImage(file) {
  if (!file) return;
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
    ui.scanNote.textContent = "Choose a PNG, JPG or WebP image under 5 MB.";
    ui.stickerInput.value = "";
    return;
  }
  if (state.stickerUrl) URL.revokeObjectURL(state.stickerUrl);
  state.sticker = file;
  state.stickerUrl = URL.createObjectURL(file);
  state.stickerDataUrl = "";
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

function showStrength() {
  ui.imageStrengthValue.value = `${ui.imageStrength.value}%`;
  ui.imageStrengthValue.textContent = `${ui.imageStrength.value}%`;
  ui.imageStrength.style.setProperty("--strength", `${ui.imageStrength.value}%`);
}
ui.imageStrength.addEventListener("input", () => { showStrength(); render(); });

ui.size.addEventListener("change", () => { ui.previewSize.textContent = `${ui.size.value} × ${ui.size.value}`; });
ui.stickerInput.addEventListener("change", () => useImage(ui.stickerInput.files?.[0]));
ui.stickerDrop.addEventListener("dragover", (event) => { event.preventDefault(); ui.stickerDrop.classList.add("is-dragging"); });
ui.stickerDrop.addEventListener("dragleave", () => ui.stickerDrop.classList.remove("is-dragging"));
ui.stickerDrop.addEventListener("drop", (event) => {
  event.preventDefault();
  ui.stickerDrop.classList.remove("is-dragging");
  useImage(event.dataTransfer?.files?.[0]);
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

showStrength();
render();
