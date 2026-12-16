# Workout Tracker 2.2.1

Android aplikacija in lokalno delujoči spletni vmesnik za zapisovanje treningov.

## Posodobitev na telefonu

1. V nastavitvah odpri **Varnostna kopija** in shrani kopijo JSON zunaj aplikacije.
2. Prenesi [APK izdaje 2.2.1](https://github.com/ragnarokdrakkar-rgb/GYM/releases/download/v2.2.1/Workout-Tracker-v2.2.1.apk) ali odpri [zadnjo izdajo](https://github.com/ragnarokdrakkar-rgb/GYM/releases/latest).
3. Odpri APK in izberi **Posodobi**. Stare aplikacije ne odstranjuj in ne briši njenih podatkov.

Paket ostaja `com.kemal.workouttracker`. Izdaja 2.2.1 ima versionCode 94. APK je podpisan z obstoječim ključem. Ključ in njegove nastavitve niso del repozitorija.

## Novo v 2.2.1

Pri +50 lbs aplikacija za bazo in naslednji cikel primerja programski 1RM z najtežjim uspešnim dvigom tekočega cikla. V **Program → Baza** lahko preveriš, katera serija je določila osnovo.

## Novo v 2.2.0

Izberi **Program → Baza → dvig**, da predčasno začneš bazo ali jo končaš in začneš nov cikel. Za +50 lbs izberi odbitek 5 ali 7,5 kg od 1RM prejšnjega cikla. Pri 5/3/1 se TM še vedno izračuna po dosedanjem pravilu.

## Novo v 2.1.0

V **Program → Baza** lahko za vsak povezan dvig nastaviš število tednov, pogostost vadb in odstotek 1RM ali bazo izklopiš. Po 14. treningu +50 lbs sledijo štirje tedni baze, pri 5/3/1 pa po treh običajnih ciklih dva tedna. Obe privzeti trajanji lahko spremeniš.

[Navodila za bazo, razpored in raziskave](docs/BAZA.md)

## Novo v 2.0.0

- V zavihku Trening izberi vajo s potegom, sličico ali imenom. V vrstici serije lahko primerjaš prejšnji rezultat z današnjim ter vpišeš težo, ponovitve in RPE.
- Ura treninga podpira premor. Časovnik počitka teče ločeno. Če Android še ni odobril točnih alarmov, se med počitkom pokaže gumb **Omogoči alarm**.
- Zgodovina je dostopna neposredno v spodnji navigaciji. Za klasični seznam izberi **Nastavitve → Prikaz treninga**.

## Novo v 1.8.7

- Fokus pri vajah Program +50 je očiščen: ena vrstica programa, ogrevanje samo pred prvo serijo, plošče samo na narisani palici, pravilo testne serije samo na testni seriji. Predpis se preverja v ozadju in se pokaže le, ko trening odstopa (»Ne po programu«).

## Novo v 1.8.6

- Program +50: izpisan celoten predpis (serije, teže, ponovitve); opozorilo »Ne po programu« ob dodanih/odvzetih ali ročno spremenjenih serijah z gumbom »Nazaj na program«.

## Novo v 1.8.5

- Število serij povsod sledi Program +50 (tudi v tednu razbremenitve) in tvojemu Programu; dan je končan šele, ko so opravljene vse serije.

## Novo v 1.8.4

- Program +50: trenutna serija nariše drog s ploščami (pas, naprava) z izpisom na stran, vidno brez pomikanja; predizpolnjena teža iz zadnjega treninga ne prekrije več predpisa.

## Novo v 1.8.3

- Program +50: »Danes brez Program +50« (vaja po svoje, program ostane), v Fokusu drog/naprava/pas, plošče na stran in ogrevanje kot v Program +50.

## Novo v 1.8.2

- Program +50: oznaka »+50« v Programu in Treningu; nepovezana vaja z istim dvigom na drugem dnevu (npr. Barbell Back Squat) ponudi »Poveži s »Squat«« z enim tapom; v urejanju vaje Program +50 »Poveži še z vajo«.

## Novo v 1.8.1

- Program +50: kopijo uvoziš tudi s prilepljenim besedilom (Program +50 → Več → Podatki → Kopiraj JSON → Kopiraj vse).

## Novo v 1.8.0

- Program +50 je vgrajen: uvoz vaj, 1RM in položaja iz aplikacije Program +50; povezane vaje dobijo serije, teže in ponovitve iz programa, ki gre ob koncu treninga naprej (test serija popravi 1RM).
- Število serij med treningom zdaj sledi tvojemu Programu (prej je za ročno nastavljeno število veljal privzeti dan).

## Novo v 1.7.1

- Popravek: po potrditvi serije je kljukica naslednje serije ostala onemogočena, zato serij ni bilo mogoče potrjevati naprej.

## Novo v 1.7.0

- Barvne teme (Rdeča, Grafit, Modra, Svetla) in mirnejše barve: rdeča samo za glavno dejanje in izbiro.
- Zadnji rezultat kot predlog v prazni seriji, »Razveljavi« takoj po potrditvi, vibracija ob potrditvi.
- Povzetek po koncu treninga s primerjavo in novimi rekordi; opomba pri vaji; poteg levo/desno v Fokusu; tiho obvestilo med odmorom na zaklenjenem zaslonu.

## Novo v 1.6.4

- Varnostna kopija: lokalno kopijo zdaj obnoviš z gumbom »Obnovi« (trenutno stanje se prej samodejno shrani kot kopija »pred obnovo«); »Shrani« jo zapiše v mapo Prenosi na telefonu.

## Novo v 1.6.3

- Med treningom deluje stikalo vaje v Programu (vklop in izklop), v Fokusu »Izključi iz programa«, izbirnik pa neaktivne in odstranjene vaje tega dne ponudi nazaj (»vključi« / »vrni«).
- Fokus: pike na dnu so odstranjene; črtice na vrhu so tapljive (skok na vajo), spodaj ‹ › in ime naslednje vaje.

## Novo v 1.6.2

- Trening: med tekočim treningom dodaš vajo (gumb »+ Dodaj vajo« pod seznamom ali ⋯ v Fokusu → »Dodaj vajo v ta trening«), samo za ta trening ali v program od tega tedna naprej. Odstranitev iz treninga je v istem meniju.
- Napredek: ocena faze pravilno pove, da teža pada (ali raste) v nasprotni smeri od cilja faze; prej je v Bulku pri padajoči teži pisalo »raste«.

## Novo v 1.6.1

- Program: pri »Dodaj vajo« in »Zamenjaj vajo« tapneš mišico na sliki telesa (spredaj/zadaj); mreža skupin in iskanje ostajata.

## Novo v 1.6.0

- Program: vaje dodajaš po mišičnih skupinah; zamenjaj ali odstrani vajo; izbriši dan; nova vaja velja od tekočega tedna naprej.
- Nastavitve: vse na enem mestu, vsaka vrstica s pojasnilom; shranjevanje nastavitev zvoka in progresije popravljeno.
- Nova ikona aplikacije (rdeč monogram W).

## Novo v 1.5.4

- Popravki zgodovine (brisanje, urejanje) delujejo tudi pri veliki zgodovini; prej je zapis padel in obstal na rdečem opozorilu.

## Novo v 1.5.3

- Zgodovina: trening, začet po nesreči, izbrišeš z »Izbriši trening« (serije in rekordi ostanejo; razveljavljivo).

## Novo v 1.5.2

- Vnos trenutne serije ostane, ko vnaprej vpišeš naslednjo serijo ali dodaš/odstraniš serijo.

## Novo v 1.5.1

- Fokus: polje naslednje serije med tipkanjem ostane vidno nad tipkovnico.

## Novo v 1.5.0

- Teža se ne prepiše več na vse serije: ko potrdiš serijo, jo prevzame samo naslednja. Vnaprej vpisana teža ostane in je označena.
- Gumbi −2,5 / +2,5 kg in −1 / +1 ponovitev pri trenutni seriji.
- Fokus: večje ime vaje, ena vrstica s ciljem in zadnjim rezultatom, meni vaje z odstranitvijo iz treninga ali programa.
- Nova temno-rdeča tema; zgoščen zaslon Trening, vaje so vidne že na prvem zaslonu.
- Napredek: vnos današnje teže na vrhu, sprememba moči od prejšnjega treninga, Zgodovina se odpre na zadnjem treningu.
- Podrobnosti: [release notes](RELEASE_NOTES_1.5.0.md).

## Novo v 1.4.0

- Nov temen videz z oranžno-rdečimi poudarki na vseh zaslonih; večja, berljiva pisava.
- Tabela serij: kg in ponovitve za vsako serijo, serijo dodaš ali odstraniš z enim dotikom.
- Trening se začne sam ob potrditvi prve serije.
- »Shranjeno« samo, ko so podatki res zapisani; ob napaki opozorilo in ponovni poskus.
- Rekordi samo iz opravljenih delovnih serij; nova orodja Privzeti počitek in Preveri rekorde.
- Podrobnosti: [release notes](RELEASE_NOTES_1.4.0.md).

## Novo v 1.3.2

- Neposredni gumbi za tedne in aktivne treninge, brez skritega okna ali spustnih seznamov.
- Viden cikel, izbrani teden, opravljeni treningi in naslednji neopravljeni trening.
- Zeleno: opravljeno, modro: delno/v teku, rdeče: še ni opravljeno. Oranžen rob označuje izbiro, ne statusa.
- Kljukice so vezane na točen cikel, teden in dan; neaktivni/izbrisani dnevi niso vključeni.
- Nov cikel s potrditvijo; stare serije, zgodovina, program in Training Max ostanejo.
- Fokus ostane kompakten. Ob ponovnem odprtju se pravilno obnovita tudi šesti in sedmi aktivni dan.
- Podrobnosti: [release notes](RELEASE_NOTES_1.3.2.md).

## Novo v 1.3.1

- Dejanska postavitev potrjenega Compact Gym v3 predogleda za Trening, Fokus, Program, Napredek in Nastavitve.
- Lasten izris zaslonov, izoliran od starega CSS-ja. Osnovni slogi so ponovljivo izpeljani iz potrjenega HTML-ja, ne iz starih kartic.
- Kompaktni vnosi in vrstica za zapis, zložljivi načrti, ločena navigacija po vajah, novi obrazci v ospredju.
- Urejanje načrta in zgodovinskih serij, statusi vaj, faza Bulk/Cut, barvni koledar ter dejanski grafi na obstoječi shrambi.
- Ohranjen znak z ročko in identiteta Android aplikacije.
- Podrobnosti: [release notes](RELEASE_NOTES_1.3.1.md).

## Novo v 1.3.0

- Compact Gym: manjše kontrole, mirnejša postavitev, razširjena ena vaja, nastavitve v skupinah.
- Barvni koledar z imeni treningov in izborom točnega datuma, treninga ter vaje za popravek.
- Načrt kg in ponovitev za vsako serijo, dodajanje več serij in odstranjevanje načrtovane serije v fokusu in zunaj.
- Moč vsebuje vse aktivne vaje programa; klik odpre graf dejansko dvignjene teže in izvorni trening.
- Nova gym-fire Android ikona z ročko. Podatki, program in podpis APK ostajajo združljivi.
- Podrobnosti: `RELEASE_NOTES_1.3.0.md`.

## Novo v 1.2.3

- Program: okna za dodajanje vaj v ospredju, enkratno dodajanje, varno shranjevanje nove vaje/kopije dneva in takojšnja osvežitev pregleda.
- Fokus: končan odmor se samodejno umakne; deluje tudi ročno zapiranje.
- Teža: večji, razločnejši graf s časovnim filtrom in ciljem, ki ne stisne meritev.
- Podrobnosti: `RELEASE_NOTES_1.2.3.md`.

## Prejšnja izdaja 1.2.2

- Dark Fire ikona za Android in spletno aplikacijo.
- Nastavitve → Zgodovina: urejanje starih serij in PR-jev, iskanje, filter sumljivih vrednosti, razlaga e1RM in varna razveljavitev zadnjega popravka.
- Vključeni popravki aktivnih dni, urejanja v fokusu in statusnih obročev iz 1.2.1.
- Podrobnosti: `RELEASE_NOTES_1.2.3.md`. versionCode 66.

## Prejšnji Molten UI

- Molten UI: OLED črnina, brez kartic, toplotna letev ob vaji, velike številke, obroč odmora, steklena navigacija, spodnji listi.
- Trak opravljenih serij, predlog iz zadnjega treninga, koraki ±kg/±pon, haptika ob setu in koncu odmora.
- Program: pregled tedna, naslednji trening, obnova arhiviranih dni. Napredek: koledar na vrhu, eno prazno stanje, TM in PR na e1RM grafu.
- Barve grafov se berejo iz teme. Odstranjenih 32 emojijev iz naslovov in mrtvi CSS iz starih plasti.
- Podrobnosti: `RELEASE_NOTES_1.2.3.md`. versionCode 66.

## Popravki v 1.1.3

- Kalkulator plošč ob trenutnem vnosu, zložljiv 5/3/1, fiksne barve napredka vaj.
- Glavni Program prikazuje samo aktivne dneve. Združena angleška/slovenska imena mišic v volumnu.
- Urejevalnik zgodovine, izvor rekordov in nova ikona zaganjalnika še niso vključeni.

## Popravek v 1.1.2

- Validator sprejme seznam predlogov naslednjega cikla, ki ga ustvarja aplikacija, ter starejšo objektno obliko. Izvoz in obnova ne odpovesta več z napako »Polje sugs mora biti objekt«.
- Predlogi, treningi in shranjeni podatki se ne brišejo ali pretvarjajo. Preverjanje nevarnih ključev in nepravilnih podatkov ostaja vključeno.
- Dodani testi validacije, obnove in dejanskega izvoznega handlerja, vključno z neuspešnim shranjevanjem datoteke.

## Popravki v 1.1.1

- Kljukica opravljenega dneva uporablja isti cilj serij kot kartice, tudi za 5/3/1 in ročne prilagoditve.
- Deaktivirane/skrite vaje in neaktivni dnevi ne štejejo v trenutni trening, mišični volumen ali nove zapise. Vaje ostajajo v programu; zgodovina že zaključenih treningov se ne preračunava po današnjem programu.
- Bulk/Cut trend, povprečje in napredek upoštevajo meritve od začetka trenutne faze. Za tedenski trend so potrebne vsaj tri meritve v razponu sedmih dni. Celoten graf in dnevnik ostaneta.
- Odstranjena stran Mere/obsegi; Teža ostaja. Stari podatki mer in podpora varnostnim kopijam niso odstranjeni.
- Opravljene serije nad naknadno zmanjšanim ciljem so jasno označene in ohranjene v novem shranjenem treningu.

## Novo v 1.1.0

- Črna/rdeča/oranžna postavitev s štirimi zavihki: Trening, Program, Napredek, Nastavitve.
- Cut/Bulk samo v Nastavitvah. Preklop ohrani vaje, vrstni red, ročne cilje in zgodovino; 5/3/1 ostaja izbira posamezne vaje.
- En vnos seta: kg, ponovitve, ročni RPE. Pregled in popravki opravljenih setov se odprejo posebej.
- Fokus z eno vajo, odmor, razlaga predloga bremena in povzetek zaključenega treninga.
- Strožja progresija: za povečanje so potrebni vsi delovni seti, dosežen cilj ponovitev in RPE. Lastna teža in asistenca ne dobita samodejnega predloga dodatnih kg.
- Neposredno urejanje osnovnega TM brez ponavljajoče pretvorbe na 90 %.
- Vidna napaka shranjevanja do uspešnega ponovnega poskusa. Neuspešen zaključek ohrani aktivni trening.
- Validacija kopije pred uvozom, obnovitveni dnevnik zapisov in združevanje s prednostjo trenutnih konfliktnih zapisov.
- Nova izvedba istega dne ima svoj ID in sete. Prejšnji zaključeni zapis ter obnovitveni osnutek ostaneta ohranjena.

## Razvoj in preverjanje

```powershell
npm ci
npm run build:bundle
npm test
npm run preview
```

`src/app/` vsebuje izvorne module; `js/app.js` je sestavljen runtime. Po spremembi modulov vedno sestavi bundle. Predogled posluša samo na `127.0.0.1:4173` in ne streže podpisnih datotek ali metapodatkov repozitorija.

Za lokalno podpisano sestavo v konfiguriranem Windows okolju:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools/build-candidate.ps1
```

Skripta izvede teste, oba Release Guard pregleda, pripravo spletnih datotek, Capacitor copy in offline Gradle release build. Ne objavlja na GitHub. Zahteva obstoječi Android SDK/JDK, Gradle predpomnilnik in podpisne nastavitve.

## Omejitve

- Lokalni IndexedDB snapshot ni zunanji backup. Izvoz shrani tudi zunaj aplikacije.
- Ob napaki shrambe so neuspešni vnosi v pomnilniku za ponovni poskus/izvoz. Ne zapiraj aplikacije, dokler napake ne odpraviš ali podatkov ne izvoziš.
- Predlogi progresije so pomoč pri beleženju, ne zagotovilo varnega bremena ali zdravstvena ocena.
- Nadgradnja na telefonu, tipkovnica Android WebView, dovoljenja in alarm pri zaklenjenem zaslonu potrebujejo preverjanje na napravi.
- Za GitHub Pages objavi celoten spletni runtime (`index.html`, `css/`, `js/`, `vendor/`, ikone, manifest in `sw.js`), ne samo HTML.
