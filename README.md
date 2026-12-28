# Sito personale – Andrea Mancuso

Sito statico realizzato con [Astro](https://astro.build), pubblicato gratuitamente su GitHub Pages.
La struttura riprende il sito di [Cristian Tommasino](https://github.com/cristiantommasino/cristiantommasino.github.io),
con contenuti, colori e illustrazioni rifatti a tema Ricerca Operativa.

Tutti i contenuti stanno in file di testo nella cartella `src/data/`: per aggiornare il sito
non serve toccare il codice.

## Dove si modificano i contenuti

| Cosa | File |
|---|---|
| Nome, ruoli, bio breve e lunga, link (email, Scholar, Scopus, ORCID), numeri in home, percorso di carriera, collaborazioni, lingue | `src/data/profile.yaml` |
| Pubblicazioni (anche quelle in revisione) | `src/data/publications.bib` |
| Quartili delle riviste (SCImago) | `src/data/quartiles.yaml` |
| News | `src/data/news.yaml` |
| Linee di ricerca (testi, parole chiave, paper collegati) | `src/data/research.yaml` |
| Progetti e collaborazioni | `src/data/projects.yaml` |
| Service (EUROYoung/AIROYoung, comitati, panel, revisioni, premi, seminari, talk) | `src/data/service.yaml` |
| Corsi, tesi seguite, proposte di tesi | `src/data/teaching.yaml` |
| Foto, immagini | cartella `public/` |

Ogni file ha in cima un commento che spiega i campi.

### Aggiungere una pubblicazione
Apri `publications.bib`, copia una voce esistente e modificala. Oltre ai campi BibTeX standard puoi usare:

- `pubtype` – `journal`, `conference`, `chapter`, `submitted` (in revisione), `preprint`, `edited`, `thesis` (serve per i filtri).
  I lavori `submitted` compaiono nella pagina Publications con l'etichetta "Under review" ma non vengono contati in home.
  Non scrivere la rivista: basta `note = {Under review}`.
- `abbr` – sigla della rivista o della conferenza mostrata come etichetta (es. `TR-C`, `EJOR`)
- `topics`, `methods` – parole chiave separate da `;` (es. `topics = {Truck and drone; Freight transport}`, `methods = {Integer programming}`):
  compaiono sotto il lavoro e diventano pulsanti dei filtri. Una parola nuova aggiunge da sola il suo pulsante; scrivila sempre allo stesso modo
- `selected = {true}` – compare tra le "Selected publications" in home
- `award = {...}` – etichetta evidenziata sotto il paper (es. `Top 10 most-cited of 2023`)
- `nonalpha = {true}` – autori non in ordine alfabetico: compare la † come nel CV
- `pdf`, `code`, `arxiv`, `url` – link ai pulsanti PDF / Code / arXiv / Web (un link SSRN diventa il pulsante "SSRN").
  Per `pdf` usa il PDF gratuito dell'editore (articoli open access) oppure metti il file in `public/papers/`
  e scrivi `papers/nome.pdf`: solo versioni che puoi condividere (es. accepted manuscript, se l'editore lo consente)

Il tuo nome viene messo in grassetto automaticamente. Questi campi extra vengono tolti dal BibTeX mostrato ai visitatori.

Sotto ogni pubblicazione compaiono i pulsanti **Article** (pagina dell'editore, dal campo `doi`), **PDF**, **Abstract** e **Cite**.
Abstract compare se la voce ha il campo `abstract = {...}` (su una riga; per andare a capo usa `\par`) e apre una finestra
con titolo, autori e testo. L'abstract non compare nel BibTeX mostrato ai visitatori.
Cite apre una finestra come quella di Google Scholar: citazione in MLA, APA, Chicago, Harvard e Vancouver,
BibTeX, DOI e download in BibTeX e RIS (EndNote, Zotero, Mendeley). Tutto viene generato dai campi della voce
(`src/lib/cite.ts`): basta che `author`, `title`, `journal`/`booktitle`, `volume`, `pages`, `year` e `doi` siano completi.
Quando un lavoro in revisione viene accettato, cambia `@unpublished` in `@article`, `pubtype` in `journal`, togli `note`
e aggiungi `journal`, `volume`, `pages`, `doi`.

### Quartili delle riviste
Accanto a ogni articolo su rivista compare il miglior quartile della rivista secondo lo
[SCImago Journal Rank](https://www.scimagojr.com) (Q1 verde, Q2 arancione), con il link alla pagina SCImago.
I valori sono in `src/data/quartiles.yaml`: SCImago li aggiorna una volta l'anno, di solito in primavera.
Quando succede, cambia `year` e i quartili. Se pubblichi su una rivista nuova, aggiungila alla lista
(nome della rivista come nel `.bib`, quartile e link): il badge compare da solo.

### Aggiungere una news
In `news.yaml` aggiungi in qualunque punto:

```yaml
- date: 2026-12-01
  tag: talk
  text: Invited seminar at [Nome evento](https://...) on covering tour problems.
```

La home mostra le 5 più recenti; c'è anche un feed RSS (`/feed.xml`).

### Percorso di carriera (home)
In fondo alla home la carriera è un percorso, senza date, accanto alla mappa vera. Va avanti da solo, in continuo: lungo le strade di
Napoli con il camion, in volo fino a Cadice e ritorno con il drone, e la linea si accende fin dove si è arrivati. Un clic su una tappa,
nell'elenco o sulla mappa, porta lì e apre una scheda con il link all'università; chiudendo la scheda il percorso riparte
(`src/components/Route.astro`, `src/scripts/map/route.js`). Il link di ogni posto è in `career_places` (`university` e `url`).
Le tappe sono nella lista `career` di `profile.yaml`, in ordine dalla prima a oggi. Per ogni tappa:
`kind` (`education`, `position` o `visiting`), `at` (uno dei posti di `career_places`), `what`, `where`, `detail` facoltativo e
`current: true` per i ruoli in corso.

### Citazioni e h-index
In home compare il numero più alto tra quello automatico di OpenAlex e quello di Google Scholar, che si copia a mano in `scholar` dentro
`profile.yaml`, con la fonte e il mese.

### Proposte di tesi
In `teaching.yaml` ci sono quattro proposte già scritte, in inglese come il resto del sito (città dei 15 minuti,
camion e droni, ML per il routing, collegi elettorali), con `draft: true`: sono visibili solo nell'anteprima locale,
con l'etichetta "Draft".
Rileggile e metti `draft: false` per pubblicarle.

### Foto e immagini
- **Foto**: `public/images/profile.jpg` (quadrata, circa 600×600 px). Se manca, compaiono le iniziali.
- **CV in PDF**: al momento il sito non lo mostra. Per rimettere il pulsante "CV (PDF)" copia il file in
  `public/cv/` e scrivi il percorso in `cv_pdf` dentro `profile.yaml` (es. `cv/Andrea_Mancuso_CV.pdf`).
- **Animazioni in apertura** (dietro la foto): `src/components/Hero.astro` e `src/scripts/hero/`. Si alternano due problemi sulle strade
  vere di Napoli: `truck.js` (camion e drone, piano esatto; un clic aggiunge un pacco) e `cover.js` (localizzazione: il minor numero di
  servizi che copre tutti entro 15 minuti a piedi). I dati delle strade sono in `public/data/naples.json`.
  I colori dei due temi, blu e chiaro, sono in `src/scripts/hero/pens.js` (la mappa) e all'inizio di `src/styles/hero.css` (testi e pulsanti).
- **Esempi animati dei problemi** (pagina Research): ogni scheda apre una finestra con la scena, l'obiettivo e le regole. I testi sono in
  `src/data/problems.yaml` (il nome dell'esempio, la domanda, l'obiettivo, il paper collegato); le scene in `src/scripts/problems/`,
  una per file. Per togliere un esempio basta cancellare la sua voce nel file YAML. Ogni finestra ha un indirizzo proprio, per esempio
  `/research/#operating-rooms`. Sulle schede della home girano quattro versioni piccole delle stesse scene (`src/scripts/problems/cards.js`).
- **Camion e drone**: il piano e i movimenti stanno in `src/scripts/problems/deliver.js`, usato dall'apertura, dalla scheda e dalla finestra.
  I giri mostrati sono scelti prima (`node scripts/pick-rounds.mjs`), e `node scripts/test-truck-drone.mjs` controlla che il drone parta sempre
  dal camion, consegni e ci torni.
- **Colori degli esempi**: seguono il tema della pagina. Le due tavolozze, notte per il tema blu e giorno per quello chiaro, sono in
  `src/scripts/problems/ink.js`; quelli di testi e pulsanti sopra le scene sono le variabili `--s-*` di `src/styles/global.css`.
  Le immagini ferme e i rilievi hanno due versioni: `nome.webp` (blu) e `nome-day.webp` (chiaro).
- **Dati e immagini degli esempi**: gli edifici di Napoli (`scripts/build-buildings.py`), i rilievi e le strade di Campania e Sierra de
  Grazalema (`scripts/build-reliefs.py`, poi `node scripts/solve-tour.mjs`), il piccolo classificatore (`scripts/train-drone.mjs`) e le
  immagini ferme delle schede (`scripts/make-stills.cjs`). Servono solo se vuoi rifarli: le istruzioni sono all'inizio di ogni file.
- **Mappa dei posti** (home, sotto Research): `src/components/Places.astro` e `src/scripts/map/places.js`. I posti sono in
  `src/data/places.yaml`, gli eventi in `src/data/events.yaml`, i talk si collegano dall'elenco di `src/data/service.yaml` con `event:`.
  Il giro più breve si ricalcola da solo a ogni pubblicazione.
- **Collaborazioni** (pagina Collaborations): sono in `collaborations` dentro `profile.yaml`, con città e coordinate. Per aggiungerne una basta una
  voce nuova: il drone parte da Napoli, ci vola e torna, nell'ordine dell'elenco, e sotto il globo compaiono gli articoli scritti insieme. Il globo è in `src/components/Together.astro` e
  `src/scripts/map/together.js`; coste e luci delle città in `public/data/atlantic.json` (`scripts/build-globe.py`).
- **Logo**: le iniziali A e M sovrapposte come un grafo (`src/components/RouteMark.astro`, movimento in `src/scripts/mark.js`, colori in `src/styles/mark.css`).
  Una luce lo percorre da sola ogni dieci secondi circa (`EVERY` in `mark.js`); passandoci sopra si apre un riquadro con i nodi da trascinare. L'icona del browser è `public/favicon.svg`, quella per i telefoni `public/apple-touch-icon.png`.
- **Anteprima social** (`public/og.jpg`): se cambi nome o ruolo, rigenerala con `node scripts/make-og.cjs` (le istruzioni sono all'inizio del file).

## Aggiornamenti automatici (ogni lunedì)

Il workflow `.github/workflows/update-data.yml` gira ogni lunedì alle 5:00 UTC (oppure a mano da
**Actions → Update data → Run workflow**) ed esegue `scripts/update-data.mjs`, che usa
[OpenAlex](https://openalex.org) tramite il tuo ORCID:

- **h-index e citazioni**: aggiorna `src/data/metrics.json`; se i numeri cambiano li salva direttamente
  e il sito si ripubblica da solo. In home compaiono con la nota "OpenAlex, mese anno".
  Finché il workflow non è girato la prima volta questi due numeri non vengono mostrati: lancialo a mano
  subito dopo la prima pubblicazione. Per usare numeri tuoi (es. Scopus) scrivi il valore in `stats`
  di `profile.yaml` al posto di `auto:...`.
- **Nuove pubblicazioni**: confronta i tuoi lavori su OpenAlex con `publications.bib` (per DOI o titolo)
  e apre una **pull request** con le voci mancanti, scaricate da doi.org. Controlla autori, venue e `pubtype`,
  aggiungi se vuoi `abbr`, poi fai *Merge*: a quel punto vanno online.

Perché il workflow possa aprire le pull request va abilitato una volta:
**Settings → Actions → General → Workflow permissions →** "Read and write permissions" e
"Allow GitHub Actions to create and approve pull requests".

In locale: `node scripts/update-data.mjs --dry-run` mostra cosa cambierebbe senza modificare i file.

## Pubblicare su GitHub Pages (la prima volta)

L'indirizzo del sito dipende dal nome del repository:

- repository `<utente>.github.io` → sito su `https://<utente>.github.io`
- qualunque altro nome (es. `website`) → sito su `https://<utente>.github.io/website/` (i link si adattano da soli)

Se il tuo username GitHub non è quello che vuoi nell'indirizzo, puoi fare come Cristian: crea un'organizzazione
gratuita (**+ → New organization → Free**, es. `andreamancuso`) e metti lì il repository `andreamancuso.github.io`.

1. Su GitHub crea un repository **pubblico** e **vuoto** (senza README) con il nome scelto.
2. Dalla cartella del progetto:
   ```bash
   git init -b main
   git add .
   git commit -m "Primo commit del sito"
   git remote add origin https://github.com/<utente>/<utente>.github.io.git
   git push -u origin main
   ```
3. Nel repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. Il workflow `.github/workflows/deploy.yml` parte a ogni push; dopo 1–2 minuti il sito è online
   (lo stato si vede nella scheda **Actions**).
5. Lancia una volta a mano **Actions → Update data → Run workflow** per avere h-index e citazioni.

### Dominio personalizzato (facoltativo)
In **Settings → Pages → Custom domain** inserisci il dominio e configura il DNS come indicato da GitHub.
Non serve cambiare il codice: il workflow usa automaticamente l'indirizzo giusto.

## Aggiornare il sito

**Dal browser (senza installare nulla):** apri il file su github.com, clicca la matita ✏️, modifica e fai
*Commit changes*. Il sito si aggiorna da solo in 1–2 minuti. Se qualcosa non va, la scheda **Actions** mostra l'errore
(di solito una virgola o una parentesi graffa mancante nel `.bib`, o un'indentazione sbagliata nello YAML).

**In locale (per vedere l'anteprima prima di pubblicare):** installa [Node.js](https://nodejs.org) 22 o superiore, poi:

```bash
npm install
npm run dev
```

e apri http://localhost:4321. Con `npm run build` generi la versione finale nella cartella `dist/`.

## Struttura del codice

```
src/
  data/        contenuti modificabili (YAML + BibTeX)
  lib/         lettura dei dati e parser BibTeX
  components/  pezzi riutilizzabili (pubblicazione, news, icone, animazione)
  layouts/     struttura comune delle pagine (header, footer, SEO)
  pages/       una pagina per sezione
  styles/      colori, caratteri e layout (palette blu notte / ambra / verde acqua, il tema blu è quello predefinito, il pulsante in alto a destra passa a quello chiaro)
public/        file copiati così come sono (favicon, og.jpg, foto)
scripts/       aggiornamento dati da OpenAlex, generazione dell'anteprima social
```

## Contatore di visite

Il sito usa **Umami Cloud** (gratis, senza cookie, dati in UE). Le statistiche le vedi solo tu su
https://cloud.umami.is (accesso con il tuo account Google). L'ID è `umami_website_id` in
`src/data/profile.yaml`: lascialo vuoto per spegnere il contatore.

Per non contare le tue visite apri una volta, su ogni browser e telefono che usi,
https://andreamancuso.eu/no-track/ e premi "Don't count my visits here". La pagina non è linkata e
non compare su Google.
