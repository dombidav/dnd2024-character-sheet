# Echoes of Mystra Tweaks — funkcionális specifikáció

**Felhasználás:** kizárólag az Echoes of Mystra kampányban.  
**Célkörnyezet:** Foundry VTT v14, a kampány D&D 2024 / 5.5e világa és többszintes jelenetei.  
**Visszaellenőrzés:** a 2026. december 4-én elfogadott végső követelménylista alapján.  
**Célközönség:** a modult megvalósító coding agent.

## 1. Feladat és hatókör

Készíts egy kisebb, saját használatú Foundry-modult az alábbi funkciókkal. A dokumentum a felhasználói működést rögzíti; a low-level technikai döntések az agent feladatai. A modul nem új játékszabályokat vezet be, hanem a kampányban kívánt látás- és térképhasználatot biztosítja.

| Terület | Elfogadott cél |
| --- | --- |
| Shared Vision | A játékosok mindig a nem Hidden PC-k közös aktuális látóterét látják, kijelöléstől és a PC-k szintjétől függetlenül. |
| Visionforrások és GM-preview | A PC-k egyértelműen megadhatók; alapból csak PC kap látást, kézi NPC-kivétel megmarad. A GM külön bekapcsolt előnézetben ugyanazt a teljes közös látást kapja, mint a játékosok. |
| Ruler LOS | Aktív egyenes mérés közben valós idejű, falalapú LOS-visszajelzés és az első blokkolási hely jelölése. |
| Felfedezés | Observed / Explored / Unexplored megjelenítés és visszavonható, minden szintre érvényes `Explored region` jelenetkapcsoló. |

Az alapfunkciók korábbi felhasználói kérések. A preview-állapotjelzés, kilépőgomb, jelenetváltási reset, üresforrás-jelzés, egyértelmű PC-meghatározás, kézi NPC-kivétel, LOS-blokkolási jelölés és funkciónkénti kapcsolhatóság a végső elfogadás része. Ezek nem új, még jóváhagyásra váró ötletek.

A Ship Manifest hajólap és a külön mobil/desktop karakterlap saját specifikációval rendelkező más feladatok. Régebbi, külön Foundry-beállítási kérdésekből nem kell automatikusan további feature-öket építeni ebbe a modulba.

## 2. Fogalmak

| Fogalom | Jelentés |
| --- | --- |
| PC | A GM által játékoskarakterként megadott Actor/token. Nem azonos egy tetszőleges kijelölt vagy Friendly tokennel. |
| Visionforrás | Olyan token, amelynek ténylegesen használható saját látása van. |
| Shared Vision | A jogosult PC-visionforrások aktuális látótereinek uniója. Nem az egész jelenet felfedése. |
| Hidden | A Foundry rejtett-token állapota. Az ilyen PC nem osztja meg látását. |
| GM-preview | A GM saját kliensén kifejezetten bekapcsolt előnézet a játékosok teljes közös látásával. |
| LOS | A mérésben a látást blokkoló falak által megszakított vagy szabad geometriai látóvonal. |
| Observed | Jelenleg ténylegesen megfigyelt terület. |
| Explored | Ismert térképrész, amelyre jelenleg nincs aktuális látás. |
| Unexplored | Még nem ismert térképrész. |

**Fontos különbségek:** aktuális látás ≠ felfedezett térkép; token kijelölése ≠ GM-preview; vision megosztása ≠ Actor-hozzáférés; a mérő LOS-jelzése ≠ a célpont teljes D&D-s láthatóságának elbírálása.

## 3. Shared Vision a játékosoknak

### 3.1. Közös aktuális látás

Minden játékos ugyanazon jelenet nem Hidden PC-visionforrásainak egyesített aktuális látását kapja. Egy játékosnál sem szükséges a saját token kijelölése ahhoz, hogy ez működjön.

Az eredmény nem változhat pusztán attól, hogy a játékos:

- Nem jelöl ki tokent.
- Kijelöli a saját PC-jét.
- Több, általa irányítható tokent jelöl ki.
- Másik szinten lévő PC mellett marad kijelölve.

A falak, ajtók, fényviszonyok, látástávolságok és a token saját látási tulajdonságai továbbra is meghatározzák az egyes források tényleges látóterét. Ezekből az érvényes látóterekből készül az unió; a megosztás nem jelent falon átlátást vagy korlátlan látótávolságot.

### 3.2. Szintek és Hidden tokenek

A különböző szinteken lévő PC-k látása is része a közös rendszernek. Egy forrást nem szabad kizárni azért, mert másik szinten van, mint a kijelölt token. A többszintes jelenet saját megjelenítési és takarási szabályait azonban meg kell őrizni: a közös látás nem tesz minden fedélzetet átlátszóvá.

Hidden PC nem járul hozzá a játékosi közös látáshoz. A Hidden állapot megváltozásakor az eredmény frissüljön. A korábban ténylegesen megismert terület ettől még maradhat Explored; a Hidden PC nem szolgáltathat új aktuális megfigyelést.

Az ellenséges és más nem-PC tokenek ne váljanak automatikusan közös visionforrássá attól, hogy van saját látásuk. A GM számára látható Hidden NPC nem jelenhet meg a játékosi látásban pusztán azért, mert a GM látja.

A korábbi döntések nem írtak elő külön online/offline vagy harcképtelenségi szűrést. Ilyet ne vezessünk be észrevétlenül. A tényleges látásbeállítás és a Hidden-kizárás maradjon az alap.

### 3.3. Jogosultság

A közös látás **nem ad hozzáférést más játékos karakterlapjához**, nem ad Observer/Owner jogot, és nem ad tokenmozgatási vagy szerkesztési jogot. A játékos a saját jogosultságai szerint kezelheti az Actorokat akkor is, ha a csapat látóterét megkapja.

A hozzáférés nélküli karakterlap továbbra sem nyitható meg teljes statlapként. A megosztott látáshoz nem elfogadható megoldás az Actor-jogosultságok automatikus kibővítése.

### 3.4. Frissítés és üres állapot

A közös látás kövesse a forrástokenek mozgását, szintjét, létrehozását/törlését, Hidden- és látásállapotát, valamint a releváns jelenetváltozásokat. A játékosnak ne kelljen újratöltenie az oldalt vagy kijelölnie egy másik tokent a frissítéshez.

Ha nincs használható közös visionforrás, jelenjen meg a **`No shared vision available`** jelzés. Ettől ne váljon a teljes térkép Observeddé. Az egyébként ismert részek az érvényes Explored/Unexplored megjelenítést kövessék.

## 4. PC-meghatározás és alapértelmezett vision

A GM számára legyen egyértelműen megadható és ellenőrizhető, mely karakterek/tokenek számítanak PC-nek a modulban. A konkrét kezelőfelület és belső jelölés az agent döntése; nem szükséges ehhez külön nagy adminisztrációs felület.

Alapból csak a PC-k kapjanak visiont. A nem-PC-khez a GM kézzel engedélyezhet saját látást, és ezt a modulnak meg kell őriznie. Egy manuálisan engedélyezett NPC-visiont ne kapcsoljon ki a modul minden rendernél, jelenetváltásnál vagy beállításfrissítésnél.

A visionnel rendelkező NPC ettől nem lesz PC, és nem kerül automatikusan a játékosok Shared Vision-forrásai közé. A PC-jelölés és a saját vision engedélyezése két külön fogalom.

A meglévő világ bekapcsolásakor ne legyen bejelentés nélküli, tömeges vision- vagy jogosultságfelülírás. A felhasználó által már beállított kivételeket meg kell különböztetni az új tokenekre alkalmazott alapértelmezéstől. A látótávokhoz és speciális érzékekhez a modul ne találjon ki saját kampányszabályt.

## 5. GM vision preview

### 5.1. Bekapcsolás

A GM alapból normál GM-nézetet használ. Sima tokenkijelölés ne kényszerítse játékosi látásra.

A preview két kifejezett belépési módja:

- **Ctrl+kattintás** PC-tokenre.
- **Bal alsó preview-gomb**, legalább egy kijelölt PC esetén.

**A GM előnézete pontosan ugyanazt a teljes közös látást mutatja, mint a játékosoké.** A forráskészlet az összes jogosult, nem Hidden PC, nem csak a kijelölt karakterek. Egy PC vagy több PC kijelölése nem szűkíti a preview látóterét. Ez a felhasználó legutolsó pontosítása.

A PC kijelölése és a Ctrl+kattintás a preview indításának kezelőfelületi része, nem forrásszűrő. A Ctrl+kattintás többes kijelöléssel való pontos együttműködéséről az agent válasszon következetes kezelést. A preview közbeni kijelölésváltás se változtassa meg a teljes csapatból számított közös látást, és egyszerű kattintás ne váljon rejtett preview-bekapcsolássá.

### 5.2. Aktív állapot és kilépés

Aktív preview esetén látszódjon:

- Hogy a GM jelenleg látáselőnézetben van.
- Hogy a játékosok teljes közös látását mutatja, és mely PC-k adják ezt a közös látást.
- Egy könnyen elérhető **`Exit vision preview`** gomb.

Kilépéskor visszaáll a normál GM-nézet. Jelenetváltáskor a preview automatikusan bezárul; az új jeleneten nem maradhat bent a korábbi jelenet előnézete. A funkció kikapcsolása is rendezett kilépést jelentsen.

Érvénytelen vagy üres forráskészletnél legyen egyértelmű jelzés; ne maradjon a GM észrevétlenül hibás látásállapotban. A preview ne használja a GM korlátlan látását játékosi visionforrásként.

### 5.3. Hatókör

A preview csak az azt használó GM saját megjelenítését érinti. Nem váltja át a játékosok nézetét, nem mozgat tokent, nem írja át annak szintjét, és nem ad másnak Actor-jogosultságot.

A preview a játékosok aktuális látását és az ahhoz tartozó Observed / Explored / Unexplored megjelenítést mutassa, a GM számára egyébként ismert Hidden tokenek nélkül. Ne a GM saját, korlátlan térképismeretét használja előzményként. Működési pontosítás: egy GM-előnézet puszta megnyitása ne könyveljen el új játékosi térképfelfedezést.

## 6. LOS-visszajelzés a mérőben

### 6.1. Mikor és mit vizsgálunk

A Foundry **egyenes mérőeszközének aktív használata közben** a modul valós időben vizsgálja az aktuálisan mért szakasz falalapú LOS-át. A mérés mozgó végpontját követve frissüljön az eredmény.

A vizsgálat a **jelenlegi szinten**, magasságvizsgálat nélkül történik. Nem kell 3D-s átlós látásellenőrzés különböző magasságok között; az ilyen helyzetet a GM bírálja el. Ez a korlátozás a mérőre vonatkozik, nem a normál tokenvision szintkezelésének kikapcsolására.

A geometriai vizsgálat a látást blokkoló falakat és azok érvényes állapotát veszi figyelembe, például a nyitott/zárt ajtót. Nem új harci szabályrendszer:

- Nem dönti el a sötétségből vagy látótávból eredő tényleges észlelést.
- Nem számol automatikusan D&D-fedezéket, támadási előnyt/hátrányt vagy találati esélyt.
- Nem módosítja a Foundry normál távolságmérését.
- Nem kell minden tokenpárra folyamatos ellenőrzést futtatnia.

Több szakaszból álló mérésnél az aktuális szakasz visszajelzése az elvárt működés. A korábbi szakaszok vagy egy teljes útvonal összesített taktikai minősítése nem külön elfogadott követelmény.

### 6.2. Vizuális jelzés

| Eredmény | Megjelenés |
| --- | --- |
| Szabad fal-LOS | A mérő normál megjelenése. |
| Fal blokkolja | Sárgás/borostyán vonal és **`Broken line of sight`** felirat. |
| Blokkolás helye | Kis jelölés az aktuális szakasz irányában elsőként elért blokkoló fal metszéspontján. |

A jelzés ne helyettesítse az eredeti távolságadatot. Egy felirat elég a változó eredményhez; egérmozgatásonkénti értesítés vagy chat-üzenet nem kell. A mérést befejezve vagy a funkciót kikapcsolva a kiegészítő vonaljelzés és marker tűnjön el.

A visszajelzés a mérő klienséhez tartozik, és az eredeti információs jogosultságokat megőrzi. Nem adhat egy játékosnak hozzáférést egyébként nem látható jelenethez vagy rejtett tokenhez. A fal-LOS ellenőrzése nem jelent GM-faleszközök megnyitását.

### 6.3. Teljesítmény

Csak aktív méréskor, az aktuális szakaszra szükséges munka történjen. A LOS-jelzéshez ne számoljuk újra a teljes jelenet vagy minden PC teljes visionjét. Inaktív mérőnél ne maradjon aktív, folyamatos LOS-szkennelés.

## 7. Observed / Explored / Unexplored

### 7.1. A három megjelenítési állapot

Roll20-szerű, egyértelműen megkülönböztethető térképállapotok szükségesek:

| Állapot | Battlemap megjelenése | Tokenek |
| --- | --- | --- |
| Observed | A közös aktuális látás szerint látható, normál megjelenés. | A normál láthatósági szabályok és Hidden-korlátozás szerint látszanak. |
| Explored | A megismert térkép szürkített overlayjel látható. | Nem látszanak; az állapot nem jelent aktuális megfigyelést. |
| Unexplored | Fekete; a battlemap nem látszik át. | Nem látszanak. |

A térképen ábrázolt falak, helyiségek és más tereprészletek Explored állapotban is felismerhetők maradnak. Ez nem jelenti a GM szerkesztési faleszközeinek vagy rejtett dokumentumainak megjelenítését.

Ha egy terület kikerül a közös aktuális látásból, de már ténylegesen ismert, Explored lesz. Nem jelenhetnek meg ott továbbra is az éppen máshol mozgó ellenfelek, és nem maradhat rajta friss tokenpozíció. Az aktuális látásba belépve a terület ismét Observed.

Az állapotok a jelenet és a megfelelő szint területére vonatkoznak. Egy földszinti tényleges felfedezés ne jelentsen automatikusan ugyanott lévő emeleti szobafelfedezést. A szinteken át megosztott valódi látás természetesen megismertté teheti azt a részt is, amelyet egy másik PC ténylegesen látott.

### 7.2. `Explored region` jelenetkapcsoló

A GM számára a jelenet beállításai között legyen **`Explored region`** opció. A neve ellenére ez a követelmény **a teljes jelenet területére és minden szintjére** vonatkozik. Nem kell hozzá kézzel rajzolt Region-poligon vagy minden szint külön manuális felfedése.

Bekapcsolva:

- A jelenet minden szintjének teljes területe legalább Explored.
- A közös aktuális látásba eső részek továbbra is Observed állapotúak.
- A többi rész szürkített térképként látszik, tokenek nélkül.
- Ez nem kapcsol korlátlan visiont, nem törli a falakat és nem mutatja meg az ellenfeleket a tényleges látáson kívül.
- A hatás a később belépő játékosokra, új felhasználóra és újracsatlakozáskor is érvényes; nem csak a kapcsolás pillanatában aktív kliensekre.
- A beállítás jelenetenként megmarad újratöltés és jelenetváltás után is.

### 7.3. Visszavonhatóság

A ténylegesen felfedezett térképet meg kell különböztetni a kizárólag az opció által ismertté tett területtől. A kapcsoló nem lehet egyszeri, visszafordíthatatlan teljes fog-felfedés.

Kikapcsolva:

- A játék során ténylegesen felfedezett részek megőrzik ismertségüket.
- Azok a részek is megmaradnak, amelyeket a PC-k a kapcsoló bekapcsolt állapota alatt valóban megfigyeltek.
- A kizárólag az opció miatt Explored részek visszaváltanak Unexploredra, ha aktuálisan sincs rájuk látás.
- Az aktuális látásba eső részek továbbra is Observed állapotúak.
- Nem történhet az egész jelenet valódi felfedezési előzményeinek törlése.

**Példa:** a csapat a kapcsoló bekapcsolása előtt ismerte az A szobát. A kapcsoló miatt a B és C szoba is szürkén láthatóvá válik. Ezután valóban belátnak B-be. Kikapcsoláskor A és B ismert marad, C visszafeketedik; ha valamelyikre még van aktuális közös látás, az Observed.

## 8. Kapcsolók, jogosultság és együttműködés

### 8.1. Funkciónkénti kapcsolhatóság

A nagyobb funkciók külön kapcsolhatók legyenek. A LOS-jelzés kikapcsolása például ne kapcsolja le a közös látást. Nem kell ehhez általános bővítményplatform vagy sok tucat finombeállítás.

| Beállítás / művelet | Érintett működés |
| --- | --- |
| Shared Vision | A játékosok közös aktuális látása. |
| PC-vision alapértelmezés | PC-k alapértelmezett visionje, a kézi nem-PC-kivételek megőrzésével. |
| GM-preview funkció | A preview-kezelőfelület elérhetősége. |
| GM-preview belépés/kilépés | Csak az adott GM pillanatnyi nézete. |
| Ruler LOS feedback | Az adott használat során megjelenő kiegészítő mérési visszajelzés. |
| Felfedezési megjelenítés | A háromállapotú térképkezelés. |
| Explored region | Az adott jelenet minden szintjének visszavonható ismertsége. |

A közös világviselkedést, a PC-forrásokat és a jelenetkapcsolót a GM kezeli. A preview és a mérés megjelenítése helyi kliensművelet; ezek ne kapcsolják át más résztvevők nézetét. A LOS-visszajelzéshez legyen külön kapcsoló. A megmaradó személyes kényelmi beállítások pontos elhelyezése az agent feladata.

### 8.2. Más modulokkal való viszony

A kampány már használt Foundry-beállításait és moduljait a megvalósítás előtt fel kell mérni. Ha ugyanazt a látás-/fog-feladatot más modul is végzi, a működés ne duplázódjon, és ne legyen két, egymással versenyző állapotforrás.

A specifikáció nem követeli meg egy régen javasolt Shared Vision vagy térképismeret-modul telepítését. Az agent használhat megfelelő meglévő képességet, ha az itt kért végleges viselkedést ténylegesen biztosítja. A megoldásnak a kampányban használt többszintes jelenetekkel kell együttműködnie; a konkrét integráció a telepített környezet alapján dől el.

A modulfunkció lekapcsolása rendezett legyen: a GM-preview bezárul, a LOS-jelölések eltűnnek, az Actor-jogok változatlanok maradnak, és a tényleges felfedezési előzmény nem sérül. Az `Explored region` mesterséges hatásának megszüntetése a 7.3. szakasz visszavonási szabályát kövesse.

## 9. Teljesítményi és kezelhetőségi elvárások

- A rendszer a releváns változásokhoz igazodva frissüljön. A mozdulatlan jelenet ne igényeljen folyamatos, teljes jelenetre kiterjedő vizsgálatot.
- Egy token kijelölése ne indítson szükségtelenül teljes újraszámolást, ha a közös látás forrásai és körülményei nem változtak.
- A ruler LOS csak aktív mérés alatt dolgozzon, és ne indítson teljes vision-újraszámolást.
- Több kliens jelenléte ne okozzon többszörös, egymást felülíró világmódosítást ugyanarra az eseményre.
- A GM-preview és LOS állapota rövid, jól olvasható angol feliratokkal jelenjen meg. Ne legyen egérmozdulatonkénti értesítési zaj.
- Jelenetváltás, újracsatlakozás és újratöltés után is konzisztens állapot jelenjen meg, kézi javító makró vagy oldalfrissítés nélkül.

Nem elvárás egy új vision-/fog-motor teljes megírása. A felhasználói követelmény a kívánt eredmény és a kis teljesítményterhelés; a megfelelő integráció, újrafelhasználás és belső szerkezet az agent döntése.

## 10. Elfogadási példák

Az alábbiak felhasználói ellenőrzési esetek. A technikai tesztek és ellenőrzés módját az agent választja meg.

| Eset | Elvárt eredmény |
| --- | --- |
| Két PC külön szobákban, játékosnál nincs kijelölés | Mindkét PC érvényes látótere része a közös látásnak. |
| A játékos kijelöli a saját PC-jét | Továbbra is a teljes csapat közös látását kapja. |
| Egy PC másik szinten van | Nem esik ki a közös visionforrások közül pusztán a szintje vagy a másik PC kijelölése miatt. |
| Egy PC Hidden lesz | Új aktuális látást nem oszt meg. A valóban megismert részek ismertsége megmarad. |
| NPC-nek a GM kézzel visiont engedélyez | A beállítás nem törlődik; az NPC nem lesz automatikusan PC vagy közös visionforrás. |
| Játékosnak nincs joga társa Actorához | A közös látást megkapja, de a másik teljes karakterlapját nem nyithatja meg és tokenjét nem irányíthatja. |
| Nincs jogosult visionforrás | `No shared vision available`; nincs korlátlan térképfelfedés. |
| GM simán kijelöl egy PC-t | Normál GM-nézetben marad, preview nem indul. |
| GM Ctrl+kattintással preview-t indít egy PC-n | Ugyanazt a teljes közös látást kapja, mint a játékosok, más nem Hidden PC-k látóterével együtt. |
| GM csak egy PC-t jelöl ki, majd a bal alsó gombot használja | A preview a teljes csapat Shared Visionjét mutatja. Nem az egy kijelölt PC saját látására szűkül. |
| GM több PC-t jelöl ki / preview közben vált kijelölést | A közös látás forrása továbbra is a teljes jogosult csapat. |
| GM preview aktív | Az állapot és a közös látás forrásai látszanak; van `Exit vision preview`. Hidden NPC nem látszik a GM többletjoga miatt. |
| GM kilép vagy jelenetet vált | Normál GM-nézet áll vissza, nem marad aktív régi preview. |
| GM preview megnyitása | A játékosok nézete és a világ tényleges felfedezési előzménye nem változik. |
| Mérőszakasz zárt, látást blokkoló falon halad át | Sárgás vonal, `Broken line of sight`, marker az első blokkoló falnál. |
| Ugyanaz az ajtó kinyílik | Ha más fal nem blokkol, ismét normál mérőjelzés jelenik meg. |
| Fal-LOS szabad, célterület sötét vagy messze van | A mérő nem jelenti ki, hogy a célpont ténylegesen észlelhető; nincs önálló sötétség-/látótáv-ellenőrzés. |
| Mérő kikapcsolva vagy mérés befejezve | Nincs extra marker és nincs folyamatos LOS-ellenőrzés. |
| Egy megfigyelt szobából minden PC kilép | A szoba szürke Explored; a benne lévő, már nem látott tokenek nem jelennek meg. |
| A csapat még sosem látott területe, Explored region kikapcsolva | Fekete Unexplored, battlemap és tokenek nélkül. |
| Explored region bekapcsolása | Minden szinten teljes ismert térkép; csak az aktuális közös látásban lévő részek Observedek és mutathatnak tokeneket. |
| Játékos a kapcsolás után csatlakozik először | Ugyanazt a jelenetszintű Explored region hatást kapja. |
| A/B/C szobás példa a 7.3. szakaszból | Kikapcsolás után A és B megmarad ismertnek, C visszaválthat Unexploredra. |
| Az opciót többször ki- és bekapcsolják | Nem vesznek el valódi felfedezések, és nem válik minden mesterséges felfedés visszafordíthatatlan történetté. |
| LOS funkció kikapcsolása | Shared Vision és az Explored region beállítás változatlanul működik. |

## 11. Az agentre bízott részletek

Az agent önállóan dönt a megvalósításról és a meglévő projekthez illő megoldásról, többek között:

- A PC-források kijelölésének egyszerű kezelőfelületéről és belső tárolásáról.
- A Ctrl+kattintás és a többes kijelölés következetes felületi együttműködéséről, a teljes csapatból számított preview változatlanul hagyásával.
- A gombok pontos megjelenéséről, az overlay árnyalatáról és a marker kialakításáról.
- A natív képességek és meglévő integrációk használatáról, frissítési mechanizmusról és állapotkezelésről.
- A mesterséges és valódi felfedezés megkülönböztetésének technikájáról, a visszavonhatósági követelmény betartásával.

Nem dönthet úgy megvalósítási egyszerűsítésként, hogy a GM preview csak a kijelölt PC-k látását mutatja, a Shared Vision Actor-jogokat ad, az Explored terület élő tokeneket mutat, vagy az Explored region kapcsoló törli a valódi felfedezést. Ezek a specifikáció lényegi követelményei.
