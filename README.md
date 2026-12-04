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

## Avvio in locale

```bash
npm install
npx vercel login     # solo la prima volta
npm run dev          # = vercel dev → http://localhost:3000
```

## Dove cambiare le cose

- `public/js/config.js` — nome album, titoli, colori e file delle tracce, colori dei pastelli
- `public/audio/` — gli mp3 (`track1.mp3` … `track5.mp3`)
- `public/js/scene.js` — stickman, piedistallo, cuffie
- `public/js/crayon.js` — la texture del pastello
- `public/js/recognizer.js` — riconoscimento della scrittura (Tesseract.js)
- `public/js/store.js` — dove si salvano i disegni (ora: localStorage del browser)

## Prossimo passo (deploy)

Per rendere la tela permanente e condivisa basta sostituire `LocalStore` in
`store.js` con uno store remoto (es. una funzione `api/strokes` su Vercel con
Upstash Redis / Vercel Blob) e ricaricare periodicamente i tratti degli altri.
