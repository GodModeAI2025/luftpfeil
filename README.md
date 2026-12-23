# Luftpfeil

Darts mit der bloßen Hand. Die Webcam sieht deiner Hand zu: Finger zusammen, zielen, werfen, Finger auf. Der Pfeil steckt.

**[Luftpfeil spielen](https://godmodeai2025.github.io/luftpfeil/)**

![Dartscheibe mit zwei Pfeilen und goldenem Ziel, daneben der Punktestand](docs/spiel.png)

## Spielen

Die Seite oben öffnen oder `index.html` herunterladen und doppelklicken. Dann „Kamera an“ drücken und die Kamera im Browser freigeben. Die Datei enthält alles, auch die Handerkennung, und ist deshalb knapp 13 MB groß. Du kannst sie einzeln weitergeben. Einmal geladen, braucht sie kein Internet.

1. Zeig der Kamera deine offene Hand.
2. Führe Daumen und Zeigefinger zusammen. Du hältst einen Pfeil, das Fadenkreuz folgt deiner Hand.
3. Halte kurz still, bis das Fadenkreuz golden wird.
4. Wirf und öffne dabei die Finger. Der Pfeil fliegt auf das goldene Ziel, auch wenn der Schwung deine Hand schon weitergetragen hat.

Im **Easy Mode** siehst du beim Zielen schon, was passiert: Das Feld leuchtet auf, dazu erscheinen der Pfeil und seine Punkte, und genau dort landet er. Er ist anfangs an. Ohne ihn streuen die Würfe, wie stark, stellst du ein.

Ohne Kamera geht es auch: auf die Scheibe drücken, stillhalten, loslassen. Oder mit Pfeiltasten und Leertaste.

Gespielt wird 101, 301 oder 501 mit einer bis vier Personen, auf Wunsch mit Doppel am Ende. „Pfeil zurück“ nimmt einen Wurf nach dem anderen zurück, auch über Aufnahmen hinweg.

Die Wand hinter der Scheibe lässt sich wechseln: Kneipe mit Backstein, Holzdielen, Beton mit Neonröhren oder ein eigenes Bild. Dein Bild wird verkleinert und nur in deinem Browser gemerkt.

### Wenn es hakt

- **Der Pfeil lässt sich schlecht greifen oder fällt von selbst:** Unter „Spiel und Wurf einstellen“ den Fingerabstand beim Halten verschieben.
- **Das Fadenkreuz zappelt oder du musst zu weit ausholen:** Dort den Handweg ändern.
- **Das Zielfeld sitzt falsch:** Mit gehaltenem Pfeil über den Rand der Scheibe hinausfahren. Das Feld kommt mit.
- **Du willst sehen, was die Kamera sieht:** Bei laufender Kamera „Kamerabild zeigen“ anhaken. Dann erscheint dein Bild mit dem erkannten Handskelett, der gestrichelte Kreis darin ist das Zielfeld. Ab Werk ist das Bild aus.
- **Der Browser gibt die Kamera für eine Datei nicht frei:** `npm start` ausführen und http://localhost:8123 öffnen.

## Was mit dem Kamerabild passiert

Es bleibt auf dem Gerät. Die Seite wertet es im Speicher aus, sichert nichts und schickt nichts weg. Ihre Sicherheitsregel (Content Security Policy) sperrt Abrufe, Bilder, WebSockets und Formulare ins Netz, und die Browserprüfung zählt nach, dass es keine Abrufe gibt. WebRTC und das Öffnen anderer Seiten kann so eine Regel nicht sperren, beides kommt im Code nicht vor. Ton wird nicht angefordert. Sobald du den Tab wechselst, geht die Kamera aus.

## Bauen und prüfen

```
npm ci --ignore-scripts
npm run build      # erzeugt index.html
npm test           # Spielregeln und Gesten
npx playwright install chromium firefox webkit   # einmalig für die Browserprüfung
npm run test:ui    # Chromium, Firefox, WebKit mit nachgestellter Kamera
```

| Datei | Inhalt |
|---|---|
| `src/rules.js` | Felder der Scheibe, Punktestand aus der Liste der Würfe |
| `src/gesture.js` | Nehmen, Zielen, Werfen aus Handpunkten |
| `src/hand.js` | Kamera und Handerkennung |
| `src/board.js` | Scheibe und Pfeile als SVG |
| `src/app.js` | Oberfläche |
| `wand/` | die drei Wände, gemalt von `scripts/waende.mjs` |

### Warum MediaPipe 0.10.35 und nicht neuer

Ab Fassung 1.x schickt die Bibliothek laut ihrem eigenen Datenschutzhinweis Nutzungsdaten an Google, im Code von 1.2.3 steht die Adresse dazu. In 0.10.35 fehlt dieser Teil. `scripts/build.mjs` bricht ab, wenn er wieder auftaucht. Vor einem Wechsel also erst dort nachsehen.

### Was geprüft ist und was nicht

Die Browserprüfung schickt Handfotos aus den MediaPipe-Testdaten durch die echte Erkennung und vergleicht, wo der Pfeil landet. Die Abweichung lag bei 2 bis 3 mm. Fotos bewegen sich aber anders als eine werfende Hand: Mit einer echten Kamera, auf Telefonen und bei schlechtem Licht ist das Spiel noch nicht ausprobiert. Die Schwellen in `src/gesture.js` sind darum ein begründeter Startwert.

Fremde Bestandteile stehen in [LIZENZEN.md](LIZENZEN.md).
