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
| Square or circle modules, square or round finder eyes, your colors | High error correction and a live preview. Image QR includes a strength control and scan reminder. | PNG for everyday sharing, SVG for clean scaling |

**Two image styles**

- **Center sticker:** place your mark in the center of the code.
- **Image QR:** tint the QR modules with colors sampled from your picture. Adjust Image strength from 0 to 50 percent. This local color treatment does not use an AI image model.

## Start making

1. Open `index.html` in a modern browser.
2. Enter a link beginning with `https://` or `http://`.
3. Shape the modules, set colors, and choose an image style.
4. Download PNG or SVG.

No install. No build step. No account.

## A note on scanning

Custom shapes, colors and images can affect scan reliability. Image strength above 30 percent shows an extra reminder. Scan the saved code with a phone before printing or sharing it widely.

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
