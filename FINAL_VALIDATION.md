# Phaseform — završna verifikacija

**Status:** šest od šest generisanih modela prolazi poređenje sa prethodno stvarno izračunatim CoolProp stanjima. Ovo nije novi nezavisni CoolProp proračun: lokalni browser i eksterni motor nisu bili dostupni. Na korisnikovom računaru pokrenuti završni HTML tester.

## Sažetak poređenja

| Zadatak | Stanja | COP Phaseform | COP rukopis | Odstupanje COP | Rukopisni status |
|---|---:|---:|---:|---:|---|
| OTH 01 | 4 | 5.58744 | 6.172 | -9.47% | REVIEW |
| OTH 02 | 5 | 5.82828 | 6.440 | -9.50% | REVIEW |
| OTH 03 | 7 | 5.14722 | 5.490 | -6.24% | REVIEW |
| OTH 04 | 7 | 2.61207 | 2.620 | -0.30% | PASS |
| OTH 05 | 11 | 2.81593 | 2.850 | -1.20% | REVIEW |
| OTH 06 | 10 | 2.92858 | 2.960 | -1.06% | PASS |

- 6/6: generisane jednačine, fizičke provjere i svi dostupni prethodno izračunati rezultati se poklapaju.
- 363/363: provjere svojstava, stanja, bilansa i numeričkog poređenja (zasnovane na prethodno izračunatim stanjima).
- 54/54: posebni testovi modela, serijskog i branched compiler-a (18 + 16 + 20).
- 6/6: produkcijski evaluator izraza i state dependency solver reprodukuju rezultat uz testni recorded-property oracle.
- 169/169: provjere mapiranja svih streamova i procesa te stale/JSON signature logike.
- 25/35 rukopisnih vrijednosti unutar prethodno definisanih tolerancija; 2 zadatka PASS, 4 REVIEW. Nema FAIL u ovom recorded-state poređenju.

## Svaki rezultat u odnosu na rukopisno rješenje

Tolerancije korišćene u prethodnom testeru: 3% za COP, 8% za rad/toplotu, 5 °C za izlaznu temperaturu, 0.20 za ΔCOP, 3 procentna poena za pad COP, 0.02 za a i 0.01 za g. Ovo su heurističke tolerancije poređenja, ne normativni kriterijumi inženjerske tačnosti.

### OTH 01 — Single-stage vapor compression

| Veličina | Phaseform | Rukopis | Razlika (%) | Status |
|---|---:|---:|---:|---|
| q0 | 1108.70137 | 1108.34000 | +0.03% | PASS |
| w | 198.42729 | 179.58000 | +10.50% | REVIEW |
| qkd | 1307.12866 | 1287.92000 | +1.49% | PASS |
| COP | 5.58744 | 6.17200 | -9.47% | REVIEW |
| T_out | 88.27525 | 82.00000 | +7.65% | REVIEW |

Rezidual energetskog bilansa: 0.000e+00 kJ/kg (referentni maseni tok).

### OTH 02 — Single-stage with external subcooler

| Veličina | Phaseform | Rukopis | Razlika (%) | Status |
|---|---:|---:|---:|---|
| q0 | 1156.48909 | 1156.46000 | +0.00% | PASS |
| w | 198.42729 | 179.58000 | +10.50% | REVIEW |
| qph | 47.78772 | 48.12000 | -0.69% | PASS |
| COP | 5.82828 | 6.44000 | -9.50% | REVIEW |

Rezidual energetskog bilansa: 0.000e+00 kJ/kg (referentni maseni tok).

### OTH 03 — Single-stage with internal heat exchanger

| Veličina | Phaseform | Rukopis | Razlika (%) | Status |
|---|---:|---:|---:|---|
| q0 | 1204.71955 | 1207.92000 | -0.26% | PASS |
| w | 234.05238 | 220.00000 | +6.39% | PASS |
| COP | 5.14722 | 5.49000 | -6.24% | REVIEW |
| COP_ref | 5.58744 | 6.17000 | -9.44% | REVIEW |
| delta_COP | 0.44022 | 0.68000 | -35.26% | REVIEW |
| drop_pct | 7.87878 | 11.00000 | -28.37% | REVIEW |

Rezidual energetskog bilansa: -2.274e-12 kJ/kg (referentni maseni tok).

### OTH 04 — Two-stage series refrigeration

| Veličina | Phaseform | Rukopis | Razlika (%) | Status |
|---|---:|---:|---:|---|
| q0 | 1085.78763 | 1085.68000 | +0.01% | PASS |
| w | 415.68075 | 413.59000 | +0.51% | PASS |
| qkd | 1427.32301 | 1425.92000 | +0.10% | PASS |
| qph | 19.22419 | 19.35000 | -0.65% | PASS |
| qmh | 54.92118 | 54.00000 | +1.71% | PASS |
| COP | 2.61207 | 2.62000 | -0.30% | PASS |
| T_out | 136.43529 | 136.00000 | +0.32% | PASS |

Rezidual energetskog bilansa: 0.000e+00 kJ/kg (referentni maseni tok).

### OTH 05 — Two-stage flash separator + mixer

| Veličina | Phaseform | Rukopis | Razlika (%) | Status |
|---|---:|---:|---:|---|
| a | 0.86975 | 0.87000 | -0.03% | PASS |
| q0 | 1091.25509 | 1091.30000 | -0.00% | PASS |
| w | 387.52948 | 383.11000 | +1.15% | PASS |
| qkd | 1411.79286 | 1407.92000 | +0.28% | PASS |
| qph | 19.22419 | 19.35000 | -0.65% | PASS |
| COP | 2.81593 | 2.85000 | -1.20% | PASS |
| T_out | 130.15506 | 123.00000 | +5.82% | REVIEW |

Rezidual energetskog bilansa: 7.105e-14 kJ/kg (referentni maseni tok).
Maseni udio niskog stepena a = 0.86974668.
Rezidual flash bilansa = 0.000e+00 kJ/kg HP.
Rezidual mješača = 2.274e-13 kJ/kg HP.

### OTH 06 — Two-stage direct-contact flash intercooler

| Veličina | Phaseform | Rukopis | Razlika (%) | Status |
|---|---:|---:|---:|---|
| g | 0.05471 | 0.05388 | +1.55% | PASS |
| q0 | 1022.61189 | 1023.73000 | -0.11% | PASS |
| w | 349.18384 | 345.78000 | +0.98% | PASS |
| qkd | 1307.80874 | 1305.92000 | +0.14% | PASS |
| COP | 2.92858 | 2.96000 | -1.06% | PASS |
| T_out | 88.54232 | 88.00000 | +0.62% | PASS |

Rezidual energetskog bilansa: -2.132e-14 kJ/kg (referentni maseni tok).
Maseni udio niskog stepena a = 0.81503702.
Rezidual flash bilansa = 1.279e-13 kJ/kg HP.
Dodatno isparena masa g = 0.05470966.

## Šta konsultant treba provjeriti

1. OTH 01–03: izlazna entalpija kompresora očitana na rukopisnom grafikonu i odgovarajuća svojstva NH₃. Odstupanje rada od oko 10.5% u prva dva primjera prenosi se na COP. Razlika izvora/osobina ili očitavanja je moguća, ali nije nezavisno razriješena.
2. OTH 05: temperatura visokostepenog kompresora iz rukopisa (123 °C) prema CoolProp rezultatu (130.155 °C).
3. OTH 05–06: referentni maseni tok i definicije g i a, provjera fazne i energetske ravnoteže u vessel-u, te značenje isprekidanih linija.
4. Na svakoj šemi provjeriti režim eta, temperaturu ili pritisak isparavanja/kondenzacije, međuhladnjak, subcooler i stvarna ograničenja modela.
5. Pokrenuti finalni browser runner i sačuvati JSON, zatim ručno demonstrirati portove, crtanje, izmjene parametara, kreiranje novog projekta, mapiranje selekcija i Save/Open.

Izvor rukopisnih poređenja: korisnikov dokument *OTH rešenja zadataka.pdf*, stranice 1, 2, 3, 4, 5–6 i 7–8, respektivno. Izvor stvarnih numeričkih podataka: korisnikov prethodni browser izvještaj, priložen u tests/recorded_coolprop_baseline.json.
