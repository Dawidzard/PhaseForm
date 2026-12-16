# Phaseform 1.0.1 — dodatni zadaci, validacija i ograničenja

## 1. Ispravka gotovih sistema

Izbor System examples → OTH 01–06 sada učitava **cijeli projekat**, ne samo graf opreme. Svi ovi primjeri iz zbirke koriste R717 (amonijak), IIR referencu i bar (apsolutni pritisak). Ako postoji prethodni sadržaj, aplikacija traži potvrdu prije zamjene; ne reinterpretira stare termodinamičke tačke pod novim fluidom. Korisnik naknadno može promijeniti fluid. JSON projekti zadržavaju svoj fluid.

U inspektor kompresora je dodat **Theoretical suction volume [m³/h]**. Za idealnu teorijsku zapreminu maseni protok je V/(3600 v_usis). U serijskom ciklusu i podržanim razgranatim ciklusima ovaj podatak može odrediti apsolutni protok, a dodatne specifikacije se provjeravaju na konzistentnost. Ne modelira se realna zapreminska efikasnost kompresora ili mapa proizvođača.

Za ručne modele dodate su trajne oznake accounting na vezama. Iscrtavaju se isprekidano: miješanje i separacija nisu neprekidna putanja jedne čestice fluida. Lokalna recirkulacija u potopljenim isparivačima nije numerički određena zadacima.

## 2. Izvori i metod

Zadaci: dostavljeni dokument **Dodatni zadaci za vežbu.pdf**, zadaci 1–5.

Nezavisni referentni proračun koristi objavljene termodinamičke tablice dobavljača rashladnih fluida, Climalife:

- [R717 – tehnički dokument](https://climalife.com/wp-content/uploads/2022/09/uploadsproductmediadocumentnh3-r-717-en.pdf)
- [R134a – tehnički dokument](https://climalife.com/wp-content/uploads/2022/09/uploadsproductmediadocumenthfc-r-134a-en.pdf)

Iz tablica su uzeti pritisci zasićenja, entalpije, entropije i specifične zapremine. Interpolacija je linearna po temperaturi ili stepenu pregrijanja, a za pritisak zasićenja u ln(p). Za pothlađenu tečnost uzeto je približno h(p,T) ≈ h_f(T). Entalpijska referenca u tabeli amonijaka je drugačija od IIR reference aplikacije, ali razlike entalpija i isentropske relacije ostaju nepromijenjene pri dodavanju konstantnog referentnog pomjeraja. Ovo nije tvrdnja da je Climalife nezavisna fundamentalna jednačina stanja ili sertifikovana validacija; izvori svojstava mogu dijeliti model/eksperimentalne podatke.

Dodatni autoritativni izvor za buduću provjeru pojedinačnih stanja je [NIST Chemistry WebBook, SRD 69](https://webbook.nist.gov/chemistry/fluid/). On omogućava izbor fluida, jedinica i izobarnih ili zasićenih svojstava. **NIST brojčani rezultati nisu korišćeni** u ovim tabelama; ovo je referenca za sljedeću, nezavisnu provjeru.

U svim zadacima pretpostavljeni su stacionarni režim, zanemarljivi gubici pritiska, izentropsko sabijanje i izentalpsko prigušivanje; suvo zasićena para na izlazima isparivača osim gdje se tok dalje miješa. Zadatak 3 ne navodi međupitisak niti zapreminsku efikasnost. Za jedinstven brojčani primjer uzeta je idealna zapreminska efikasnost 1 i p_m = sqrt(p_e p_c), oko 4.309 bar abs. Obje varijante koriste jednak međupitisak; zadržano je vanjsko pothlađivanje tečnosti na 34°C.

## 3. Referentni rezultati iz tablica

Ovo su **približni referentni brojevi**, ne rezultate svježe pokrenutog CoolProp-a. Discharge temperatura je HP osim zadatka 4 gdje je LP.

| Zadatak | Fluid | Temperatura potisa [°C] | Teorijske zapremine kompresora | COP |
|---|---|---:|---|---:|
| 1 | R717 | 112.7 | LP1 0.1114, LP2 0.1311, HP 0.0844 m³/s | 2.346 |
| 2 | R717 | 88.7 | LP1 396.5, LP2 286.0, HP 281.7 m³/h | 3.099 |
| 3 | R717 | 93.1 | HP 300 m³/h (zadato) | 3.072 |
| 3 bez spoljnog međuhlađenja | R717 | 93.1 | HP 300 m³/h (zadato) | 3.011 |
| 4 | R134a | 10.0 (LP) | LP 700.0, HP 265.5 m³/h | 3.601 |
| 5 | R717 | 112.7 | LP1 364.0, LP2 228.1, HP 301.7 m³/h | 2.908 |

Zadatak 3, sa spoljnim međuhlađenjem: rashladni učinak 289.08 kW, snaga NP 40.72 kW, snaga VP 53.38 kW. Bez spoljnog međuhlađenja: rashladni učinak 279.09 kW, snaga NP 39.31 kW, snaga VP 53.38 kW. Delta COP = 0.0612 (sa minus bez), približno 2% veći COP sa spoljnim međuhlađenjem. Ovaj broj je uslovljen pretpostavljenim p_m.

## 4. Bilansi i redoslijed rješavanja

### Zadaci 1, 2 i 5: dva niskopritisna kompresora i centralna posuda

Oznake u JSON modelu: 1 i 3 usis LP1/LP2; 2 i 4 potisi LP1/LP2; 5 usis HP; 6 potis HP; 7 kondenzovana tečnost; 8 izlaz visokopritisne cijevne zmije; 9 i 10 poslije ventila za isparivače; 11 poslije ventila za dovod tečnosti u međuposudu.

- Maseni protoci LP grana: m1 = Q1/(h1 − h8), m2 = Q2/(h3 − h8).
- Bilans centralne posude uključujući unutrašnji prenos toplote s cijevne zmije: mH = [m1(h2 − h8) + m2(h4 − h8)]/(h5 − h7).
- Dodatni dovod kondenzovane tečnosti u posudu: mflash = mH − m1 − m2.
- Ukupna snaga: W = m1(h2 − h1) + m2(h4 − h3) + mH(h6 − h5).
- COP = (Q1+Q2)/W; mH(h6−h7) = Q1+Q2+W.
- Zapremine m*v na usisu, množenje s 3600 za m³/h.

Za zadatak 1 obje LP grane imaju ista termodinamička stanja pa se njihove krive na dijagramu poklapaju, ali protoci i zapremine nisu jednaki. Recirkulacija lokalnih separatora u 1 i 5 ne mijenja neto tok iz idealnog bilansa; količina recirkulacije nije poznata.

### Zadatak 3: dvostepeno prigušivanje i potpuna međufazna hladnjača

Model sa i bez vanjskog međuhlađenja koristi isto numerisanje: 1,2 (LP kompresor), 3 izlaz vanjskog međuhladnjaka (u varijanti bez njega je isti kao 2), 4 i 5 (HP kompresor), 6 kondenzat, 7 pothlađena tečnost, 8 ulaz u flash, 9 zasićena tečnost iz posude, 10 poslije LP ventila.

- mH = 300/(3600*v4), a = mL/mH = (h4−h8)/(h3−h9).
- Q0 = mL(h1−h10); WLP = mL(h2−h1); WHP = mH(h5−h4).
- Bez vanjskog međuhlađenja: h3 := h2, ponovo se računa a.
- COP = Q0/(WLP+WHP). Bilans uključuje toplotu iz kondenzatora, spoljnog pothlađivača i međuhladnjaka.

### Zadatak 4: R134a, dva isparivačka pritiska — jedan LP kompresor

Oznake: 1,2 izlazi iz isparivača; 3 para nakon regulatora konstantnog pritiska; 4 LP usis (smjesa); 5 LP potis; 6 zasićena para iz separatora; 7 HP usis (smjesa); 8 HP potis; 9 tečnost iz kondenzatora; 10 pothlađena tečnost; 11 ulaz u separator; 12 zasićena tečnost iz separatora; 13,14 izlazi iz ventila.

- m1 = 50/(h1−h12), m2 = 105/(h2−h12), mL = m1+m2.
- h3 = h1; h4 = (m1*h3 + m2*h2)/mL.
- x11 određuje udio pare iz separatora; mH = mL/(1−x11).
- h7 = (1−x11)*h5 + x11*h6.
- Isentropsko sabijanje 4→5 i 7→8; ukupno W=mL(h5−h4)+mH(h8−h7).
- COP=155/W. Usisne zapremine su mL*v4*3600 i mH*v7*3600.

## 5. Šta je zaista testirano

- **6/6** naprednih cycle-first konfiguracija: produkcioni evaluator zavisnosti stanja i formula ponovio je nezavisni Python proračun, uz testni oracle sa interpoliranim tabličnim svojstvima. 67 stanja, 90 formula.
- **1/1** novi system-first proračun (zadatak 3 sa vanjskim međuhlađenjem): produkcioni kompajler i evaluator, **90/90** provjera, prošli na istom testnom oracle-u. Dodatno je tačno reprodukovan teorijski zadati protok zapremine 300 m³/h i ista rješenja kao cycle-first.
- Šest definicija gotovih projekata provjereno je za fluid, jedinice, zatvorenu topologiju i plan kompajlera.
- Raniji offline OTH testovi ponovljeni sa izmijenjenim kompajlerom: 18/18 legacy, 16/16 serijski, 6/6 ponovljeni proračuni iz ranije zabilježenih CoolProp stanja, svih 6 provjera sinhronizacije, 20/20 dodatnih provjera.
- Bilansi svih referentnih konfiguracija zatvoreni su numerički do greške zaokruživanja; zatvaranje bilansa je neophodno, ali nije dovoljan dokaz ispravne fizičke interpretacije.

**Nije još izvršena svježa verifikacija ovih zadataka sa CoolProp WASM u stvarnom browseru.** Lokalno okruženje nema funkcionalan Chromium niti CoolProp paket; browser runner je isporučen za taj korak. Offline oracle provjerava logiku formula, ali nije nezavisan drugi EOS proračun. U testeru je za glavne veličine definisano 3% relativne tolerancije, potisnu temperaturu 3°C, međupitisak 2%, bilans 0.05 kW, a promjenu COP 0.03 apsolutno. Tolerancije su kriteriji za pregled razlika, ne garantovane greške.

## 6. Kako pokrenuti

1. Raspakuj ZIP. Otvori index.html.
2. Za gotove stare primjere: izaberi System builder → System examples, pa Compile. Provjeri da automatski učitava R717.
3. Za nove zadatke: Open JSON → examples/advanced/Advanced_XX_Cycle.json. Uključi Dual za p–h i T–s, pogledaj States i Formulas. Svi ulazi i formule su promjenjivi; nema prepisanih konačnih vrijednosti.
4. Za treći zadatak iz šeme: Open JSON → examples/advanced/Advanced_03_System.json → Compile. U HP kompresoru je V_m3h = 300. U tanku možeš zadati drugi međupitisak (kPa abs). Varijanta bez spoljnog međuhlađenja i ostali zadaci su trenutno cycle-first modeli.
5. Pokreni phaseform_advanced_test_runner.html → Run advanced tests → Download JSON report. Pošalji nastali JSON na pregled. Za regresiju prethodnih 6 zadataka, pokreni phaseform_v1_0_1_regression.html.

Dodatni zadaci 1, 2, 4, 5 **nisu automatski kompajlabilni iz proizvoljno nacrtane šeme** u ovoj verziji, jer zahtijevaju nove topologije s paralelnim isparivačima, dubokim unutrašnjim pothlađivanjem, višestrukim miješanjem ili regulacijom pritiska pare. Za njih je cycle-first tačka/formula programabilni solver. To je prirodna sljedeća razvojna granica, nije kvar property engine-a.

Za offline reproducibilnost: iz direktorijuma validation pokreni python build_advanced.py, zatim node offline_tests.cjs. Tablični numerički uzorci i rezultati su u properties.json, cases.json i offline_results.json. Ovi uzorci služe samo testiranju, nisu korišćeni umjesto CoolProp-a u produkcionoj aplikaciji.
