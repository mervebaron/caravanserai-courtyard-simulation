CARAVANSERAI COURTYARD AGENT-BASED SIMULATION
by Aysel Merve Baron

Research software and computational reproducibility materials accompanying Modeling Historic Public Space as a Dynamic System: An Agent-Based Simulation of Anatolian Seljuk Caravanserai Courtyards.

The repository provides the complete interactive simulation, analytical scripts, reference data, and instructions for reproducing the diagnostic runs and sensitivity screening reported in the article


1. CONTENTS
  index.html             Browser entry point
  sketch.js              Complete interactive simulation
  style.css              Canvas styling
  README.txt             This file
  reproduce.js           Headless execution of original simulation steps
  run_diagnostics.py     Reproduce three 72-hour runs, metrics and reference paths
  run_sensitivity.py     Reproduce nine one-day parameter conditions
  route_analysis.py      Independent shortest-path calculation on saved grid states
  route_pairs.json       Five explicit route endpoint pairs and provenance note
  reference_table_A.csv  Transcription of the previously submitted 54-row PDF table

All diagnostic scripts use Python 3 standard-library facilities and Node.js (the verification used Node 22.16.0; a recent Node 20+ is recommended). No npm installation or internet access is needed for command-line reproduction.

2. INTERACTIVE SIMULATION
The interactive simulation can be accessed directly at
https://mervebaron.github.io/caravanserai-courtyard-simulation/

To run the model locally, retrieve the repository files and retain their original names in the same directory. For example, using Git:
git clone https://github.com/mervebaron/caravanserai-courtyard-simulation.git
cd caravanserai-courtyard-simulation

Open index.html in a web browser and leave the tab open while the simulation advances. All source files can also be browsed individually in the repository.

The browser simulation loads p5.js v1.11.10 from a public CDN and needs an internet connection. It implements the same modeling rules as the earlier submission, and its JavaScript is not modified in this revision.

CONTROLS
  G  Toggle the walkability grid
  P  Pause / resume
  1  Slow display rate (8 frames per second)
  2  Normal display rate (15 frames per second)
  3  Fast display rate (30 frames per second)

3. REPRODUCE THE THREE 72-HOUR DIAGNOSTIC RUNS
Open a terminal in the local repository directory and run:

  python run_diagnostics.py

The script runs each of the following seeds for 4,320 simulated frames:
  3121020390 (default), 20261026, 20261027

The underlying sketch is loaded into an isolated JavaScript VM. Its original setup(), tickClock(), refreshHumanGrid(), trySpawnNextGroup() and stepAllGroups() functions are called in the same order as sketch.draw(), but without graphical rendering. Rendering does not modify the model random streams. The JavaScript parameter RANDOM_BASE is set in the in-memory source at startup for each run. The source file on disk is never modified.

Each sample is taken after frame 240, 480, ... , 4320, inclusive. The model starts at 07:00 on Day 1. At 1,440 frames per simulated day, these 18 samples cover 72 hours, ending at 07:00 on Day 4. All three seeds have the same sampling schedule, producing 54 observations.

Outputs appear in reproduction_outputs/diagnostics:
  run_<seed>.json             Sampled counts and run-level diagnostic totals
  states_<seed>.json          Initial grid blocker indices and dynamic snapshots
  obstruction_observations.csv
  route_observations.csv
  audit_summary.json          Direct comparison with reference_table_A.csv

EXPECTED BENCHMARKS
  Grid dimensions: 124 x 172 cells at 0.4 m/cell
  Initially walkable cells with cell centers inside 28 x 50 m courtyard: 8514
  Mean newly blocked courtyard area, all 54 observations: approx. 2.403%
  Largest newly blocked courtyard area: 302 cells = approx. 3.547%
  Group arrivals: 40; completed departures: 11
  Cumulative movement watchdog recoveries: 5
  Group unloading and reloading watchdog trips: 0; simulation halts: 0

The script checks all 54 obstruction counts, reported percentage values, recorded cumulative recoveries, and western route changes against the provided reference_table_A.csv. Every sample should match under the specified runtime. It also tests the aggregate execution counters.

4. COURTYARD OBSTRUCTION DEFINITION AND OBJECT ATTRIBUTION
The measurement denominator is the 8,514 cells that are initially walkable and have cell centers inside the OPEN courtyard rectangle 0 <= x < 28 m, 0 <= y < 50 m. The full 124 x 172 grid includes enclosed rooms and the east arcade beyond that rectangle. The program counts initially walkable courtyard cells whose dynamic blocked state is true at each observation. Percentage = 100 x newly blocked cells / 8,514.

On sampled states, block attribution can be inspected in obstruction_observations.csv. The measured open-courtyard blockage is due to parked pack animals and temporary stall counters. Deposited goods are normally stored in the east arcade outside the 28 x 50 m measurement window; thus changes to arcade walkability from goods deposition are part of the simulation but not counted in this open-courtyard percentage. The script identifies occupied cells from parked-animal footprints, active stall counter cells, and deposited-goods cells and reports any unclassified blocked cells.

5. FIVE REFERENCE ROUTES
Coordinates are specified in route_pairs.json in meters from the northwest corner of the modeled open courtyard; x increases east, y increases south. The west edge pair is (1.0, 4.0) -> (1.0, 46.0) m. Its shortest path is 42.0 m on the initially walkable grid; maximum increase is 0.897 m, reported as 0.90 m. The other four explicitly specified routes show no shortest-path change in the reproduced 54 grid states. Paths use 8-connected movement, 0.4-m orthogonal steps, 0.4*sqrt(2)-m diagonal steps, and prohibit cutting through blocked diagonal corners. The calculation ignores live human occupancy and measures possible shortest routes on the blocked spatial grid, not traveled paths, experienced delays, or observed historical movement.

IMPORTANT ROUTE PROVENANCE QUALIFICATION: The originally submitted archive and manuscript did not retain the five original endpoint coordinate pairs. The current explicit route pairs were selected during this R2 reproducibility audit to provide an inspectable test. They reproduce all 54 published western route differences and yield unchanged lengths for the other four routes, but they cannot be certified as identical to the original undocumented endpoints.

6. REPRODUCE THE ONE-DAY SENSITIVITY SCREENING
In the same folder, run:

  python run_sensitivity.py

Nine conditions x three seeds = 27 one-day runs, each observed at frames 240, 480, 720, 960, 1200 and 1440 (six samples per seed). The original parameters are held fixed except for the indicated one-factor change. Output appears in reproduction_outputs/sensitivity as individual JSON files and summary.json with the means and ranges across three seed means.

Original constants in sketch.js:
  HUMANS_PER_GROUP_MIN/MAX      = 5 / 10
  GROUP_SPAWN_INTERVAL_FRAMES   = 200
  DUR_SHORT, MED, LONG, SLEEP   = 48, 160, 480, 960 update substeps
  HISTORY_DECAY                 = [0.2, 0.4, 0.7]
  ANIMALS_PER_HUMAN_MIN/MAX     = 0 / 4
  GOODS_PER_ANIMAL              = 4 (exactly, not a maximum)
  STAY_DAYS_MIN/MAX             = 1 / 3
  CURFEW_START/END_HOUR         = 20:00 / 06:00
  FRAMES_PER_DAY                = 1440
  STEPS_PER_FRAME               = 2 (movement/activity update substeps)
  A displayed frame performs two activity-update substeps. Thus a
  duration constant denotes substeps, rather than display frames.

Screening alternatives:
  Group-size range: 4-8 or 6-10
  Arrival interval: 150 or 250 frames
  Activity duration: DUR_SHORT, MED, LONG, SLEEP x 0.75 or 1.25,
    with each modified constant rounded to an integer number of substeps
  Recent activity history suppression: stronger [0.1, 0.25, 0.5]
    or weaker [0.4, 0.6, 0.85]

Fixed across the screening: time-of-day PHASE_WEIGHTS; animal-distribution range; goods allocation; room, stall, and parking arrangements; pathfinding; spatial grid and geometric configuration. The screening examines the reported courtyard obstruction measure, not full behavioral robustness. The per-condition mean is the mean of three run means, each based on six sampled frames; range is the minimum and maximum of those three run means.

EXPECTED TWO-DECIMAL MEAN OBSTRUCTION PERCENTAGES
  Original                       1.95
  Group sizes 4-8                1.93
  Group sizes 6-10               1.94
  Arrival interval 150           2.01
  Arrival interval 250           1.85
  Duration multiplier 0.75       1.98
  Duration multiplier 1.25       1.93
  History suppression stronger   1.97
  History suppression weaker     1.98

7. SCOPE OF REPRODUCIBILITY
These procedures reproduce program behavior and selected spatial measures under operational assumptions. They do not establish empirical, historical, or behavioral validation against activity records from the thirteenth century. The simulation remains a typological abstraction, not surveyed Aksaray Sultan Han geometry. The parameters are exploratory, except where specific historical descriptions can provide qualitative constraints.

Reproducibility scripts and route coordinates were added in this revision; the original browser simulation code and its interactive behavior were left unchanged. Reference Table A is supplied as a machine-readable transcription of the original diagnostic-observations PDF.

License
The original software is distributed under the MIT License.
