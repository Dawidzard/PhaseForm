# Phaseform 1.1.1 stabilization report

16 December 2026 · Node 24.19 and Chrome on Windows · coolprop-wasm 6.6.0

## Reproduction and diagnosis

Before editing the app, injecting a WebAssembly.RuntimeError at AbstractState.update reproduced all three messages. The old preflight reported an unavailable reference. The state loop then attempted two more updates with the same failed module and a dependent expression reported that state 3 had no result.

An isolated experiment with the unmodified npm binary then reproduced a real memory trap independently of the editor. On one HEOS R717 handle, repeating QT_INPUTS with quality 0 and temperature 520 K raised normal C++ property errors, then trapped on attempt 665. Instrumentation of the exported stack pointer showed a drop from 4444976 to 4444880 on one rejection, 96 bytes lost from a 65536-byte stack. Exception reference counting alone did not prevent the trap. The exact failure count depends on the native operation and call history.

Exceptions escaping the pinned Embind build left the native stack displaced. Even valid projects can encounter rejected property queries when sampling diagram curves. The historical validation runner disables the full field and primarily exercises valid inputs. Its success was compatible with this accumulating fault. The exact sequence in the original session is unknown.

## Changes

- Load one shared initialization promise. Cache compiled code only for restart. Probe an isolated R134a state and dispose it before publishing a ready engine.
- Handle the pinned Emscripten throw and resume paths at the native boundary. Restore the saved stack pointer and balance begin/end catch only for recognized native exceptions. Discard the entire module on traps or cleanup failure. Never run a destructor on a trapped instance.
- Reuse a healthy state per fluid. Retire it on a switch and reject stale handles. A solve or compiler preflight can retry once with fresh memory. A trap during a stand-alone probe or background field invalidates the engine and cancels that field. The next calculation reloads it.
- Validate pairs, finite SI inputs, absolute pressures and temperatures, quality, saturation limits, returned properties and project units. Preserve the reference on rejected switches. Propagate the failing state and pair through preflight before publishing generated inputs.
- Retain the editor, graph rules, thermodynamic equations, chart UI and original reference tolerances. Synchronize the browser runner with the application source.

## Results

The desktop Chrome runner loaded the CDN engine and passed 12/12 cases and 12/12 settings with zero reviews, failures or blocks. The Node suite used the same pinned npm WASM and the production code extracted from index.html. Both paths produced the following COP values rounded to six decimals.

| Configuration | Cycle-first | System-first |
|---|---:|---:|
| OTH 01 | 5.587444 | 5.587444 |
| OTH 02 | 5.828276 | 5.828276 |
| OTH 03 | 5.147222 | 5.147222 |
| OTH 04 | 2.612071 | 2.612071 |
| OTH 05 | 2.815928 | 2.815928 |
| OTH 06 | 2.928577 | 2.928577 |
| Advanced 01 | 2.347465 | 2.347465 |
| Advanced 02 | 3.102833 | 3.102833 |
| Advanced 03 | 3.073923 | 3.073923 |
| Advanced 03b | 3.012808 | 3.012808 |
| Advanced 04 | 3.609615 | 3.609615 |
| Advanced 05 | 2.909711 | 2.909711 |

Additional live checks passed.

- R134a, DEF, evaporation −20 °C, condensation 30 °C, 5 K superheat, 3 K subcooling, efficiency 0.8 and zero pressure drops gave COP 3.275433109. Suction was −15 °C and condenser outlet 27 °C. The tests independently check efficiency and isenthalpic expansion.
- Blank project, manual state and connection construction, 100 solves, manual and compiled JSON round trips, bar/kPa/MPa, all four references and typed enthalpy shifts.
- All 24 refrigerants at a saturation point, repeated fluid switches, rejected CO₂ normal boiling reference, invalid input correction, dependent errors and full diagram field generation.
- 3000 real rejected updates on the same handle with unchanged stack pointer and subsequent successful properties. Injected fatal traps during preflight and solving verified immediate isolation, single shared reload, recovery and failed-compile rollback.
- All seven existing Node scripts completed with exit code zero. Their recorded or tabulated checks supplement the live calculations.

## Repeat and limitations

Install Node 24, run `npm install` then `npm test`. After application edits run `npm run sync-runner`. Open phaseform_v1_1_test_runner.html and press Run all 12 systems for the browser checks. Load examples/R134a_System.json and compile to inspect the diagnostic cycle.

The native catch adapter depends on the 6.6.0 package ABI. Revalidate before changing versions. Browser startup still requires CDN access. The expanded interaction tests call application functions with display and file dialogs stubbed. They check project serialization and recalculation, without automating every mouse gesture, filesystem dialog or browser. The 24-fluid smoke test covers one point per fluid. It does not establish accuracy throughout each equation of state's domain.
