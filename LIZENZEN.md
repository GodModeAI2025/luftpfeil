# Fremde Bestandteile

| Teil | Fassung | Lizenz | Quelle |
|---|---|---|---|
| MediaPipe Tasks Vision | 0.10.35 | Apache 2.0 | https://www.npmjs.com/package/@mediapipe/tasks-vision |
| Hand Landmarker, Modell | float16/1 | Apache 2.0 laut Modellkarte | https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task |

Beides stammt von „The MediaPipe Authors“ und steckt unverändert in `index.html`. Der Lizenztext liegt in `modell/LICENSE-2.0.txt` und in der App unter „Datenschutz und Lizenzen“. Das npm-Paket führt die C++-Bibliotheken in seinem WebAssembly-Teil nicht einzeln auf.

SHA-256 des Modells: `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`. Der Bau bricht bei einer anderen Datei ab.

Nur für die Prüfung lädt `tests/ui.mjs` zwei Handfotos aus den MediaPipe-Testdaten nach `tests/bilder/`. Sie gehören nicht zum Projekt und werden nicht mitgegeben.

Die Spielidee stammt aus einem kurzen Video auf TikTok. Code, Zeichnung und Texte sind neu geschrieben.
