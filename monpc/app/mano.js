// Sigue las manos en un proceso aparte: el dibujo nunca espera a la cámara.
let hands; let busy = false
self.onmessage = async ({ data }) => {
  if (data.start) {
    try {
      const { FilesetResolver, HandLandmarker } = await import('./vision/vision_bundle.mjs'); const files = await FilesetResolver.forVisionTasks(new URL('./vision/wasm', self.location.href).href, true)
      const make = d => HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: new URL('./vision/hand_landmarker.task', self.location.href).href, delegate: d }, runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: .5, minTrackingConfidence: .45 })
      try { hands = await make(data.gpu ? 'GPU' : 'CPU') } catch { hands = await make('CPU') } self.postMessage({ ready: true })
    } catch (e) { self.postMessage({ error: String(e?.message || e) }) } return
  }
  if (!hands || busy) { data.frame?.close(); return } busy = true
  try { const r = hands.detectForVideo(data.frame, data.t); self.postMessage({ hands: r.landmarks.map(l => l.flatMap(p => [p.x, p.y])) }) } catch (e) { self.postMessage({ hands: [], error: String(e?.message || e) }) } finally { data.frame.close(); busy = false }
}
