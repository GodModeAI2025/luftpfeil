import { HandLandmarker } from '@mediapipe/tasks-vision';
import ModuleFactory from '../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_module_internal.js';

export const BONES = HandLandmarker.HAND_CONNECTIONS;

async function unpack(id) {
  const raw = Uint8Array.from(atob(document.getElementById(id).textContent), (c) => c.charCodeAt(0));
  return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

let loading = null, last = 0;

// Programm und Modell stecken gepackt in der Seite und werden erst mit der Kamera entpackt.
// lost() meldet, wenn der Browser die Grafik entzieht, etwa nach langer Zeit im Hintergrund.
export function load(lost) {
  if (loading) return loading;
  const mine = loading = (async () => {
    const [wasmBinary, modelAssetBuffer] = await Promise.all([unpack('wasm'), unpack('modell')]);
    // Der Loader liest beides aus dem globalen Objekt und räumt es selbst wieder ab.
    self.ModuleFactory = ModuleFactory;
    self.Module = { wasmBinary };
    const canvas = document.createElement('canvas');
    canvas.addEventListener('webglcontextlost', () => { if (loading === mine) { forget(); lost(); } });
    return HandLandmarker.createFromOptions({ wasmLoaderPath: '', wasmBinaryPath: 'eingebettet.wasm' }, {
      // shortcut: rechnet auf dem Prozessor im Hauptfaden, bei ruckelnden Telefonen in einen Worker verlegen
      baseOptions: { modelAssetBuffer, delegate: 'CPU' }, runningMode: 'VIDEO', numHands: 2, canvas,
    });
  })();
  mine.catch(() => { if (loading === mine) loading = null; });
  return mine;
}

export function detect(landmarker, video) {
  last = Math.max(last + 1, performance.now()); // Zeitstempel müssen steigen, sonst bricht die Erkennung ab.
  return landmarker.detectForVideo(video, last);
}

export function forget() {
  loading?.then((l) => l.close()).catch(() => {});
  loading = null;
}

export async function camera() {
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotSupportedError');
  return navigator.mediaDevices.getUserMedia({
    audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
  });
}
