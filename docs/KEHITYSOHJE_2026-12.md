# Marina-app: kehitysohje lähdeaineiston pohjalta

> Viety Claude Docista "Venesatamien suunnitteluohjeet – soveltuvuus Suomeen" 2026-12-18 (https://claude.ai/artifact/VMNAuJygnGnCHG98Ywc9Xy). Laatija: omistaja (Vili) ja Claude. Lähdetila 2026-12-17.
> Taustahavainnot, lähteiden laatuarvio ja vertailutaulukko: [OHJEVERTAILU_2026-12.md](OHJEVERTAILU_2026-12.md).

## Tarkoitus ja käyttö Claude Codessa

Tämä tiedosto muuttaa tiedoston OHJEVERTAILU_2026-12.md havainnot Marina-appin muutoksiksi. Merkittävin uutuus: omistaja toimitti 2026-12-17 kopion **AS 3962:2020** -standardista. Sovelluksen `as3962.ts` perustuu yhä vuoden 2001 painokseen (D42, RESEARCH §11), mutta `mooring.ts` viittaa jo vuoden 2020 taulukoihin. Editiot ovat siis sekaisin.

Käytä tätä näin:

1. Lue ensin repon `CLAUDE.md`, `docs/HANDOFF.md`, `docs/DECISIONS.md` ja `docs/RESEARCH.md` kuten aina.
2. Tee kohdan “AS 3962-2001 → 2020” muutokset ensin. Ne ovat pieniä, testattavia ja korjaavat vanhentuneita lukuja.
3. Ota kohdan “Uudet tarkistukset” rivit yksi kerrallaan prioriteettijärjestyksessä. Jokainen on oma vaiheensa: testit, commit ja DECISIONS-merkintä.
4. Kysy omistajalta kohdan “Omistajan päätettävät kysymykset” asiat ennen kuin oletus muuttuu.

Noudata projektin sääntöjä: UI englanniksi ja keskustelu suomeksi. Pituudet metreinä yhdellä desimaalilla, aallonkorkeudet kahdella (D54). Jokaiselle arvolle merkitään lähde (URL ja lukupäivä) tai merkintä “Assumption”. Vaatimustenmukaisuutta ei koskaan väitetä. Seuraavat vapaat numerot ovat **D72, I133 ja U44**, ellei repoon ole tullut uusia merkintöjä 2026-12-04 jälkeen.

AS 3962:2020 -kopiota ei tallenneta repoon (sama käytäntö kuin D42:ssa). Koodiin ja dokumentteihin merkitään vain kohtanumerot, lukuarvot ja lyhyet lainaukset. Taulukoita ei kopioida kokonaisina dokumentteihin, ainoastaan ne arvot, joita koodi tarvitsee.

## Sovelluksen nykytila

Sovellus on kaukana alkuperäisestä v1-speksistä. Siinä on layout-generaattori, aalto- ja ankkurointimitoitus, kustannusarvio, raportit ja Helsingin karttarajapinnat. Testejä on 619 (HANDOFF 2026-12-01). Lähteenä on mainin commit c8eee52 (2026-12-04, PR #11).

| Alue | Toteutus (tiedosto) | Nykyinen lähdepohja | Aukko tämän aineiston valossa |
| --- | --- | --- | --- |
| Layoutin geometria | `patterns/` (finger, yBoom, sternBuoy, mixed), strategiat E ja F | DBW 2005 (väylä 1,75L), Marinetek-tuotteet, Båtunionen | Ei olennaista aukkoa |
| Ohjeelliset tarkistukset | `as3962.ts`, `dbw2005.ts`, `as3962Notes.ts` | **AS 3962-2001**, DBW 2005 | Vuoden 2020 arvot puuttuvat (taulukot 3.1, 3.3–3.5, kohdat 3.1.1 ja 3.3.2) |
| Ankkurointi ja kuormat | `mooring.ts`, `anchoring.ts`, `anchorChoice.ts` | Omistajan speksi, AS 3962:2020 taulukot 4.3–4.5, kohdat 4.2 ja 4.8 | Kiinnittymiskuorma TODO (4.9), jää vain raportoidaan |
| Aallot | `waves.ts`, `fetchRays.ts`, `wind.ts` | CEM II-2, AS 3962-2001 taulukko 4.2, ERA5 ja FMI | Taulukon 4.2 arvot ovat 2020-versiossa samat; viite päivitettävä |
| Vedenkorkeus | `waterLevels.ts` | FMI- ja SYKE-päiväarvot → HW, MHW, MW, MNW, NW | Ei toistuvuustasoja (1/50, 1/100) eikä merenpinnan nousua |
| Varusteet | `equipment.ts` | Top Marine: tikkaat 40 m, pelastuspylväät 80 m | Merenkulkulaitoksen 3/2007 ohje nyt luettu: tikkaat 25 m, pelastusvälineet ja sammutin enint. 50 m |
| Syvyys | `depth.ts`, `siteDepth.ts` | EMODnet, SYKE | Ei aukkoa |
| Kustannus ja BOM | `bom.ts`, `costModel.ts`, `data/hinnasto.xlsx` | Toimittajahinnastot | Paaluankkurin hinta puuttuu (HANDOFF) |
| Helsingin data | `helsinki.ts`, `vectorTiles.ts` | kartta.hel.fi WMS/WFS, CC BY 4.0 | HRI:n turvalliset rakentamiskorkeudet ja suurimmat aallonkorkeudet käyttämättä |
| Talvi | D17: ponttonit vedessä talven yli; `iceLineLoad` vain raportoidaan | RIL 201-3-2013 (maksullinen, ei käytetty) | Väyläviraston 86/2023 julkinen jääkuormaselvitys käyttämättä |

## AS 3962-2001 → 2020: koodin päivitystarpeet

Vuoden 2020 painos muuttaa viittä `as3962.ts`:n arvoa. Suurimmat muutokset: käyntisillan yleinen kaltevuus tiukkenee (1:3,5 → 1:4), syväystaulukko saa 95 %:n sarakkeen ja esteettömyydelle tulee omat arvot. Arvot on tarkistettu omistajan toimittamasta AS 3962:2020 -kopiosta.

| AS 2020 kohta | Koodi nyt (`as3962.ts`, 2001) | AS 3962:2020 | Ehdotettu toimenpide |
| --- | --- | --- | --- |
| 3.6.1, taulukko 3.4 | `gangwayClearWidth`: ≤ 2 → 0,7; ≤ 10 → 0,9; ≤ 60 → 1,2; ≤ 120 → 1,5; muuten 1,8 m | yleinen: ≤ 10 → 1,0; 11–60 → 1,2; 61–120 → 1,5; > 120 → 1,8 m. Esteetön: 1,2 / 1,2 / 1,8 / 1,8 m | Päivitä taulukko; lisää parametri `accessible` (oletus false). Vaikuttaa BOM:n käyntisiltavalintaan (I118) |
| 3.5.2, taulukko 3.3 | `walkwayMinWidth`: 1,5; > 100 m → 1,8; > 200 m → 2,4 m | jaottelu primary/secondary. Yleinen primary < 200 m 1,5, > 200 m 2,4; secondary 1,5 / 1,8. Esteetön primary 1,8, secondary 1,5 (< 200 m) | Laituri, jossa on venepaikkoja = secondary; access pontoon = primary (määritelmät 1.3.37.1–2). 100 m:n porras poistuu |
| 3.5.2 | – | primary-laiturin vapaa leveys ≥ siihen liittyvän käyntisillan vapaa leveys | Uusi tarkistus: access pontoon ≥ `gangwayClearWidth(served)` |
| 3.6.2.2, taulukko 3.5 | `GANGWAY_MAX_SLOPE = 1/3.5` (yksityinen 1:3) | yleinen 1:4 vedenkorkeudella CD. Esteetön 1:14 ≥ 80 % ajasta ja 1:8 ≤ 20 % ajasta, käyntisilta enintään 25 m | Vaihda 1/4; viesti ilman yksityisen 1:3:a. Esteettömän ehdon aikaosuudet lasketaan FMI-aikasarjasta (backlog B3) |
| 3.2, taulukko 3.1 | `YACHT_DRAUGHT` 8 m 1,5 … 50 m 4,2 (2001) | purjeveneet, keskiarvo: 8 m 1,3; 10 m 1,6; 12 m 1,8; 15 m 2,2; 20 m 2,6; 25 m 2,8; 30 m 3,4; 35 m 3,8; 40–50 m 4,2. 95 %: 1,5; 1,8; 2,4; 2,8; 3,5; 3,9; 4,3; 5,0; 5,8. Lisäksi moottoriveneiden ja monirunkoisten sarakkeet | Kaksi taulukkoa ja valinta “average” / “95th percentile”. Oletusta ei valita omistajan puolesta (kysymys K1) |
| 3.3.2 | `allowance`: +1,0 m (≤ 20 m), +1,5 m (> 20 m) sekä yksi- että tuplapaikoille | tuplapaikka: +1,0 m (≤ 20 m), +1,5 m (20,1–30 m), +2,0 m (30,1–50 m). Yksi paikka: +1,0 / +1,5 m | Erota yksi- ja tuplapaikan lisäys; vaikuttaa vain yli 30 m veneisiin |
| 3.3.2 | – | kylkipaikoilla veneiden väli väh. 0,2L, suositus 0,25L | Kylkipaikka on roadmapilla (HANDOFF 8); ota tämä sen säännöksi |
| 3.1.1.3 | viesti: “30 m or 6 B, whichever is the minimum” | “whichever is the greater” | Korjaa viestin sanamuoto (2001-tulkinta oli virheellinen tai painos erosi) |
| 3.1.1.2 | vain minimi max(20; L+2; 5B) | lisäksi aallonmurtajan kohdalla kapeneva osa ≥ max(15 m; 3B); alitus → “Narrow Channel” -kyltti | Lisää info-huomautus, kun sisääntulo on aallonmurtajan kohdalla |
| 3.5.4 | sormi 900 / 600 mm | sama (standardissa kirjoitusvirhe “0.9 mm”) | Ei muutosta; päivitä viite |
| 4.8.2.1, taulukko 4.2 | `waves.ts`: “AS 3962-2001 Table 4.2” | arvot samat; lisäksi enimmäisaallon raja 1,5 × kohtuullisen tason Hs | Päivitä viite 2020:een; lisää Hmax-huomautus |
| 4.8.2.3 | D59: 2 kN/m skaalataan 0:sta (Hm0 ≤ 0,3 m) täyteen (≥ 0,6 m) | 2020 vahvistaa muotoon “shall”: kaikki kelluvat osat mitoitetaan vähintään 2 kN/m:lle taulukon 4.2 aaltokriteereillä | Skaalaus on oletus, joka alittaa standardin minimin pienillä aalloilla. Näytä ero raportissa (kysymys K2) |
| Otsikkokommentti | “superseded by AS 3962:2020, which was not available” | 2020 on nyt käytettävissä | Uusi D-merkintä (D72) D42:n jatkoksi |

Taulukon 3.1 arvot on tarkistettu standardin sivun 18 kuvasta. Taulukon 95 %:n sarakkeen arvot ovat järjestyksessä 8, 10, 12, 15, 20, 25, 30 ja 35 m, ja 40–50 m:n veneillä arvo on 5,8.

## Uudet tarkistukset ja tiedot: priorisoitu backlog

Korkein prioriteetti on talvi ja turvallisuusvarusteet. Niistä on nyt suomalaiset julkiset lähteet, ja ne vastaavat HANDOFFin avoimeen kysymykseen 3 (tikasväli). Kaikki rivit ovat ohjeellisia huomautuksia samassa mallissa kuin `as3962Checks`: ne eivät muuta layoutin statusta.

| ID | Muutos | Tiedostot | Lähde | Prioriteetti |
| --- | --- | --- | --- | --- |
| B1 | Merenkulkulaitoksen ohje varusteiden oletukseksi tai vaihtoehdoksi: tikkaat 25 m välein, kun vesi on yli 1 m tai ponttonin kansi yli 30 cm vedestä. Pelastusrengas (25 m heittoliina) ja haka (≥ 2 m) enintään 50 m kustakin venepaikasta. Jauhesammutin ≥ 6 kg (43A 233BC) enintään 50 m. Yli 25 paikkaa tai yli 50 m kiinnityspituutta: ≥ 2 sammutinta, ja jos palokunnan saapumisaika ylittää 10 min, lisäksi 12 kg sammuttimet ja paloposteja. Yli 100 m laiturit: kiinteä vesijohto. Pelastussuunnitelma, kun yli 100 paikkaa tai yli 200 m laituria. | `equipment.ts`, `bom.ts`, raportti | Merenkulkulaitos 3/2007 | Korkea |
| B2 | Jäätiedot (ei mitoitusta): käyttäjä syöttää jään paksuuden h. Sovellus näyttää paalukohtaisen pystykuorman P = h² MN (h metreinä) ja termisen jäänpaineen vertailuarvon 50–100 kN/m. Varoitus D17:n tilanteessa (ponttonit vedessä). | `anchoring.ts`, `mooring.ts` (`iceLineLoad`), raportti | Väylävirasto 86/2023; FMI jäätalvet | Korkea |
| B3 | Esteetön käyntisilta: aikaosuudet FMI-päiväarvoista (≥ 80 % ajasta 1:14, ≤ 20 % ajasta 1:8, pituus ≤ 25 m). 200 mm reunakoroke, jos kaltevuus ylittää 1:12 ja reuna on alle 6 m päässä. Esteetön paikka enintään 200 m maihinnoususta. | `as3962.ts`, `waterLevels.ts` | AS 3962:2020 3.5–3.8 | Keskitaso |
| B4 | Vedenkorkeuden toistuvuustasot (1/50, 1/100) vuosimaksimeista. `characteristicLevels` laskee vuosimaksimit jo, joten toistuvuustasojen sovitus (esim. Gumbel, Assumption) on pieni lisäys. Vertailu FMI:n ja tutkimuksen julkaisemiin tasoihin. | `waterLevels.ts` | AS 3962:2020 4.1 ja 4.14; FMI | Keskitaso |
| B5 | Paalujen korkeus: ohjauspaalut ja sormien päätypaalut vähintään 1/100-tasoon + aaltoilu + merenpinnan muutos käyttöiän (≥ 25 v) aikana. Muuten ponttonin kiinnitys paaluihin. | `anchoring.ts`, BOM (paalun pituus) | AS 3962:2020 4.14, 4.16 | Keskitaso |
| B6 | Kiinnittymisenergia: nopeus ≥ 0,3 m/s (25–34 m 0,2; > 34 m 0,15), neljännespiste ja taulukon 4.6 uppoumat. Raportoidaan energiana; ekvivalentti staattinen kuorma käyttäjältä (`extraStatic_kN`). Epäkeskisyyskerroin on Assumption, koska AS ei anna sitä. | `anchoring.ts` (TODO 4.9) | AS 3962:2020 4.9 | Keskitaso |
| B7 | Venepaikan leveyden valinta: AS 2020 taulukon 3.2 leveydet (95 %:n veneet) ovat oletusveneluokkia leveämmät, esim. 7 m 3,2 vs. 2,5 m ja 12 m 4,3 vs. 3,5 m. Tarjoa esiasetus ja huomautus. | `defaults.ts`, UI-veneluokat | AS 3962:2020 taulukko 3.2 | Keskitaso |
| B8 | Helsingin HRI-aineisto: turvalliset rakentamiskorkeudet ja suurimmat arvioidut merkitsevät aallonkorkeudet (FMI 2019) vertailuksi omaan aaltoarvioon. Tasonimet tarkistetaan kartta.hel.fi:n WFS-palvelusta. | `helsinki.ts`, Waves-paneeli | HRI / FMI | Keskitaso |
| B9 | Palovesi: letkukelat enintään 30 m välein, letku enintään 36 m, ≥ 2 kelaa jokaisesta paikasta, ensimmäinen rannan puolella. Hydrantit ≥ 8 paikan satamaan, hälytin yli 30 paikan satamaan. Uusi varustetyyppi `hoseReel`. | `equipment.ts` | AS 3962:2020 6.2 | Matala–keskitaso |
| B10 | Kelluvuus- ja vakavuushuomautus tuotetiedoista: kelluvuuskuorma 3,0 kPa ja reservikelluvuus ≥ 50 mm, vakavuuskuorma 2,0 kPa. Soutu- ja laskuponttoneille 1,0 kPa ja 125 mm. Vaatii tuotteen kantavuustiedon (Premier 5,6 kN/m²). | `catalog.ts`, `as3962.ts` | AS 3962:2020 4.7, 4.13 | Matala |
| B11 | Palvelut BOM:iin ja raporttiin: pistorasiat venepaikan pituuden mukaan (taulukko 6.3, Overseas-sarake), vesi ¾" ≤ 25 m ja 1" > 25 m, WC 1 / 40 paikkaa, autopaikat 0,25 / venepaikka (DBW 0,60). | `bom.ts`, raportti | AS 3962:2020 6.6–6.10, 8.2.2 | Matala |
| B12 | Oletusveneluokat alueen venekannasta: Traficomin vesikulkuneuvokanta alueittain ja pituusluokittain (PxWeb, 2019–2026). Rekisterissä ovat vain yli 5,5 m veneet ja yli 15 kW moottorilla varustetut. | `defaults.ts` tai tuontityökalu | Traficom | Matala |
| B13 | Väylähuomautukset: monirunkoisia yli 25 % tai virtaus yli 0,5 m/s → levennettävä. | `as3962.ts` | AS 3962:2020 3.1.2 | Matala |

Ei suositella nyt: seaflex- tai elastisen kiinnityksen mitoitus Ayyadin (2022) artikkelin perusteella. Se kaipaa valmistajan tietoja, koska artikkelin säännöt (esim. ankkurin massa = kumien lukumäärä × 1 t) ovat perustelemattomia.

## Suomalaiset lähtötiedot sovellukseen

Näillä arvoilla voi testata ja kalibroida uusia tarkistuksia Helsingin kohteissa. Jokaisella on julkinen lähde, ja ne luettiin 2026-12-17. Korkeusjärjestelmä on mainittu, kun lähde sen kertoo.

| Suure | Arvo | Lähde | Käyttö sovelluksessa |
| --- | --- | --- | --- |
| Helsingin mareografin ääriarvot | +151 cm (9.1.2005), −94 cm (6.2.2026) | [FMI Sea records](https://en.ilmatieteenlaitos.fi/sea-records) | Testitapaus `anchoringLevels`ille ja käyntisillan kaltevuudelle |
| Merivesivaroitusten kynnykset, Helsinki | teoreettiseen keskiveteen: −60 / +80 / +115 / +130 cm; N2000: −39 / +101 / +136 / +151 cm | [FMI Warnings on the sea water level](https://en.ilmatieteenlaitos.fi/warnings-on-the-sea-water-level) | Käyttötilanteiden tasot (käyntisilta, sähkö) |
| Toistuvuustasot, Helsingin mareografi | 1/50: 1,80 m (2017), 1,92 m (2050), 2,87 m (2100); 1/100: 1,87 / 2,00 / 2,95 m | [Leijala ym. 2018, NHESS 18, taulukko 2](https://nhess.copernicus.org/articles/18/2785/2018/nhess-18-2785-2018-t02.pdf) | B4:n vertailuarvot ja B5:n paalukorkeus. Korkeusjärjestelmä ja skenaario tarkistettava artikkelista ennen käyttöä |
| Alin suositeltava rakentamiskorkeus, Helsinki | 280 cm (N2000) | [FMI Minimum elevations](https://en.ilmatieteenlaitos.fi/minimum-elevations-for-foundations-on-the-coast) | Maarakenteiden (huolto, sähkökeskukset) vertailutaso; ei koske kelluvia laitureita |
| Suurin mitattu merkitsevä aallonkorkeus Helsingin edustalla | 5,2 m (2001 ja 2012) | [FMI Wave height records](https://en.ilmatieteenlaitos.fi/wave-height-records-in-the-baltic-sea) | Avomeren yläraja aaltoarvion järkevyystarkistukseen |
| Kiintojään suurin paksuus Suomenlahdella, leuto talvi 2022/23 | 10–40 cm | [FMI jäätalvi 2022/2023](https://en.ilmatieteenlaitos.fi/ice-winter-2022-2023) | B2:n oletuspaksuuden vaihteluväli (ankara talvi voi olla paksumpi) |
| Pystysuora jääkuorma paalulle | P = h² MN; täysi kuorma noin 0,2–0,3 m vedenkorkeusmuutoksella | [Väylävirasto 86/2023](https://www.doria.fi/bitstream/10024/188239/1/vj_2023-86_978-952-405-132-3.pdf) s. 22 | B2. Esimerkki: h = 0,4 m → 0,16 MN eli 160 kN paalua kohden |
| Terminen jäänpaine | 50–100 kN/m (sillanpilareiden ohjearvot) | Väylävirasto 86/2023 s. 49 ja 54 | B2:n vertailuarvo, ei laiturin mitoitusarvo |
| Jääolojen trendi | ankarat jäätalvet harvinaistuvat; jää ohenee mutta liikkuu enemmän | Väylävirasto 86/2023 s. 16 | Raportin teksti talvivaihtoehdoista |
| Venesatamien turvallisuusvarusteet | ks. B1 | [Merenkulkulaitos 3/2007](https://www.doria.fi/handle/10024/141996) | B1; vastaa HANDOFFin kysymykseen 3 |
| Helsingin turvalliset rakentamiskorkeudet ja aallonkorkeudet | paikkatietoaineisto, CC BY 4.0 | [HRI](https://hri.fi/data/en_GB/dataset/07d62438-a279-4475-ab8d-479c1eb3d4b5) | B8 |
| Venekanta alueittain ja pituusluokittain | PxWeb-taulukko 2019–2026 | [Traficom PxWeb 070\_vesku\_tau\_107](https://trafi2.stat.fi/PXWeb/pxweb/en/TraFi/TraFi__Vesiliikenne/070_vesku_tau_107.px/) | B12 |
| Helsingin venepaikkojen leveydet | 2,50 / 3,00 / 3,50 / 4,00 / 4,50 m; aisa-, poiju- ja paaluperäpaikat | [hel.fi](https://www.hel.fi/fi/uutiset/venesatamissa-viela-vapaita-venepaikkoja) | Vertailu layoutin paikkaleveyksiin; mahdollinen “Helsinki”-esiasetus |

Jos sovellus tai kehitysskriptit hakevat suoraan palvelimilta `nhess.copernicus.org`, `trafi2.stat.fi` tai `en.ilmatieteenlaitos.fi`, ne on lisättävä ympäristöön.

## Omistajan päätettävät kysymykset

Neljä ensimmäistä muuttavat oletustuloksia, ja ne kannattaa ratkaista ennen B1:tä ja B2:ta. Claude Code kysyy ne omistajalta eikä valitse itse.

1. **K1 Syväys:** käytetäänkö taulukon 3.1 keskiarvoa vai 95 %:n saraketta? AS 3.2.3 vaatii, ettei syvimmässäkään venepaikkaa käyttävässä veneessä pohja kosketa, mikä puoltaa 95 %:a. Ero 12 m veneellä on 0,6 m.
2. **K2 Aaltokuorma:** pidetäänkö D59:n skaalaus (0 kN/m, kun Hm0 ≤ 0,3 m), vaikka AS 2020 4.8.2.3 vaatii kaikille kelluville osille vähintään 2 kN/m? Vaihtoehdot: (a) skaalaus säilyy ja raportti kertoo eron, (b) 2 kN/m aina, kun suunnasta on avovesimatkaa (D45:n alkuperäinen tulkinta).
3. **K3 Varusteet:** tuleeko oletukseksi Merenkulkulaitoksen 3/2007 ohje (tikkaat 25 m, pelastusvälineet ja sammutin enintään 50 m) vai Top Marinen 40 / 80 m? Ohjeen voimassaolo kannattaa varmistaa Traficomilta, mutta se on ainoa löydetty suomalainen viranomaisohje.
4. **K4 Talvi:** jääkö D17 (ponttonit vedessä) oletukseksi? Lisätäänkö rinnalle vaihtoehto “nostetaan talveksi”, joka poistaa jäävaroituksen ja lisää noston kustannuksen?
5. **K5 Esteettömyys:** mallinnetaanko esteettömät venepaikat? Silloin niille tulisi lukumäärä (DBW taulukko B-9), sijainti enintään 200 m maihinnoususta, leveämpi laituri ja käyntisillan 1:14-ehto.
6. **K6 Veneiden leveys:** käytetäänkö nykyisiä oletuksia, AS 2020 taulukon 3.2 leveyksiä vai Traficomin venekannasta johdettuja arvoja?
7. **K7 Laiturityypit:** sopiiko jako, jossa venepaikalliset laiturit ovat secondary walkway -laitureita ja access pontoon on primary?

Avoin aiemmasta (HANDOFF, kysymys 1): 30 s mitoitustuulen muunnos. AS 2020 4.8.3.1 antaa vain Australian kuormastandardiin sidotun ohjeen. Huomautuksen mukaan maastoluokassa 2 tunnin keskituuli on 10 m korkeudella 0,6 × puuskanopeus, eikä se ratkaise suomalaista muunnosta.

## Valmis tehtävänanto Claude Codelle

Kopioi alla oleva uuden istunnon ensimmäiseksi viestiksi ja liitä AS 3962:2020 -PDF istuntoon. Tehtävänanto rajaa työn vaiheisiin 0–3 ja jättää muut backlog-rivit omistajan päätöksen varaan.

```markdown
Jatketaan Marina-app-projektia (repo vitu-cpu/marina-app). Lue ensin CLAUDE.md,
docs/SPEC.md, docs/DECISIONS.md, docs/RESEARCH.md ja docs/HANDOFF.md. Keskustele
suomeksi, UI pysyy englanniksi. Aloita mainista uuteen haaraan.

Lähtöaineisto: docs/KEHITYSOHJE_2026-12.md ja docs/OHJEVERTAILU_2026-12.md (2026-12-17). Liitteenä on AS 3962:2020, jonka
omistaja toimitti. Älä tallenna sitä repoon; merkitse vain kohtanumerot, arvot ja lyhyet
lainaukset (kuten D42).

Vaihe 0: Kirjaa D72: AS 3962:2020 korvaa 2001-painoksen viitteenä (D42:n jatko).
Lisää RESEARCH.md:hen §11b (2001 → 2020 -erot) ja §15b (Merenkulkulaitos 3/2007,
Väylävirasto 86/2023, FMI:n vedenkorkeus- ja jäätiedot; URL ja lukupäivä 2026-12-17).

Vaihe 1: Päivitä src/engine/as3962.ts kehitysohjeen taulukon
"AS 3962-2001 → 2020" mukaan:
- gangwayClearWidth (taulukko 3.4, yleinen ja esteetön)
- walkwayMinWidth (taulukko 3.3, primary/secondary)
- GANGWAY_MAX_SLOPE 1/4 (taulukko 3.5)
- syväystaulukot keskiarvo ja 95 % (taulukko 3.1); oletus odottaa omistajan vastausta K1
- tuplapaikan lisäys +1,0 / +1,5 / +2,0 m (3.3.2)
- sisääntulon suositusleveys "whichever is the greater" (3.1.1.3)
Päivitä myös waves.ts:n taulukon 4.2 viite. Lisää testit jokaiselle muuttuneelle arvolle
as3962.test.ts:ään. Kirjaa I133 alkaen.

Vaihe 2 (vasta omistajan vastauksen K3 jälkeen): B1, eli Merenkulkulaitoksen
varustevälit equipment.ts:ään vaihtoehdoksi tai oletukseksi, BOM ja raportti mukaan.

Vaihe 3 (vasta omistajan vastauksen K4 jälkeen): B2, eli jäätiedot ilman mitoitusta
(P = h² MN paalua kohden ja terminen paine 50–100 kN/m vertailuarvona), varoitus
raporttiin.

Kysy minulta ensin kysymykset K1–K7. Yksi vaihe kerrallaan: committaa ja pushaa, kun
npx tsc --noEmit, npx vitest run ja tarvittaessa npm run build && node e2e/smoke.cjs
menevät läpi. Älä koskaan väitä vaatimustenmukaisuutta. Päivitä lopuksi HANDOFF.md.
```
