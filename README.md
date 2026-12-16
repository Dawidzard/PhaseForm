# Phaseform 1.1.2

See the [stabilization report](STABILIZATION.md) for the CoolProp WASM fix, results and limitations. Run `npm install` and `npm test` with Node 24 for the live and historical suites. The [R134a diagnostic project](examples/R134a_System.json) reproduces the single-stage test configuration.

## Run

Open `index.html` with the adjacent `js/` and `css/` directories in place. The ordered classic scripts work directly from disk without a development server. Both source and standalone editions load CoolProp WASM 6.6.0 from a CDN.

## System builder controls

- Scroll over the canvas to zoom around the pointer. Drag empty space to pan or pinch with two fingers. Double-click empty space or use **Fit** to frame the system.
- Select equipment and press **R** to turn clockwise or **Shift+R** to turn counterclockwise. The toolbar arrows do the same. Use **Flip ports** in the inspector to mirror the connections.
- The symbol and ports rotate in 90° steps while text remains upright. Orientation is saved in the project and supports Undo/Redo. It has no effect on the thermodynamic model.

## Build and test

With Node 24 installed, run these commands from the project root.

```sh
npm install
npm run build
npm test
```

The dependency-free build creates `dist/index.html` and `dist/phaseform_v1_1_test_runner.html`. Either can travel as one file. The build also refreshes the checked-in browser runner shell from the main HTML. Edit `tests/browser.js` to change browser checks. Run the build after changing markup or script order.

## Source layout

| Area | Files in `js/` |
| --- | --- |
| Refrigerants, examples and shared workspace state | reference.js, state.js |
| Equipment, graph validation and routing | graph.js |
| Graph planning and physical verification | compiler.js |
| WASM boundary, property handles and reference offsets | wasm.js, engine.js |
| Expression evaluation, dependencies and solve scheduling | expressions.js, solver.js |
| Property field and visualization | field.js, diagrams.js, phase.js, schematic.js |
| Project files, history, editing and PDF | projects.js, editing.js, pdf.js |
| Workspace and system builder | tables.js, workspace.js, editor.js |
| Compiler preflight, publication and startup | compile-cycle.js, app.js |

The application and regression runner share the same scripts up to the last entry point. The UI uses shared browser bindings. The compiler, graph, expression evaluator, solver and property engine keep internal functions or mutable lifecycle state in private closures. Styles live in `css/styles.css`.

Switch to System builder → System examples. You can load any of 12 configurations (six original OTH tasks and the five additional exercises, with the sixth advanced configuration being the no-external-intercooler variant of exercise 3). Loading a template sets its refrigerant, IIR reference and bar absolute. Press Compile & solve. Inspect the p–h and T–s charts, states, results and stream/equipment bindings. Save a JSON or open an existing project. Every advanced project is included in both cycle-first and system-first form in examples/advanced/.

For a blank project use New, choose the refrigerant, place the equipment and connect directed ports. Specify the appropriate saturation temperatures or pressures, efficiencies and duties, then compile. The compiler recognizes topology, not template title, file name, equipment IDs or positions. It rejects unsupported or underdetermined graphs rather than producing a fictitious cycle.

## What's new

### Parallel evaporator family (Advanced 01, 02, 05)

A **Coil intercooler** has four inlet ports (two independent LP vapor feeds, flash make-up and sealed high-pressure liquid coil inlet) and two outlets (saturated HP vapor and coil liquid outlet). Condenser liquid splits between the coil and flash valve; coil liquid splits between evaporator valves. Both evaporator cooling duties are required. Each LP compressor has its own suction pressure and discharges at the vessel pressure. The solver computes both LP flows, the HP flow, central flash make-up, each compressor work and both m³/s and m³/h inlet-volume estimates. Split fractions, mass maps and energy checks depend on the equations, not saved results.

A **Flooded evaporator** block represents the local separator and recirculating evaporator as one net-flow component. The supplied problems specify net cooling duties but not internal circulation ratios, so arbitrary liquid recirculation is not fabricated. The correct external cycle is compiled and the internal loop is represented conceptually by the equipment symbol.

### Vapor regulator family (Advanced 04)
A **Vapor pressure regulator** isenthalpically throttles vapor from the warmer evaporator to the colder evaporator pressure. The low-side mixer determines LP suction enthalpy from both evaporator duties and mass flow. The intermediate separator and high-side mixer determine HP mass flow and suction enthalpy. Vapor suction, pressure ordering, valve, junction, separator, mixer and whole-system conservation are checked.

### Direct-contact flash family (Advanced 03 and 03b)
The existing flash intercooler supports both with and without the external intercooler. Removing the external intercooler and reconnecting LP discharge directly to the vessel vapor inlet compiles the no-external-intercooler variant. The external liquid subcooler is retained. Compressor theoretical volume of 300 m³/h determines absolute HP mass flow. The pressure is assumed geometric mean of the outer absolute pressures unless explicitly specified, because the exercise does not provide an intermediate pressure. Both variants use the same assumption.

## Supported scope
All 11 distinct exercises supplied to date (12 configurations) have system-first and cycle-first models. This is topology-aware compilation for the supported steady-state refrigeration families, NOT a universal nonlinear plant solver. The new parallel families require exactly two evaporator branches; independent cooling duties set their absolute mass flows. Pressure losses except expansion/regulation, transient operation, refrigerant mixture fractionation, compressor maps, thermal sizing and undocumented flooded circulation are outside scope. Compressor volume assumes ideal theoretical inlet volume; it is not a hardware selection.

Chart connections through mixers, splitters and vessels are dashed mass/energy accounting associations, not continuous single-stream processes. Splitters duplicate thermodynamic states at the branch outlets while solving distinct mass flows. Equipment-to-process and stream-to-state mapping is one-to-one for streams and remains synchronized while graph and analysis are unchanged.

## Validation and next step
Open phaseform_v1_1_test_runner.html, press Run all 12 systems, then Download JSON report. It performs fresh CoolProp calculations for both modes, numerical and physical comparison, all template settings, and checks graph-to-state mapping and paths. The six old systems are compared with the prior recorded CoolProp baseline; advanced systems are compared with independent Climalife table calculations documented in ADVANCED_VALIDATION.md (the previous report's unsupported system-first notes are superseded by this version). REVIEW is a reference deviation; FAIL is compilation/physics/equivalence; BLOCKED is engine unavailable.

**Local validation completed** with the actual compiler, dependency evaluator, property-state oracle built from independent table calculations, and prior recorded CoolProp values. All six new configurations passed, including 90/90 reference formula comparisons and 710 physical/algebraic checks in the six original advanced template runs. Every original state is matched to the independent table-state oracle; equivalent renamed/reordered graphs, changed units, swapped splitter outlets, doubled specified loads/volumes, incomplete graphs and inconsistent known flow specifications were also tested. Previous regression tests passed: 18 legacy, 16 series, 20 additional and six recorded-state replays, plus six synchronization suites.

The pre-refactor browser run is recorded in [STABILIZATION.md](STABILIZATION.md). The modular Node suite executes both source and standalone script sequences with live CoolProp and a stubbed display.

### Historical validation scripts
- From validation/, run `python build_advanced.py` then `node test.cjs`. This rebuilds the independent reference numbers and exercises the actual compiler kernel embedded in the test.
- From tests/, run `node legacy_compiler_tests.cjs`, `node series_network_tests.cjs`, `node validate_recorded.cjs`, `node replay_solver.cjs`, `node sync_tests.cjs`.

This is an educational engineering workstation for technical review, not certified industrial design software.
