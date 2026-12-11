'use strict';

const GENRES = [
  ['fantasy', 'Fantasy', 'fantasy'], ['narrativa', 'Narrativa', 'fiction'],
  ['fantascienza', 'Fantascienza', 'science_fiction'], ['gialli', 'Gialli', 'mystery'],
  ['classici', 'Classici', 'classics'], ['saggi', 'Saggi', 'nonfiction'],
  ['romance', 'Romance', 'romance']
];

const SHELF = [
  ['circe', 'Circe', 'Madeline Miller', 2018, 400, 'fantasy', '9780316556347', '#a65434', 'Esiliata su un’isola, Circe impara a usare la magia e decide quale posto occupare tra gli dèi e i mortali.'],
  ['mezzanotte', 'La biblioteca di mezzanotte', 'Matt Haig', 2020, 304, 'narrativa', '9780525559474', '#334a76', 'Tra la vita e la morte, Nora trova una biblioteca dove ogni volume custodisce una vita che avrebbe potuto vivere.'],
  ['piranesi', 'Piranesi', 'Susanna Clarke', 2020, 272, 'fantasy', '9781635575637', '#37746f', 'Piranesi abita una casa fatta di saloni, statue e maree. Una serie di indizi incrina la sua conoscenza di quel mondo.'],
  ['dune', 'Dune', 'Frank Herbert', 1965, 688, 'fantascienza', '9780441172719', '#b76a34', 'Sul pianeta desertico Arrakis, Paul Atreides entra in un conflitto per il controllo della spezia e incontra il popolo dei Fremen.'],
  ['piccolo-principe', 'Il piccolo principe', 'Antoine de Saint-Exupéry', 1943, 96, 'classici', '9780156012195', '#648eaa', 'Un aviatore atterra nel Sahara e incontra un piccolo viaggiatore che racconta i pianeti, gli adulti e la rosa che ha lasciato a casa.'],
  ['orgoglio', 'Orgoglio e pregiudizio', 'Jane Austen', 1813, 432, 'classici', '9780141439518', '#825d77', 'Elizabeth Bennet e Mr Darcy mettono alla prova i propri giudizi nell’Inghilterra di inizio Ottocento.'],
  ['frankenstein', 'Frankenstein', 'Mary Shelley', 1818, 288, 'classici', '9780141439471', '#376055', 'Victor Frankenstein dà vita a una creatura e la abbandona, con conseguenze che cambiano il destino di entrambi.'],
  ['beloved', 'Amatissima', 'Toni Morrison', 1987, 352, 'narrativa', '9781400033416', '#804450', 'Sethe, fuggita dalla schiavitù, vive in una casa infestata dal passato. L’arrivo di una giovane donna rimette in moto i suoi ricordi.'],
  ['1984', '1984', 'George Orwell', 1949, 328, 'classici', '9780451524935', '#934646', 'Nell’Oceania del Grande Fratello, Winston Smith inizia a mettere in dubbio il regime che lo sorveglia.'],
  ['hobb', 'L’apprendista assassino', 'Robin Hobb', 1995, 464, 'fantasy', '9780553573398', '#4b6657', 'Fitz, figlio illegittimo di un principe, impara a servire la corona mentre scopre i suoi doni.'],
  ['ancillary', 'Ancillary Justice', 'Ann Leckie', 2013, 432, 'fantascienza', '9780316246620', '#3b3d56', 'Una coscienza un tempo distribuita in un’astronave si ritrova in un solo corpo e cerca i responsabili del proprio destino.'],
  ['marziano', 'L’uomo di Marte', 'Andy Weir', 2011, 384, 'fantascienza', '9780553418026', '#ad5335', 'Un astronauta rimasto su Marte deve usare gli strumenti e le risorse della missione per sopravvivere.'],
  ['orient', 'Assassinio sull’Orient Express', 'Agatha Christie', 1934, 288, 'gialli', '9780062073501', '#497174', 'Un delitto su un treno bloccato dalla neve lascia Hercule Poirot con un vagone pieno di sospetti.'],
  ['gone-girl', 'L’amore bugiardo', 'Gillian Flynn', 2012, 432, 'gialli', '9780307588371', '#5a455d', 'Quando Amy scompare nel giorno dell’anniversario, i sospetti ricadono su Nick. Il loro matrimonio si rivela poco a poco.'],
  ['nome-rosa', 'Il nome della rosa', 'Umberto Eco', 1980, 536, 'gialli', '9780544176560', '#79644a', 'Guglielmo da Baskerville indaga su una serie di morti in un’abbazia medievale che custodisce una grande biblioteca.'],
  ['atomic', 'Piccole abitudini per grandi cambiamenti', 'James Clear', 2018, 320, 'saggi', '9780735211292', '#86734e', 'Un metodo per costruire abitudini durature attraverso cambiamenti piccoli e ripetibili.'],
  ['sapiens', 'Sapiens. Da animali a dèi', 'Yuval Noah Harari', 2011, 464, 'saggi', '9780062316097', '#985d46', 'Una storia della nostra specie che attraversa la rivoluzione cognitiva, l’agricoltura e la scienza.'],
  ['normal-people', 'Persone normali', 'Sally Rooney', 2018, 288, 'romance', '9781984822178', '#628173', 'Connell e Marianne si ritrovano in momenti diversi della vita, tra incomprensioni, intimità e differenze sociali.'],
  ['jane-eyre', 'Jane Eyre', 'Charlotte Brontë', 1847, 624, 'romance', '9780141441146', '#6a5a80', 'Jane, cresciuta senza genitori, diventa istitutrice a Thornfield Hall e si innamora del misterioso Mr Rochester.'],
  ['calvino', 'Le città invisibili', 'Italo Calvino', 1972, 176, 'narrativa', '9780156453806', '#707c53', 'Marco Polo racconta a Kublai Khan città immaginarie, ciascuna capace di cambiare il modo in cui si guarda alle città reali.'],
  ['centanni', 'Cent’anni di solitudine', 'Gabriel García Márquez', 1967, 448, 'narrativa', '9780060883287', '#9d7046', 'La storia della famiglia Buendía e del villaggio di Macondo si intreccia con guerre, amori e avvenimenti prodigiosi.']
].map(([id, title, author, year, pages, genre, isbn, color, description]) => ({
  id: `scaffale:${id}`, title, author, year, pages, genre, isbn, color, description,
  cover: `./assets/${isbn}.jpg`,
  source: `https://openlibrary.org/isbn/${isbn}`
}));

const STATUSES = {
  reading: 'In lettura', planned: 'Da leggere', done: 'Letto',
  paused: 'In pausa', dropped: 'Abbandonato', rereading: 'In rilettura'
};

const EBOOKS = [
  [1000,'La Divina Commedia','Dante Alighieri','it','classici','#794139'],
  [45334,'I promessi sposi','Alessandro Manzoni','it','classici','#465842'],
  [52484,'Le avventure di Pinocchio','Carlo Collodi','it','classici','#887141'],
  [1342,'Pride and Prejudice','Jane Austen','en','classici','#825d77'],
  [84,'Frankenstein','Mary Shelley','en','fantascienza','#376055'],
  [11,'Alice’s Adventures in Wonderland','Lewis Carroll','en','fantasy','#41626a']
].map(([id,title,author,language,genre,color]) => ({id:`pg:${id}`,title,author,language,genre,color,source:`https://www.gutenberg.org/ebooks/${id}`}));

const THEMES = {
  atelier: ['Atelier', 'Carta avorio, verde bosco e titoli editoriali.', ['#f6f5ef', '#244639', '#af7f49']],
  notte: ['Notturno', 'Blu inchiostro e dettagli dorati.', ['#141d2a', '#f3c785', '#536c90']],
  moderno: ['Modernista', 'Lilla freddo, viola e tipografia essenziale.', ['#f5f3fd', '#6044b8', '#a38be8']]
};
