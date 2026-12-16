# Phaseform 1.0.1 — advanced exercise update

Read ADVANCED_VALIDATION.md first for the fluid-loading fix, new compressor volume input and all five advanced tasks. Run phaseform_advanced_test_runner.html for fresh browser validation. Advanced models are in examples/advanced/. The notes below describe the earlier final release and its retained capabilities.

# Phaseform — final v1.0 (iterations 11 & 12)

An original thermodynamic workstation for cycle-first and system-first refrigeration analysis.

## Quick demo

1. Unzip the entire folder. Open **index.html** in Chrome or Edge. Internet is required for the first/load-time CoolProp WASM 6.6.0 property engine; no server or installation is required.
2. Click **Open** and choose **examples/OTH_06_System.json** (or any of OTH_01 through OTH_06). These are blank analysis projects containing only actual connected equipment, stream topology and operating specifications. All six use ammonia (R717), IIR reference, bar.
3. In **System Builder**, click **Compile & solve**. Phaseform generates the state constraints and formulas, validates the physical model and constructs the P–H and T–S charts. The system is retained.
4. Select a stream in System Builder, view its solved properties and normalized mass flow, then click **Inspect ↗** to go to the chart. Pin a state or process in the chart and click **Show in system** to locate the exact stream/equipment. Select a component and use **Linked processes** to navigate in the other direction.
5. In Cycle analysis switch between P–H, T–S, dual and 3D views. Zoom/pan as before; use Reset/Fit to restore the standard view.
6. Return to the System Builder and modify an operating temperature, pressure, efficiency, or known flow/duty. The analysis becomes **OUT OF DATE**. Click **Compile & solve** again. The previous solution is not replaced when preflight rejects the new inputs.
7. Use **New** while in System Builder for a truly blank project. Place equipment, click an outlet then an inlet (pipes route automatically), enter operating conditions, and compile. Save as JSON and reopen later. No arbitrary topology is ever silently treated as solved.

## What is supported

- OTH 01: ideal/real single-stage vapor compression, superheat/subcooling.
- OTH 02: external liquid subcooling.
- OTH 03: internal heat exchanger with equal-flow energy balance and an outlet temperature or effectiveness constraint.
- OTH 04: two-stage series compression, external intercooling/subcooling, intermediate pressure.
- OTH 05: two-stage compression and throttling with flash separator and adiabatic mixer.
- OTH 06: two-stage compression and throttling with direct-contact flash intercooler.
- Absolute mass flow calculated from a known stream flow, cooling capacity or compressor shaft power in the applicable solver. OTH 05/06 specific quantities use 1 kg through the high-stage compressor, not 1 kg through the evaporator.
- Selected pressure inputs in absolute kPa; state formulas display the selected bar/kPa/MPa pressure unit. A branch with no explicit intermediate pressure uses the geometric mean of the outer stage pressures.
- Existing cycle-first manual state/property entry, result formulas, diagram tools, 3D phase view, JSON import/export, PDF export and system-derived views remain available.
- Dashed vessel links are accounting associations between states, not continuous single-stream thermodynamic paths. The actual equipment graph is the authoritative topology.

## Validation

Open **phaseform_v1_0_1_regression.html**, press **Run complete test suite**, wait, and choose **Download JSON report**. It calls the same real CoolProp engine and compiler, without saved thermodynamic values, for six system-first and six manual cycle-first cases. It also exercises the editor, old compiler, serial-network constraints, branched flows, synchronization, stale input handling and JSON round trips. The app's saved project is not overwritten by the runner.

- **PASS**: numerical/physical checks and supplied handwritten values within the defined tolerances.
- **REVIEW**: physical and numerical results are consistent, but at least one handwritten value or trajectory check needs examination.
- **FAIL**: a solver or asserted consistency check has failed.
- **BLOCKED**: the real property engine could not load.

Read **FINAL_VALIDATION.md** for the recorded benchmark, tolerances, discrepancies and limits. The isolated development environment lacked a functioning browser binary and could not reach the external property engine; the fresh end-to-end browser suite is supplied for the user's computer and has not been run locally as part of this release. The offline tests use actual previously recorded CoolProp data, not new property values.

For developers with Node.js, from this folder:
```
node tests/legacy_compiler_tests.cjs
node tests/series_network_tests.cjs
node tests/validate_recorded.cjs
node tests/replay_solver.cjs
node tests/sync_tests.cjs
```
The production dependency solver replay uses a test-only recorded-state oracle. None of that oracle is included in the production application.

## Scope and technical limitations

The System Builder is a deterministic, topology-aware compiler for the supported refrigeration families, not a general-purpose nonlinear process simulator. It does not solve arbitrary splitter/receiver topology, cascades, refrigerant mixtures with composition changes, distributed heat transfer, pressure losses, dynamic/transient operation or hardware sizing. Components beyond the implemented families can still be placed, but compilation will reject unsupported arrangements. The compressor efficiency model is a steady-state thermodynamic relation, not a compressor performance map. The 3D surface uses the original saturation manifold approximation and is an exploration view, not a substitute for numerical property verification.

System-first compilation is explicit: edits to the cycle analysis do not automatically reverse-engineer equipment specifications. Selection synchronization is bidirectional only while the generated model's binding is current. This prevents silently overwriting manually edited models.

This release is intended for educational exploration and technical review by the domain consultant, not certified professional plant design. Reference differences must be inspected; handwritten chart values are not silently overridden.

## Files

- index.html — complete final app
- phaseform_v1_0_1_regression.html — standalone real-CoolProp regression tester
- examples/OTH_01_System.json … OTH_06_System.json — system-first inputs
- examples/cycle-first/ — original six manual OTH projects
- tests/ — recorded reference data, repeatable local checks and results
- archive/phaseform_iter11.html — intermediate branch solver before bidirectional navigation
