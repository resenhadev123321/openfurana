// Reconhecimento de rosto do Furana (funciona offline, pela webcam). Usa o face-api (modelos dentro do app).
window.KFace = (() => {
  let ready = null;
  async function load() {
    if (!ready) ready = (async () => {
      try { await faceapi.tf.setBackend('webgl'); } catch { /* usa o padrão */ }
      await faceapi.tf.ready();
      const port = await api.voicePort(); const u = `http://127.0.0.1:${port}/face/`;
      await faceapi.nets.tinyFaceDetector.loadFromUri(u);
      await faceapi.nets.faceLandmark68Net.loadFromUri(u);
      await faceapi.nets.faceRecognitionNet.loadFromUri(u);
      return true;
    })().catch((e) => { ready = null; throw e; });
    return ready;
  }
  async function camera(video, deviceId) {
    const v = { width: { ideal: 640 }, height: { ideal: 480 } }; if (deviceId) v.deviceId = { exact: deviceId };
    const s = await navigator.mediaDevices.getUserMedia({ video: v, audio: false });
    video.srcObject = s; video.muted = true; await video.play(); return s;
  }
  const opts = () => new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.5 });
  // um rosto na câmera: descritor (128 números) + onde está
  async function describe(video) {
    const r = await faceapi.detectSingleFace(video, opts()).withFaceLandmarks().withFaceDescriptor();
    if (!r) return null;
    const b = r.detection.box, vw = video.videoWidth || 640, vh = video.videoHeight || 480;
    return { d: Array.from(r.descriptor), score: r.detection.score, box: { x: b.x / vw, y: b.y / vh, w: b.width / vw, h: b.height / vh } };
  }
  function dist(a, b) { let s = 0; for (let i = 0; i < a.length; i++) { const x = a[i] - b[i]; s += x * x; } return Math.sqrt(s); }
  // menor distância até os rostos cadastrados (quanto menor, mais parecido; abaixo de ~0,45 = mesma pessoa)
  function match(d, list) { return list && list.length ? Math.min(...list.map((x) => dist(d, x))) : 9; }
  function stop(s) { try { s && s.getTracks().forEach((t) => t.stop()); } catch { /* */ } }
  return { load, camera, describe, match, stop, THRESHOLD: 0.45 };
})();
