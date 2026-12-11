# Segnalibro

Un sito in italiano per trovare libri, organizzarli e tenere un diario di lettura. Atelier è il tema iniziale. Il menu **Aspetto** permette di provare anche Notturno e Modernista.

## Pubblica su GitHub e Vercel

1. Estrai lo ZIP. Carica nel repository il **contenuto** della cartella estratta. `vercel.json`, `package.json`, `public/` e `api/` devono trovarsi nella radice del progetto.
2. In Vercel, seleziona **Add New → Project** e importa il repository. Usa il preset **Other** e la radice del repository. `vercel.json` imposta il comando `npm run build`, la cartella `public` e la configurazione per l’accesso Google.
3. Premi **Deploy** e prendi nota del dominio di produzione. Puoi già usare catalogo, liste, temi, diario e backup con salvataggio nel browser. Completa la configurazione Firebase qui sotto per abilitare l’accesso e la sincronizzazione. [Configurazione del build](https://vercel.com/docs/builds/configure-a-build)

Il repository può essere privato. Sul piano Hobby, il dominio di produzione di Vercel rimane accessibile pubblicamente con la protezione standard. La libreria nel browser resta sul dispositivo e le API della Community richiedono un account. [Protezione degli ambienti Vercel](https://vercel.com/docs/deployment-protection)

## Configura Firebase

1. Nella [console Firebase](https://console.firebase.google.com/) crea un progetto per Segnalibro e registra una **app Web**. Nella configurazione dell’app trovi `apiKey` e `appId`. [Registrazione dell’app web](https://firebase.google.com/docs/web/setup)
2. In **Authentication**, abilita il metodo di accesso **Google**. In **Settings → Authorized domains**, aggiungi il dominio Vercel effettivo, per esempio `segnalibro.vercel.app`, senza `https://`. [Accesso con Google](https://firebase.google.com/docs/auth/web/google-signin)
3. Crea il database **Cloud Firestore** predefinito in modalità produzione. Applica le regole e gli indici inclusi con i comandi sotto, dalla radice del progetto e dopo l’accesso al tuo account Google nella Firebase CLI. Le regole chiudono l’accesso diretto dal browser. Il backend Vercel accede a Firestore dopo avere verificato l’utente per ogni richiesta. [Regole Firestore](https://firebase.google.com/docs/firestore/security/get-started) · [Indici Firestore](https://firebase.google.com/docs/firestore/query-data/indexing)

   ```sh
   npx firebase-tools login
   npx firebase-tools deploy --only firestore:rules,firestore:indexes --project ID_DEL_PROGETTO
   ```

   Se preferisci la console, pubblica il contenuto di `firestore.rules` nella scheda **Rules** e in **Indexes** crea un indice composito per la raccolta `segnalibroPosts`, con `owner` crescente e `at` decrescente, ambito **Collection**. L’indice serve per il feed **Seguiti**. Attendi che sia attivo prima di provarlo.

4. In Firebase, apri **Impostazioni progetto → Account di servizio → Genera nuova chiave privata**. In Vercel, aggiungi le tre variabili qui sotto in **Settings → Environment Variables** per **Production**. Conserva la chiave privata nelle variabili di Vercel e tieni il file JSON fuori dal repository. [Firebase Admin SDK](https://firebase.google.com/docs/admin/setup#initialize_the_sdk_in_non-google_environments)

   | Variabile | Valore |
   | --- | --- |
   | `FIREBASE_WEB_API_KEY` | Il valore `apiKey` dalla configurazione dell’app web Firebase |
   | `FIREBASE_WEB_APP_ID` | Il valore `appId` dalla stessa configurazione |
   | `FIREBASE_SERVICE_ACCOUNT_JSON` | L’intero contenuto del JSON della chiave privata scaricata |

5. Esegui un nuovo deploy su Vercel. In Segnalibro, apri **Impostazioni** e fai clic su **Accedi con Google**. A questo punto puoi sincronizzare la libreria e usare la Community.

Per trasferire le letture da un’altra anteprima o installazione, apri **Impostazioni → Dati e backup → Esporta backup**. Su Vercel, dopo l’accesso con Google, importa il file dalle impostazioni. Il backup include libreria, diario personale e preferenze. I post e le relazioni della Community appartengono alla rispettiva installazione.

## Dal modello di AniList al sito per lettori

| In AniList | In Segnalibro |
| --- | --- |
| Catalogo, ricerca e schede | Ricerca per titolo, autore o ISBN, filtri per genere e lingua, pagine interne con trama e dati del libro, inserimento manuale |
| Liste con stati e liste personalizzate | Da leggere, In lettura, Letto, In pausa, Abbandonato e In rilettura, oltre a preferiti e collezioni |
| Episodi, capitoli, voti e date | Pagine dell’edizione e pagine lette, voto in decimi, date e note private |
| Attività e statistiche | Diario degli aggiornamenti, pagine registrate, stati, generi, voto medio e obiettivo annuale |
| Feed, reazioni e utenti seguiti | Condivisione volontaria di un aggiornamento, feed degli utenti seguiti e mi piace tra gli utenti che possono accedere al sito |

La Community richiede la configurazione di Firebase e l’accesso con Google. [Liste AniList](https://docs.anilist.co/guide/graphql/queries/media-list) · [Dati di una lettura](https://docs.anilist.co/reference/object/medialist) · [Attività](https://docs.anilist.co/reference/object/listactivity) · [Statistiche](https://docs.anilist.co/reference/object/userstats)

## Fonti per il catalogo

- **Open Library**, in uso come fonte principale. La ricerca di opere, autori e ISBN e l’accesso alle copertine possono partire senza una chiave per richieste a basso volume. Il sito limita le richieste alla ricerca esplicita, usa cache e include una selezione iniziale. Il campo delle pagine è modificabile perché ogni edizione può avere una lunghezza diversa. Per un volume di richieste più alto vanno seguite le indicazioni di Open Library per identificazione e uso dei dati. [Guida API](https://openlibrary.org/developers/api) · [Ricerca](https://openlibrary.org/dev/docs/api/search) · [Copertine](https://openlibrary.org/dev/docs/api/covers)
- **Gutendex**, in uso come fonte facoltativa per cercare i metadati degli ebook di Project Gutenberg. Se il servizio è irraggiungibile il sito mostra una selezione locale e un collegamento alla ricerca di Project Gutenberg. La scheda apre la pagina dell’ebook, che indica formati e condizioni d’uso. [Gutendex](https://gutendex.com/) · [Termini di Project Gutenberg](https://www.gutenberg.org/policy/terms_of_use)
- **Google Books**, valutata come eventuale seconda fonte per dati a livello di volume, anteprime ed edizioni. La documentazione richiede una chiave o un token per i dati pubblici. [Ricerca volumi](https://developers.google.com/books/docs/v1/reference/volumes/list) · [Identificazione alla API](https://developers.google.com/books/docs/v1/using#auth)

## Avvio dal codice

Usa Node.js 24. Dalla radice del progetto esegui `npm ci` e poi `npm start`. Apri `http://127.0.0.1:4177/`. La ricerca usa Internet e la libreria si salva nel browser.

Una copia della libreria può essere esportata da **Impostazioni → Dati e backup**. L’importazione sostituisce i dati presenti con quelli del file selezionato.

## Immagine della home

`public/assets/biblioteca.jpg` è stata creata con lo strumento integrato ImageGen. Il prompt utilizzato è riportato qui per ritrovare la direzione visiva.

> Wide photorealistic-natural editorial website hero photograph in cinematic landscape 3:2: a gently open hardcover novel on a walnut reading desk in a historic European library, with two closed vintage moss green and rust-red clothbound books below it and warm afternoon light angled through a tall arched window. Softly blurred bookcases, no people. Concentrate the open book and window in the rightmost half; keep the left third dark, deep forest green and mostly shadow. Rich warm brass highlights, real paper and wood grain, authentic analog editorial photography, dark academia with an inviting warmth. No typography, letters on spines, graphics, edges, frames, logos or watermark.
