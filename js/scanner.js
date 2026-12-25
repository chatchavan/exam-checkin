'use strict';
// Camera, barcode/QR reading and card OCR. Everything runs on the device.
// Plain script: attaches to window.EC. Needs vendor/zxing and vendor/tesseract.
window.EC = window.EC || {};

EC.scanner = (() => {
  const BASE = new URL('.', document.currentScript.src).href.replace(/js\/$/, '');
  const VENDOR = BASE + 'vendor/';

  // ---- Barcodes and QR codes ----
  let zxingReady = null;
  function loadZxing() {
    zxingReady ||= ZXingWASM.prepareZXingModule({
      overrides: { locateFile: (path) => VENDOR + 'zxing/' + path },
      fireImmediately: true,
    });
    return zxingReady;
  }

  // Returns [{ text, format }] for an ImageData. An empty list means nothing was found.
  async function readCodes(imageData) {
    await loadZxing();
    const found = await ZXingWASM.readBarcodes(imageData, { tryHarder: true, maxNumberOfSymbols: 4 });
    return found.filter((r) => r.isValid && r.text).map((r) => ({ text: r.text, format: r.format }));
  }

  // ---- OCR ----
  let ocrWorker = null;
  function loadOcr(lang = 'deu') {
    ocrWorker ||= Tesseract.createWorker(lang, 1, {
      workerPath: VENDOR + 'tesseract/worker.min.js',
      corePath: VENDOR + 'tesseract/tesseract-core-simd-lstm.wasm.js',
      langPath: VENDOR + 'tesseract',
      workerBlobURL: false,
      cacheMethod: 'none',
    }).catch((err) => { ocrWorker = null; throw err; });
    return ocrWorker;
  }

  async function readText(canvas, lang) {
    const worker = await loadOcr(lang);
    await worker.setParameters({ tessedit_pageseg_mode: '11' }); // sparse text, as on a card
    const { data } = await worker.recognize(canvas);
    return data.text.split('\n').map((s) => s.trim()).filter(Boolean);
  }

  // ---- Camera ----
  async function openCamera(video, deviceId) {
    closeCamera(video);
    const want = deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: 'environment' } };
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { ...want, width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
    video.srcObject = stream;
    await video.play();
    return stream.getVideoTracks()[0];
  }

  function closeCamera(video) {
    video.srcObject?.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  }

  // Back cameras only, when the labels tell (labels are empty before permission).
  async function listCameras() {
    const cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
    const back = cams.filter((d) => !/front|facetime|vorder/i.test(d.label));
    return back.length ? back : cams;
  }

  // Copies the part of the picture that is visible inside `frame` (an element
  // drawn over a video shown with object-fit: cover) into a canvas.
  function grab(video, frame, canvas) {
    const v = video.getBoundingClientRect();
    const f = frame.getBoundingClientRect();
    const scale = Math.max(v.width / video.videoWidth, v.height / video.videoHeight);
    const offX = (video.videoWidth * scale - v.width) / 2;
    const offY = (video.videoHeight * scale - v.height) / 2;
    const sx = (f.left - v.left + offX) / scale;
    const sy = (f.top - v.top + offY) / scale;
    canvas.width = Math.round(f.width / scale);
    canvas.height = Math.round(f.height / scale);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(video, sx, sy, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  }

  return { loadZxing, readCodes, loadOcr, readText, openCamera, closeCamera, listCameras, grab };
})();
