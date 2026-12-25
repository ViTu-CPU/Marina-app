# Kehitysehdotukset (2026-12-22)

Lista siitä, miten Marina Layout Planneria voisi kehittää paremmaksi, laadukkaammaksi ja yksinkertaisemmaksi.
Jokaisen kohdan peruste on mitattu tästä repositoriosta (komento tai tiedosto suluissa) tai on omistajan
pyyntö (HANDOFF). Koot ovat arvioita (**S** = alle päivän, **M** = muutama päivä, **L** = viikko tai enemmän),
eivät mittauksia.

## Mitattu lähtötilanne (commit 2777753, D86)

| Mitta | Arvo | Mistä |
|---|---|---|
| Lähdekoodi ilman testejä | 26 246 riviä | `wc -l` src/**/*.ts(x) |
| Suurimmat tiedostot | anchoring.ts 1 930, generate.ts 1 769, WaveTool.tsx 1 002, MarinaCanvas.tsx 997, CostPanels.tsx 925 riviä | `wc -l` |
| Testit | 65 tiedostoa, 10 418 riviä, 706 testiä, noin 50 s | `npx vitest run` |
| Hitaimmat testit | mixed.test 3,6 s, modules.test 3,6 s, generaattorin 2 s:n aikaraja (irregularBay 1,7 s) | `vitest --reporter=verbose` |
| Syötteitä | `Params` 24 kenttää, `AnchoringParams` 54 kenttää; numerokenttiä LeftSidebar 16, WaveTool 10, CostPanels 7 | model.ts, anchoring.ts |
| Varoituskoodeja | 64 eri koodia moottorissa | `grep code:` src/engine |
| JS-paketti | pääpaketti 571 kB (186 kB gzip), konva 105 kB, jsts 66 kB, react 63 kB gzip | `dist/assets` |
| Dokumentaatio | DECISIONS.md 222 kB / 262 päätösriviä, RESEARCH.md 111 kB, HANDOFF.md 25 kB | `wc -c` |

## A. Luotettavuus ja laatu

1. **E2e ilman verkkoa (S).** E2e-testin uudelleenlatausvaihe aikakatkaistiin 2026-12-21 myös mainissa, koska
   syvyyshaku EMODnetiin jäi testiselaimessa roikkumaan (D86-PR). Ehdotus: e2e ohjaa kaikki ulkoiset osoitteet
   oletuksena mock-vastauksiin tai estää ne hallitusti, ja vaiheet, jotka testaavat hakuja, sallivat omat osoitteensa.
   Hyöty: testi ei riipu kontin verkosta, ja konsolivirheiden tarkistus säilyy.
2. **Aikarajatesti pois yksikkötesteistä (S).** "runs in under 2 seconds" -testi ylittyy välillä, kun testit ajetaan
   rinnakkain (HANDOFF: 2,0–2,3 s; CI ajaa siksi `--no-file-parallelism`). Ehdotus: aikaraja mitataan e2e:ssä tai
   erillisessä suorituskykyskriptissä, ja yksikkötestit voi taas ajaa rinnakkain.
3. **Vertailukohteet ankkuroinnille (M, tarvitsee aineistoa).** Nyt vertailuja on kaksi (Iisalmi, Meri), ja molemmissa
   on oletuksia (I102, D72). Omistajan projektitiedosto ja Friday Harbor -raportit (HANDOFF, pyydetty) antaisivat
   kolmannen ja neljännen. Jokainen kohde omaksi testikseen kuten `meriReference.test.ts`.
4. **Betonipainon pitomalli (M–L, tarvitsee lähteen).** Kitkamalli ilman upotusta on varovainen jo 0,3–0,6 m
   aalloilla (D84, D85). Seuraava askel on lähteen hankinta (Lin & Nakamura 1993 tai NCEL-käsikirja) tai kohteen
   pohjatiedot (Su). Ilman lähdettä mallia ei pidä muuttaa.
5. **Hinnaston arviot tarjouksiksi (S omistajalle).** Marinetek-hinnat ovat merkinnällä ESTIMATE (A-Laiturit MX
   -metrihinta × moduulin pituus, hinnasto.xlsx). Paaluankkurin ja asennustuntien hinnat puuttuvat tai ovat oletuksia
   (HANDOFF kohta 6). Tarjoukset parantaisivat kustannusarviota enemmän kuin mikään koodimuutos.
6. **D86:n jäljelle jääneet pienet virheet (S).** PR #14:n "Deferred items": leveyden pyöristys uudessa
   laiturissa, lukitun Custom-laiturin piilotettu moduulikenttä ja tiedosto, jossa on valmis sarja ilman
   moduulipituuksia.

## B. Yksinkertaisempi käyttää

7. **Perus- ja lisäasetukset (M).** Ankkuroinnissa on 54 parametria. Useimmat käyttäjät tarvitsevat niistä
   pohjan, syvyyden, tuulen ja ankkurijärjestelmän. Ehdotus: "Basic"-näkymä näyttää vain nämä ja muutaman tärkeän
   yleisasetuksen, ja "Advanced" avaa loput. Oletusarvot ja tulokset eivät muutu.
8. **Raportin uudistus (M–L, omistajan pyyntö).** Omistaja pyysi selkeämpää raporttia, jossa on lähteet ja
   perusteet, satama kartalla ja asemakaavassa sekä suunnittelutasot (aalto, ankkurointi, varustus) omina kuvinaan
   (HANDOFF, avoimet tehtävät 2). Raportissa on jo asema- ja ankkurointipiirrokset SVG:nä (U39), joten tasot
   saadaan niistä.
9. **Vastuuvapauslauseke kerran (S).** Näytössä lauseke näkyy kahdesti, kanvaasissa ja alapalkissa
   (kuvakaappaus `manual-raft.png`). UI_REVIEW kohta 11 on edelleen auki. SPEC §1 vaatii lausekkeen PNG-vientiin,
   joten kanvaasin kopio voi tulla vain vientikuvaan.
10. **Varoitusten priorisointi (M).** Varoituskoodeja on 64. Ehdotus: jokaiselle koodille vakavuus ja ryhmä
    (geometria, ankkurointi, aallot, kustannus) yhdessä taulukossa, ja tulospaneeli näyttää ensin ne, jotka
    estävät tai muuttavat ratkaisua. Ryhmittely on jo olemassa (`issueGroups.ts`), mutta koodien luettelo on
    hajallaan moottorissa.
11. **"Inputs have changed" -tilan selkeys (S).** Banneri ei kerro, mikä syöte muuttui. Ehdotus: lyhyt luettelo
    muuttuneista asetuksista ja yksi "Regenerate"-nappi bannerissa.

## C. Ylläpidettävyys ja koodin laatu

12. **Suurten tiedostojen jako (M).** anchoring.ts (1 930 riviä) kannattaa jakaa kuormiin, linjojen
    sijoitteluun, mitoitukseen ja varoituksiin, ja generate.ts (1 769) strategioittain. Toiminta ei muutu,
    koska testit kattavat molemmat. Ensin ne kohdat, joita muutetaan seuraavaksi (pitomalli, kohta 4).
13. **Yksi laskenta ankkuroinnille (S).** DXF-vienti laskee ankkuroinnin uudelleen (dxf.ts:294), vaikka
    kustannusmalli on jo laskenut sen (costModel.ts:78). Lisäksi kulkusillan ulottuma annetaan eri tavalla
    (`reach` vs. `params.gangwayLength`). Ehdotus: DXF käyttää kustannusmallin tulosta. Silloin piirustus ja
    tuoteluettelo eivät voi erota toisistaan.
14. **Laiturikohtaiset ominaisuudet yhteen paikkaan (S–M).** D72 ja D86 lisäsivät laiturille leveyden, sarjan,
    moduulit ja päällysrakenteen. Varalaita tulee yhä hinnastosarjasta kaikille laitureille (D86:n oletus).
    Ehdotus: yksi `pierSpecOf(pier, params, choices)`, joka palauttaa leveyden, moduulit, varalaidan ja
    hinnastosarjan. Kaikki kuluttajat käyttävät sitä.

## D. Suorituskyky

15. **Viennit laiskasti ladattaviksi (S).** DXF-, XLSX- ja raporttikoodi ovat pääpaketissa (merkkijonot
    "PRODUCT LIBRARY" ja "Berth list" löytyvät `index-*.js`:stä), eikä koodissa ole yhtään dynaamista `import()`:ia.
    Ehdotus: viennit `import()`:lla, jolloin ne ladataan vasta, kun niitä käytetään. Säästön koko pitää mitata
    buildin jälkeen.
16. **Hitaat testit (S).** mixed.test ja modules.test generoivat demot kokonaan (3,6 s kumpikin). Generoidut
    demot voi jakaa testien kesken samaan tapaan kuin dxf.test tekee, mikä lyhentäisi testisarjaa.

## E. Dokumentaatio

17. **"Voimassa olevat säännöt" -tiivistelmä (M).** DECISIONS.md on 222 kB ja siinä on 262 riviä, joista osa
    korvaa aiempia (esim. D75 → D76 → D84). Ehdotus: lyhyt `docs/CURRENT_RULES.md`, jossa on kunkin aiheen
    (ankkurointi, aallot, generaattori, hinnoittelu) nykyinen sääntö ja viittaus päätökseen. DECISIONS jää
    historiaksi.
18. **HANDOFFin karsinta (S).** HANDOFF.md (25 kB) kertoo istuntojen historian. Uuden istunnon tarvitsema osa
    (tila, säännöt, avoimet tehtävät, seuraavat numerot) mahtuu yhdelle sivulle; historia löytyy CHANGELOGista.

## F. Toiminnot (SPEC:n ja omistajan listoilta)

19. **Avoimet kysymykset omistajalle** (HANDOFF): 30 s:n mitoitustuuli (`WIND_30S_TODO`), venepaikat
    pollaria kohti, tikasväli 25 / 40 m (odottaa ohjetta 3/2007), paaluankkurin hinta, kapeampi ponttonisormisarja.
20. **Roadmap** (SPEC §11 Phase 2, HANDOFF kohta 8): kylkipaikat, GeoJSON-tuonti, T- ja L-päät, kääntöallas.

## Suositeltu järjestys

1. **A1 ja A2** (testien luotettavuus): pienet ja nopeuttavat kaikkea muuta.
2. **B8** (raportin uudistus): omistajan pyyntö ja suurin hyöty raportin lukijalle.
3. **C13 ja C14** (yksi laskenta, laiturin tiedot yhdessä): vähentävät ristiriitojen riskiä ennen pitomallia.
4. **A3 ja A4** (vertailukohteet ja pitomalli), kun aineisto on saatu.
5. **B7** (perus- ja lisäasetukset), kun ankkuroinnin säännöt ovat vakiintuneet.

## Tila (2026-12-22)

Toteutettu: A1 (I134), A2 (I135), A6 (I138), B9 (U44), B11 (U45), C13 (I136), D15 (I137) ja C14:n
ensimmäinen askel (I139). D16 jätettiin tekemättä: hitaissa testeissä ei ole jaettavaa työtä (I139).
Odottavat: A3–A5 (aineisto), B7, B8, B10, C12, E17, E18 ja F.

B8 (raportin uudistus) toteutettu 2026-12-25 (U46).
