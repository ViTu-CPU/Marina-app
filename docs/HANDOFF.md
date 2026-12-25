# Jatko-ohje uudelle istunnolle (Marina-app)

Kopioi tämä uuden istunnon ensimmäiseksi viestiksi.

---

Jatketaan Marina-app-projektia (repo `vitu-cpu/marina-app`). Lue ensin `CLAUDE.md`,
`docs/SPEC.md`, `docs/DECISIONS.md`, `docs/RESEARCH.md` ja `docs/HANDOFF.md`. Keskustele kanssani
suomeksi, UI pysyy englanniksi.

## Haara ja julkaisu
Main sisältää kaiken D85:een asti (PR #13 yhdistetty 2026-12-21, julkaistu GitHub Actionsilla osoitteeseen
https://vitu-cpu.github.io/Marina-app/). Aloita uusi työ mainista uuteen haaraan. Istunto 2026-12-21
(ympäristö Marina-app) tarkisti mainin: `npx tsc --noEmit` ok, Vitest 688/688, `npm run build` ok,
e2e 23 vaihetta. (D82-kohdan "696/696, e2e 24" mitattiin ennen D83:n uudelleenpohjausta; D83 poisti
suomen testit ja e2e-vaiheen.)

## Kehitysehdotukset, 1. kierros (2026-12-22)
`docs/KEHITYSEHDOTUKSET.md` listaa 20 ehdotusta. Toteutettu haarassa `claude/admiring-fermi-y6konm`:
A1 (e2e ilman verkkoa, I134), A2 (aikarajatesti omaan tiedostoon, CI rinnakkain, I135), A6 (D86:n
jäännökset, I138), B9 (lauseke kerran, U44), B11 (muuttuneet syötteet bannerissa, U45), C13 (DXF käyttää
kustannusmallin ankkurointia, I136), C14 ensimmäinen askel ja D16 perusteltu tekemättä (I139), D15 (viennit
laiskasti, I137). Odottavat omistajan aineistoa tai linjausta: A3–A5, B7, B8, B10, C12, E17, E18.
Huom: tässä kontissa generoinnin e2e-aika on 1,4–2,4 s myös mainilla (kuorma), joten e2e:n 2 s:n raja
voi ylittyä satunnaisesti; aja uudelleen ennen kuin epäilet koodia.

## Omistajan avoimet tehtävät (2026-12-21, D84–D85:n jälkeen)
1. **Betonipainon pitomalli.** Nyt vain kitka Fh = (W' − Fv)·μ (speksi), ei upotusta. Aliprantis & Jarlgren 2026
   (Chalmers) käyttää Pearl Harbor -mallia (Lin & Nakamura 1993), mutta maaparametrit ja ηα puuttuvat eikä
   alkuperäistä lähdettä löytynyt: älä keksi lukuja. Lähteelliset vaihtoehdot: koheesiomalli (NCEL via PNNL 2009,
   tarvitsee kohteen Su:n) tai dokumentoitu kapasiteettikerroin (D64). Seuraavaksi: etsi Lin & Nakamura 1993 /
   NCEL-käsikirja tai pyydä omistajalta pohjatiedot.
2. **Raportin uudistus: tehty 2026-12-25 (U46).** Alkuperäinen pyyntö: selkeämpi; kaikki lähteet ja perusteet; satama kartalla ja asemakaavassa (kartta.hel.fi,
   vain Helsinki); suunnittelutasot (aalto, ankkurointi, varustus) omina kuvinaan.
3. **Tarkistus omistajan projektitiedostolla:** mitä D84 antaa hänen satamaansa ("kettinki + betonipaino riittää").
4. Pyydetty, ei saatu: omistajan projektitiedosto, Friday Harbor -raportit.

Julkaisu tarkistettu 2026-12-21: sivun JS-paketti `index-NJbqrN4v.js` on tavulleen sama kuin mainin build
(sisältää "Wave load on the anchoring", ei suomen käännöstä).

## Työtavat (CLAUDE.md + omat toiveeni)
- Yksi vaihe kerrallaan; committaa ja pushaa, kun `npx tsc --noEmit`, `npx vitest run` ja
  tarvittaessa `npm run build && node e2e/smoke.cjs` menevät läpi.
- Kirjaa päätökset ja oletukset `docs/DECISIONS.md`:hen (seuraavat vapaat: **D87, I140, U48**).
- Yksiköt: pituudet m 1 desimaalilla, pinta-alat m² ja lukumäärät kokonaislukuina. Poikkeus
  (vahvistettu, D54): aallonkorkeudet 2 desimaalilla.
- Älä koskaan väitä teknistä tai turvallisuusvaatimustenmukaisuutta (RIL 201-3-2013, AS 3962).
- Älä keksi lukuja: jokaiselle arvolle lähde (URL + lukupäivä) tai merkintä "Assumption" /
  "ESTIMATE". Kysy, jos tarvitset jotain parempaan tulokseen.
- Node-skriptit, jotka hakevat verkosta kehitysympäristössä: `NODE_USE_ENV_PROXY=1
  NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt`.

## Tilanne (2026-11-16, viidennen istunnon jälkeen)
Testit 484/484, e2e 22 vaihetta. Viidennessä istunnossa (omistajan päätökset D53–D59):

1. **Vastaukset** (D53–D56): aisalaituri pysyy oletuksena; aallonkorkeudet 2 desimaalilla
   vahvistettu; ankkurimalli kalibroidaan; Iisalmen mitoitustietoja ei ole.
2. **Oikea tuulidata** (I101): Open-Meteo toimii oikealla datalla (1996–2025, 262 992 tuntia, ei
   aukkoja). **Sisämaan järvellä ERA5:ssä ei ole meriruutua**: Iisalmessa `sea`, `nearest` ja `land`
   antavat saman maaruudun, ja tuulet ovat pienet (50 v 8,1–10,3 m/s; Helsinki 16,4–20,8 m/s).
3. **Ankkurivertailu** (I102): suunnitelma ja raportti näyttävät saman suunnitelman toisella
   ankkurityypillä. Iisalmen kaltainen 99,5 m laituri saa 20 ketjua, kuten piirustus. Pohjaan
   painunut betonipaino savessa (Sound & Sea Technology 2009 A-1.1) vastaa kitkakerrointa 0,26–0,39,
   joten oletus 0,3 säilyy.
4. **Strategia E** (I103): laituri täytetään uudelleen lopulliselle moduulipituudelle. Rantaväli ei
   enää pudota viimeistä laituria (suorakaide 4 m: 307 → 358 paikkaa, lahti 325 → 335).
5. **Betoniankkurit aina ja aaltokuorma aalloista** (D57, D59, I104): Merin (Vaasa, omistajan tiedot:
   11 × 20 × 4 × 1,4 m rinnakkain, 44 × 20 m; 45 × 5 t + 8 × 4 t = 257 t) toteutuneet ankkurit ovat
   0,97–1,65 × mallin tarve pitkällä sivulla, joten kitkamalli ja 2 kN/m sopivat avoimeen kohteeseen.
   Iisalmi sopii vain pienillä aalloilla. Aaltokuorma on nyt 0, kun 50 v Hm0 ≤ 0,3 m (UFC 4-152-07
   6-3.4.7.2), täysi 2 kN/m, kun Hm0 ≥ 0,6 m (AS 3962 taulukko 4.2 ja 4.8.2.3), ja välillä Hm0²:n
   mukaan (oletus). Iisalmen tapaus: 3,55 t/ketju, kun Hm0 ≤ 0,3 m (1,1 × piirustus).
6. **Aallonmurtajatyökalu** (D58, I105–I107): työkalupalkin "Breakwater" piirtää kelluvan
   aallonmurtajan kahdella napsautuksella. Tyypiksi tulee aaltoarvion ehdotus, jota voi vaihtaa
   kohdeluettelossa. Laiturit ja veneet pysyvät siitä esteetäisyyden päässä. Ankkurointi tehdään
   moduulien liitoksista, ja kummassakin päässä on ulospäin suuntautuvat ketjut. Moduulit ja paino
   näkyvät tuoteluettelossa (ei hintaa). Aaltotyökalu ja raportti näyttävät laiturien suojan
   (suora varjo, diffraktio ei mukana) ja läpäisevän aallon Hm0 × (1 − Ac).

## Ankkuroinnin korjaus (2026-11-18, D62, I114–I120, U26)
Haara `claude/new-session-olvxtp`. Ankkurimitoitus ei enää monista painoja: linjalla on enintään
yksi ankkuri (2 vain käyttäjän tandem-valinnalla). Jos hinnaston mikään ankkuri ei riitä, linja on
INFEASIBLE, ankkuripistettä ei hinnoitella ja BOM:iin tulee rivi "Anchor point – type and size by
geotechnical/mooring design". Hinnastossa on uudet ankkurisarakkeet (docs/PRICE_LIST.md), asennus
skaalautuu ankkurikappaleiden mukaan, yhteenveto luettelee kaikki hinnoittelemattomat erät ja Total
kertoo, mitä se ei sisällä. **Oletusarvoilla (savi μ 0,3) demojen kaikki linjat ovat INFEASIBLE**
(tarve 3,4–9,1 t, raskain sallittu paino 3 t). Regressiotestin fixture on sijaistiedosto, koska
omistajan "Untitled project" -tiedostoa ei ollut (I120). Testit 527/527, e2e 22 vaihetta.

## Mitoitusspeksi, syvyys ja varusteet (2026-11-19, D63–D65, I121–I126, U27–U28)
Sama haara `claude/new-session-olvxtp`.
- **Mitoitus omistajan speksin mukaan** (`docs/ANKKUROINTI_MITOITUS_SPEC.md`, D64): `src/engine/mooring.ts`
  on liitteen A portti, ja liitteen B testit menevät läpi ±1 %:n tarkkuudella.
- **Ankkurit** (D63): betoniankkuri enintään 5 t (yksi linjaa kohti), muuten paaluankkuri ketjun
  päähän. Paaluankkuri on hinnoittelematon, ellei hinnastossa ole `pile`-riviä.
  **Demojen kaikki linjat saavat paaluankkurin**, koska kitkalla tarvitaan 18–48 t (speksin liitteen B
  huomio: eroa ei piiloteta).
- **Mitoitussyvyys sijainnista** (I121): EMODnet tai SYKE, kahdeksan 200 m sädettä. Haku käynnistyy
  itsestään, kun sijainti tunnetaan; käsin syötetty syvyys katkaisee sen.
- **Access pontoon** (I122): sitä pitävät kiinni siihen liitetyt laiturit (omistajan D28) ja
  kulkusiltojen rantaketjut vaikutuspituuden mukaan. Omia ketjuja venepaikkojen läpi ei enää ole.
- **Varusteet** (D65): turvatikkaat 40 m ja pelastusvälinepylväät 80 m välein (Top Marine).
  Sähkö- ja vesipollareissa on 4 venepaikkaa per pollari (oletus). Varusteet ovat omalla tasollaan
  sekä BOM:ssa, DXF:ssä ja raportissa.
- Testit 544/544, e2e 22 vaihetta.

## Aaltoarvion tulostus ja käyttöliittymäanalyysi (2026-11-23, U29)
Haara `claude/inspiring-ramanujan-5ksg2y`. Waves-ikkunassa on "Print": oma aaltoraportti (A4, PDF selaimen
kautta), joka toimii myös ilman vesialuetta ja layoutia. Raportin aalto-osio, tulostustyylit ja sivukehys ovat
yhteisiä layout-raportin kanssa (`src/ui/export/htmlDoc.ts`, `waveReport.ts`). Käyttöliittymän
parannusehdotukset: `docs/UI_REVIEW.md`. Testit 554/554, e2e 22 vaihetta.

## Käyttöliittymä ja Helsingin kaava-aineisto (2026-11-23, U30–U34)
Sama haara. UI_REVIEW-kohdat 1–10 toteutettu (U30–U33): aaltopaneeli kartan vieressä numeroiduin
vaihein, Export-valikko, tarkistuslista, aloitusvalinta, tulokset välilehdillä ja karttatasojen
esiasetukset. Helsingin avoin karttadata (U34): pohjakartat, ajantasa-asemakaava ja kaava-alueen
valinta suunnittelualueeksi (kartta.hel.fi WMS/WFS, CC BY 4.0). Ympäristöön lisättiin
kartta.hel.fi, www.hel.fi ja hri.fi. Julkaistu PR #8:lla. 2026-11-24: aaltopisteen valinta kartalta (U35). Testit 578/578, e2e 23 vaihetta.

## Karttapohja, ankkurit ja sekasuuntaiset laiturit (2026-11-24, U36, D66–D67, I127–I128)
Haara `claude/tender-gates-6kg09a`.
- **Aloituskartta (U36):** uusi projekti avautuu OpenStreetMapiin Helsingin keskustassa (Senaatintori);
  taustakuvan lataus korvaa kartan. Aloituskartta ei anna sijaintia hauille ennen kuin vesialue on piirretty.
- **Ankkurit eivät maalle (D66, I127):** rantaviivan tai saaren yli menevä ketju kiinnitetään rantamuuriin
  (oletus) tai betonipainoon muurin juurelle lyhennetyllä ketjulla.
- **Strategia F (D67, I128):** laiturit useaan suuntaan, kukin ryhmä kohtisuoraan omaan rantaosuuteensa,
  yhteiset väylät; rivit veneluokittain (D68, I129). Laaja L-allas 757 paikkaa (E 597).
- **Ankkurit maalla (D66):** oletus betonipaino muurin juureen (omistajan valinta).
- **Useita rantaviivoja (D69):** jokainen piirto lisää palan; laiturit molemmilta rannoilta, kun yksi ei ulotu yli.

## DBW 2005 -vertailu ja tuotteiden mukaiset sormet (2026-12-01, D70–D71, I130–I132)
Haara `claude/gracious-wozniak-vp8fzh`.
- **Vertailu** (RESEARCH §9.3.1): omistajan liite California DBW *Layout & Design Guidelines for Marina
  Berthing Facilities* (2005) käytiin läpi kohta kohdalta. Väyläsääntö 1,75 × pisin vene on DBW:n oma sääntö,
  kun veneet ovat sormia pidempiä (I130 korjaa I62:n päättelyn).
- **Sormet ja aisat tuotteina** (D70): `fingerProducts` ja `boomProducts` ovat pituus × leveys -listoja.
  Sormi saa tuotteensa leveyden. Kaikkia tuotteita pidemmälle veneelle sormena on laiturisarjan ponttoni
  (20 m vene: 16,05 × 2,7 m), joka hinnoitellaan ponttonina. Demot: suorakaide 358 → 373, lahti 335 → 351.
- **Omistajan vastaukset** (D71): yli 12 m sormet ovat ponttoneja; aisa käy sormena vain enintään 5 m
  veneille (tuotteen raja "5×0.35≤5"). 7 m aisa poistui oletussormista.
- **Automaattitallennus ilman sisennystä** (I131): e2e-kohteen projekti ylitti localStoragen kiintiön.
- **DBW-huomiot** (I132): oma neuvoa-antava lista AS 3962 -listan rinnalla ja raportissa.
- Testit 619/619. Generaattorin 2 s aikaraja (irregularBay) ylittyy tässä kontissa välillä myös ilman
  muutoksia (noin 2,0–2,3 s Vitestissä; selaimessa e2e:ssä 1,1–1,2 s). e2e 23 vaihetta.

## Raportit (2026-12-02, U37–U41)
Sama haara. Aaltoraportti visuaaliseksi: avovesimatkojen säteet OSM-kartalla (ja lähikuva), tunnusluvut,
Hm0-pylväskaavio kriteereineen, värikoodatut taulukot (U37). Layout-raportti: yhteenveto ja avoimet kohdat
ensin, ryhmitellyt huomiot, selvityksen perusteet, liite (U38); asema- ja ankkurointipiirros SVG:nä (U39);
kustannus jokaiselle vaihtoehdolle (U40); venepaikkaluettelo XLSX ja paikat laitureittain (U41).
Esikatselu oikealla verkkodatalla: Playwright-skripti, joka ohjaa selaimen pyynnöt Noden kautta
(`NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt`), koska selain ei käytä välityspalvelinta.

Avoimet kysymykset omistajalle:
1. Mistä saadaan 30 s mitoitustuuli (speksin TODO)?
2. Kuinka monta venepaikkaa pollaria kohti?
3. Kumpi tikasväli: 25 m (Merenkulkulaitos 3/2007, ei varmistettu) vai 40 m?
4. Mistä saadaan paaluankkurin hinta tai tarjous?
5. (D71) Ponttonisormi on nyt laiturisarjan levyinen (Premier 2700: 2,7 m). Jos sormiksi halutaan
   kapeampi ponttonisarja (esim. 2,4 m), se pitää lisätä omaksi asetuksekseen.

## Ankkurointi: lisää linjoja, ohjauspaalut vain tarvittaessa (2026-12-03, D72)
**Tila 2026-12-17: ratkaistu D75:llä (alla), ei julkaistu.** PR #11 yhdistettiin mainiin ja julkaistiin ilman D72:ta
(revert-commit 03211fa); D72 palautettiin kehityshaaraan `claude/gracious-wozniak-vp8fzh` (627ce62).
Se julkaistaan uudella PR:llä, kun omistaja on päättänyt alla olevat kysymykset.
Omistaja: *"Ankkurointiratkaisuissa aina kettinki + betoniankkuri/paino oletuksena. Paaluankkurointi on
toki tosi raskaissa tapauksissa sallittu vaihtoehto, mutta tällöin paalut tulee ponttonin kylkeen tai
keskelle ponttonia."* Jos 5 t betoniankkuri ei riitä moduulisaumojen linjoille, ohjelma lisää
kiinnityskohtia saumojen väliin (vähintään `minLineSpacing`, oletus 2 m, oletus). Jos ei riitä
silloinkaan, ponttonia pitävät ohjauspaalut sen kyljillä (tai keskilinjalla) ketjujen sijaan.
Ketjun päähän ei enää tule paaluankkuria. Laiturin leveys ja päällysrakenteen korkeus (tuulipinta) ovat
laiturin paneelissa. Vertailut: `anchorReference.test.ts` (Iisalmi), `meriReference.test.ts` (Meri).
Huomio: esimerkkiprojektit (keskikova savi, 22 m/s, 2 kN/m) päätyvät ohjauspaaluihin.

Avoimet kysymykset omistajalle (D72):
1. Merin tarkat tiedot: sijainti, varalaita, rakennusten korkeus ja pituus, pohja, ovatko
   45 × 5 t + 8 × 4 t todelliset ankkurit (257 t).
2. Onko 2 m sopiva tihein kiinnityskohtien väli, vai pitääkö ohjelman ennen paaluja tiivistää
   (esim. 1 m) tai sallia 2 painoa linjaa kohden?

## Ankkuroinnin uudistus (2026-12-17, D75; ratkaisee D72:n avoimet kysymykset)
**Tila: kehityshaarassa, ei julkaistu** (D72–D75 julkaistaan yhdessä uudella PR:llä, kun omistaja pyytää).
Oletus on kettinki + betoniankkuri. Järjestys: yksi ≤ 5 t ankkuri saumoissa → lisää linjoja 2 m:iin asti
→ 2 ankkuria peräkkäin (tandem, varoitus, kapasiteetti 2 × yläraja) → valitun järjestelmän mukaan:
'chain' (oletus) merkitsee pitämättömät linjat INSUFFICIENT (punainen, ei hinnoiteltu, varoitus
CHAIN_INSUFFICIENT), 'chainOrPiles' antaa D72:n ohjauspaalut, 'piles' ohjauspaalut kaikille. Aaltominimi
skaalautuu aaltotarkastelun 50 v Hm0:n mukaan (2 kN/m × min(1, Hs50 / 0,6 m)), jos kaikilla suunnilla on
arvio; muuten täysi 2 kN/m. Ketju vähintään 20 mm. Tutkimusraportti: `reports/` (ei commitoitu).
Avoimet kysymykset omistajalle (D75):
Kysymykset 1–3 ratkaistu D76:lla (aaltominimi aina 2 kN/m, painojen väli 2 m, AS 3962:2020 ja
SP-2209 luettu).

## Aaltominimi ja painojen väli (2026-12-18, D76)
Omistaja: aaltoskaalaus "realistinen, mutta turvallinen", painojen väli 2 m betonista betoniin.
AS 3962:2020 4.8.2.3 vaatii ("shall") 2 kN/m kaikille kelluville osille, joten D75:n alaspäin
skaalaus poistettiin: 2 kN/m on aina minimi, ja yli 0,6 m:n 50 v aallolla minimi kasvaa
suhteessa. Painot: tandemin toinen paino 2 m päähän samalle ketjulle, tihennys ja tandem vain jos
painot mahtuvat riviin (leveys + 2 m). Liian lähekkäiset ankkurit varoitetaan (ANCHORS_TOO_CLOSE).
Esimerkkiprojektit päätyvät nyt oletuksilla INSUFFICIENT-tilaan (2 kN/m, savi, 5 t, 2 m).
Lähteet luettiin omistajan PDF:istä (AS 3962:2020, SP-2209); niitä ei tallenneta repoon.
PR #12 (`docs/KEHITYSOHJE_2026-12.md`): sen kysymys K2 on ratkaistu D76:lla (2 kN/m aina). PR #12
muuttaa myös HANDOFFia, mutta koeyhdistys tämän haaran kanssa onnistui ilman ristiriitaa (2026-12-18).

## Syväystaulukko AS 3962:2020 (2026-12-18, D77)
Omistaja vastasi KEHITYSOHJEen kysymykseen K1: purjeveneiden syväys AS 3962:2020 -taulukon 3.1
95. persentiilin mukaan (esim. 12 m 2,4 m, aiemmin 2001-taulukosta 2,0 m). Keskiarvon voi valita
AS 3962 -paneelista (`anchoring.draughtColumn`). Koskee paikkojen (AS 3.2) ja väylien (DBW B-1)
syvyystarkistuksia. Muut AS 3962 -tarkistukset ovat yhä 2001-version mukaiset. 
K3 (varusteet, Merenkulkulaitos 3/2007) ohitettiin toistaiseksi (omistaja 2026-12-18): Doria
(doria.fi) estää automaattiset haut Cloudflare-tarkistuksella, joten ohjeen lukuja ei ole
vahvistettu. Top Marinen 40 m / 80 m pysyvät (D65). Palataan, kun omistaja liittää `mkl330.pdf`:n.
K4: D17 pysyy oletuksena (omistaja 2026-12-18), talvinostoa ei lisätä.
K5: esteettömiä venepaikkoja ei mallinneta nyt (omistaja 2026-12-18). Lähteet tarkistettu: AS 3962:2020
3.5.2 (200 m maihinnoususta), taulukko 3.3 (1,8 m), 3.5.6, taulukko 3.5 (1:14 / 1:8); DBW taulukko B-9.

## Veneiden leveydet AS 3962:2020 (2026-12-18, D78)
K6: oletusveneluokkien leveydet AS 3962:2020 -taulukon 3.2 yksirunkoisista (7 m 3,2; 9 m 3,7; 12 m 4,3;
5 m saa 6 m:n arvon 3,0). Paikan lisäleveys pysyy 0,5 m (D43). Demoissa paras vaihtoehto: rectBasin
373 → 299 paikkaa, irregularBay 351 → 306. Käsin lasketut testit käyttävät SPEC §9 -leveyksiä
(`__tests__/specBoatClasses.ts`).

## Kulkuteiden leveydet AS 3962:2020 (2026-12-18, D79)
K7: venepaikkalaiturit, joihin kuljetaan kulkulaiturilta, ovat toissijaisia kulkuteitä; kulkulaiturit
ja laiturit, joilla on oma kulkusilta, pääkulkuteitä (taulukko 3.3: alle 200 m 1,5 m, yli 200 m 2,4 /
1,8 m). Pääkulkutie vähintään kulkusillan levyinen (3.5.2). KEHITYSOHJEen K1–K7 on käsitelty; K3
odottaa ohjeen 3/2007 PDF:ää.

## AS 3962 -tarkistukset 2020-versioon (2026-12-18, D80)
Kulkusillan leveys taulukko 3.4 (≤ 10 paikkaa 1,0 m), kaltevuus 1:4 (taulukko 3.5), tuplapaikan
lisäleveys pituuden mukaan, sisääntulon viesti korjattu ("greater"), aallonmurtajan kavennus 15 m / 3B,
2020-kohtanumerot, paneelin huomautus (2020 on standardi, ei ohje; ei suomalainen vaatimus). DBW:n
36 tuuman huomautus poistui. Tekemättä: Hmax-huomautus, sisäväylät erikseen, kylkipaikkojen 0,2L,
välipaalut tuplapaikoissa, esteettömyys. Seuraavaksi backlog B2 (jäätiedot; Väylävirasto 86/2023).

## Jäätiedot ilman mitoitusta (2026-12-20, D81, backlog B2)
Jään paksuus ankkurointiparametreissa (oletus 0 = ei annettu). Paksuuden kanssa ankkurointi varoittaa
`ICE_DATA`: P = h² MN paalua kohden, terminen jäänpaine siltojen perustuksiin 50–100 kN/m vertailuna
(× pisin ponttoni), tuulen puskema jää 1 kN/m / km, ponttonien käyttäytyminen (Väylävirasto 86/2023
3.1, 4.2, 4.3, 4.5, 5.2). Ilman paksuutta ja D17:n kanssa `ICE_THICKNESS_NOT_GIVEN` vertailupaksuuksin.
Mitään ei viedä mitoitukseen. KEHITYSOHJEen trendisivu on 15, ei 16. Julkaisun PDF ei ole repossa.

## Jäätekstin korjaus, pitomalli ennallaan (2026-12-21, D85)
ICE_DATA ei enää kerro 50–100 kN/m × pisin ponttoni (luettiin ankkurikuormana). Chalmersin
upotusmallia ei toteutettu: maaparametrit ja ηα puuttuvat julkaisusta, Lin & Nakamura 1993 ei löytynyt.
Lähteelliset tiet: koheesiomalli (Su) ja dokumentoitu kapasiteettikerroin.

## Ankkuroinnin aaltokuorma aaltoarviosta (2026-12-21, D84)
Syy "paaluankkuri / riittämätön" -tuloksiin: AS 3962:2020 4.8.2.3:n 2 kN/m (rakenteen minimivoima)
oli staattisena ankkurikuormana jokaisella ponttonilla × 1,5, aalloista riippumatta (80–90 % kuormasta).
Jää ei ollut syy (vain raportoidaan). Nyt `anchorWaveLoad` 'screening' (oletus): täydellisellä
aaltoarviolla 50 v Hm0 ≤ 0,30 m → 0, lineaarisesti 2 kN/m:iin 0,60 m:ssä (oletus), siitä suhteessa.
Muuten D76. Yli 0,46 m varoitus dynaamisesta analyysistä. Iisalmi 0,25 m:llä: 20 ketjua × ~4,1 t
(1,3 × piirustus). Jäljelle jää kitkamallin konservatiivisuus (ei upotusta): ehdotettu erillinen
päätös (Chalmers 2026 / Pearl Harbor -malli), ei tehty. Lähteet RESEARCH §16. Testit 688/688, e2e 23.

## Suomenkielinen käännös poistettu (2026-12-21, D83)
Omistajan pyynnöstä UI ja raportit ovat vain englanniksi: `i18n/fi.ts`, `ui/fiMessages.ts`, EN/FI-valitsin
ja suomen testit poistettu. `Language` = `'en'` jäi tyypiksi. JS −5,8 %. Uusille viesteille ei enää tarvita
käännössääntöä. Testit 684/684, e2e 23 vaihetta.

## Hmax-huomautus AS 3962:2020 (2026-12-21, D82)
Aaltoarvio vertaa arvioitua suurinta aaltoa Hmax = 1,85 × Hm0 (standardin oma kommentti C4.8.2.2;
CEM II-1-132 antaa 1,86 / 1000 aaltoa) 4.8.2.1:n rajaan 1,5 × taulukon 4.2 "moderate"-arvo (hyvä × 1,25),
suunnittain ja tapahtumittain, vain AS 3962 -kriteereillä. Ylitys on varoitus (oranssi) Waves-ikkunan
tulosvaiheessa ja taulukko aaltoraportissa; Hs-tarkistukset, suojaehdotus ja aallonmurtaja eivät muutu.
"Hyvä"-tasolla raja on käytännössä sama kuin Hs-kriteeri (1,01 ×), "kohtalaisella" se sitoo ensin.
Lähteet: RESEARCH §10.3. Istunto ajoi ympäristössä "asunto" (ei Marina-app); siihen lisättiin lähteitä varten
pdhonline.com, www.ecmwf.int, www.publications.usace.army.mil (estää automaattiset haut), apps.dtic.mil,
www.wbdg.org, data-ww3.ifremer.fr ja home.hvl.no sekä e2e:tä varten tile.openstreetmap.org,
tiles.versatiles.org ja rest.emodnet-bathymetry.eu.
Testit 696/696, e2e 24 vaihetta. PR #13 yhdistetty mainiin 2026-12-21 (D82–D85 verkossa).

## Käsin suunnittelu, vaihe 2: laiturikohtainen ponttonisarja (2026-12-21, D86)
Haara `claude/admiring-fermi-y6konm`, ei vielä julkaistu. Laiturilla voi olla oma sarja (`MainPier.series`,
`moduleLengths`): valinta "Pontoon series" laiturin paneelissa ja "Series for new piers" piirrettäessä.
Saumat, moduuliluettelo, ankkurilinjat saumoissa, BOM ja DXF käyttävät laiturin sarjaa; laituri, jonka
levyistä sarjaa hinnastossa ei ole (esim. Merin 20 m lautta), jää hinnoittelematta. Generaattori ja
ponttonisormet käyttävät yhä projektin sarjaa. Suunnitelma: `docs/superpowers/plans/2026-12-21-per-pier-series.md`.
E2e: uudelleenlataus odottaa nyt `load`-tapahtumaa, koska syvyyshaku EMODnetiin voi jäädä testiselaimessa
roikkumaan (sama vika mainissa 2026-12-21). Testit 705/705, e2e 24 vaihetta. Seuraavat vapaat: **D87, I140, U48**.

## Käsin suunnittelu, vaihe 1 (2026-12-13, D73)
"New manual alternative" luo tyhjän vaihtoehdon (M1, M2 …), johon laiturit piirretään. Piirrossa
alkupää tarttuu rantaan tai kulkulaiturin reunaan, suunta kohtisuoraan / toisen laiturin suuntaan /
5°:n askelin ja pituus moduuliyhdistelmiin. Moduulisaumat näkyvät. Generointi säilyttää käsin tehdyt
vaihtoehdot. Koodi: `engine/manual.ts`, `ui/tools/pierSnap.ts`.

## Käsin suunnittelu, vaihe 3 (2026-12-13, D74)
"Optimize berths" (Selection-paneeli) täyttää laitureiden kaikki sivut uudelleen uusiksi käsin
tehdyiksi vaihtoehdoiksi: eniten venemetrejä ja suurin mahtuva veneluokka sivua kohden; järjestys
tavoitteen mukaan, samat paikat karsitaan. Laiturit eivät liiku. Koodi: `engine/optimizeBerths.ts`,
`sideFill` (`engine/edit.ts`). Ahne täyttö laituri kerrallaan on heuristiikka, ei todistettu optimi.
Seuraavaksi vaihe 2 (laiturikohtainen sarja/leveys, esim. Merin leveä lautta).

## Jatkotoimet, ehdotettu järjestys
1. **Yhdistä PR #2 ja kokeile oikeat haut selaimessa**: avovesimatkat (Overpass), vedenkorkeudet
   (FMI/SYKE) ja tuulidata (Open-Meteo), esim. Iisalmi ja Helsinki. Overpassia ei voitu testata
   kehitysympäristöstä: pääpalvelin katkaisee yhteyden, ja overpass.private.coffee lisättiin
   ympäristöön, mutta istunnon lupatarkistus esti kutsun.
2. **Tuulen vertailu FMI:n havaintoihin: tehty (I108).** "Waves"-ikkunan "Find FMI stations" listaa
   60 km:n säteellä olevat asemat; valitun aseman tuntihavainnot haetaan kuukausi kerrallaan, ja
   aaltoarvio käyttää oletuksena suurempaa ERA5:stä ja FMI:stä. Kokeile selaimessa ja valitse
   rannikolla mieluiten saari- tai ranta-asema.
3. **Lähteet, joita ei voitu lukea** (RESEARCH §9.15): Ruokolahden Rasilan venesataman lupapäätös
   (ESAVI 236/2023), Oulun kelluvien talojen tekninen ohje, Pyhtään, Kustavin ja Naantalin
   asiakirjat, Ylen ja Bluetin Meri-sivut sekä tanskalainen venesatama-aineisto (kyst.dk). Palvelimet
   lisättiin ympäristöön, mutta web-haku ei saanut niitä auki. Avaa ne selaimessa ja liitä PDF:t
   istuntoon, niin ankkurointivertailua voi täydentää.
4. **Kulkusillan leveys tuotteesta: tehty (I109).** Laiturimuurin korkeus MML:n korkeusmallista on
   kesken: MML:n korkeusmallien kyselypalvelu (WCS) vaatii henkilökohtaisen API-avaimen.
5. **Syvyys avovesimatkalla: tehty (I110).** "Find depths along the fetches": merellä EMODnet, järvillä
   SYKEn syvyysvyöhykkeet. Avoin kysymys: SYKE pyytää sovelluksilta tunnisteen WFS-käyttöön (gis-tuki).
6. **Hinnaston aukot**: Marinetekin tarjous (Premier, aallonmurtajat, sormet, puomit), paalut,
   A-Laiturit G40 -ketjun murtokuorma, asennuksen tuntimenekit ja työveneen hinta (oletuksia), Top
   Marinen MD-paketin ristiriitainen hinta.
7. **CAD-vienti tuotekirjastoineen: tehty (I111).** "Export DXF": jokainen tuote on lohko, laiturit
   lohkojen sijoituksia ja koko tuotekirjasto piirroksen vieressä. Kokeile AutoCADissa (Tallenna DWG:nä).
8. Roadmap: kylkipaikka, GeoJSON-tuonti, T- ja L-päät.

## Ympäristö
Tässä istunnossa sallittuihin palvelimiin lisättiin overpass.private.coffee, yle.fi, bluet.fi,
kyst.dk, ruokolahti.fi, ouka.fi, pyhtaa10.oncloudos.com, asiakirjat.kustavi.fi ja
naantali.oncloudos.com sekä syvyyshakua varten julkinen.traficom.fi, paikkatiedot.ymparisto.fi ja
rest.emodnet-bathymetry.eu. Aiemmin lisättyjä ovat muun muassa overpass-api.de, opendata.fmi.fi,
rajapinnat.ymparisto.fi, archive-api.open-meteo.com, batunionen.se, marinetek.hr ja wbdg.org.
