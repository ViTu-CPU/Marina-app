# Venesatamien suunnitteluohjeet – soveltuvuus Suomeen

> Viety Claude Docista "Venesatamien suunnitteluohjeet – soveltuvuus Suomeen" 2026-12-18 (https://claude.ai/artifact/VMNAuJygnGnCHG98Ywc9Xy). Laatija: omistaja (Vili) ja Claude. Lähdetila 2026-12-17.

Marina-appin (repo vitu-cpu/marina-app) jatkokehitykseen tarvittavat muutosehdotukset, koodiviittaukset ja valmis tehtävänanto ovat tiedostossa [KEHITYSOHJE_2026-12.md](KEHITYSOHJE_2026-12.md).

## Yhteenveto

Australian AS 3962:2020 on aineistosta paras pohja suomalaisen venesataman geometrian, kelluvuuden ja vakavuuden mitoitukseen. Kuormat, vedenkorkeudet, jää ja sähkö on kuitenkin korvattava suomalaisilla lähteillä. Mikään tarkastelluista ohjeista ei käsittele jäätä, mikä on Helsingissä usein mitoittava tekijä.

- **Käytä suoraan:** väylien, kanavien ja venepaikkojen L- ja B-kertoimet, sormilaiturin pituus, kiinnityspisteiden määrä, aaltokriteerit, vakavuus- ja kelluvuusvaatimukset sekä kiinnittymisnopeudet (AS 3962).
- **Sovita:** kuormat Eurokoodeihin. Vuorovesitasot (HAT/LAT/CD) korvataan Ilmatieteen laitoksen toistuvuustasoilla. Sähkö mitoitetaan SFS 6000 -sarjan marinaosan mukaan, pelastus- ja paloturvallisuus suomalaisen ohjeen mukaan.
- **Älä käytä mitoituslähteenä:** Ayyadin (2022) artikkelia ja JKR-ohjetta. Ensimmäinen on laadultaan heikko, jälkimmäinen viittaa kumottuihin BS-standardeihin.
- **Lisää itse:** jääkuormat ja talvistrategia (Väylävirasto 86/2023), Helsingin ääri-vedenkorkeudet ja aaltotiedot (Ilmatieteen laitos) sekä suomalaiset kiinnitystavat (aisa, poiju, paaluperä).

## Lähteet ja niiden laatu

Luotettavimmat ovat AS 3962:2020 ja suomalaiset viranomaislähteet. Ayyadin artikkeli on heikoin.

| Lähde | Julkaisija, vuosi | Asema | Laatuarvio | Käyttö Suomessa |
| --- | --- | --- | --- | --- |
| AS 3962:2020 Marina design (liite) | Standards Australia, 2020 | Kansallinen standardi, korvaa 2001-version | Korkea: komitean laatima, kattava, numeerinen | Paras geometrian ja kelluvuuden runko; ei käsittele jäätä |
| Design Criteria for Floating Walkways and Pontoons (liite) | Queensland TMR, 10/2015, CC BY 3.0 AU | Tilaajan suunnittelukriteerit veneenlaskupaikkojen ponttoneille | Keskitaso: selkeä mutta kapea; viittaa vanhaan AS 3962:2001:een | Varalaita-, materiaali- ja paalutusvaatimuksia; ei koske venesatamia yleisesti |
| Ayyad, Design criteria for the floating walkways and pontoons… (liite) | Marine Science and Technology Bulletin 11(2), 2022 | Katsausartikkeli | Heikko: sekava, sekoittaa ponttonisillat ja venesatamat, sisältää epäjohdonmukaisia lukuja | Ei mitoituslähteeksi; seaflex-ankkuroinnin kuvaus taustaksi |
| Marina Design Guidelines (JKR) | Jabatan Kerja Raya Malaysia, Unit Maritim, päiväämätön | Viraston sisäinen ohje | Heikko–keskitaso: enimmäkseen sanallinen, viittaa kumottuihin BS-standardeihin | Lähinnä tarkistuslistaksi |
| Layout & Design Guidelines for Marina Berthing Facilities | California DBW, 2005 | Viranomaisohje rahoitettaville satamille | Keskitaso–hyvä: laaja, edelleen viitattu (esim. Newport Beach 2017) | Hyvä vertailukohta AS:lle; US-yksiköt ja ADA |
| Venesatamien turvallisuusohjeet | Merenkulkulaitos 3/2007 | Ohje, korvaa 1996-version | Keskitaso: suomalainen, mutta virasto on lakkautettu | Pelastus- ja palovarustus |
| Sisävesi- ja rannikkorakenteiden jääkuormat (Eranti) | Väylävirasto 86/2023 | Taustaselvitys, ei velvoittava | Korkea | Jääkuormien lähtötiedot |
| Merivedenkorkeus- ja aaltotilastot | Ilmatieteen laitos | Virallinen mittausdata | Korkea | Vedenkorkeudet ja aaltoilu |

Ayyadin artikkelissa on havaittuja virheitä. Se esittää AS 3962:2001:n sisältävän betoniponttonien tuotemitat; vuoden 2020 standardissa tällaisia mittoja ei ole, eikä vuoden 2001 versiota voitu tarkistaa. EPS-taulukon tiheysalue “75 lb to 2.85 lbs per cubic foot” on ilmeisesti virheellinen.

## JKR-ohje Scribdissä: hankintatapa ja sisältö

Teksti on luettavissa Scribdin julkisessa lukunäkymässä ilman kirjautumista. Tämän raportin pohjaksi luettiin sivut 1–16 (72:sta), eli kansi, sisällysluettelo ja luku 1 kohtaan 1.12.1 asti. Sivuja 17–72 ei luettu: luvun 1 loppu, fendereitä käsittelevä luku ja liitteet.

- **Kokeillut tavat:** Suora sivuhaku näytti vain metatiedot. Lataus vaatii Scribd-tilin (“Download free for 30 days” on kokeilujakson rekisteröinti). Selain-lukunäkymässä sivut renderöityvät tekstinä, ja sitä käytettiin.
- **Ei käytetty:** kolmannen osapuolen Scribd-latauspalveluja. Ne kiertävät Scribdin käyttöehtoja, vaikka teksti itsessään olisi vapaasti jaettavaa. Alkuperäistä PDF:ää ei löytynyt JKR:n sivuilta, joten vapaan jaon statusta ei voitu varmentaa.
- **Laillisia tapoja koko PDF:n saamiseen:** (1) lataat sen omalla Scribd-tunnuksellasi, (2) pyydät sen JKR:n Unit Maritimista (Cawangan Pangkalan Udara dan Maritim, Ibu Pejabat JKR Malaysia), (3) jatkan sivujen 17–72 lukemista samalla tavalla.

**Sisältö luetuilta sivuilta:**

- Kansi: Jabatan Kerja Raya Malaysia, Unit Maritim. Kaksi osaa, ponttonit ja fenderit (fender-osassa myös Excel-mitoitus).
- Materiaalit ja mitoitus BS 4360, BS 8110, BS 5493, CP 1021, BS 449 ja BS 6349-6:1989 mukaan. Nämä ovat kumottuja brittistandardeja, joten osuutta ei voi soveltaa sellaisenaan.
- Aaltokuorma: ponttonien on kestettävä vaurioitta 0,6 m aallot jatkuvasti ja enintään 1 m aallot ajoittain.
- Törmäyskuorma: oletetaan vaimenevan 1 m matkalla ponttonia pitkin.
- Kuormitusyhdistelmät: normaali (kiinnittyminen, käyttö) ja äärimmäinen (pysyvä + nimellinen hyötykuorma + äärimmäiset ympäristöolot).
- Ankkurointi: ketju ja painot vesisyvyydelle 2–30 m, paalut ja paalukengät suurille vedenkorkeusvaihteluille, H-palkkiohjaus laituriseinän vieressä.
- Ponttonityyppien vertailu asteikolla 1–10 (ferrosementti, alumiinirunko, puurunko). Teksti muistuttaa valmistajavertailua, joten se ei ole puolueeton lähde.

## Keskeisten mitoitusarvojen vertailu

Geometriassa AS 3962 ja Kalifornian ohje ovat lähes yhtenevät. Kelluvien rakenteiden hyötykuormassa AS on yli kaksinkertainen (3,0 vs. 1,2 kPa). Kalifornian US-yksiköt on muunnettu SI-yksiköiksi (1 psf = 47,88 Pa). L = pisin vene, B = levein yksirunkoinen vene.

| Mitoitusasia | AS 3962:2020 | California DBW 2005 | Muut lähteet |
| --- | --- | --- | --- |
| Laiturien välinen väylä (fairway) | min 1,5L, suositus 1,75L (kohta 3.1.2) | 1,75L ilman kylkipaikkoja, 1,5L kylkipaikoilla | – |
| Sisäkanava | min max(20 m; 1,5L), suositus max(25 m; 1,75L) | pohjan leveys väh. 22,9 m (75 ft) | – |
| Sisääntulokanava | min max(20 m; L+2 m; 5B), suositus max(30 m; 6B); aallonmurtajan kohdalla min max(15 m; 3B) | väh. 22,9 m | – |
| Syvyys / pohjavara | syväys + ½Hs + liettymisvara + pohjavara: pehmeä pohja max(0,3 m; 10 % syväyksestä), kova pohja 0,5 m | sisääntulo: syvin syväys + 0,91 m, väh. 1,52 m; sisä: + 0,61 m, väh. 1,22 m | – |
| Venepaikan leveys (yksi vene) | B + 1 m (L ≤ 20 m), B + 1,5 m (L > 20 m); esim. 10 m yksirunkoinen 4,9 m | kaava ln(L):n funktiona; 10 m moottorivene 4,24 m, purjevene 3,72 m | Helsingin paikat 2,5–4,5 m |
| Tuplapaikka | 2B + 1 m (≤ 20 m), +1,5 m (20,1–30 m), +2 m (30,1–50 m) | 2 × yhden paikan leveys | – |
| Sormilaituri | pituus ≥ 0,8L ilman peräpaalua; leveys 0,9 m tai kapeneva väh. 0,6 m | leveys 0,76 m (L < 6,1 m) → 1,52 m (L ≥ 18,3 m); esteetön 1,52 m | – |
| Pääkulkulaituri, vapaa leveys | 1,5 m (< 200 m), 2,4 m (> 200 m); esteetön reitti 1,8 m | 1,83 m (< 91 m), 2,44 m (≥ 91 m) | TMR (veneenlaskupaikat): 1,5 m paalujen kohdalla |
| Varalaita / kelluvuusvara | ≥ 50 mm reservikelluvuus kelluvuuskuormalla (3,0 kPa) | 356–610 mm pysyvällä kuormalla; ≥ 254 mm hyötykuormalla | TMR 375–500 mm |
| Kelluvan rakenteen hyötykuorma | 3,0 kPa tai 4,5 kN pistekuorma; vakavuuskuorma 2,0 kPa (julkinen) / 1,5 kPa (yksityinen) | 1,2 kPa; vilkas alue 1,92 kPa; pistekuorma 1,78 kN | – |
| Käyntisilta: kuorma | 4 kPa tai 4,5 kN | 4,79 kPa rakenne, 2,39 kPa siirtyy kellukkeille | – |
| Käyntisilta: leveys | 1,0 m (≤ 10 paikkaa) → 1,8 m (> 120 paikkaa) | väh. 0,91 m; kaksi käyntisiltaa suositeltu | – |
| Käyntisilta: kaltevuus | yleinen 1:4 alimmalla vedellä; esteetön 1:14 ≥ 80 % ajasta, 1:8 ≤ 20 % ajasta | 1V:3H rannikolla (MLLW-tason yläpuolella); esteetön 1:12 | – |
| Aaltoilu satama-altaassa (“hyvä”) | keulasta, T > 2 s: Hs < 0,6 m (50 v) ja < 0,3 m (1 v); kyljestä, T > 2 s: < 0,25 m ja < 0,15 m | betoniponttoneja ei suositella avoveteen, jos aallot ylittävät 0,30–0,36 m, ellei niitä mitoiteta aallonvaimentimiksi | JKR: 0,6 m jatkuvasti, 1 m ajoittain |
| Aaltokuorma kelluville osille | väh. 2 kN/m (ellei tarkemmin lasketa) | sanallinen | – |
| Kiinnittyminen | nopeus ≥ 0,3 m/s; 25–34 m veneet 0,2 m/s, > 34 m 0,15 m/s; neljännespistekiinnittyminen; esim. 10 m vene 7 t, 15 m 20 t | sanallinen | – |
| Kiinnityspisteet | ≥ 3 per sivu kelluvalla paikalla | – | TMR: 200 mm pollari 3 m välein |
| Suunnittelun käyttöikä | 25 v | – | TMR 25 v; Ayyad 50 v (perustelematta) |
| Pysäköinti | 0,25 paikkaa / venepaikka (ellei selvitystä) | 0,60 / venepaikka | – |
| WC | 1 / 40 venepaikkaa | 1 WC + 1 käsienpesu / sukupuoli / 75 venepaikkaa | – |
| Palovesi | letkukelat enint. 30 m välein, kela enint. 36 m | sanallinen + painevaatimukset | Merenkulkulaitos 2007: sammutin enint. 50 m kustakin venepaikasta |

AS 3962:n kohdassa 3.5.4 sormilaiturin leveydet on painettu muodossa “0,9 mm” ja “0,6 mm”. Kyse on ilmeisesti painovirheestä, ja tarkoitettu yksikkö on metri.

## Mitä soveltaa Suomessa

Geometria ja kelluvuus siirtyvät ilmastosta riippumatta. Kuormat, vedenkorkeudet ja järjestelmävaatimukset ovat paikallisia ja vaativat suomalaisen lähteen.

**Sovelletaan suoraan (AS 3962:2020)**

- Väylien, sisäkanavien ja sisääntulon leveydet L- ja B-kertoimina. Monirunkoisten osuuden ollessa yli 25 % leveyksiä kasvatetaan.
- Venepaikan leveys B + 1 m sormilaiturillisille paikoille. Sormilaiturin pituus ≥ 0,8L ja vähintään 3 kiinnityspistettä sivua kohden.
- Välipaalut tuplapaikkoihin, jos aallot tai veneiden peräaallot ylittävät 0,3 m tai jos paikat ovat alttiita sivutuulelle.
- Aaltokriteerit (“hyvä” / “erinomainen” × 0,75 / “kohtuullinen” × 1,25). Sopii suoraan aallonvaimentimien tarvearvioon.
- Kelluvuus ja vakavuus: vähintään 50 mm reservikelluvuus, metasentrinen vakavuuslaskenta (liite A) ja positiivinen kelluvuus umpisolutäytteellä tai osastoinnilla.
- Kiinnittymisenergian vähimmäislähtötiedot: nopeudet ja veneiden uppoumat.
- Esteettömyyden geometria: käyntisillan kaltevuus 1:14 / 1:8, väh. 1,2 m leveys ja esteettömien paikkojen enimmäisetäisyys 200 m maihinnoususta.

**Sovelletaan sovitettuna**

- **Kuormat:** AS:n ja Kalifornian kuorma-arvoja voi käyttää lähtöarvoina. Rakennesuunnittelu ja kuormakertoimet tehdään Suomessa kuitenkin Eurokoodien ja kansallisten liitteiden mukaan (yleistieto, tarkistettava). Valintana kelluville rakenteille 3,0 kPa (AS) on varmalla puolella Kalifornian 1,2 kPa:han nähden.
- **Vedenkorkeus:** AS olettaa vuoroveden (HAT, LAT, CD). Suomessa vedenkorkeus vaihtelee tuulen ja ilmanpaineen mukaan. Tilalle tulevat Ilmatieteen laitoksen toistuvuustasot N2000-järjestelmässä, ja “80 % ajasta” -ehto lasketaan mareografin aikasarjasta.
- **Paalujen korkeus:** AS:n periaate (1/100 v taso + aallot + merenpinnan muutos käyttöiän aikana) sopii, mutta tasot otetaan Ilmatieteen laitoksen turvallisista rakentamiskorkeuksista.
- **Sähkö:** AS 3004:n tilalle SFS 6000 -sarjan marinaosa 7-709 (HD 60364-7-709 / IEC 60364-7-709). AS:n pistorasiataulukon “Overseas”-sarake (16 A / 32 A / 63 A, IP67) vastaa eurooppalaista käytäntöä.
- **Pelastus ja palo:** AS:n letkukelavälit ovat hyvä lähtökohta. Ratkaisu sovitaan Helsingin pelastuslaitoksen kanssa, ja minimitasona käytetään Merenkulkulaitoksen 2007 ohjetta (kohta “Suomen erityispiirteet”).
- **Pysäköinti ja WC:t:** AS 0,25 ja Kalifornia 0,60 autopaikkaa venepaikkaa kohden. Lopullinen mitoitus tehdään Helsingin pysäköintilinjausten ja kysyntäselvityksen pohjalta.

**Ei sovelleta**

- Ayyadin (2022) luvut ja suositukset (esim. 50 v käyttöikä, ankkurin massa = seaflex-kumien lukumäärä × 1 t) ilman riippumatonta tarkistusta.
- JKR:n materiaali- ja mitoitusviittaukset (kumotut BS-standardit) ja trooppiset kestävyysvertailut.
- TMR:n 375–500 mm varalaita sellaisenaan: se on tarkoitettu veneenlaskuramppien kulkulaitureille. Venesataman sormilaitureille sopii yleensä pienempi arvo, ja vaatimus johdetaan AS:n kelluvuus- ja vakavuusehdoista.
- AS:n tulva- ja ajopuumattokuormat, paitsi jokisuistoissa.

## Suomen erityispiirteet, joita ohjeet eivät kata

Jää on suurin aukko: sanaa ice ei esiinny AS 3962:2020:n eikä TMR:n tekstissä. Ratkaisu on tehtävä suomalaisin lähtein.

**Jää**

- Väyläviraston selvityksen (Eranti 2023) mukaan sillanpilareiden termisen jäänpaineen ohjearvoina on käytetty 50–100 kN/m. Selvitys on taustamateriaalia, ei velvoittava normi. Suomenlahden kiintojää oli leutona talvena 2022/23 enimmillään 10–40 cm (FMI), joten 0,4 m jää antaisi paalulle noin 160 kN pystykuorman.
- Pystysuora jääkuorma yksittäiselle paalulle on arviolta P = h² MN (h = jään paksuus metreinä). Täysi kuorma syntyy noin 0,2–0,3 m vedenkorkeusmuutoksella. Paalujen nousu jään mukana on siksi varteenotettava riski kelluvien laitureiden ohjauspaaluissa.
- Ilmasto lämpenee: ankarat jäätalvet harvinaistuvat, mutta jää liikkuu enemmän ja kesken talven tapahtuvan jäidenlähdön riski kasvaa.
- Ponttonilaiturin talvistrategia on päätettävä ennen mitoitusta: nostetaanko sormilaiturit ja ponttonit pois, pidetäänkö vesi auki kuplituksella vai mitoitetaanko rakenteet jäälle. Kuplituksen tehoa ei tässä selvityksessä varmennettu lähteestä.

**Vedenkorkeus**

- Helsingin mareografin äärihavainnot ovat +151 cm (9.1.2005) ja −94 cm (6.2.2026). Vaihteluväli on siis 2,45 m, vaikka vuorovettä ei ole. Toistuvuustasot Helsingin mareografilla ovat 1/50 v 1,80 m ja 1/100 v 1,87 m (2017), ja vuoteen 2050 ne nousevat 1,92 m:iin ja 2,00 m:iin (Leijala ym. 2018; korkeusjärjestelmä tarkistettava).
- Ilmatieteen laitoksen merivesivaroitusten kynnykset Helsingissä ovat −60 cm sekä +80, +115 ja +130 cm. Ne sopivat käyttötilanteiden (käyntisilta, sähkökeskukset) tarkistustasoiksi.
- Turvalliset rakentamiskorkeudet ja suurimmat arvioidut merkitsevät aallonkorkeudet ovat Helsingin avoimena datana (HRI, CC BY 4.0).

**Aallot**

- Helsingin edustalla mitattu suurin merkitsevä aallonkorkeus on 5,2 m. Uusi satama vaatii siksi suojaisen altaan tai aallonvaimentimen, ja AS:n taulukon 4.2 kriteerit tarkistetaan paikkakohtaisella aaltomallilla.

**Kiinnitystavat**

- Helsingin kaupungin satamissa käytetään aisa-, poiju- ja paaluperäpaikkoja, ja paikkaleveydet ovat 2,5–4,5 m. AS:n ja Kalifornian kaavat on tehty sormilaiturillisille paikoille, joten aisapaikkojen leveys- ja pituusmitoitus on johdettava erikseen.

**Pelastus- ja paloturvallisuus (Merenkulkulaitos 2007)**

- Pelastusrengas ja venehaka enintään 50 m kustakin venepaikasta. Renkaassa 25 m kelluva heittoliina, haka vähintään 2 m.
- Tikkaat 25 m välein, jos laiturin vierellä on yli 1 m vettä tai ponttonin kansi on yli 30 cm vedenpinnan yläpuolella.
- Jauhesammutin (väh. 6 kg, 43A 233BC) enintään 50 m kustakin venepaikasta. Yli 100 m laitureilla kiinteä vesijohto.
- Pelastussuunnitelma suositellaan, kun venepaikkoja on yli 100 tai laituripituutta yli 200 m.
- Valvonta: yli 200 venepaikan satamassa 24 h.
- Ohjeen laatinut virasto on lakkautettu. Ohjetta käytetään vielä laajasti (esim. laitetoimittajat viittaavat siihen), mutta sen voimassaolo on tarkistettava Traficomilta.

## Laskuesimerkki: käyntisillan pituus Helsingissä

Esteetön käyntisilta on 3,5 kertaa yleistä pidempi, koska kaltevuusehto on 1:14 eikä 1:4. Pituus lasketaan kaavasta L = Δh / i, jossa Δh on korkeusero kiinteän tukipisteen ja ponttonin kannen välillä ja i on sallittu kaltevuus.

| Korkeusero Δh | Yleinen 1:4 | Esteetön 1:8 (≤ 20 % ajasta) | Esteetön 1:14 (≥ 80 % ajasta) |
| --- | --- | --- | --- |
| 0,6 m | 2,4 m | 4,8 m | 8,4 m |
| 1,0 m | 4,0 m | 8,0 m | 14,0 m |
| 2,45 m (Helsingin havaittu koko vaihteluväli) | 9,8 m | 19,6 m | 34,3 m |

Korkeuserot 0,6 m ja 1,0 m ovat havainnollistavia oletuksia. Todellinen Δh lasketaan mareografin aikasarjasta 80 %:n ja 20 %:n osuuksille, ja siihen lisätään ponttonin varalaidan vaihtelu kuormitettuna. AS 3962:n 25 m enimmäispituus esteettömälle käyntisillalle rajaa ratkaisua. Jos ehto ei täyty, tukipisteen korkeutta voi säätää tai käyttää porrastettua ramppia, kuten standardin huomautus 1 ehdottaa.

## Epävarmuudet ja jatkotoimet

Tärkein puuttuva lähde on PIANCin WG 149 Guidelines for Marina Design (2016), jota ei luettu, koska se on maksullinen. Se on kansainvälinen venesatamaohje, ja Virossa sitä on käytetty pienvenesatamien suunnitteluohjeen pohjana.

- [ ] Hanki PIANC WG 149 (osat I ja II) ja vertaa sitä AS 3962:een, erityisesti talviolosuhteiden osalta.
- [ ] Tarkista, onko Merenkulkulaitoksen 2007 turvallisuusohje edelleen voimassa tai korvattu (Traficom).
- [ ] Vahvista SFS 6000-7-709:n voimassa oleva painos SESKOsta tai SFS:stä.
- [ ] Vahvista Eurokoodien ja lupamenettelyjen (rakennuslupa, vesilupa) vaatimukset kelluville laitureille. Tässä ne on mainittu yleistietona, lähteestä varmentamatta.
- [ ] Lue JKR-ohjeen sivut 17–72 (fenderit, liitteet), jos niitä tarvitaan. Arvio: hyöty Suomen kannalta on vähäinen.
- [ ] Laske kohdekohtainen Δh-jakauma Helsingin mareografin aikasarjasta käyntisiltojen mitoitukseen.
- [ ] Päätä talvistrategia (nosto, kuplitus vai jäämitoitus) ennen ponttonijärjestelmän valintaa.

Rajaus: AS 3962:2020:n luvut 3–8 on luettu kokonaan; luvut 1–2 ja liitteet A–B silmäiltiin. TMR-kriteerit ja Ayyadin artikkeli on luettu kokonaan. Kalifornian ohjeesta on käytetty verkkoversion poimintoja eikä koko 277 000 merkin tekstiä ole käyty läpi rivi riviltä.

## Lähteet

Liitetyt tiedostot (luettu kokonaan tai kuten yllä rajattu):

- Standards Australia: AS 3962:2020 Marina design (käyttäjän liite; tuote: [store.standards.org.au](https://store.standards.org.au/product/as-3962-2020))
- Queensland TMR: [Design Criteria for Floating Walkways and Pontoons, 10/2015](https://www.tmr.qld.gov.au/business-industry/technical-standards-publications/design-criteria-marine) (käyttäjän liite)
- Ayyad, S. M. (2022): [Design criteria for the floating walkways and pontoons considering the extreme climatic conditions](https://doi.org/10.33714/masteb.1053864). Marine Science and Technology Bulletin 11(2), 169–178 (käyttäjän liite)

Verkosta avatut:

- JKR Malaysia: [Marina Design Guidelines – JKR CPUM (Scribd)](https://www.scribd.com/document/832982979/Marina-Design-Guidelines-JKR-CPUM), sivut 1–16
- California DBW: [Layout & Design Guidelines for Marina Berthing Facilities, 2005](https://demo2.parks.ca.gov/pages/28702/files/Guide05.pdf)
- Merenkulkulaitos: [Venesatamien turvallisuusohjeet 3/2007](https://www.doria.fi/handle/10024/141996)
- Eranti, E.: [Sisävesi- ja rannikkorakenteiden jääkuormat, Väyläviraston julkaisuja 86/2023](https://www.doria.fi/bitstream/10024/188239/1/vj_2023-86_978-952-405-132-3.pdf)
- Ilmatieteen laitos: [Sea records](https://en.ilmatieteenlaitos.fi/sea-records), [Warnings on the sea water level](https://en.ilmatieteenlaitos.fi/warnings-on-the-sea-water-level), [Wave height records in the Baltic Sea](https://en.ilmatieteenlaitos.fi/wave-height-records-in-the-baltic-sea)
- Helsinki / HRI: [Safe heights for buildings and highest significant wave heights in Helsinki](https://hri.fi/data/en_GB/dataset/07d62438-a279-4475-ab8d-479c1eb3d4b5)
- Helsingin kaupunki: [Venesatamien vapaat paikat ja paikkaleveydet](https://www.hel.fi/fi/uutiset/venesatamissa-viela-vapaita-venepaikkoja)
- SFS: [IEC 60364-7-709 (SFS-myynti)](https://sales.sfs.fi/julkaisu.html.stx?id=375914)
- PIANC: [Guidelines for marina design, WG 149 (IMIS-tietue)](https://marineinfo.org/doc/publication/261305) (ei luettu)
- City of Newport Beach: [Harbor Design Criteria 2017](https://newportbeachca.gov/home/showpublisheddocument/54538/636305248375500000) (Kalifornian ohjeen ajantasaisuuden tarkistus)
- Leijala ym. 2018: [Helsingin mareografin toistuvuustasot, NHESS 18, taulukko 2](https://nhess.copernicus.org/articles/18/2785/2018/nhess-18-2785-2018-t02.pdf)
- Ilmatieteen laitos: [Alimmat suositeltavat rakentamiskorkeudet](https://en.ilmatieteenlaitos.fi/minimum-elevations-for-foundations-on-the-coast), [Jäätalvi 2022/2023](https://en.ilmatieteenlaitos.fi/ice-winter-2022-2023)
- Traficom: [Vesikulkuneuvokanta alueittain ja pituusluokittain (PxWeb)](https://trafi2.stat.fi/PXWeb/pxweb/en/TraFi/TraFi__Vesiliikenne/070_vesku_tau_107.px/)
- [Marina-app-repo (vitu-cpu/marina-app), commit c8eee52](https://github.com/ViTu-CPU/Marina-app)
