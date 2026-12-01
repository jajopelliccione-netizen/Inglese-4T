# Inglese 4T

Sito statico (HTML, CSS, JavaScript, nessun framework) della classe 4T per la materia inglese.

## Come vederlo sul computer

Il sito legge file JSON, quindi va aperto tramite un piccolo server (non con doppio clic sul file):

```
python3 -m http.server 8000
```

poi apri http://localhost:8000

## Struttura

- `index.html` — home con le card degli articoli e la parola del giorno
- `article.html?a=<id>` — pagina articolo (testo, glossario, flashcard, test, gioco)
- `css/style.css` — design system (variabili CSS per colori, font, spaziature, componenti)
- `js/common.js`, `js/home.js`, `js/article.js` — logica del sito
- `articles/index.json` — elenco degli articoli
- `articles/<id>/article.json` — dati dell'articolo (glossario, domande di comprensione)
- `articles/<id>/testo.txt` — testo dell'articolo

## Come aggiungere un nuovo articolo

1. Crea la cartella `articles/<nuovo-id>/` (solo lettere minuscole, numeri e trattini).
2. Metti dentro `testo.txt` (riga 1 titolo, riga 2 "By autore", riga 3 data, poi i paragrafi) e `article.json`
   (copia quello di `q-day` e cambia i dati).
3. Nel glossario ogni parola ha: `id`, `term`, `ipa`, `meaning`, `example`, `it`, `forms` (le forme che
   compaiono nel testo, es. plurali) e, se serve, `speak` (come leggerla ad alta voce).
4. Nelle domande di comprensione (`quiz`) la **prima** opzione è sempre quella corretta: il sito mescola le risposte.
5. Aggiungi l'id in `articles/index.json`.

## GitHub Pages

Repository → **Settings** → **Pages** → **Build and deployment** → *Source*: **Deploy from a branch** →
scegli il branch (e la cartella `/ (root)`) → **Save**. Dopo uno o due minuti il sito è online su
https://jajopelliccione-netizen.github.io/Inglese-4T/
