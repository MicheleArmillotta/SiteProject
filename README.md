# Album museum — tela condivisa

Sito-museo per ascoltare le 5 tracce dell'album: una tela bianca, uno stickman a
pastello che va a prendere le cuffie sul piedistallo, e la tela libera per disegnare.

Scrivendo a mano sulla tela:

| parola | effetto |
| ------ | ------- |
| `STOP`  | ferma la musica |
| `START` | riparte |
| `NEXT`  | traccia successiva |
| `SONG`  | fa riapparire l'elenco delle tracce |

## Due piani

- **sopra**: la stanza dell'album (tracce, stickman, cuffie, tela personale con i comandi scritti)
- **sotto**: si scende dalla botola (freccia ↓ accanto al piedistallo) nella galleria con la
  **tela globale**: infinita (rotella/trackpad per spostarsi, pizzico o ctrl+rotella per lo zoom,
  `− +` e `move` nel banner, spazio+trascina). Si risale con la corda (freccia ↑).
  Per ora è salvata nel browser (`GlobalStore` in `store.js`): al deploy diventerà condivisa.

## Avvio in locale

```bash
npm install
npx vercel login     # solo la prima volta
npm start            # = vercel dev → http://localhost:3000
```

## Dove cambiare le cose

- `public/js/config.js` — nome album, titoli, colori e file delle tracce, colori dei pastelli
- `public/audio/` — le tracce (vedi `public/audio/README.md`; i WAV master non vanno su git)
- `public/js/scene.js` — piano di sopra: stickman, piedistallo, cuffie, botola
- `public/js/gallery.js` — piano di sotto: tela globale infinita, corda
- `public/js/generative.js` — disegni generati dalla musica
- `public/js/crayon.js` — la texture del pastello
- `public/js/recognizer.js` — riconoscimento della scrittura (Tesseract.js)
- `public/js/store.js` — dove si salvano i disegni (ora: localStorage del browser)

## Prossimo passo (deploy)

Per rendere la tela permanente e condivisa basta sostituire `LocalStore` in
`store.js` con uno store remoto (es. una funzione `api/strokes` su Vercel con
Upstash Redis / Vercel Blob) e ricaricare periodicamente i tratti degli altri.
