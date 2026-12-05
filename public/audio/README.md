Tracce del sito: track1.m4a … track5.m4a (nomi e titoli in js/config.js).
Se un file manca, il sito suona una melodia segnaposto.

I WAV master possono stare qui ma NON vanno su git né online (.gitignore / .vercelignore).
Per creare la versione per il web (AAC 256 kbps, ~9 MB per 5 min):

  afconvert -f m4af -d aac -b 256000 -q 127 "master.wav" track1.m4a
