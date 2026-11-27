<div align="center">
  <img src="assets/readme-cover.svg" alt="MyQr identity artwork, a link becoming a mark" width="100%">
</div>

<div align="center">
  <strong>LINK IN. MARK OUT.</strong><br>
  Shape a QR code around the way you want to share it.
</div>

<br>

MyQr makes customizable QR codes from links. Pick the geometry, tune the colors, bring in an image, then save a crisp PNG or SVG. The work happens in your browser, so your link and image stay on your device.

## The toolkit

| MAKE IT YOURS | KEEP IT SCANNABLE | TAKE IT WITH YOU |
|:--|:--|:--|
| Square or circle modules, square or round finder eyes, your colors | High error correction, eyes and alignment marks kept whole, and a picture that can never flip a dark module light | PNG for everyday sharing, SVG for clean scaling |

**Two image styles**

- **Center sticker:** place your mark in the center of the code.
- **Image QR:** fill the QR modules with colors from your picture. Image strength runs from 0 to 100 percent: the picture keeps its hues, while every dark module stays dark and every light one stays light. This local color treatment does not use an AI image model.

## Start making

1. Open `index.html` in a modern browser.
2. Paste a link. A bare address like `example.com/menu` is saved as `https://`.
3. Shape the modules, set colors, and choose an image style. Drop an image on the image box or pick one.
4. Download PNG or SVG.

No install. No build step. No account.

## A note on scanning

Every pairing of module shape and eye style was exported plain, with a sticker, and as Image QR at four strengths, then read back with two QR decoders at full size and at a small, blurred, phone-like size. That is a strong check, not a promise for every camera. Low contrast, inverted colors and image strength above 70 percent each show a reminder. Scan the saved code with a phone before printing or sharing it widely.

## Under the surface

```text
MyQr/
├── index.html          page and controls
├── src/
│   ├── app.js          QR creation and export
│   ├── styles.css      responsive interface
│   └── vendor/         QR encoder
└── assets/              fonts and artwork
```

Vanilla HTML, CSS and JavaScript. The encoder and fonts are stored with the project. MyQr makes no network requests for QR creation.

## Credits

- QR Code generator library by Project Nayuki, MIT License, version 1.8.0.
- Manrope by The Manrope Project Authors, SIL Open Font License 1.1.
- Space Mono by The Space Mono Project Authors, SIL Open Font License 1.1.

---

<div align="center">
  <sub>MYQR · A LINK, MADE VISIBLE</sub>
</div>
