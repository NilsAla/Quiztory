// Einladungscodes aus zwei leicht durchsagbaren Wörtern, ohne Umlaute.
import { randomInt } from 'node:crypto';

const FIRST = `adler affe alpaka ameise biber biene bison dachs delfin dino drache eisbaer elch ente esel eule falke
faultier fisch flamingo floh frosch fuchs gans gecko giraffe gorilla hai hamster hase hecht hirsch huhn hummel hummer
hund igel iltis jaguar kamel kater katze koala kobra krabbe krake kuh lachs lama leopard libelle luchs marder maus
mops motte nashorn otter panda papagei pelikan pferd pinguin pirol pudel puma qualle rabe raupe reh robbe schaf
schnecke schwan spatz specht spinne storch taube tiger uhu wal waschbaer wespe widder wiesel wolf wombat yak zebra ziege`.split(/\s+/);
const SECOND = `ananas anker apfel ballon banane birne besen brezel brille brot burg butter dose donut eimer eis fackel
fahne feder gabel garten gitarre gurke hafen hammer honig hut insel jacke kaffee kakao kanne karotte keks kerze
kette kirsche kiste kiwi koffer komet krone kuchen kugel lampe laterne leiter limo loeffel mango melone mond
muffin nudel nuss olive orgel paket palme pasta pfanne pilz pinsel pirat pizza planet pommes popcorn pudding radio
rakete regen ring rose rucksack salat sauna schal schiff schloss seife senf socke sofa sonne spiegel stern suppe
tasse tee teppich toast tomate torte trommel turm vase vulkan waffel wecker wolke zelt zitrone zucker`
  .split(/\s+/).filter((w) => /^[a-z]+$/.test(w));

const pick = (list) => list[randomInt(list.length)];

export function newCode(isTaken) {
  for (let i = 0; i < 1000; i++) {
    const code = `${pick(FIRST)}-${pick(SECOND)}`;
    if (!isTaken(code)) return code;
  }
  throw new Error('Kein freier Einladungscode');
}

/** "Tiger Pizza" und "tiger-pizza" meinen dasselbe. */
export const normalizeCode = (raw) =>
  String(raw || '').slice(0, 60).toLowerCase().trim().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/[\s_-]+/g, '-');
