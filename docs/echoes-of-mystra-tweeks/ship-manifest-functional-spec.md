# Ship Manifest — funkcionális specifikáció

**Projekt:** Echoes of Mystra · Szirén Dal  
**Célkörnyezet:** Foundry VTT v14, D&D 2024 / 5.5e  
**Ellenőrizve:** 2026. december 4.  
**Célközönség:** a modult megvalósító coding agent.

## 1. Feladat és hatókör

Készíts saját kampányhoz használt Foundry-modult, amely a hajó Actorához választható **Ship Manifest** karakterlapot ad. A felület egy helyen kezeli a hajó állapotát, legénységét, rakományát, élelmiszerét, harci műveleteit, karbantartását, utazásait és eseménynaplóját. A játékosok és a GM ugyanazt a tartós, közös hajóállapotot látják, a saját jogosultságaiknak megfelelően.

A specifikáció felhasználói működést és játékszabályokat rögzít. A technológiát, adatmodellt, fájlszerkezetet, Foundry API-k használatát és a belső megvalósítást az agent választja meg. A végleges játékszabályok módosítása nem megvalósítási döntés.

A felhasználó külön csatolja a mockupokat. Azok vizuális referenciák; képeket nem kell ebbe a dokumentumba beágyazni. A korábbi `ship-manifest.html` kattintható prototípus folyamatokat szemléltet, de több számítása és mintaadata nem végleges.

### A végleges nyolc tab

| Tab | Felelősség |
| --- | --- |
| Overview | Összefoglaló és gyors elérés a részletes műveletekhez. |
| Crew | Matrózok, tisztek, specialisták, állapotok, állomások és beosztás. |
| Cargo & Passengers | Rakomány, lőszer, javítókészlet, utasok és összterhelés. |
| Rations | Élelmiszer, romlandóság, fogyasztás és ellátási előrejelzés. |
| Combat | Hajóakciók, mozgás, fegyverek, specialisták és aktív hatások. |
| Maintenance | Vészhelyzetek, Damage Control, javítás, tréning, shore leave és kiadások. |
| Voyage | Utazástervezés, aktív utazás, idő, Sea Roll és navigáció. |
| Log | Kereshető közös eseménynapló, részletek és ellenőrzött visszavonás. |

A Crew és Officers funkciók össze vannak vonva. A Damage & Repairs és Maintenance funkciók szintén egy tabon maradnak.

**Ivóvizet nem követünk.** Nincs hozzá készlet, fogyasztás, költség-előrejelzés vagy rakománytömeg. A vízbetörésből származó víz külön veszélyhelyzeti adat, és beleszámít a terhelésbe.

## 2. Források és visszaellenőrzött eltérések

Elsődleges szabályforrás a felhasználó által megadott [Homebrewery-szabályzat](https://homebrewery.naturalcrit.com/share/UjVJsFkPfyQ_), különösen a 2–4. és 7–11. fejezet, valamint a Specialist Abilities és a Naval Weapons függelék. A megosztott változat tényleges forrásszövegét is ellenőriztük, nem csak egy korábbi összefoglalót.

Összehasonlítási forrás a kampány repositoryjában lévő [Nerzaren-Guide-Homebrewery.txt](https://github.com/dombidav/echoes-of-mystra-campaign/blob/main/Nerzaren-Guide-Homebrewery.txt), valamint [A Szirén Dal.md](https://github.com/dombidav/echoes-of-mystra-campaign/blob/main/40_Lexicon/A%20Szir%C3%A9n%20Dal.md). A legénységi, navigációs, hajóakciós, vészhelyzeti, javítási és specialista-szabályok egyeznek a megosztott Homebrewery megfelelő szakaszaival. A régi ZIP hiányos történeti vázlat; nem a végleges szabályzat.

A hajó külön adatlapján és a prototípusban maradtak elavult értékek. Az alábbi felülírásokat kell használni:

| Téma | A specifikációban használt végleges változat |
| --- | --- |
| Szirén Dal utazási előnye | **10%-kal rövidebb menetidő**, vagyis idő ×0,90; nem sebesség ×1,10. A harci sebességet nem módosítja. Ez külön elfogadott kampánykorrekció; a hajó külön adatlapjának 132 miles/day értéke elavult. |
| Hajóakciók létszámküszöbei | 18+ aktív matróz: 3; 9–17: 2; 3–8: 1; 0–2: 0. A hajó külön adatlapjának 20/10-es küszöbei elavultak. |
| Sea Roll | Indulás előtt, utána alapból minden ötödik tengeri nap elteltével; a következő dobásig érvényes. Nem kell automatikusan minden Navigation Check előtt újat dobni. |
| Fast tempó | Menetidő ×0,90; a prototípus ×0,80 értéke hibás. |
| Navigációs próbák száma | A tempó előtti normál menetidőből számítjuk, azután alkalmazzuk a tempó darabszám-módosítóját. |
| Tréning | Ideiglenes CQ-bónusz. Minden teljes hét gyakorlás nélkül −1 tréningbónusz; nem permanens alap-CQ. |
| Shore leave | Aktuális CQ ≤+4 esetén adhat +1-et, így +5-ig emelhet. Minden matróz jogosult teljes pihenőnapjai számítanak. |
| Tiszti részvétel | Az irányítás önmagában nem fogyaszt karakterakciót. Matrózhely betöltéséhez saját Action szükséges ugyanabban a kezdeményezési körben. |
| Reassign Crew | Harcban **egy Ship Action**, nincs matróz- vagy tisztpozíció-előfeltétele. Nem ingyenes átcsoportosítás. |
| Tűz növekedése | Minden olyan hajókör végén nő, amelyben nem történt tűzoltás; előbb az aktuális szint sebzése történik. Nem két kihagyott kör után. |
| Víztömeg | Fix **1 000 kg / Flooding Level**, hajómérettől függetlenül. |
| Tengeri javítás próbája | DC 15 Strength Carpenter’s Tools használatával; nem d20 + CQ. A CQ a visszaállított HP-ban szerepel. |
| Élelmiszer alapadag | Napi egy 2 lb-os ration, kb. 0,91 kg, 5 sp; az egyedi ételek saját adagtömege ettől eltérhet. |
| Rations műveletek | `Add food` és `Adjust stock…`; külön `Spoilage / loss…` gomb nem kell. |

A képek feliratai, a prototípus +6-os könnyűfegyver-támadásai, eltérő AC/DT/HP adatai, 4/1-es állomásigényei és demóban szereplő készletei nem írják felül a lenti szabályokat. Egy működő Actor meglévő aktuális állapotát a modul telepítése ne cserélje le mintára.

## 3. Közös felületi és jogosultsági működés

### 3.1. Megjelenés

- A mockupok pergamenes, jól olvasható, táblázatos stílusát kövesse; legyen világos és sötét megjelenés.
- A fejlécben hajónév, típus, kapitány, matrózlétszám, aktuális CQ és terhelési százalék jelenjen meg.
- A lap Foundry Actor sheetként, normál lebegő, átméretezhető ablakban használható. A támogatott különablakos megnyitásnál ugyanaz az állapot és jogosultság érvényes.
- A működési feliratok a mockupokhoz igazodva angolok. A magyarázatokból derüljön ki, mit jelent egy szám, és miért nem használható egy művelet.
- Minden fő művelethez legyen teljes működő folyamat: megnyitás, kitöltés, ellenőrzés, végrehajtás, eredmény és naplózás. Ne maradjanak csak dekoratív gombok.

### 3.2. GM/Player és Play/Edit

A **GM/Player** szerep és a **Play/Edit** mód két külön dolog. A szerepet a tényleges Foundry-felhasználó és jogosultságai határozzák meg; a demó szerepváltója nem jogosultsági rendszer.

| Feladat | Játékos a megfelelő hajó-/karakterjoggal | GM |
| --- | --- | --- |
| Megosztott hajóadatok olvasása | Igen. | Igen. |
| Közös hajókezelés, készletművelet, beosztás és hajóakció | A hajóhoz kapott kezelési jog szerint. | Igen. |
| Saját karakter specialista-képessége / karakterakciója | A ténylegesen irányítható karakterre. | Bármelyikre. |
| Hajó alapstatisztikái, állomásigényei, szabályparaméterei | GM által adott szerkesztési jog esetén. | Igen. |
| Utazás indítása, világidő léptetése, Sea Roll, következmények jóváhagyása | Olvasás, illetve a navigátor saját dobása. | Igen. |
| GM-jegyzet, korrekció, Review undo | Nem. | Igen. |

A szerepek és módok különválasztása elfogadott követelmény; a mátrix a demó működésének egyértelműsítése. Ne legyen Ark neve jogosultságként beégetve. A tényleges Actor-irányítás döntsön arról, ki használhat karakterhez kötött műveletet.

**Play:** napi használat, készletváltozás, állomásbeosztás, hajóakció, dobás és időelszámolás. **Edit:** az alapadatok és tartós beállítások módosítása. A módváltás önmagában nem ad magasabb jogosultságot és nem változtat hajóállapotot.

### 3.3. Közös állapot és ellenőrzés

- Az Overview és a részletes tabok ugyanazokat az adatokat használják. A több megnyitott kliens változásai jelenjenek meg a többi nézetben is.
- Egy végrehajtás összetartozó hatásai együtt történjenek: például egy lövésnél az akció, a lőszer, a tömeg, a specialista-hatás és a napló.
- Megszakított popup vagy sikertelen ellenőrzés ne fogyasszon készletet, akciót, pénzt vagy időt.
- A dupla kattintás, újranyitás vagy egy másik kliens frissítése ne számoljon el egy műveletet kétszer.
- Ne lehessen ugyanazt a matrózt két egyidejű, összeegyeztethetetlen feladathoz számítani. Negatív készlet és max HP fölé gyógyítás nem megengedett.
- A GM kézi korrekciója legyen elkülöníthető a szabály szerinti művelettől, indokkal és naplóbejegyzéssel.

## 4. Fogalmak és adatkapcsolatok

| Fogalom | Jelentés és kapcsolat |
| --- | --- |
| Ordinary sailor | Rendes matróz; az aktívak adják a hajóakciók létszámalapját. |
| Officer | Tiszti rang; megfelelő pozícióból irányíthat hajóműveletet. |
| Specialist | Külön szakmai szerep és képesség. Lehet tiszt is, de a specialist szerep önmagában nem tiszti rang. |
| Ship role | Tartós beosztás, pl. Captain vagy Navigator. Nem azonos az aktuális állomással. |
| Station | Aktuális munkavégzési hely / rendszer: Sails, Helm, egy fegyver vagy veszélyhelyzet. |
| Ship Action | A hajó saját körében felhasznált akció. Külön erőforrás a karakter Actionjétől. |
| Ship turn / round | A hajó kezdeményezési sora / a teljes kezdeményezési kör. Tűz és vízbetörés időzítésénél különbség van. |
| Base / effective CQ | Alap Crew Quality / alap és a pillanatnyilag érvényes módosítók összege. |
| Component | Hull, Sails, Helm vagy egy konkrét fegyver; saját AC, aktuális/max HP és esetleges DT. |
| Cargo Load | Minden szállított személy és tárgy elszámolt tömege, a vízbetöréssel együtt. |
| Food portion | Egy személy egynapi ellátásának egysége; nem feltétlenül egy darab tárgy. |

A névvel szereplő karakter egy személy marad akkor is, ha egyszerre tiszt és specialista. A létszámban, ételfogyasztásban, tömegben és bérben ne jelenjen meg többször. A harcképtelen, de élő és fedélzeten lévő személy továbbra is fogyaszt ételt, és van tömege.

A felület tömeghez kg-ot és tonnát, utazáshoz km-t és napot/órát, harchoz ft-ot és mezőt, költségekhez gp/sp értékeket használhat. A forrás lb-értékei átváltva is megjeleníthetők. Ne keveredjen a napi utazási sebesség a harci ft-sebességgel.

## 5. Overview

Az Overview döntéshez szükséges összefoglaló; nem külön adatbeviteli rendszer.

Jelenjen meg:

- Hull, Sails és Helm állapota: aktuális/max HP, AC, DT és sérülési jelzés.
- Aktuális harci sebesség, hatásainak bontása és TD.
- Összes, aktív, beosztott, szabad és harcképtelen matróz; állomásonként a készenlét.
- Base és effective CQ, illetve a fontos ideiglenes módosítók.
- Rakománytömeg / kapacitás, százalék, túlterhelési hatás és élelmiszer-ellátottság.
- Aktív tűz, szivárgások, Flooding, egyéb krízisek és fontos figyelmeztetések.
- Harcban a megmaradt Ship Actionök; aktív utazásnál útvonal, státusz és időbecslés.
- Legutóbbi fontos naplóesemények.

A kártyákból legyen közvetlen átjárás a megfelelő részletes tabra vagy ugyanahhoz a műveleti popuphoz. Az itt végzett HP-módosítás azonnal látszódjon a Combat és Maintenance nézetben is.

## 6. Crew

### 6.1. Roster és állapotok

A rendes matrózok kezelhetők csoportosan; a tisztek és specialisták külön névvel, lehetőség szerint meglévő karakter-Actorhoz kapcsolva szerepeljenek. Ne követeljünk meg húsz külön NPC Actort a húsz névtelen matrózhoz.

A roster kezelje az állomány növekedését, csökkenését, harcképtelenné válását és felépülését. A harcképtelen állomány nem tölthet állomáshelyet és nem növeli a hajóakciók alapját. Veszteségnél a kapcsolódó CQ-hatást is fel lehessen venni; az átfedő büntetéseket a GM bírálja el.

A tisztnél külön jelenjen meg a rang, specialist szerep/képesség, jelenlegi állomás, irányított feladat és a saját Action felhasználása vagy lekötése.

### 6.2. Állomások és készenlét

Állomásonként látszódjon a szükséges és tényleges matrózlétszám, a részt vevő tiszt, az akcióval besegítő karakter, valamint a használhatóság és annak akadálya.

| Állomás | Szabály szerinti kiinduló létszám |
| --- | ---: |
| Sails | Kb. 6 matróz; a konkrét hajó statblockja felülírhatja. |
| Helm | Forduláshoz további kb. 2 matróz; hajónként módosítható. |
| Light Cannon | Fegyverenként 2 matróz. |
| Light Ballista | Fegyverenként 2 matróz. |
| Damage Control | A választott művelet szerinti létszám. |

Az egyes fegyverek személyzetét külön kell követni akkor is, ha a felület ütegcsoportban mutatja őket. Egyetlen ellátott ágyú ne tegye automatikusan használhatóvá az egész oldalt. A puszta létszám mellett a tiszti irányítás és a tényleges helyszíni jelenlét is számít. A hallótávolságot és a megérkezést a GM megítélése alapján lehessen igazolni; nem kell kötelező automatikus tokenpozíció-elemzés.

### 6.3. Battle Stations és Reassign Crew

**Battle Stations:** mentett alapbeosztás. Harc kezdetén erre vonul a legénység. A harc közbeni ideiglenes átcsoportosítás ne írja át automatikusan a következő csatához tartozó alapbeosztást. Alkalmazás előtt a lap mutassa az esetleges létszámhiányt.

**Reassign Crew:** harcban egy Ship Actionért tetszőleges számú matróz új beosztást kap. Akkor is használható, ha nincs szabad matróz vagy megfelelő helyen álló tiszt. A célállomásra érkezés idejét a GM dönti el; az új beosztás csak odaérkezés után teljesít egy következő művelethez létszámfeltételt. Harcon kívüli beosztásszerkesztés nem fogyaszt harci akciót.

### 6.4. Karakter matrózhelyen

Egy megfelelő helyen lévő karakter **egy** matrózhelyet tölthet be saját Actionért, ugyanabban a kezdeményezési körben. A tiszt ugyanígy irányíthat és közben egy helyet is betölthet.

- Ha a karakter a hajó előtt kerül sorra, a saját körében költi el az Actiont.
- Ha a karakter a hajó után kerül sorra, a hajó műveleténél leköti, majd saját körében elkölti azt.
- Ez nem új matróz: nem növeli a rendes matrózokhoz kötött Ship Action-küszöböt.
- A már másra elköltött vagy lekötött Action ne legyen újra felhasználható matrózhelyre vagy specialista-képességre.
- Az irányítás önmagában szabadon hagyja a tiszt saját Actionjét, de egy tiszt csak egy feladatot irányíthat hajókörönként.

**Példa:** két könnyű ágyúhoz négy matróz kell. Három matróz és egy tiszt mellett egy ágyú saját karakterakció nélkül elsüthető; mindkettőhöz a tisztnek saját Actionnel be kell töltenie a negyedik helyet, vagy Reassign Crew-val oda kell vezényelni egy matrózt.

## 7. Cargo & Passengers

### 7.1. Rakományjegyzék és műveletek

A tételhez tartozzon név, kategória, mennyiség és mértékegység, egységtömeg, össztömeg, illetve szükség esetén érték/beszerzési ár és megjegyzés. Kategóriák például: kereskedelmi áru, felszerelés, lőszer, javítókészlet és zsákmány.

Legyen hozzáadás, módosítás, keresés/szűrés, valamint **Transfer / Jettison** mennyiség- és indokmegadással. Az elszámolás előtt látszódjon a készlet- és tömegváltozás. Ha a művelethez pénzmozgás is tartozik, az külön, ellenőrizhető tétel legyen; egy kézi készletkorrekció ne jelentsen automatikusan vásárlást.

Az élelmiszer készlete a Rations adataiból jelenjen meg. Ugyanígy a Combat lőszere és a Maintenance javítókészlete is a rakományhoz kapcsolódik. Ne legyen külön, egymástól elcsúszó étel-, lőszer- vagy anyagszámláló.

### 7.2. Utasok

Egy utas vagy utascsoport adatai: név, létszám, személyek és poggyász elszámolt tömege, szükség esetén úti cél, viteldíj és megjegyzés. Legyen felvétel, módosítás és kiszállítás.

Az utasok növelik az ételfogyasztást és a terhelést, de nem növelik a rendes matrózlétszámot és a hajóakciók számát. Az utascsoport össztömegét ne szorozzuk meg még egyszer a létszámmal. A személyzetbe átvett utas ne maradjon egyszerre utasként és matrózként elszámolva.

### 7.3. Terhelés

`Cargo Load = személyek és felszerelésük + felszerelt fegyverek + áruk + lőszer + élelmiszer + javítóanyagok/eszközök + egyéb szállított tárgyak + floodwater`

`Load % = Cargo Load / Cargo Capacity × 100`

| Beleszámít | Elszámolás |
| --- | --- |
| Rendes matróz | Alapbecslés 100 kg/fő, személyes felszereléssel együtt. |
| PC, tiszt, specialista, utas | Egyszer számított személy- és felszereléstömeg. A 100 kg-os matrózbecslés nem kötelező minden karakterre. |
| Felszerelt fegyver | Fegyverenként egyszer, akkor is, ha saját komponenskártyán is szerepel. |
| Fogyóanyag | A ténylegesen fedélzeten lévő mennyiség. Fogyasztáskor csökken. |
| Használt, újrahasználható szerszám | A fedélzeten marad, tömege nem fogy el javításonként. |
| Floodwater | 1 000 kg × aktuális Flooding Level. |

A hajótest és a normál, állandó hajózási felszerelés a hajó alapjához tartozik; nem kell újra rakományként felvenni. Ivóvíz nincs az összegben. A romlott, de még fedélzeten lévő étel továbbra is teher.

| Terhelés | Harci következmény |
| --- | --- |
| Legfeljebb 100% | Nincs túlterhelési büntetés. |
| 100% fölött, 150% alatt | Minden megkezdett 10 százalékpont után −5 ft Combat Speed; összesen +1 TD, azaz +15 ft. |
| Pontosan 150% | Combat Speed 0. |
| 150% fölött | Szabály szerinti berakodás nem engedhető. |

A százalékhatárokat a nem kerekített tömegből számítsuk. **117,5% terhelés: −10 ft és +1 TD**, nem +2 TD. A túlterheléshez ne találjunk ki külön utazási sebességbüntetést.

Ha egy veszélyhelyzet, például vízbetörés emeli 150% fölé a valós terhelést, azt rögzíteni kell veszélyjelzéssel. A rendszer ne utasítsa el a veszélyhelyzetet és ne tüntessen el súlyt azért, hogy az állapot a rakodási határ alatt maradjon.

## 8. Rations és közös időelszámolás

### 8.1. Készlet és romlandóság

Az ételtételek tartalmazzák a nevet, rendelkezésre álló adagokat, adagonkénti tömeget, valamint a romlandóságot és az ehető idő végét. Az eltérő lejáratú beszerzések maradjanak megkülönböztethetők akkor is, ha az étel neve azonos.

A romlandó ételnél **homokóraikon és zárójelben hátralévő ehető idő** jelenjen meg, például `⌛ (3 days left)`. A tartós ételnél ne jelenjen meg fiktív lejárat. A lejárt készlet jól láthatóan különüljön el, és ne számítson az ehető adagokba.

A forrás szerint kereskedelmi romlandó ételtétel beszerzésekor az alap eltarthatóság 1d4 nap; a GM megadhatja a konkrét tétel tényleges idejét. Nem kell minden kézzel felvett élelmiszerre automatikusan új lejáratot dobni. Egy egyszerű mennyiségkorrekció ne frissítse meg a régi készlet lejáratát.

Két fő készletművelet legyen:

- **Add food:** új élelmiszer vagy beszerzési tétel, adagokkal, tömeggel, eltarthatósággal és opcionális költséggel.
- **Adjust stock…:** meglévő tétel mennyiségének változtatása, indokkal; például pótlás, fogyás, veszteség, romlott étel kidobása vagy korrekció. Az indokból derüljön ki, fogyasztásról vagy más készletváltozásról van-e szó.

Külön `Spoilage / loss…` gomb nem kell. A napi fogyasztás a közös időléptetéshez kapcsolódjon; a prototípus külön `Issue food` művelete ne okozzon párhuzamos, kétszeres napi levonást. A tétel szerkesztése történhet a sorból vagy az Adjust stock folyamat részeként.

### 8.2. Fogyasztás és előrejelzés

`Napi igény = az ellátott, fedélzeten lévő személyek száma × személyenkénti napi adag`

Kiindulásként egy személy napi egy rationt fogyaszt. A szabályzat alap rationja 2 lb, kb. 0,91 kg és 5 sp; az egyedi tételek saját adagtömege és tényleges beszerzési ára az irányadó. Rendes matrózok, tisztek, specialisták, PC-k és utasok is beleszámítanak, személyenként egyszer. A készlet megvásárlása és elfogyasztása két külön esemény: fogyasztáskor nem kell újra kifizetni az ételt.

Jelenjen meg az ehető adagszám, ellátott létszám, napi igény, egyszerű készletfedezet és az aktív utazáshoz képest várható hiány. Az egyszerű `adag / napi igény` számot ne mutassuk romlandósággal korrigált fedezetként. A tényleges előrejelzés vegye figyelembe, hogy egy tétel az utazás közben lejárhat.

Működési pontosítás: a fogyasztási előnézetben látszódjanak az érintett tételek; alapértelmezésként a hamarabb lejáró ehető készlet használható előbb, GM-korrekcióval. A lejárt étel ne fogyjon el automatikusan. Fizikailag addig marad a hajón és a terhelésben, amíg el nem távolítják.

### 8.3. Időléptetés

Az utazási nap, kikötői tartózkodás, tréning vagy javítás ugyanazt a játékbeli időt használja. Egy javítási nap egyidejűleg lehet utazási vagy kikötői nap; ne teljen el kétszer azért, mert két tabon is elszámolunk munkát.

A GM időléptetési előnézete mutassa:

- Az időszak hosszát, érintett létszámot, ételigényt és várható készletváltozást.
- Lejáró ételtételeket, terhelésváltozást és az esetleges élelmiszerhiányt.
- Esedékes Sea Rollt, javítási/tréningmunkát, CQ-hatások lejáratát és elszámolandó kiadásokat.

Jóváhagyás után ugyanaz az időszak egyszer legyen elszámolva. Többnapos ugrásnál a közbeeső lejáratok és esedékes események is számítsanak. A napváltás ne jelentsen automatikusan sikeres javítást, megtartott tréninget vagy teljesített shore leave-et: ezek feltételeit és eredményét rögzíteni kell.

Működési pontosítás: elégtelen ételnél mutassunk hiányt, ne hozzunk létre negatív készletet. A GM a hiány ismeretében is rögzíthesse a ténylegesen eltelt időt és a következményt; az éhezés nem állítja meg a naptárt. A modul ne találjon ki magától új CQ- vagy éhezési büntetést.

## 9. Combat

### 9.1. Hajóakciók

A hajó saját kezdeményezési körét a GM helyezi el. A karakterek normál körei és akciói külön maradnak. A rendelkezésre álló Ship Actionöket a rendes, aktív matrózok létszáma határozza meg:

| Aktív rendes matróz | Ship Action / hajókör |
| --- | ---: |
| 18 vagy több | 3 |
| 9–17 | 2 |
| 3–8 | 1 |
| 0–2 | 0 |

A megfelelő állomáson dolgozó matróz továbbra is aktív matróz; nem csak a szabad matrózokat számoljuk. Tiszt, PC, specialista és utas nem növeli automatikusan ezt az alapot. Más hajónál az adott statblock küszöbei érvényesek; a Szirén Dal a fenti végleges küszöböket használja.

| Hajóakció | Költség és előfeltétel |
| --- | --- |
| Move | 1 Ship Action; működő vitorlák és megfelelő Sails-személyzet/tiszt. Forduláshoz működő Helm és annak személyzete is kell. |
| Fire Cannons | 1 Ship Action; a kijelölt jogosult ágyúk saját személyzettel, irányítással és lőszerrel. |
| Fire Ballistas | Külön 1 Ship Action; a kijelölt jogosult ballisták saját személyzettel, irányítással és lőszerrel. |
| Damage Control | 1 Ship Action; egy választott veszélyelhárító művelet. |
| Reassign Crew | 1 Ship Action; nincs személyzeti vagy tisztpozíció-előfeltétel. |

**Minden különböző Ship Action legfeljebb egyszer használható hajókörönként**, akkor is, ha maradt akció. Ne lehessen ugyanabban a körben kétszer Move-olni vagy két külön kattintással megismételni a Fire Cannons akciót. Nem vezetünk be külön Load/Aim akciókat, Full Speed Ahead-et vagy ingyenes újratüzelést.

A felület mutassa a teljes és megmaradt akciókeretet, a már használt akciótípusokat, a tiszti feladatokat és az Action-lekötéseket. Új körnél a körhöz kötött keretek frissülnek; a megmaradó TD-előrehaladás, krízisprogressz és tartós hatások nem tűnnek el.

### 9.2. Mozgás és fordulás

Alap: **15 ft-os négyzetrács, nyolc irány**. A hajó az orra irányába halad. A felület kövesse a Move során elköltött és megmaradt mozgást, a fordulási keretet és az utolsó forduló óta megtett távot.

| Szabály | Működés |
| --- | --- |
| Egyenes lépés | 15 ft. |
| Átlós lépések | Váltakozva 15 / 30 ft; a számláló minden Move elején újraindul. |
| Forduló | 45°-os lépésekben, összesen legfeljebb 90° egy Move alatt. |
| TD | Minden forduló előtt teljesítendő távolság az előző forduló óta. |
| Két forduló között | Legalább 15 ft egyenes haladás; ez beleszámít a TD-be. |
| Kör vége | A TD-hez összegyűlt távolság megmarad. Forduláskor nullázódik. |
| TD-alapérték | Átlagos Sailing Ship: 2 mező = 30 ft; Large Warship: 3; nehézkes hajó: 4. A konkrét hajó statblockja elsőbbséget élvez. |

A Move egyetlen Ship Action akkor is, ha több lépésben rögzítjük a haladást és közben fordulunk. A normál Turn nem külön hajóakció és nem fizetendő újra minden mozgásrészletért.

A harci sebesség bontsa ki a szelet, a sérült vitorlát és a túlterhelést. A Szirén Dal szélszerinti kiinduló sebessége 15 / 45 / 60 ft. Vitorlasérülésenként minden teljes 25 hiányzó HP −5 ft; 0 HP-n nincs vitorlás haladás. 0 HP-s Helm mellett a normál fordulás nem használható.

A jelen követelményhez kell mozgásnyilvántartás és GM-korrekció; automatikus tokenmozgató vagy útvonalkereső nem előfeltétel. Ha van térképes ellenőrzés, a megtett út és a végső footprint számít; a forgás közben lesöpört területet nem kell ütközésként kezelni. A footprint és pivot konkrét illesztését a GM rögzíti. Ütközésnél a könyv 8.4. szakasza az irányadó, új sebzésképlet nem vezethető be.

### 9.3. Fegyverek és közös tüzelés

Minden fegyver saját komponens: név, típus/méret, fedélzet/pozíció, tüzelési ív, AC, aktuális/max HP, személyzetigény, támadásmódosító, hatótáv, választott lőszer és elérhető mennyiség.

A fegyverek csoportosíthatók például Port / Starboard / Bow szerint, de a csoport nem helyettesíti a fegyverenkénti ellenőrzést. A lőszert **fegyverenként** kell kiválasztani. A jogosult fegyverek kijelölhetők, és egy **Fire selected weapons** művelettel elsüthetők.

Egy tiszt általában azonos fegyverkategória több fegyverét irányíthatja ugyanazon fedélzeten, ha a kezelők hallják a parancsot. A GM dönti el az együtt irányítható kört. Különböző méretű ágyúk is ugyanazt a Fire Cannons akciót használják; a ballisták külön Fire Ballistas akcióhoz tartoznak. A két akció költsége nem vonható össze egy vegyes sortűzzé.

A megerősítő nézet mutassa a kijelölt fegyvereket, fegyverenkénti személyzetet és irányító tisztet, lőszert, célt/célkomponenst, hatótávot, alkalmazott bónuszokat és a teljes készlet-/akcióköltséget. A hatótávot a konkrét fegyver helyétől mérjük, nem a hajó közepétől. A tüzelési ív a hajó irányához igazodik. Ha geometriai adat nem áll rendelkezésre, a GM ellenőrizhetően jóváhagyhatja a helyzetet.

Végrehajtáskor a megfelelő Foundry-dobások és chat-eredmények készüljenek el, a lőszer és tömeg fogyjon, a hajóakció és az érintett specialista-hatás elszámolása történjen meg. A célpont HP-jára alkalmazás külön, áttekinthető lépés legyen; egy dobás önmagában ne vonjon le észrevétlenül HP-t.

| Fegyver | Támadás | Normál / nagy hatótáv | Alapsebzés | Matróz |
| --- | ---: | --- | --- | ---: |
| Light Cannon | +4 | 300 / 1 200 ft | 4d10 bludgeoning | 2 |
| Light Ballista | +4 | 120 / 480 ft | 2d10 piercing | 2 |

A Szirén Dal négy Light Cannont hordoz, kettőt bal és kettőt jobb oldalon, továbbá két orrballistát. Port cannon íve: előre-bal, bal, hátra-bal. Starboard: előre-jobb, jobb, hátra-jobb. A bal orrballista előre és előre-balra, a jobb előre és előre-jobbra tüzelhet.

| Alap lőszertípus | Hatás könnyű fegyvernél |
| --- | --- |
| Cannonball | 4d10 bludgeoning. |
| Chain Shot | Sails ellen 5d10; Hull ellen 1d10. |
| Grapeshot | 60 ft-os kúp; DC 15 Dexterity save, 4d8 piercing, sikerre fele. Nincs támadódobás. Construct a rá eső sebzést további felezéssel kapja. |
| Standard Bolt | 2d10 piercing. |
| Incendiary Bolt | 3d8 piercing. Ha tényleges komponens-HP-t sebez, és még nincs tűz, Level 1 tüzet indít. Meglévő tüzet normál találat nem növel; kritikus gyújtólőszer-találat +1 szint, max. 4. |
| Grappling Bolt | 0 sebzés; a megkapaszkodást, kötélhatást és szabadulást a GM dönti el. |

A Grapeshot a kúpban lévő tényleges lényeket érinti, nem okoz automatikus absztrakt matrózveszteséget. Hajókomponensek közül csak Sailst sebezhet; ennek elbírálása GM-feladat. A Coordinated Fire nem módosítja. Más méretű fegyverhez és különleges lőszerhez az Appendix C adatait kell használni; a modul ne kezelje minden lőszert ugyanazzal a sebzésképlettel.

### 9.4. Specialisták

A Crew és Combat ugyanazt a képesség- és használati állapotot mutassa. Aktiválás előtt látszódjon a költség, szükséges pozíció, cél, időtartam és elszámolandó erőforrás. A képesség ne adjon tiszti rangot és ne helyettesítse automatikusan egy módosított Ship Action normál feltételeit.

| Karakter / szerep | Végleges képesség és elszámolás |
| --- | --- |
| Ark / Ship’s Champion | **Brace for Impact — Action.** Egy, aktuális helyéről védhető komponenst választ. Következő saját köre kezdetéig az első, DT-t elérő találat sebzése feleződik lefelé kerekítve. Előbb a teljes sebzést vizsgáljuk a DT-hez, utána felezünk; a felezett sebzés akkor is levonandó, ha DT alá kerül. |
| Garan / Deck Security | **Hold the Deck — Action.** Minden hallótávolságban lévő, willing, mozgásképes szövetséges azonnal legfeljebb saját Speedje felét mozoghatja. Saját mozgási szabályaikat használják; nem kér további reakciót. |
| Raj / Combat Medic | **Emergency Aid — Action.** Szomszédos élő célpont. Egy Healer’s Kit-használat **vagy** sikeres DC 15 Wisdom (Medicine) próba. Sérülés miatt 0 HP-s, harcképtelen rendes matróz 1 HP-ra kerül és újra aktív; tiszt, PC vagy utas csak stabilizálódik. Halottat nem támaszt fel, a célpont nem helyeződik át. |
| Flumina / Navigator | **Trim the Sails — Action.** Főfedélzeten vagy a kormány közelében azonnali, legfeljebb 45° forduló a TD figyelmen kívül hagyásával, a normál pivot körül. A következő fordulóhoz gyűjtött távolság nullázódik. |
| Jovinal / Master Gunner | **Coordinated Fire — Action, hajókörönként egyszer.** A következő jogosult fegyvertüzelési akció legfeljebb három támadódobására hozzáadja saját PB-jét. Nincs sebzésbónusz, extra támadás vagy extra Ship Action. Grapeshotra nem hat. |

Ark pozíciófeltételei: Hullhoz a hajótest belső oldala mellett bárhol; Sailshez a főfedélzeten vagy bármely árbócon; Helmhez a kormánynál; fegyverhez az adott fegyverállásnál. A pozíció a választható komponenst korlátozza, nem a komponensre érkező találat helyét.

A név–képesség párok kampánypéldák, ne jogosultsági vagy megváltoztathatatlan programlogikaként szerepeljenek. A könyv további specialistái és GM által írt képességek is rögzíthetők legyenek. Ezekhez elegendő a szabályszöveg, aktiválás, erőforrás és hatás nyilvántartása; nem elvárás minden narratív képesség teljes automatizálása. Általános, forrásban nem szereplő naponta egyszeri korlátot ne kapjanak.

Az aktív hatásnál látszódjon a forrás, cél, hatás, lejárat/feloldási trigger, valamint a felhasználás. Például Ark védelme a megfelelő találatnál fogy el; Jovinal bónusza nem maradhat minden további sortűzre aktív. A végleges Appendix B nem ad külön pontos időhatárt a fel nem használt Coordinated Fire-re; ezt ne helyettesítsük észrevétlenül egy korábbi lejáratszöveggel, GM által követhetően kezeljük.

## 10. Maintenance

A tab négy csoportja: **Damage & emergencies**, **Repairs**, **Crew upkeep**, **Expenses**. A Damage Control veszélyt hárít el; a javítás komponens-HP-t állít vissza. Egyik nem helyettesíti a másikat.

### 10.1. Sebzés és komponensek

Komponensenként külön szerepeljen az AC, aktuális/max HP és a DT, ha van. Minden felszerelt fegyvernek külön HP-ja van. A sebzésrögzítés mutassa a nyers értéket, a DT-vizsgálatot, az esetleges különleges hatást és a tényleges HP-veszteséget.

**Damage Threshold:** minden külön sebzési eseményt önállóan vizsgálunk. DT alatt 0 HP-sebzés; DT elérésekor vagy fölötte a teljes sebzés levonandó. Két kicsi találatot nem adunk össze a DT átlépéséhez. A DT nem sebzéscsökkentő érték, amelyet mindig kivonunk.

| Komponens 0 HP-n | Következmény |
| --- | --- |
| Hull | A hajó wrecked állapotú. |
| Sails | Nincs vitorlával hajtott mozgás. |
| Helm | Nincs normál fordulás. |
| Egy konkrét fegyver | Az a fegyver nem használható; a többi ettől még működhet. |

A Szirén Dal ellenőrzött kiinduló komponensadatai:

| Komponens | AC | Max HP | DT | Rakományként számított fegyvertömeg |
| --- | ---: | ---: | --- | ---: |
| Hull | 15 | 300 | 15 | — |
| Helm | 18 | 50 | Nincs | — |
| Sails | 12 | 100 | Nincs | — |
| Light Cannon, darabonként | 19 | 75 | Nincs | Kb. 1 000 kg |
| Light Ballista, darabonként | 15 | 50 | Nincs | Kb. 200 kg |

Kapacitás: kb. **20 000 kg**. Az állomány példája **20 rendes matróz, plusz tisztek/specialisták**. A hajó adatlapján base CQ +4 szerepel. Ezek induló referenciaadatok, nem bizonyítják egy meglévő játék aktuális HP-ját, készletét vagy CQ-ját. Ne vezessünk be a Helmre/Sailsre DT 10-et a prototípus alapján.

### 10.2. Damage Control

A művelet kiválasztása után látszódjon a szükséges és kijelölt matrózlétszám, a helyszíni tiszt, az Actionnel besegítő karakter, a jelenlegi progressz és a várható hatás. Egy végrehajtás egy Ship Action; hajókörönként legfeljebb egyszer használható.

A létszámnak megfelelő helyen kell lennie. A novemberi külön pontosítás szerint a Damage Controlhoz szabad, a veszélyhelyzettől 30 ft-on belüli matróz rendelhető. A karakter egy Actionért egy matrózhelyet pótolhat. Az összeegyeztethetetlenül máshová beosztott matróz nem vonható be pusztán a számláló növelésével; előbb a beosztását és odaérkezését kell rendezni.

Az előrehaladás körök között megmarad. A megfelelő létszám biztosítja a művelet leírt előrehaladását; a végleges 10. fejezet nem tartalmaz általános CQ→progressz képletet. Ne adjunk hozzá korábbi emlék alapján kitalált automatikus CQ-szorzót vagy kötelező új próbát.

| Művelet | Matróz | Hatás |
| --- | ---: | --- |
| Fight Fire | Tűzszint szerint | Egy tűzoltási műveletet teljesít. |
| Seal Leak | 5 | Egy konkrét aktív szivárgást megszüntet. A víztömeget nem csökkenti. |
| Pump Water | 3 | Flooding −1 szint, minimum 0; alapból 1 000 kg víz kerül ki. |
| Secure Cargo | 3 | Egy rakományveszélyt elhárít; az elveszett rakományt nem állítja vissza automatikusan. |
| Egyedi krízis | Súlyosság szerint | A GM által megadott cél felé halad. |

### 10.3. Tűz

| Fire Level | Hull-sebzés a hajókör végén | Matróz tűzoltáshoz | Szükséges teljesített tűzoltási művelet |
| --- | --- | ---: | ---: |
| 0 | Nincs | 0 | 0 |
| 1 | 1d6 | 3 | 1 |
| 2 | 2d6 | 5 | 1 |
| 3 | 3d6 | 7 | 2 |
| 4 | 4d6 | 9 | 2 |

Új tűz alapból Level 1. Hajókör végén előbb az aktuális szint sebzését kell dobni és a Hull DT-jét alkalmazni. Ezután, ha abban a körben nem történt tűzoltás, a még égő tűz szintje eggyel nő, maximum 4-ig. A tűzoltási progressz megmarad; a megfelelő számú műveletnél a tűz megszűnik.

A felület külön kövesse az aktív tűz szintjét, eddigi oltási műveleteit és azt, hogy az aktuális hajókörben volt-e tűzoltás. Ne általános, tetszőleges progresszcsík helyettesítse észrevétlenül a fenti specifikus szabályt. Kritikus gyújtólőszer-találat +1 szintet adhat; közönséges új gyújtótalálat nem növeli a meglévő tüzet.

### 10.4. Szivárgás és vízbetörés

Az **aktív szivárgások száma/azonossága** és a **Flooding Level** külön adat. A GM dönti el, mikor keletkezik új szivárgás.

- Minden teljes hajóharci kör végén minden aktív szivárgás +1 Flooding Levelt okoz.
- Flooding 0–4 között követhető; **4 fölé emelkedve a hajó elsüllyed**.
- Minden szint fix 1 000 kg tömeg. Level 2 = 2 000 kg.
- Seal Leak egy szivárgás jövőbeli növekedését állítja meg; a meglévő vizet bent hagyja.
- Pump Water vizet távolít el; a nyitott szivárgást nem zárja le.

A Cargo, Combat és Overview ugyanazt a vízbetörést és terhelési következményt mutassa. Egy progresszcsík befejezése ne törölje egyszerre a szivárgásokat és az összes vizet. A hajókör végi tűz és a teljes harci kör végi víznövekedés ne fusson le kétszer két külön gomb miatt.

### 10.5. Egyedi krízisek

A GM létrehozhat névvel és leírással saját veszélyhelyzetet, megadhatja a súlyosságot, szükséges teljes progresszt, jelenlegi progresszt és következményeket.

| Súlyosság | Matróz | Automatikus alap progressz / Damage Control |
| --- | ---: | ---: |
| Minor | 3 | 1 |
| Significant | 5 | 2 |
| Severe | 7 | 3 |
| Critical | 9 | 4 |

Ez az általános tábla megmarad. Tűzre, szivárgásra, szivattyúzásra és rakománybiztosításra a konkrét műveleti szabály az irányadó. A GM által megadott egyedi következményt a modul ne találja ki előre.

### 10.6. Javítás

A javítási folyamatban választható komponens, helyszín, munkanap/időszak, felelős, próba, CQ, anyagigény és költség. Az előnézet különítse el a becsült eredményt a már végrehajtott dobástól és ténylegesen visszaállított HP-tól.

**Tengeren:** nap végén a boatswain DC 15 Strength próbát tesz Carpenter’s Tools használatával. Siker esetén minden sérült komponens `1d6 + effective CQ` HP-t kap vissza, minimum 1-et, maximum saját max HP-jáig. Sikertelenség esetén nincs HP-visszaállítás. A hajótesten kívüli komponens 0 HP-ról is szolgálatba hozható így. Ez nem hajókörönként spammelhető javítóakció.

**Kikötőben, saját legénységgel:** komponensenként külön javítási elbírálás és napi eredmény; a GM határozza meg a megfelelő próbát, eszközt és munkaerőt.

| Kikötő | DC | Visszaállított HP / nap / komponens | Anyagköltség szorzó |
| --- | ---: | --- | ---: |
| Small | 12 | `2 × (3d6 + CQ)` | ×2 |
| Commercial | 10 | `2 × (4d6 + CQ)` | ×2,5 |
| Major / shipyard | 8 | `2 × (5d6 + CQ)` | ×3 |

A kettes szorzó a **teljes zárójelre**, a CQ-ra is vonatkozik. A kategóriák kikötői felszereltséget jelentenek, nem a sérülés méretét. A tengeri képletet nem duplázzuk. Kikötőben a 0 HP-s komponens javíthatóságát vagy szükséges cseréjét a GM dönti el. Bérelt javítók feltételei szintén GM-döntések.

A javítási próbák sikertelensége a normál javítási szabály szerint működik: **nincs automatikus HP „Sikerül, DE…” alapon**. Egy sikertelen próba ne állítsa vissza magától az elhasznált napot vagy a GM által elszámolt anyagot.

| Komponens | Becsült anyag / 10 HP javítás |
| --- | --- |
| Hull | 25 kg fa és 2 kg fém. |
| Sails | 4 kg vászon és 2 kg kötél. |
| Helm | 8 kg fa és 2 kg fém. |
| Light Cannon | 1 kg fa és 5 kg fém. |

A Szirén Dal javítótartaléka **egy összesített reserve-tömegként** is követhető; a benne felsorolt deszkák, vásznak és szerszámok nem igényelnek kötelező külön mikromenedzsmentet. Az elfogyasztott anyagtömeg csökkenjen a reserve-ben és a Cargo Loadban. A tartalék és annak részletezése ne számítson kétszer.

A táblázat anyagbecslés. Az árakat, tört 10 HP-s munka elszámolását, ballista anyagát, tengeri munkák és sikertelen javítások tényleges anyagfelhasználását a GM adja meg/jóváhagyja. A modul ne helyettesítse ezt a prototípus tetszőleges „egy timber unit” szabályával. A javítás költsége különüljön el a már korábban megvásárolt anyag készletfogyásától.

### 10.7. CQ, tréning és shore leave

A **base CQ** és az érvényes módosítók bontása látszódjon. Ahol a szabály CQ-t mond, ott effective CQ-t használunk, kivéve, ha kifejezetten base CQ-t ír. Egy ideiglenes hatás megszűnése ne írja vissza egy korábbi teljes CQ-értékre a hajót más, időközbeni változások elvesztésével.

**Training:** napi 2 óra, legalább a legénység 75%-a és egy felügyelő tiszt. Nincs próba. A költséget a tanfolyam elején egyszer kell fizetni. Az induló effective CQ határozza meg a sávot.

| Effective CQ | Szükséges tréningnap | Egyszeri ár |
| --- | ---: | ---: |
| −10…+3 | 7 | 50 gp |
| +4…+5 | 14 | 100 gp |
| +6…+7 | 21 | 150 gp |
| +8…+9 | 28 | 200 gp |

Teljesítéskor +1 **ideiglenes tréningbónusz** jár. Base CQ és összegyűlt tréningbónusz együtt legfeljebb +10 lehet. Minden teljes 7 nap gyakorlás nélkül −1 az összegyűlt tréningbónuszból, minimum 0-ig. Egy drill újraindítja ezt a hétnapos számlálót. Legyen rögzíthető a teljesített tréningnap és a megtartott drill; a naptári idő önmagában nem bizonyít részvételt. Tanfolyam közbeni CQ-sávváltásnál a hátralévő munkát a GM állapítja meg.

**Casualties:** egy matróz halála −2 CQ 3 napra; jelentős veszteség, például szeretett tiszt halála −4 CQ 7 napra. Az eredeti állomány minden elveszett 10%-a után −1 base CQ. A kiinduló állományt és a már elszámolt veszteségi küszöböket meg kell különböztetni a pillanatnyi létszámtól. Átfedő átmeneti büntetéseket a GM bírál el.

**Shore leave:** teljes jogosult pihenőnap végén effective CQ +1, ha előtte legfeljebb +4 volt; így +5-ig emelhet. A kikötői tartózkodás során minden matróz teljes pihenőnapjait nézzük, és a legkevesebbet kapott matróz napjai számítanak. Nem kell mindenkinek ugyanazon a dátumon szabadnapot kapnia.

Példa: az őrség miatt három matróz két napot, mindenki más négyet pihent; a legénységnek két jogosult napja van. Rakodással töltött nap arra a matrózra nem shore leave. Az őrség forgatása vagy helyette kikötői munkás alkalmazása befolyásolhatja a jogosultságot. Egyszerű, minden eltelt kikötői napra adott automatikus CQ-bónusz hibás.

### 10.8. Kiadások

Az Expenses kezelje a tétel megnevezését, kategóriáját, időszakát, mennyiségét, árát, végösszegét, kifizetett/nyitott állapotát és kapcsolódó műveletét. Legyen bér-elszámolás, javítási/tréningköltség és szabadon felvett egyéb kiadás. A már elszámolt időszakot ne lehessen észrevétlenül még egyszer kiszámlázni.

| Költség | Ellenőrzött alap |
| --- | --- |
| Rendes matróz bére | 7 sp = 0,7 gp / nap. |
| Tiszt bére | 1,5 gp / nap kiinduló bér; személyenként eltérhet. |
| Külön specialista / PC bére | Megállapodás szerint; a szerep nem jelent automatikus második fizetést. |
| Kikötés | Small 2 gp, Commercial 5 gp, Major 10 gp / nap. |
| Parttól távoli horgonyzás | Díjmentes, de nem biztosít kikötői szolgáltatásokat. |
| Rendes matróz toborzása | 3 gp / új matróz egyszeri díj, a béren felül. |
| Kikötői munkás | Irányadó 2 sp / fő / nap; tényleges ár GM szerint. |

Egy tiszt rangja és specialist szerepe ne számlázódjon két személynek. Ételért beszerzéskor fizetünk, napi fogyasztáskor nem újra. Egy kiadás „paid” jelzése önmagában nem vonhat le pénzt egy tetszőleges PC Actorából; közös pénztár használatakor annak forrása és az összeg legyen egyértelműen jóváhagyva.

A kikötői helyzet legyen megadható a releváns folyamatokhoz. Offshore anchoring nem jogosít shore leave-re, kereskedelmi rakodásra, tömeges ellátmányvásárlásra, kikötői javításra vagy upgrade-re. Ebből nem kell külön kilencedik Port tabot készíteni.

## 11. Voyage

### 11.1. Utazástervezés

Az utazást a GM tervezi és indítja. Legyen külön tervezési és aktív utazási nézet, menthető és később folytatható drafttal.

Az indulás és cél **kereshető választó**, amely mentett helyet és kézzel megadott nevet is enged. A kért kiinduló felirat **Szirén Dal → Target**. Ez útvonalcímke: a modul nem tudja és nem követi, hol van valójában a hajó.

Tervezhető adatok:

- Indulási pont, cél és szükség esetén köztes szakaszok.
- Útvonal tényleges hajózási távolsága, kézzel megadható km-ben.
- A hajó normál napi Cruising Speedje, illetve külön menetidő-módosítója.
- Careful / Normal / Fast tempó.
- Veszélyesség, hozzá tartozó alap Navigation DC és indokolt GM-eltérés.
- Navigátor, karakterének Wisdom (Survival) módosítója és egyéb navigációs módosítók, például iránytű.
- Játékosokkal megosztható leírás és külön GM-jegyzet.
- Sea Roll, annak ismert körülménye és következő esedékessége.

Nem szükséges automatikus útvonaltervezés, térképes hajópozíció, légvonalból számolt hajóút vagy új világadatbázis. A korábbi távolságok globális 25%-os csökkentését nem szabad minden bevitelre újra alkalmazni. A megadott útvonalérték már a választott aktuális távolság.

### 11.2. Menetidő és navigációs próbák száma

`D = távolság / normál napi Cruising Speed × hajó menetidő-szorzója`

`Tervezett menetidő = D × tempó időszorzója`

`Navigation Check darabszám = min(5, max(1, ceil(D / 7) + tempó darabszám-módosítója))`

| Tempó | Menetidő-szorzó | Navigation Check darabszám-módosító |
| --- | ---: | ---: |
| Careful | ×1,25 | −1 |
| Normal | ×1,00 | 0 |
| Fast | ×0,90 | +1 |

A Szirén Dal külön hajóelőnye **×0,90 a normál menetidőre**, még a tempó és a checkszám számítása előtt. Ha a sebességbe a felhasználó már beépített egy előnyt, ne számítsuk el észrevétlenül még egyszer; a megadott alap és az alkalmazott módosító külön legyen látható.

**Példa:** hajóelőny után D = 10 nap. Careful: 12,5 nap és 1 próba; Normal: 10 nap és 2 próba; Fast: 9 nap és 3 próba. A Careful esetén a checkszám alapja továbbra is 10 nap, nem 12,5.

A GM módosíthatja a próbák számát a szabály szerint; az alapérték és az eltérés látszódjon. Többszakaszos útnál a próbák a szakaszok normál idejének arányában oszthatók szét. Kikötő elérése új utazási checkszámot indít. Útközbeni útvonal- vagy tempóváltásnál a fennmaradó próbákat a GM rendezi, a már teljesítettek megtartásával.

### 11.3. Sea Roll

A Sea Rollt a GM d20-szal dobja **indulás előtt**, majd alapból **öt eltelt tengeri nap után újra**, tehát az első eredmény az első öt napra, a következő a hatodik nap kezdetétől érvényes. A csoport előzetes megállapodással használhat más ütemezést.

| d20 | Körülmény | Navigation DC-módosító |
| --- | --- | ---: |
| 1–4 | Favorable | −4 |
| 5–14 | Normal | 0 |
| 15–18 | Unfavorable | +4 |
| 19–20 | Severe | +8 |

Az eredmény nem kizárólag időjárás: ismert kalóztevékenységet, szörnyészlelést és más körülményt is jelezhet. A játékosok indulás előtt ismerjék az eredményt és a DC-módosítót, hogy dönthessenek a várakozásról. Várakozáskor jellemzően két nap után lehet új dobás, de az időt a GM adja meg; a tényleges várakozás közben az ellátást és a kikötői költségeket el kell számolni.

Az érvényes Sea Roll **több Navigation Checkhez is felhasználható**. Egy navigációs eredmény lezárása ne törölje a körülményt, és ne kényszerítsen indokolatlan új Sea Rollra. A felület jelezze az új dobás esedékességét; a napváltás ne dobjon automatikusan észrevétlenül új körülményt.

### 11.4. Navigation Check és következmény

| Útvonal | Alap DC |
| --- | ---: |
| Normal | 16 |
| Dangerous | 20 |
| Extreme | 24 |

`Aktuális DC = alap útvonal-DC + érvényes Sea Roll DC-módosító`

`Navigation Check = d20 + Wisdom (Survival) módosító + floor((effective CQ + egyéb navigációs módosítók) / 2)`

A CQ és az egyéb navigációs bónuszok **együtt, a felezés előtt** adódnak össze. A Wisdom (Survival) módosítót nem felezzük. A lefelé kerekítés negatív számokra is lefelé történik.

A GM kéri a próbát, a navigáló játékos dob a hajó számára. A felület mutassa a kockát, a teljes módosítóbontást, az aktuális DC-t, a különbséget és a szabály szerinti kategóriát.

| Teljes eredmény a DC-hez képest | Kimenetel |
| --- | --- |
| Legalább +10 | Excellent Navigation: veszély elkerülve; a GM kedvező lehetőséget adhat. |
| 0…+9 | Safe Passage. |
| −1…−4 | Minor Hazard. |
| −5…−9 | Moderate Hazard. |
| −10…−14 | Serious Hazard. |
| −15 vagy rosszabb | Critical Hazard. |

**Példa:** Dangerous út, Sea Roll 16 → DC 24. A d20 12, Survival +5, CQ +4 és iránytű +1: `12 + 5 + floor(5/2) = 19`, vagyis −5, Moderate Hazard.

A kategóriát a modul kiszámolja; a konkrét vihart, kalóztámadást, sérülést, késést vagy kedvező eseményt a GM adja meg/jóváhagyja. A `Review & Apply` lépésben a következmény leírható, és megadható az idő-, készlet-, HP- vagy más állapotváltozás. Nem vezetünk be egy kitalált, minden Moderate Hazardre automatikus „+1 nap” szabályt. A körülmény- és kimeneteltáblák játékosok számára megismerhetők; megváltoztatásuk csoporttal egyeztetett szabálymódosítás.

### 11.5. Indítás, aktív utazás és lezárás

Indítás előtt az előnézet mutassa a távolságot, alap- és módosított menetidőt, tempót, próbaszámot, körülményt, DC-t, navigátort, ételigényt, romlandósági kockázatot és terhelést. Hiányzó kötelező adat és nem pozitív sebesség/távolság legyen jelezve.

**Start Voyage** létrehozza az aktív utazást, de nem léptet időt és nem fogyaszt előre készletet. A Sea Roll indulás előtti megosztásához a terv publikus előnézete is megmutatható a játékosoknak; a privát GM-jegyzet nem válik ettől láthatóvá.

Aktív utazásnál jelenjen meg:

- Útvonal, tempó, veszélyesség, aktuális körülmény és DC.
- Eredetileg becsült, ténylegesen eltelt, várhatóan hátralévő idő és a késések miatti módosított becslés.
- Eddigi és tervezett Navigation Checkek; dobási részletek, eredmények és GM-következmények.
- Érvényes Sea Roll és a következő esedékessége.
- Ételigény, készletfedezet és utazási események rövid naplója.

A GM léptetheti az időt, módosíthatja a becslést, szüneteltetheti/folytathatja és lezárhatja az utazást. Az időléptetés a 8.3. szakasz szerinti közös elszámolást használja. Többnapos léptetésnél az esedékes dobásokat és döntéseket ne ugorjuk át.

A tényleges út hosszabb is lehet az eredeti becslésnél. Az eredeti ETA elérése ne zárja le magától az utazást, és ne akadályozza a valós további idő rögzítését. A `Paused` állapot az utazási folyamat állapota, nem általános időmegállítás; a várakozással eltelt napok is számítanak. A lezárás csak a már eltelt időt és végrehajtott eseményeket könyveli; nem fogyasztja el a becslésből hátralévő ételt.

Az új utazás tervezése ne törölje a korábbi utazás naplóját. Egy hajón egyszerre egy aktív utazást kezelünk; egy draft elmentése nem indít mellé új aktív utat.

## 12. Log és Review undo

A napló közös eseménytörténet. Az alrendszerek releváns változásai automatikusan megjelennek benne, és kézi megjegyzés is hozzáadható.

### 12.1. Naplóadat és szűrés

Keresés és szűrés: szöveg, kategória, végrehajtó és időszak szerint. Kategóriák legalább: Crew, Cargo, Passengers, Rations, Combat, Maintenance, Voyage és Note. Legyen szűrőtörlés és teljes bejegyzésrészlet.

Egy bejegyzésből derüljön ki:

- Mi történt, ki hajtotta végre, és mikor; valós rögzítési idő mellett játékbeli nap/kör is, ha releváns.
- Mely személyt, komponenst, tételt, utazást vagy veszélyhelyzetet érintette.
- Fontos előtte–utána értékek, mennyiségek, költség, idő és indok.
- Dobás, módosítók, DC, kimenetel, alkalmazott specialista-hatás és jóváhagyott következmény.
- A művelethez tartozó összefüggő változások; például egy nap ételfogyása és a hozzá tartozó tömegcsökkenés.

A részletes tabok rövid naplói ugyanebből származnak. A GM privát megjegyzést is írhat. A játékos nem láthatja annak címét, tartalmát vagy keresési találatát, és a publikus chat/navigációs napló sem szivárogtathatja ki.

### 12.2. Visszavonás

A GM a **Review undo** műveletben előbb áttekinti, mit állítana vissza a rendszer. A cél a téves adminisztráció javítása, nem tetszőleges régi hajóállapot ráírása az újra.

- A visszavonás egy összetartozó művelet releváns hatásait együtt állítsa vissza. Egy sortűznél például a lőszer, tömeg, hajóakció és elfogyasztott hatás is érintett lehet.
- Az eredeti bejegyzés megmarad, és új bejegyzés rögzíti a visszavonást, a végrehajtót és az okot.
- Ha későbbi művelet függ az adott változástól, az undo ne írja felül csendben a későbbi munkát. A rendszer jelezze az ütközést és kérjen GM-korrekciót, vagy csak a bizonyíthatóan biztonságos műveletet engedje.
- Már megismert dobást, kiküldött chat-üzenetet és lejátszott narratív következményt az állapot-visszaállítás nem tud „meg nem történtté” tenni; ezt az áttekintés jelezze.

Legalább a legutóbbi, azóta nem ütköző művelet biztonságos visszavonása szükséges. A prototípus egyetlen böngészőmunkamenetre szűkített visszavonása nem teljes naplókezelési megoldás. A korábbi műveletek visszavonhatóságát a tényleges függőségek alapján kell megítélni, nem pusztán a sor kiválaszthatóságából.

## 13. Keresztfunkcionális elfogadási példák

Ezek a felhasználói működés ellenőrzési esetei; a technikai tesztelés módját az agent választja meg.

| Eset | Elvárt működés |
| --- | --- |
| 20 matróz, 5 külön tiszt/PC, 6 utas | 31 ellátott személy; a PC és specialista szerep miatt senki nem duplázódik. Alapigény 31 adag/nap. |
| Két nap elszámolása az előző létszámmal | 62 adag fogy, a fogyasztott készlet tömege levonódik, és az eltarthatóság két napot halad. Egy másik tab megnyitása nem ismétli meg. |
| Matróz harcképtelenné válik | Kevesebb aktív matróz és esetleg kevesebb hajóakció; az élő személy továbbra is eszik és teher. Érvénytelen állomásbeosztásra figyelmeztetés jelenik meg. |
| 18 / 17 / 9 / 8 / 3 / 2 aktív matróz | 3 / 2 / 2 / 1 / 1 / 0 hajóakció. A beosztott matrózok nem vesznek el az aktívakból. |
| Két ágyú, három matróz, egy tiszt | Egy ágyú kész; a másodikhoz karakter-Actionnel betöltött hely vagy időben odaérő átcsoportosított matróz kell. |
| Nincs szabad matróz és nincs helyszíni tiszt | Reassign Crew használható, ha van akciókeret és még nem volt ebben a hajókörben. 1 Ship Actiont fogyaszt. |
| Két jogosult ágyú közös sortüze | Két lövés, két lőszer, egy Fire Cannons akció. Újabb Fire Cannons ugyanabban a hajókörben már nem használható. |
| Ágyú és ballista kijelölése | Két külön akciót igényel; a közös gomb nem tüzelheti el mindkettőt egy akcióért. |
| Nincs elég megosztott lőszer minden kijelölt fegyverhez | Az előnézet jelzi a hiányt; a jóvá nem hagyott sortűz semmit nem von le részlegesen. |
| Jovinal és Grapeshot | Nincs PB-bónusz a Grapeshotra; a három támadódobásos bónusz nem jelent három extra lövést. |
| DT 15, találatok 14 és 15 | Az első 0, a második 15 HP; nincs találatonkénti DT-kivonás vagy összeadás. |
| Ark védelme, DT 15, nyers találat 20 | A találat átmegy a DT-n, utána 10 HP-t sebez; a védelmi hatás elfogy. A 10-et nem teszteljük újra a DT ellen. |
| Raj egy 0 HP-s matrózon / PC-n | Sikeres megfelelő eljárás után a matróz 1 HP-val aktív; a PC csak stabilizált. A kit és a Medicine-próba alternatíva. |
| 117,5%-os terhelés | −10 ft Combat Speed és összesen +15 ft TD. |
| Flooding 2, egy aktív szivárgás; Seal Leak | A szivárgás megszűnik, de a Flooding 2 és a 2 000 kg víz megmarad. |
| Ezután Pump Water | Flooding 1, 1 000 kg víz; a Cargo Load is 1 000 kg-mal csökken. |
| Nyitott szivárgás és Flooding 4 kör végén | 4 fölé nő, a süllyedési következményt jelezni/elszámolni kell. Nem egyszerűen max. 4-re vágjuk. |
| Tűzoltás nélkül véget érő hajókör | Előbb az aktuális Fire Level sebzése és Hull DT, utána +1 Fire Level, max. 4. |
| Új hajókör | Akciótípusok és keretek frissülnek; a TD-előrehaladás és krízisprogressz megmarad. Ark következő saját köréhez kötött lejárat nem keveredik a hajó körével. |
| Small port, CQ +4, 3d6 összege 10, sikeres javítás | 28 HP jár, a hiányzó HP erejéig. A CQ is duplázódik. Sikertelen próbára 0 HP. |
| Tengeri javítás | A próba Strength + megfelelő Carpenter’s Tools részvétel, DC 15. A CQ a HP-képletben szerepel. A nap elszámolása egyszer történik. |
| CQ +4 mellett teljes jogosult shore leave-nap | CQ +5; következő azonos nap nem emeli +6-ra. A legkevesebb pihenőt kapó matróz jogosultsága számít. |
| Tréningbónusz +2, hét teljes nap drill nélkül | A tréningbónusz +1-re csökken; az alap-CQ nem csökken emiatt. |
| D = 10 nap, Careful / Fast | 12,5 nap és 1 check / 9 nap és 3 check. Nem a tempóval módosított időből indul a darabszám. |
| Sea Roll 16 és két navigációs próba az első öt napban | Mindkét próba ugyanazt a +4 DC-módosítót használja; a két próba között nincs kötelező új Sea Roll. |
| CQ −3, egyéb navigációs módosító 0 | A felezett hozzájárulás −2, nem −1. |
| Étel az utazás közepe előtt lejár | A fedezet-előrejelzés hiányt jelezhet akkor is, ha az összes adag / napi igény látszólag elég. A lejárt maradék kidobásig teher. |
| Voyage lezárása vagy draft mentése | Nem fogy el a becsült hátralévő idő készlete, és nem törlődik az előzmény. |
| Popup megszakítása / dupla végrehajtás | Megszakításkor nincs változás; ugyanaz az elfogadott művelet egyszer könyvelődik. |
| Két kliens ugyanazt a készletet módosítja | Nincs csendes felülírás, negatív készlet vagy duplán felhasznált akció. |
| Review undo egy friss készletműveletre | Előnézet után a kapcsolódó készlet és tömeg együtt áll vissza, az eredeti log megmarad. Későbbi függő változás nem íródik felül csendben. |

## 14. Határok és GM-re bízott kérdések

### 14.1. A jelen feladat nem igényli

- Publikus termék, külön webes szolgáltatás, felhasználói regisztráció vagy több kampányt kiszolgáló adminfelület.
- Ivóvíz-menedzsment vagy vízhez kapcsolódó új panel.
- Utazási térképes hajókövetés, automatikus útvonaltervezés vagy önálló battlemap-motor.
- Önálló regionális piacszimulátor, kereskedelmi AI, upgrade-shop, salvage-minijáték vagy automatikus NPC-specialista generálás. A már meglévő vásárlás, javítás, rakomány és hajóstatisztika adatai természetesen rögzíthetők.
- Minden normál D&D-karakterakció automatizálása. A modul a hajókezelést és a kapcsolódó elszámolást segíti.

### 14.2. A szabályzat által is GM-re hagyott elbírálások

A modul tegye áttekinthetővé és naplózhatóvá ezeket; ne találjon ki helyettük új szabályt:

| Kérdés | GM feladata |
| --- | --- |
| Hallótávolság, tiszti irányítás, matrózok odaérkezése | Mely fegyverek/rendszerek irányíthatók együtt, és mikortól használható az új beosztás. |
| Egyedi hajóigények | A statblock általános alapoktól eltérő állomásigénye és akcióküszöbe. |
| Navigációs következmény | A kiszámolt súlyossághoz tartozó konkrét késés, sérülés, veszély vagy lehetőség. |
| Szivárgás keletkezése, rakomány veszélye | Az esemény létrejötte és egyedi következménye. |
| Egyedi Damage Control | A célprogressz és saját következmény; nincs forrás nélküli általános CQ-képlet. |
| Javítóanyagok és munka | Tényleges anyag, ár, részmunka kerekítése, sikertelen/tengeri munka felhasználása, bérelt javítók és 0 HP-s kikötői javíthatóság. |
| CQ-esetek | Átfedő veszteségi büntetés és tréning közbeni CQ-sávváltás. |
| Grappling Bolt / Grapeshot Sails ellen | Megkapaszkodás és kötélhatás / vitorlákra alkalmazott konkrét eljárás. |
| Footprint, pivot és rendhagyó manőver | Hajónként állandó geometria, illetve az egyedi helyzet megengedhetősége. |

### 14.3. Opcionális étel- és alkoholhatások

A könyv Magical Food és Alcohol szabályai opcionálisak; az ivóvíz kihagyása nem kapcsolja be őket automatikusan. Külön új tab nem kell hozzájuk. Ha a kampány alkalmazza őket, a Rations-fogyasztás és a CQ-hatásnyilvántartás részeként, GM által követhetően kezelhetők:

- **Magical Food:** a második ilyen naptól napi Cook’s Utensils-próba, DC 13, utána naponként +2 DC. Sikertelen próba −1 base CQ; a 3., 6., 9. stb. mágikus étkezési napon további automatikus −1 base CQ. Egy normál ételes nap szüneteltet, két egymást követő normál nap nullázza a sorozatot.
- **Alcohol:** matrózonként 1 / 2 / 3 / 4+ adag → effective CQ +1 / +2 / −1 / −2, három napra. Egy adag 0,5 l sör vagy 0,05 l tömény. Pozitív hatáshoz legalább +3 base CQ kell. Új fogyasztás felülírja az aktív alkoholmódosítót és újraindítja annak idejét; nem korlátlanul összeadódó bónusz.

### 14.4. Megvalósítási szabadság

Az agent önállóan döntsön a belső szerkezetről, a Foundry-verzióhoz és a meglévő projekthez illő integrációról, az újrafelhasználható felületi elemekről és a szükséges ellenőrzések technikájáról. A meglévő fejlesztési környezetet és projektkonvenciókat előbb vizsgálja meg. A specifikáció nem ír elő frameworköt, adattárolási sémát vagy új háttérszolgáltatást.

Külön kell kezelni a könyvben rögzített játékszabályt, a fent jelzett felületi működési pontosítást és a GM eseti elbírálását. A mintaképek kedvéért egyikből sem lehet észrevétlen új kampányszabályt csinálni.
