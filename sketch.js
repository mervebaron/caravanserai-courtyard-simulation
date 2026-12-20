const PX_PER_M = 10;
const CANVAS_PAD = 40;

const COURT_W = 28;
const COURT_H = 50;

const WALL_T = 1.0;
const PARTITION_T = 0.3;

const ROOM_DEPTH = 8.0;
const N_WEST_ROOMS = 9;
const KITCHEN_LABEL = 5;
const KITCHEN_H = COURT_H / 7;
const NARROW_H = (COURT_H - KITCHEN_H) / 8;
const ROOM_DOOR_W = 1.2;

const ARCADE_DEPTH = 9.0;
const N_BAYS = 10;
const PIER_SIZE = 0.8;

const HALL_STUB = 6.0;
const HALL_W = 26.0;

const MAIN_PORTAL_W = 5.0;
const HALL_PORTAL_W = 5.0;
const MAIN_PORTAL_PROJ = 2.0;
const HALL_PORTAL_PROJ = 1.0;

const STAFF_DEPTH = 6.0;
const VESTIBULE_W = MAIN_PORTAL_W;
const TOILET_PARTITION_X = 4.0;
const EAST_STAFF_PARTITION_X = 27.0;

const TOILET_DOOR_X1 = 1.0;
const TOILET_DOOR_X2 = 2.5;

const IWAN_SIZE = KITCHEN_H;
const IWAN_PIER_SIZE = 1.2;
const IWAN_CX = COURT_W / 2;
const IWAN_CY = COURT_H / 2;

const TREE_TRUNK_D = 1.2;
const TREE_CANOPY_D = 3.8;
const TREE_POSITIONS = [
  { x: 23.0, y: 5.0 },
  { x: 6.5, y: 10.0 },
  { x: 12.0, y: 32.0 },
  { x: 6.0, y: 45.0 },
  { x: 20.0, y: 42.0 },
];
let trees = [];

const BUTTRESS_W = 1.5;
const BUTTRESS_PROJ = 0.8;

const CELL_M = 0.4;
let grid = null;
let showGrid = false;
let blockedForLeader = null;
let humanGrid = null;

const N_GROUPS = 10;
const GROUP_SPAWN_INTERVAL_FRAMES = 200;
const HUMANS_PER_GROUP_MIN = 5;
const HUMANS_PER_GROUP_MAX = 10;
const ANIMALS_PER_HUMAN_MIN = 0;
const ANIMALS_PER_HUMAN_MAX = 4;
const HUMAN_R = CELL_M / 2;

if (typeof p5 !== "undefined") {
  p5.disableFriendlyErrors = true;
}

const RANDOM_BASE = 3121020390;

function deriveStreamKey32(randomBase, label) {
  let h = (randomBase >>> 0) ^ 0x9e3779b9;
  for (let i = 0; i < label.length; i++) {
    h ^= label.charCodeAt(i);
    h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13;
  }
  h ^= h >>> 16;
  return h >>> 0;
}

function mulberry32(origin) {
  let a = origin >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const randExogenous = mulberry32(deriveStreamKey32(RANDOM_BASE, "exogenous"));
const randActivity = mulberry32(deriveStreamKey32(RANDOM_BASE, "activity"));
const randSpatial = mulberry32(deriveStreamKey32(RANDOM_BASE, "spatial"));

function rollHumansPerGroup() {
  const span = HUMANS_PER_GROUP_MAX - HUMANS_PER_GROUP_MIN + 1;
  return HUMANS_PER_GROUP_MIN + Math.floor(randExogenous() * span);
}

function rollAnimalsForHuman() {
  const span = ANIMALS_PER_HUMAN_MAX - ANIMALS_PER_HUMAN_MIN + 1;
  return ANIMALS_PER_HUMAN_MIN + Math.floor(randExogenous() * span);
}

let groups = [];
let pendingSpawns = 0;
let nextSpawnFrame = 0;
let nextGroupIdx = 0;
let nextHumanId = 0;
let nextAnimalId = 0;
let nextGoodId = 0;

const ANIMAL_L = 1.6;
const ANIMAL_W = 0.6;
const STRING_SPACING = 4;
const TRAIL_MAX = 200;

const GOODS_PER_SIDE = 2;
const GOODS_PER_ANIMAL = GOODS_PER_SIDE * 2;
const GOOD_S = 0.5;
const GOOD_PITCH = 0.7;

const PARK_WALL_OFFSET = 0.3;
const PARK_STAND_OFFSET = 0.6;

const HALL_PARK_STAND_X = COURT_W / 2;
const HALL_PARK_STAND_Y = 1.0;
const HALL_PARK_THRESHOLD_X = COURT_W / 2;
const HALL_PARK_THRESHOLD_Y = 0.2;

let reservedParkingKeys = new Map();

const W_GOAL = 1.0;
const W_SIGHT = 0.3;
const W_DENSITY = 0.5;
const SOFTMAX_TEMP = 0.001;

const BAY_CLAIM_OFFSET = 1.0;
let bays = [];

const FRAMES_PER_DAY = 1440;
const SIM_START_HOUR = 7.0;
const SIM_HOURS_PER_FRAME = 24 / FRAMES_PER_DAY;
const STEPS_PER_FRAME = 2;

let simHourFloat = SIM_START_HOUR;

let simDay = 1;

const DAY_PHASES = [
  "dawn",
  "morning",
  "midday",
  "afternoon",
  "evening",
  "night",
];

function normalizedSimClockHour(h) {
  const totalMin = Math.round(h * 60);
  const minuteOfDay = ((totalMin % (24 * 60)) + 24 * 60) % (24 * 60);
  return minuteOfDay / 60;
}

function phaseForHour(h) {
  h = normalizedSimClockHour(h);
  if (h >= 5 && h < 7) return "dawn";
  if (h >= 7 && h < 11) return "morning";
  if (h >= 11 && h < 14) return "midday";
  if (h >= 14 && h < 17) return "afternoon";
  if (h >= 17 && h < 20) return "evening";
  return "night";
}

const CURFEW_START_HOUR = 20.0;
const CURFEW_END_HOUR = 6.0;

function isCurfew() {
  const h = normalizedSimClockHour(simHourFloat);
  return h >= CURFEW_START_HOUR || h < CURFEW_END_HOUR;
}

function simAbsHour() {
  return simDay * 24 + simHourFloat;
}

const STAY_DAYS_MIN = 1;
const STAY_DAYS_MAX = 3;

const DEPART_WINDOW_START = 5.0;
const DEPART_WINDOW_END = 7.0;

function tickClock() {
  simHourFloat += SIM_HOURS_PER_FRAME;
  if (simHourFloat >= 24) {
    simHourFloat -= 24;
    simDay++;
  }
}

function formatSimTime() {
  const totalMin = Math.round(simHourFloat * 60);
  const minuteOfDay = ((totalMin % (24 * 60)) + 24 * 60) % (24 * 60);
  const h = Math.floor(minuteOfDay / 60);
  const m = minuteOfDay % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
const MOVEMENT_PROGRESS_STATES = new Set([
  "walking_to_staging",
  "fetching",
  "walking_back",
  "returning",
  "leading_to_park",
  "returning_for_parking",
  "walking_to_activity",
  "depart_walking_to_unpark",
  "depart_returning_to_stage",
  "depart_fetching_good",
  "depart_loading_at_animal",
  "depart_walking_to_exit",
]);

function roomLabelFromIdx(roomIdx) {
  if (roomIdx === null || roomIdx === undefined || roomIdx === "") return "";
  return N_WEST_ROOMS - Number(roomIdx);
}

function preferenceFeaturesText(features) {
  if (!features || !features.length) return "";
  return [...features].join("+");
}

const ACTIVITIES = [
  "toilet",
  "wall_rest",
  "sleep",
  "pray",
  "animal_tend",
  "cook",
  "eat",
  "socialize",
  "campfire",
  "stall_tend",
  "stall_browse",
];

const PHASE_WEIGHTS = {
  pray: [3, 1, 1, 1, 2, 0],
  toilet: [1, 1, 1, 1, 1, 1],
  animal_tend: [2, 2, 0, 1, 2, 0],
  cook: [0, 1, 3, 0, 3, 0],
  eat: [0, 1, 3, 0, 3, 0],
  wall_rest: [0, 1, 2, 3, 2, 0.2],
  sleep: [0, 0, 0, 0, 1, 8],
  socialize: [0, 1, 2, 3, 4, 0.2],
  campfire: [0, 0, 0, 2, 5, 3],
  stall_tend: [0, 2, 4, 4, 2, 0],
  stall_browse: [0, 1, 3, 4, 2, 0],
};

const CHAIN_BONUS = {
  cook: { eat: 25 },
};

const HISTORY_DECAY = [0.2, 0.4, 0.7];

const MEAL_TTL_HOURS = 2.0;
const MEAL_EAT_BONUS = 8;

const SOCIALIZE_JOIN_RADIUS_M = 8.0;
const SOCIALIZE_MAX_CLUSTER = 4;

const SOCIALIZE_LONE_GRACE = 30;

const CAMPFIRE_POS = { x: 17.0, y: 13.0 };
const CAMPFIRE_SEAT_MIN_R = 0.9;
const CAMPFIRE_SEAT_R_INNER = 2.0;
const CAMPFIRE_SEAT_R_OUTER = 2.8;
const CAMPFIRE_MAX_CLUSTER = 20;

let globalCampfire = null;
let nextCampfireGatheringId = 1;

let conversationAnchors = [];
let nextSocializeGatheringId = 1;

const STALL_COUNTER_W = 1.6;
const STALL_COUNTER_D = 0.6;
const STALL_COUNTER_X_OFF = 1.0;
const STALL_BROWSER_MAX = 6;
const STALL_BROWSER_RADIUS_M = 1.4;
const STALL_BUY_PROBABILITY = 0.3;
const STALL_GOODS_PER_COUNTER = 3;
let globalStalls = [];
let nextStallGatheringId = 1;

const SLEEP_ROOM_CAP = 15;

const DUR_SHORT = 48;
const DUR_MED = 160;
const DUR_LONG = 480;
const DUR_SLEEP = 960;

const COL_WALL = 40;
const COL_PIER = 0;
const COL_DECOR = 150;
const COL_LABEL = 110;
const COL_STAFF = 160;
const COL_BLOCKED = "rgba(220, 60, 60, 0.35)";
const COL_BAY_CLAIM = "rgba(80, 140, 200, 0.18)";
const COL_ANIMAL = "rgba(120, 90, 60, 0.85)";
const COL_ANIMAL_EDGE = 60;
const COL_GOOD = "rgba(180, 145, 90, 0.95)";
const COL_GOOD_EDGE = 50;
const COL_ACT_LABEL = "rgba(40, 80, 140, 0.85)";
const COL_TREE_TRUNK = "rgba(95, 65, 35, 1.0)";
const COL_TREE_CANOPY = "rgba(120, 160, 90, 0.55)";
const COL_TREE_EDGE = "rgba(80, 120, 60, 0.85)";

const COL_FIRE_LOG_LIT = "rgba(95, 60, 30, 1.0)";
const COL_FIRE_LOG_UNLIT = "rgba(110, 100, 95, 1.0)";
const COL_FIRE_LOG_EDGE = "rgba(40, 25, 10, 1.0)";
const COL_FIRE_RED = "rgba(200, 50, 30, 0.90)";
const COL_FIRE_ORANGE = "rgba(245, 130, 40, 0.92)";
const COL_FIRE_YELLOW = "rgba(255, 220, 90, 0.95)";
const COL_FIRE_RING = "rgba(120, 120, 120, 0.45)";

let obstacles = [];
let roomYBoundaries = [];
let anchorRegistry = null;
let activeAnchorCells = null;

let targetFps = 15;
let simulationPaused = false;

// Simulation lifecycle

function setup() {
  p5.disableFriendlyErrors = true;

  console.log(`[SIMULATION] Caravanserai courtyard; display rate ${targetFps} fps.`);

  computeRoomBoundaries();
  collectAllGeometry();
  buildTrees();
  buildGrid();
  buildLeaderBlockedGrid();
  buildHumanGrid();
  buildBays();
  buildAnchorRegistry();
  buildVestibuleRect();

  pendingSpawns = N_GROUPS - 1;
  nextSpawnFrame = GROUP_SPAWN_INTERVAL_FRAMES;
  spawnNextGroup();

  const xMin = -WALL_T - ROOM_DEPTH - WALL_T - BUTTRESS_PROJ;
  const xMax = COURT_W + ARCADE_DEPTH + WALL_T + BUTTRESS_PROJ;
  const yMin = -WALL_T - HALL_STUB - BUTTRESS_PROJ;
  const yMax =
    COURT_H + WALL_T + STAFF_DEPTH + WALL_T + MAIN_PORTAL_PROJ + BUTTRESS_PROJ;

  const wPx = (xMax - xMin) * PX_PER_M + 2 * CANVAS_PAD;
  const hPx = (yMax - yMin) * PX_PER_M + 2 * CANVAS_PAD;
  createCanvas(wPx, hPx);
  frameRate(targetFps);
}

function computeRoomBoundaries() {
  roomYBoundaries = [0];
  for (let i = 0; i < 4; i++) {
    roomYBoundaries.push(
      roomYBoundaries[roomYBoundaries.length - 1] + NARROW_H
    );
  }
  roomYBoundaries.push(roomYBoundaries[roomYBoundaries.length - 1] + KITCHEN_H);
  for (let i = 0; i < 4; i++) {
    roomYBoundaries.push(
      roomYBoundaries[roomYBoundaries.length - 1] + NARROW_H
    );
  }
}

function setSimulationSpeed(fps) {
  targetFps = fps;
  frameRate(targetFps);
  console.log(`[SIMULATION] speed set to ${targetFps} fps.`);
}

function keyPressed() {
  if (key === "g" || key === "G") showGrid = !showGrid;

  if ((key === "p" || key === "P") && !simulationHalted) {
    simulationPaused = !simulationPaused;
    if (simulationPaused) noLoop();
    else loop();
  }

  if (key === "1") setSimulationSpeed(8);
  if (key === "2") setSimulationSpeed(15);
  if (key === "3") setSimulationSpeed(30);
}

function draw() {
  tickClock();
  refreshHumanGrid();
  trySpawnNextGroup();
  stepAllGroups();
  background(255);

  translate(
    CANVAS_PAD + (WALL_T + ROOM_DEPTH + WALL_T + BUTTRESS_PROJ) * PX_PER_M,
    CANVAS_PAD + (HALL_STUB + WALL_T + BUTTRESS_PROJ) * PX_PER_M
  );

  drawArcadeFrontPierLine();
  drawMasjidOutline();
  drawHallCutLine();

  drawSolidObstacles();
  drawPierOutlines();

  drawClaimedBayHighlight();

  if (showGrid) drawGridOverlay();

  drawTrees();
  drawCampfire();
  drawStalls();
  drawAnimals();
  drawGoods();
  drawHumans();

  drawLabels();
  drawStatus();
}

function m2p(m) {
  return m * PX_PER_M;
}
function mrect(x, y, w, h) {
  rect(m2p(x), m2p(y), m2p(w), m2p(h));
}
function mline(x1, y1, x2, y2) {
  line(m2p(x1), m2p(y1), m2p(x2), m2p(y2));
}

function pushWall(x, y, w, h) {
  if (w <= 0 || h <= 0) return;
  obstacles.push({ x, y, w, h, kind: "wall", blocks: true });
}

function pushPier(x, y, w, h) {
  obstacles.push({ x, y, w, h, kind: "pier", blocks: true });
}

function pushDecorSolid(x, y, w, h) {
  obstacles.push({ x, y, w, h, kind: "decor", blocks: false });
}

// Spatial model

function collectAllGeometry() {
  collectCourtyardNorthSouthWalls();
  collectCourtyardWestWall();
  collectWestWing();
  collectEastArcadeBackWall();
  collectEastArcadePiers();
  collectSouthBlock();
  collectHallStubWalls();
  collectPortalProjections();
  collectIwanPiers();
  collectButtresses();
}

function collectCourtyardNorthSouthWalls() {
  const blockL = -WALL_T - ROOM_DEPTH - WALL_T;
  const blockR = COURT_W + ARCADE_DEPTH + WALL_T;

  const nL = (COURT_W - HALL_PORTAL_W) / 2;
  const nR = (COURT_W + HALL_PORTAL_W) / 2;
  pushWall(blockL, -WALL_T, nL - blockL, WALL_T);
  pushWall(nR, -WALL_T, blockR - nR, WALL_T);

  const mL = (COURT_W - MAIN_PORTAL_W) / 2;
  const mR = (COURT_W + MAIN_PORTAL_W) / 2;
  pushWall(blockL, COURT_H, TOILET_DOOR_X1 - blockL, WALL_T);
  pushWall(TOILET_DOOR_X2, COURT_H, mL - TOILET_DOOR_X2, WALL_T);
  pushWall(mR, COURT_H, blockR - mR, WALL_T);
}

function collectCourtyardWestWall() {
  for (let i = 0; i < N_WEST_ROOMS; i++) {
    const yTop = roomYBoundaries[i];
    const yBot = roomYBoundaries[i + 1];
    const cy = (yTop + yBot) / 2;
    const dyT = cy - ROOM_DOOR_W / 2;
    const dyB = cy + ROOM_DOOR_W / 2;
    pushWall(-WALL_T, yTop, WALL_T, dyT - yTop);
    pushWall(-WALL_T, dyB, WALL_T, yBot - dyB);
  }
}

function collectWestWing() {
  const backX = -WALL_T - ROOM_DEPTH - WALL_T;
  const roomInnerLeft = backX + WALL_T;
  pushWall(backX, 0, WALL_T, COURT_H);
  for (let i = 1; i < N_WEST_ROOMS; i++) {
    const y = roomYBoundaries[i];
    pushWall(roomInnerLeft, y - PARTITION_T / 2, ROOM_DEPTH, PARTITION_T);
  }
}

function collectEastArcadeBackWall() {
  pushWall(COURT_W + ARCADE_DEPTH, 0, WALL_T, COURT_H);
}

function collectEastArcadePiers() {
  const bayH = COURT_H / N_BAYS;
  const backX = COURT_W + ARCADE_DEPTH / 2;
  for (let i = 1; i < N_BAYS; i++) {
    const cy = i * bayH;
    pushPier(COURT_W - PIER_SIZE / 2, cy - PIER_SIZE / 2, PIER_SIZE, PIER_SIZE);
    pushPier(backX - PIER_SIZE / 2, cy - PIER_SIZE / 2, PIER_SIZE, PIER_SIZE);
  }
}

function collectSouthBlock() {
  const yTop = COURT_H + WALL_T;
  const yBot = yTop + STAFF_DEPTH;
  const blockL = -WALL_T - ROOM_DEPTH - WALL_T;
  const blockR = COURT_W + ARCADE_DEPTH + WALL_T;
  const vL = (COURT_W - VESTIBULE_W) / 2;
  const vR = (COURT_W + VESTIBULE_W) / 2;

  pushWall(blockL, yBot, vL - blockL, WALL_T);
  pushWall(vR, yBot, blockR - vR, WALL_T);
  pushWall(blockL, yTop, WALL_T, STAFF_DEPTH);
  pushWall(blockR - WALL_T, yTop, WALL_T, STAFF_DEPTH);
  pushWall(vL - WALL_T, yTop, WALL_T, STAFF_DEPTH);
  pushWall(vR, yTop, WALL_T, STAFF_DEPTH);
  pushWall(
    TOILET_PARTITION_X - PARTITION_T / 2,
    yTop,
    PARTITION_T,
    STAFF_DEPTH
  );
  pushWall(
    EAST_STAFF_PARTITION_X - PARTITION_T / 2,
    yTop,
    PARTITION_T,
    STAFF_DEPTH
  );
}

function collectHallStubWalls() {
  const xL = (COURT_W - HALL_W) / 2;
  const xR = (COURT_W + HALL_W) / 2;
  pushWall(xL - WALL_T, -WALL_T - HALL_STUB, WALL_T, HALL_STUB);
  pushWall(xR, -WALL_T - HALL_STUB, WALL_T, HALL_STUB);
}

function collectPortalProjections() {
  const yBot = COURT_H + WALL_T + STAFF_DEPTH;
  const mL = (COURT_W - MAIN_PORTAL_W) / 2;
  const mR = (COURT_W + MAIN_PORTAL_W) / 2;
  pushWall(mL - WALL_T, yBot, WALL_T, MAIN_PORTAL_PROJ);
  pushWall(mR, yBot, WALL_T, MAIN_PORTAL_PROJ);

  const hL = (COURT_W - HALL_PORTAL_W) / 2;
  const hR = (COURT_W + HALL_PORTAL_W) / 2;
  pushWall(hL - WALL_T, 0, WALL_T, HALL_PORTAL_PROJ);
  pushWall(hR, 0, WALL_T, HALL_PORTAL_PROJ);
}

function collectIwanPiers() {
  const half = IWAN_SIZE / 2;
  const corners = [
    [IWAN_CX - half, IWAN_CY - half],
    [IWAN_CX + half, IWAN_CY - half],
    [IWAN_CX - half, IWAN_CY + half],
    [IWAN_CX + half, IWAN_CY + half],
  ];
  for (const [px, py] of corners) {
    pushPier(
      px - IWAN_PIER_SIZE / 2,
      py - IWAN_PIER_SIZE / 2,
      IWAN_PIER_SIZE,
      IWAN_PIER_SIZE
    );
  }
}

function collectButtresses() {
  const eastX = COURT_W + ARCADE_DEPTH + WALL_T;
  const bayH = COURT_H / N_BAYS;
  for (let i = 0; i <= N_BAYS; i++) {
    const cy = i * bayH;
    pushDecorSolid(eastX, cy - BUTTRESS_W / 2, BUTTRESS_PROJ, BUTTRESS_W);
  }

  const westX = -WALL_T - ROOM_DEPTH - WALL_T - BUTTRESS_PROJ;
  for (let i = 0; i <= N_WEST_ROOMS; i++) {
    const cy = roomYBoundaries[i];
    pushDecorSolid(westX, cy - BUTTRESS_W / 2, BUTTRESS_PROJ, BUTTRESS_W);
  }

  const yN = -WALL_T - HALL_STUB - BUTTRESS_PROJ;
  for (const cx of [COURT_W / 2 - 8, COURT_W / 2, COURT_W / 2 + 8]) {
    pushDecorSolid(cx - BUTTRESS_W / 2, yN, BUTTRESS_W, BUTTRESS_PROJ);
  }

  const yS = COURT_H + WALL_T + STAFF_DEPTH;
  const blockL = -WALL_T - ROOM_DEPTH - WALL_T;
  const blockR = COURT_W + ARCADE_DEPTH + WALL_T;
  for (const cx of [blockL + 4, blockL + 14, blockR - 14, blockR - 4]) {
    pushDecorSolid(cx - BUTTRESS_W / 2, yS, BUTTRESS_W, BUTTRESS_PROJ);
  }
}

function buildTrees() {
  trees = [];
  for (let i = 0; i < TREE_POSITIONS.length; i++) {
    const pos = TREE_POSITIONS[i];
    const half = TREE_TRUNK_D / 2;
    obstacles.push({
      x: pos.x - half,
      y: pos.y - half,
      w: TREE_TRUNK_D,
      h: TREE_TRUNK_D,
      kind: "tree",
      blocks: true,
    });
    const N_PTS = 16;
    const baseR = TREE_CANOPY_D / 2;
    const radii = [];
    for (let k = 0; k < N_PTS; k++) {
      const noiseInput = Math.sin(i * 113.7 + k * 47.3) * 4321.5;
      const noise = (noiseInput - Math.floor(noiseInput)) * 2 - 1;
      radii.push(baseR * (1 + 0.3 * noise));
    }
    trees.push({
      id: i,
      x: pos.x,
      y: pos.y,
      canopyRadii: radii,
      anchorCells: [],
    });
  }
}

function populateTreeAnchors() {
  const offset = TREE_TRUNK_D / 2 + 0.5;
  for (const tree of trees) {
    tree.anchorCells = [];
    for (const [dx, dy] of [
      [0, -offset],
      [offset, 0],
      [0, offset],
      [-offset, 0],
    ]) {
      const cell = metricToCell(tree.x + dx, tree.y + dy);
      if (cell && !isBlocked(cell.c, cell.r)) {
        tree.anchorCells.push(cell);
        const entry = { c: cell.c, r: cell.r, claimedBy: null, _tree: tree.id };
        anchorRegistry.wall_rest.push(entry);
      }
    }
  }
}

function drawTrees() {
  for (const tree of trees) {
    const N_PTS = tree.canopyRadii.length;

    noStroke();
    fill(COL_TREE_CANOPY);
    beginShape();
    for (let k = -1; k <= N_PTS + 1; k++) {
      const idx = ((k % N_PTS) + N_PTS) % N_PTS;
      const ang = (idx / N_PTS) * Math.PI * 2;
      const r = tree.canopyRadii[idx];
      const x = tree.x + Math.cos(ang) * r;
      const y = tree.y + Math.sin(ang) * r;
      curveVertex(m2p(x), m2p(y));
    }
    endShape(CLOSE);

    noFill();
    stroke(COL_TREE_EDGE);
    strokeWeight(0.8);
    beginShape();
    for (let k = -1; k <= N_PTS + 1; k++) {
      const idx = ((k % N_PTS) + N_PTS) % N_PTS;
      const ang = (idx / N_PTS) * Math.PI * 2;
      const r = tree.canopyRadii[idx];
      const x = tree.x + Math.cos(ang) * r;
      const y = tree.y + Math.sin(ang) * r;
      curveVertex(m2p(x), m2p(y));
    }
    endShape(CLOSE);

    noFill();
    stroke(COL_TREE_TRUNK);
    strokeWeight(0.8);
    drawingContext.setLineDash([3, 3]);
    ellipse(m2p(tree.x), m2p(tree.y), m2p(TREE_TRUNK_D), m2p(TREE_TRUNK_D));
    drawingContext.setLineDash([]);
  }
}

function drawCampfire() {
  const lit = !!globalCampfire;
  const cx = CAMPFIRE_POS.x;
  const cy = CAMPFIRE_POS.y;

  noFill();
  stroke(COL_FIRE_RING);
  strokeWeight(0.8);
  drawingContext.setLineDash([3, 3]);
  ellipse(
    m2p(cx),
    m2p(cy),
    m2p(CAMPFIRE_SEAT_R_INNER * 2),
    m2p(CAMPFIRE_SEAT_R_INNER * 2)
  );
  drawingContext.setLineDash([]);

  const logL = 1.2,
    logW = 0.25;
  const logColor = lit ? COL_FIRE_LOG_LIT : COL_FIRE_LOG_UNLIT;
  for (const ang of [+20, -20]) {
    push();
    translate(m2p(cx), m2p(cy));
    rotate((ang * Math.PI) / 180);
    fill(logColor);
    stroke(COL_FIRE_LOG_EDGE);
    strokeWeight(0.8);
    rectMode(CENTER);
    rect(0, 0, m2p(logL), m2p(logW));
    rectMode(CORNER);
    pop();
  }

  if (!lit) return;

  const randomBaseFrame = Math.floor(frameCount / 2);
  const layers = [
    { color: COL_FIRE_RED, rx: 0.55, ry: 1.3, yOff: -0.55 },
    { color: COL_FIRE_ORANGE, rx: 0.38, ry: 1.0, yOff: -0.4 },
    { color: COL_FIRE_YELLOW, rx: 0.2, ry: 0.55, yOff: -0.15 },
  ];
  noStroke();
  for (let li = 0; li < layers.length; li++) {
    const L = layers[li];
    fill(L.color);
    beginShape();
    const N = 14;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const ang = t * Math.PI * 2 - Math.PI / 2;
      let rx = L.rx;
      let ry = L.ry;
      const flicker = Math.sin(randomBaseFrame * 1.7 + li * 13 + i * 4.3);
      const jitter = 1 + 0.08 * flicker;
      rx *= jitter;
      ry *= jitter;
      const pinch = Math.sin(ang) > 0.6 ? 0.55 : 1.0;
      const x = cx + Math.cos(ang) * rx * pinch;
      const y = cy + L.yOff - Math.sin(ang) * ry;
      vertex(m2p(x), m2p(y));
    }
    endShape(CLOSE);
  }
}

function drawStalls() {
  for (const stall of globalStalls) {
    push();
    translate(m2p(stall.counterCx), m2p(stall.counterCy));

    rectMode(CENTER);
    fill(255);
    stroke(0);
    strokeWeight(1.0);
    rect(0, 0, m2p(stall.counterD), m2p(stall.counterW));

    const gs = 0.32;
    fill(COL_GOOD);
    stroke(COL_GOOD_EDGE);
    strokeWeight(0.6);
    for (let i = 0; i < STALL_GOODS_PER_COUNTER; i++) {
      const t = (i + 0.5) / STALL_GOODS_PER_COUNTER;
      const y = -stall.counterW / 2 + t * stall.counterW;
      rect(0, m2p(y), m2p(gs), m2p(gs));
    }
    rectMode(CORNER);
    pop();
  }
}

function buildGrid() {
  const xMin = -WALL_T - ROOM_DEPTH - WALL_T - BUTTRESS_PROJ;
  const yMin = -WALL_T - HALL_STUB - BUTTRESS_PROJ;
  const xMax = COURT_W + ARCADE_DEPTH + WALL_T + BUTTRESS_PROJ;
  const yMax =
    COURT_H + WALL_T + STAFF_DEPTH + WALL_T + MAIN_PORTAL_PROJ + BUTTRESS_PROJ;

  const cols = Math.ceil((xMax - xMin) / CELL_M);
  const rows = Math.ceil((yMax - yMin) / CELL_M);
  const blocked = [];
  for (let r = 0; r < rows; r++) blocked.push(new Array(cols).fill(false));

  for (const o of obstacles) {
    if (!o.blocks) continue;
    const cMin = Math.max(0, Math.floor((o.x - xMin) / CELL_M));
    const cMax = Math.min(cols, Math.ceil((o.x + o.w - xMin) / CELL_M));
    const rMin = Math.max(0, Math.floor((o.y - yMin) / CELL_M));
    const rMax = Math.min(rows, Math.ceil((o.y + o.h - yMin) / CELL_M));
    for (let r = rMin; r < rMax; r++) {
      for (let c = cMin; c < cMax; c++) {
        blocked[r][c] = true;
      }
    }
  }

  grid = { cols, rows, originX: xMin, originY: yMin, blocked };
  console.log(
    `Grid built: ${cols} x ${rows} cells at ${CELL_M} m. ` +
      `Blocked: ${countBlocked(blocked)} / ${cols * rows}`
  );
}

function buildLeaderBlockedGrid() {
  const cols = grid.cols,
    rows = grid.rows;
  const out = [];
  for (let r = 0; r < rows; r++) out.push(new Array(cols).fill(false));

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid.blocked[r][c]) out[r][c] = true;
    }
  }

  const iwanBuffer = 0.4;
  const halfPlusBuffer = IWAN_SIZE / 2 + iwanBuffer;
  const iwanTL = metricToCell(
    IWAN_CX - halfPlusBuffer,
    IWAN_CY - halfPlusBuffer
  );
  const iwanBR = metricToCell(
    IWAN_CX + halfPlusBuffer,
    IWAN_CY + halfPlusBuffer
  );
  if (iwanTL && iwanBR) {
    for (let r = iwanTL.r; r <= iwanBR.r; r++) {
      for (let c = iwanTL.c; c <= iwanBR.c; c++) {
        if (r >= 0 && r < rows && c >= 0 && c < cols) out[r][c] = true;
      }
    }
  }

  blockedForLeader = out;
}

function countBlocked(blocked) {
  let n = 0;
  for (const row of blocked) for (const v of row) if (v) n++;
  return n;
}

function metricToCell(x, y) {
  if (!grid) return null;
  const c = Math.floor((x - grid.originX) / CELL_M);
  const r = Math.floor((y - grid.originY) / CELL_M);
  if (c < 0 || c >= grid.cols || r < 0 || r >= grid.rows) return null;
  return { c, r };
}

function cellToMetric(c, r) {
  return {
    x: grid.originX + (c + 0.5) * CELL_M,
    y: grid.originY + (r + 0.5) * CELL_M,
  };
}

function isBlocked(c, r) {
  if (c < 0 || c >= grid.cols || r < 0 || r >= grid.rows) return true;
  return grid.blocked[r][c];
}

function isBlockedForLeader(c, r) {
  if (c < 0 || c >= grid.cols || r < 0 || r >= grid.rows) return true;
  return blockedForLeader[r][c];
}

function buildBays() {
  bays = [];
  const bayH = COURT_H / N_BAYS;
  const claimX = COURT_W - BAY_CLAIM_OFFSET;
  for (let i = 0; i < N_BAYS; i++) {
    const cy = (i + 0.5) * bayH;
    const cell = metricToCell(claimX, cy);
    const bayNum = N_BAYS - i;
    bays.push({
      index: bayNum,
      claimC: cell ? cell.c : -1,
      claimR: cell ? cell.r : -1,
      occupiedBy: null,
    });
  }
}

function chooseBay(fromC, fromR) {
  const from = cellToMetric(fromC, fromR);
  let best = null;
  let bestD = Infinity;
  for (const bay of bays) {
    if (bay.occupiedBy !== null) continue;
    if (bay.claimC < 0) continue;
    const p = cellToMetric(bay.claimC, bay.claimR);
    const d = Math.hypot(p.x - from.x, p.y - from.y);
    if (d < bestD) {
      bestD = d;
      best = bay;
    }
  }
  return best;
}

function buildHumanGrid() {
  const cols = grid.cols,
    rows = grid.rows;
  humanGrid = [];
  for (let r = 0; r < rows; r++) humanGrid.push(new Array(cols).fill(null));
}

function refreshHumanGrid() {
  for (let r = 0; r < humanGrid.length; r++) {
    const row = humanGrid[r];
    for (let c = 0; c < row.length; c++) row[c] = null;
  }
  for (const g of groups) {
    for (const h of g.humans) {
      if (h.state === "exited") continue;
      if (h.c >= 0 && h.r >= 0 && humanGrid[h.r]) {
        humanGrid[h.r][h.c] = h.id;
      }
    }
  }
}

function setHumanCell(human, c, r) {
  human.c = c;
  human.r = r;
  if (humanGrid[r]) humanGrid[r][c] = human.id;
}

function findHumanById(id) {
  for (const g of groups) {
    for (const h of g.humans) if (h.id === id) return h;
  }
  return null;
}

function findAnimalById(id) {
  for (const g of groups) {
    for (const a of g.animals) if (a.id === id) return a;
  }
  return null;
}

function findGoodById(id) {
  for (const g of groups) {
    for (const gd of g.goods) if (gd.id === id) return gd;
  }
  return null;
}

function groupOf(h) {
  for (const g of groups) if (g.groupIdx === h.groupIdx) return g;
  return null;
}

function* allHumans() {
  for (const g of groups) for (const h of g.humans) yield h;
}

function buildAnchorRegistry() {
  anchorRegistry = {
    toilet: [],
    wall_rest: [],
    sleep: [],
    pray: [],
    cook_kitchen: [],
  };
  activeAnchorCells = new Map();

  {
    const xBack = -WALL_T - ROOM_DEPTH + 0.6;
    const xSideL = -WALL_T - ROOM_DEPTH + 0.8;
    const xSideR = -WALL_T - 1.2;
    for (let i = 0; i < N_WEST_ROOMS; i++) {
      const labelNum = N_WEST_ROOMS - i;
      if (labelNum === KITCHEN_LABEL) continue;
      const yTop = roomYBoundaries[i] + 0.5;
      const yBot = roomYBoundaries[i + 1] - 0.5;
      const yNorth = roomYBoundaries[i] + 0.6;
      const ySouth = roomYBoundaries[i + 1] - 0.6;

      for (let y = yTop; y <= yBot; y += CELL_M) {
        const cell = metricToCell(xBack, y);
        if (!cell) continue;
        if (isBlocked(cell.c, cell.r)) continue;
        anchorRegistry.sleep.push({
          c: cell.c,
          r: cell.r,
          claimedBy: null,
          _roomIdx: i,
        });
      }

      for (let x = xSideL; x <= xSideR; x += CELL_M) {
        const cell = metricToCell(x, yNorth);
        if (!cell) continue;
        if (isBlocked(cell.c, cell.r)) continue;
        anchorRegistry.sleep.push({
          c: cell.c,
          r: cell.r,
          claimedBy: null,
          _roomIdx: i,
        });
      }

      for (let x = xSideL; x <= xSideR; x += CELL_M) {
        const cell = metricToCell(x, ySouth);
        if (!cell) continue;
        if (isBlocked(cell.c, cell.r)) continue;
        anchorRegistry.sleep.push({
          c: cell.c,
          r: cell.r,
          claimedBy: null,
          _roomIdx: i,
        });
      }
    }
  }

  {
    const iKitchen = N_WEST_ROOMS - KITCHEN_LABEL;
    const yTop = roomYBoundaries[iKitchen] + 0.5;
    const yBot = roomYBoundaries[iKitchen + 1] - 0.5;
    const xWest = -WALL_T - ROOM_DEPTH + 0.6;
    addAnchorStripX("cook_kitchen", xWest, yTop, yBot);
    const xRoomL = -WALL_T - ROOM_DEPTH + 0.8;
    const xRoomR = -WALL_T - 2.5;
    const yNorth = roomYBoundaries[iKitchen] + 0.6;
    const ySouth = roomYBoundaries[iKitchen + 1] - 0.6;
    addAnchorStripY("cook_kitchen", yNorth, xRoomL, xRoomR);
    addAnchorStripY("cook_kitchen", ySouth, xRoomL, xRoomR);
  }

  {
    const blockL = -WALL_T - ROOM_DEPTH - WALL_T;
    const xWestRoom = blockL + WALL_T + 0.5;
    const xEastRoom = TOILET_PARTITION_X - PARTITION_T / 2 - 0.5;
    const yNorthRoom = COURT_H + WALL_T + 0.5;
    const ySouthRoom = COURT_H + WALL_T + STAFF_DEPTH - 0.6;

    addAnchorStripY("toilet", ySouthRoom, xWestRoom + 0.2, xEastRoom - 0.2);
    addAnchorStripX("toilet", xEastRoom, yNorthRoom + 0.4, ySouthRoom - 0.2);
    addAnchorStripX("toilet", xWestRoom, yNorthRoom + 0.4, ySouthRoom - 0.2);
  }

  {
    const half = IWAN_SIZE / 2 - 0.2;

    const PRAY_PIER_REACH = 1.0;
    const pierCorners = [
      { x: IWAN_CX - IWAN_SIZE / 2, y: IWAN_CY - IWAN_SIZE / 2 },
      { x: IWAN_CX + IWAN_SIZE / 2, y: IWAN_CY - IWAN_SIZE / 2 },
      { x: IWAN_CX - IWAN_SIZE / 2, y: IWAN_CY + IWAN_SIZE / 2 },
      { x: IWAN_CX + IWAN_SIZE / 2, y: IWAN_CY + IWAN_SIZE / 2 },
    ];
    const tl = metricToCell(IWAN_CX - half, IWAN_CY - half);
    const br = metricToCell(IWAN_CX + half, IWAN_CY + half);
    if (tl && br) {
      for (let r = tl.r; r <= br.r; r++) {
        for (let c = tl.c; c <= br.c; c++) {
          if (isBlocked(c, r)) continue;
          const p = cellToMetric(c, r);
          let nearPier = false;
          for (const pc of pierCorners) {
            if (Math.hypot(p.x - pc.x, p.y - pc.y) <= PRAY_PIER_REACH) {
              nearPier = true;
              break;
            }
          }
          if (nearPier) {
            anchorRegistry.pray.push({ c, r, claimedBy: null });
          } else {
            anchorRegistry.wall_rest.push({ c, r, claimedBy: null });
          }
        }
      }
    }
  }

  buildWallRestAnchors();

  populateTreeAnchors();

  console.log(
    "Anchor registry built:",
    Object.fromEntries(
      Object.entries(anchorRegistry).map(([k, v]) => [k, v.length])
    )
  );
  console.log(
    `Trees: ${trees.length}, ` +
      `each with ${trees[0] ? trees[0].anchorCells.length : 0} anchor cells.`
  );
}

function addAnchorRect(type, x1, y1, x2, y2) {
  const tl = metricToCell(x1, y1);
  const br = metricToCell(x2, y2);
  if (!tl || !br) return;
  for (let r = tl.r; r <= br.r; r++) {
    for (let c = tl.c; c <= br.c; c++) {
      if (isBlocked(c, r)) continue;
      anchorRegistry[type].push({ c, r, claimedBy: null });
    }
  }
}

function addAnchorStripX(type, x, y1, y2) {
  for (let y = y1; y <= y2; y += CELL_M) {
    const cell = metricToCell(x, y);
    if (!cell) continue;
    if (isBlocked(cell.c, cell.r)) continue;
    anchorRegistry[type].push({ c: cell.c, r: cell.r, claimedBy: null });
  }
}

function addAnchorStripY(type, y, x1, x2) {
  for (let x = x1; x <= x2; x += CELL_M) {
    const cell = metricToCell(x, y);
    if (!cell) continue;
    if (isBlocked(cell.c, cell.r)) continue;
    anchorRegistry[type].push({ c: cell.c, r: cell.r, claimedBy: null });
  }
}

function buildWallRestAnchors() {
  const OFFSETS = [0.6, 1.0];
  const DOOR_CLEAR = 1.0;
  const PORTAL_CLEAR = 2.5;

  const westDoorYs = [];
  for (let i = 0; i < N_WEST_ROOMS; i++) {
    westDoorYs.push((roomYBoundaries[i] + roomYBoundaries[i + 1]) / 2);
  }
  const toiletDoorCx = (TOILET_DOOR_X1 + TOILET_DOOR_X2) / 2;
  const mainPortalCx = COURT_W / 2;
  const hallPortalCx = COURT_W / 2;

  for (const off of OFFSETS) {
    const x = off;
    for (let y = 0.3; y < COURT_H; y += CELL_M) {
      if (westDoorYs.some((dy) => Math.abs(y - dy) < DOOR_CLEAR)) continue;
      const cell = metricToCell(x, y);
      if (cell && !isBlocked(cell.c, cell.r)) {
        anchorRegistry.wall_rest.push({
          c: cell.c,
          r: cell.r,
          claimedBy: null,
        });
      }
    }
  }
  for (const off of OFFSETS) {
    const x = COURT_W - off;
    for (let y = 0.3; y < COURT_H; y += CELL_M) {
      const cell = metricToCell(x, y);
      if (cell && !isBlocked(cell.c, cell.r)) {
        anchorRegistry.wall_rest.push({
          c: cell.c,
          r: cell.r,
          claimedBy: null,
        });
      }
    }
  }
  for (const off of OFFSETS) {
    const y = off;
    for (let x = 0.3; x < COURT_W; x += CELL_M) {
      if (Math.abs(x - hallPortalCx) < PORTAL_CLEAR) continue;
      const cell = metricToCell(x, y);
      if (cell && !isBlocked(cell.c, cell.r)) {
        anchorRegistry.wall_rest.push({
          c: cell.c,
          r: cell.r,
          claimedBy: null,
        });
      }
    }
  }
  for (const off of OFFSETS) {
    const y = COURT_H - off;
    for (let x = 0.3; x < COURT_W; x += CELL_M) {
      if (Math.abs(x - mainPortalCx) < PORTAL_CLEAR) continue;
      if (Math.abs(x - toiletDoorCx) < DOOR_CLEAR) continue;
      const cell = metricToCell(x, y);
      if (cell && !isBlocked(cell.c, cell.r)) {
        anchorRegistry.wall_rest.push({
          c: cell.c,
          r: cell.r,
          claimedBy: null,
        });
      }
    }
  }

  const arcadeBackX = COURT_W + ARCADE_DEPTH - 0.6;
  for (let i = 0; i < N_BAYS; i++) {
    const bayH = COURT_H / N_BAYS;
    const yTop = i * bayH + PIER_SIZE / 2 + 0.2;
    const yBot = (i + 1) * bayH - PIER_SIZE / 2 - 0.2;
    addAnchorStripX("wall_rest", arcadeBackX, yTop, yBot);
  }
}

function claimAnchor(type, fromC, fromR) {
  const list = anchorRegistry[type];
  if (!list) return null;
  const here = cellToMetric(fromC, fromR);
  let best = null;
  let bestD = Infinity;
  for (const a of list) {
    if (a.claimedBy !== null) continue;
    if (isBlocked(a.c, a.r)) continue;
    const key = `${a.c},${a.r}`;
    if (activeAnchorCells.has(key)) continue;
    const p = cellToMetric(a.c, a.r);
    const d = Math.hypot(p.x - here.x, p.y - here.y);
    if (d < bestD) {
      bestD = d;
      best = a;
    }
  }
  return best;
}

function registerAnchorCellClaim(anchorRef, humanId) {
  if (!anchorRef) return anchorRef;
  const key = `${anchorRef.c},${anchorRef.r}`;
  activeAnchorCells.set(key, humanId);
  return anchorRef;
}

function releaseAnchor(anchorRef) {
  if (!anchorRef) return;
  anchorRef.claimedBy = null;
  const key = `${anchorRef.c},${anchorRef.r}`;
  activeAnchorCells.delete(key);
}

let vestibuleCellRect = null;

function buildVestibuleRect() {
  const vL = (COURT_W - VESTIBULE_W) / 2;
  const vR = (COURT_W + VESTIBULE_W) / 2;
  const yTop = COURT_H + WALL_T;
  const yBot = COURT_H + WALL_T + STAFF_DEPTH;

  const yCourtBuffer = 1.5;
  const tl = metricToCell(vL, yTop - yCourtBuffer);
  const br = metricToCell(vR, yBot);
  if (!tl || !br) return;
  vestibuleCellRect = { minCorner: tl.c, r0: tl.r, maxCorner: br.c, r1: br.r };
}

function vestibuleIsClear() {
  if (!vestibuleCellRect) return true;
  for (const g of groups) {
    for (const h of g.humans) {
      if (h.state === "exited") continue;
      if (
        h.c >= vestibuleCellRect.minCorner &&
        h.c <= vestibuleCellRect.maxCorner &&
        h.r >= vestibuleCellRect.r0 &&
        h.r <= vestibuleCellRect.r1
      ) {
        return false;
      }
    }
  }
  return true;
}

function trySpawnNextGroup() {
  if (pendingSpawns <= 0) return;
  if (frameCount < nextSpawnFrame) return;
  if (isCurfew()) {
    nextSpawnFrame = frameCount + 60;
    return;
  }
  if (!vestibuleIsClear()) {
    nextSpawnFrame = frameCount + 30;
    return;
  }
  const probe = metricToCell(COURT_W / 2, COURT_H + WALL_T + 1.5);
  const bay = chooseBay(probe.c, probe.r);
  if (!bay) {
    nextSpawnFrame = frameCount + 30;
    return;
  }
  spawnNextGroup();
  pendingSpawns--;
  nextSpawnFrame = frameCount + GROUP_SPAWN_INTERVAL_FRAMES;
}

// Group initialization and activity dynamics

function spawnNextGroup() {
  const probe = metricToCell(COURT_W / 2, COURT_H + WALL_T + 1.5);
  const bay = chooseBay(probe.c, probe.r);
  if (!bay) {
    console.warn(`[${formatSimTime()}] No bay available; spawn deferred.`);
    return;
  }
  placeGroup(null, bay);
}

function placeGroup(groupIdxIgnored, bay) {
  const groupIdx = nextGroupIdx++;

  const nHumans = rollHumansPerGroup();
  const animalsPerHuman = [];
  for (let i = 0; i < nHumans; i++) animalsPerHuman.push(rollAnimalsForHuman());
  const nAnimalsTotal = animalsPerHuman.reduce((s, v) => s + v, 0);

  const vestX = COURT_W / 2;

  const occupiedSpawnKeys = new Set();
  for (const g of groups) {
    for (const h of g.humans) {
      occupiedSpawnKeys.add(`${h.c},${h.r}`);
    }
  }
  const startCells = makeStartCells(
    vestX,
    COURT_H + WALL_T + 1.5,
    nHumans,
    occupiedSpawnKeys
  );
  const stagingCells = makeStagingCells(bay, nHumans);
  const depositQueue = makeDepositQueue(bay);

  const stayDays =
    STAY_DAYS_MIN +
    Math.floor(randExogenous() * (STAY_DAYS_MAX - STAY_DAYS_MIN + 1));
  const departHour =
    DEPART_WINDOW_START +
    randExogenous() * (DEPART_WINDOW_END - DEPART_WINDOW_START);

  const spawnAbsHour = simAbsHour();
  const spawnDay = simDay;
  const departAtAbsHour = (spawnDay + stayDays) * 24 + departHour;

  const group = {
    groupIdx,
    bayIndex: bay.index,
    phase: "arriving",
    humans: [],
    animals: [],
    goods: [],
    depositQueue,
    claimedDepositKeys: new Set(),
    parkingStarted: false,
    mealReady: null,

    stayDays,
    spawnAbsHour,
    departAtAbsHour,
    departureSubphase: null,
  };

  for (let h = 0; h < nHumans; h++) {
    const humanId = nextHumanId++;
    const human = {
      id: humanId,
      groupIdx,
      c: startCells[h].c,
      r: startCells[h].r,
      goalC: -1,
      goalR: -1,
      state: "walking_to_staging",
      waitCount: 0,
      fetchTargets: [],
      dropTargets: [],
      fetchIdx: 0,
      dropIdx: 0,
      myTrail: [],
      ownsAnimalIds: [],
      stagingC: stagingCells[h].c,
      stagingR: stagingCells[h].r,
      parkingSlots: [],
      parkingIdx: 0,
      currentActivity: null,
      activityAnchor: null,
      activitySubphase: null,
      activityTimer: 0,
      hasJoinedActivityLoop: false,
    };
    setHumanCell(human, startCells[h].c, startCells[h].r);
    human.goalC = human.stagingC;
    human.goalR = human.stagingR;
    group.humans.push(human);

    const nAnimals = animalsPerHuman[h];
    for (let a = 0; a < nAnimals; a++) {
      const animalId = nextAnimalId++;
      const animal = {
        id: animalId,
        ownerHumanId: humanId,
        trailIndex: (a + 1) * STRING_SPACING - 1,
        parked: null,
      };
      group.animals.push(animal);
      human.ownsAnimalIds.push(animalId);

      for (let s = 0; s < GOODS_PER_ANIMAL; s++) {
        const side = s < GOODS_PER_SIDE ? "L" : "R";
        const sideSlot = s % GOODS_PER_SIDE;
        group.goods.push({
          id: nextGoodId++,
          state: "on_animal",
          animalRef: animalId,
          side,
          sideSlot,
          carrierId: null,
          c: -1,
          r: -1,
        });
      }
    }
  }
  bay.occupiedBy = groupIdx;
  groups.push(group);

  console.log(
    `[${formatSimTime()}] Group ${groupIdx} spawned. ` +
      `${nHumans} humans, ${group.animals.length} animals, ` +
      `${group.goods.length} goods. Heading to bay ${bay.index}. ` +
      `Stay ${stayDays}d, depart day ${
        spawnDay + stayDays
      } ~${departHour.toFixed(1)}h.`
  );
}

function makeStartCells(_vestXIgnored, _baseYIgnored, n, occupiedKeys) {
  const cells = [];
  const seen = new Set(occupiedKeys);

  const exitM = exitCellMetric();
  const queueX = exitM.x;
  const queueY0 = exitM.y;

  const QUEUE_SPACING = 1.0;
  for (let i = 0; i < n; i++) {
    const y = queueY0 + i * QUEUE_SPACING;
    const cell = metricToCell(queueX, y);
    if (
      cell &&
      !isBlocked(cell.c, cell.r) &&
      !seen.has(`${cell.c},${cell.r}`)
    ) {
      cells.push(cell);
      seen.add(`${cell.c},${cell.r}`);
    } else {
      const fb = findNearbyFreeCell(metricToCell(queueX, y), seen);
      if (fb) {
        cells.push(fb);
        seen.add(`${fb.c},${fb.r}`);
      } else {
        cells.push(metricToCell(queueX, queueY0));
      }
    }
  }
  return cells;
}

function makeStagingCells(bay, n) {
  const bayH = COURT_H / N_BAYS;
  const i = N_BAYS - bay.index;
  const bayCenterY = (i + 0.5) * bayH;

  const baseX1 = COURT_W - 1.5;
  const baseX2 = COURT_W - 3.0;
  const yPitch = 1.2;
  const cells = [];
  const seen = new Set();
  for (let k = 0; k < n; k++) {
    const col = k % 2;
    const row = Math.floor(k / 2);
    const x = col === 0 ? baseX1 : baseX2;
    const rowOffset = (row - Math.floor((Math.ceil(n / 2) - 1) / 2)) * yPitch;
    const jitterX = (randSpatial() - 0.5) * 0.4;
    const jitterY = (randSpatial() - 0.5) * 0.4;
    const cell = metricToCell(x + jitterX, bayCenterY + rowOffset + jitterY);
    const key = cell ? `${cell.c},${cell.r}` : "x";
    if (cell && !isBlocked(cell.c, cell.r) && !seen.has(key)) {
      cells.push(cell);
      seen.add(key);
    } else {
      const fallback = findNearbyFreeCell(
        metricToCell(x, bayCenterY + rowOffset),
        seen
      );
      if (fallback) {
        cells.push(fallback);
        seen.add(`${fallback.c},${fallback.r}`);
      }
    }
  }
  return cells;
}

function findNearbyFreeCell(center, seen) {
  if (!center) return null;
  for (let radius = 0; radius <= 6; radius++) {
    for (let dc = -radius; dc <= radius; dc++) {
      for (let dr = -radius; dr <= radius; dr++) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) !== radius) continue;
        const c = center.c + dc,
          r = center.r + dr;
        if (isBlocked(c, r)) continue;
        const key = `${c},${r}`;
        if (seen.has(key)) continue;
        return { c, r };
      }
    }
  }
  return null;
}

function makeDepositQueue(bay) {
  const bayH = COURT_H / N_BAYS;
  const i = N_BAYS - bay.index;

  const DEPOSIT_MARGIN = PIER_SIZE / 2 + PIER_SIZE / 2;
  const yTop = i * bayH + DEPOSIT_MARGIN;
  const yBot = (i + 1) * bayH - DEPOSIT_MARGIN;
  const cellTL = metricToCell(COURT_W, yTop);
  const cellBR = metricToCell(COURT_W + ARCADE_DEPTH, yBot);
  if (!cellTL || !cellBR) return [];

  const queue = [];
  const midR = Math.round((cellTL.r + cellBR.r) / 2);

  for (let pass = 0; pass < 2; pass++) {
    for (let c = cellBR.c - 1; c >= cellTL.c; c--) {
      const colIdxFromBack = cellBR.c - 1 - c;
      if (colIdxFromBack % 2 !== pass) continue;
      const rowsInCol = [];
      for (let r = cellTL.r; r <= cellBR.r; r++) {
        if (!isBlocked(c, r)) rowsInCol.push(r);
      }
      rowsInCol.sort((a, b) => Math.abs(a - midR) - Math.abs(b - midR));
      for (const r of rowsInCol) queue.push({ c, r });
    }
  }
  return queue;
}

function depositKey(c, r) {
  return `${c},${r}`;
}

function claimNextDepositCell(group) {
  if (!group.unreachableDepositKeys) group.unreachableDepositKeys = new Set();

  for (const cell of group.depositQueue) {
    if (isBlocked(cell.c, cell.r)) continue;
    const key = depositKey(cell.c, cell.r);
    if (group.unreachableDepositKeys.has(key)) continue;
    if (group.claimedDepositKeys.has(key)) continue;
    group.claimedDepositKeys.add(key);
    return { c: cell.c, r: cell.r, stackLevel: 0 };
  }

  let best = null;
  let bestCount = Infinity;
  for (const cell of group.depositQueue) {
    const key = depositKey(cell.c, cell.r);
    if (group.unreachableDepositKeys.has(key)) continue;
    if (group.claimedDepositKeys.has(key)) continue;

    const count = group.goods.reduce(
      (n, g) =>
        n +
        ((g.state === "deposited" || g.state === "claimed") &&
        g.c === cell.c &&
        g.r === cell.r
          ? 1
          : 0),
      0
    );
    if (count <= 0) continue;
    if (count < bestCount) {
      best = cell;
      bestCount = count;
    }
  }

  if (best) {
    const key = depositKey(best.c, best.r);
    group.claimedDepositKeys.add(key);
    return { c: best.c, r: best.r, stackLevel: bestCount };
  }

  return null;
}

function releaseDepositCell(group, c, r) {
  group.claimedDepositKeys.delete(depositKey(c, r));
}

function refreshDepositedGoodBlock(group, c, r) {
  if (!group || c < 0 || r < 0 || c >= grid.cols || r >= grid.rows) return;
  const occupiedByStoredGood = group.goods.some(
    (g) =>
      (g.state === "deposited" || g.state === "claimed") &&
      g.c === c &&
      g.r === r
  );
  grid.blocked[r][c] = occupiedByStoredGood;
}

function noteUnreachableDepositCell(group, c, r, reason) {
  if (!group.unreachableDepositKeys) group.unreachableDepositKeys = new Set();
  const key = depositKey(c, r);
  if (group.unreachableDepositKeys.has(key)) return;
  group.unreachableDepositKeys.add(key);
  unreachableDepositCellsByGroup[group.groupIdx] =
    (unreachableDepositCellsByGroup[group.groupIdx] || 0) + 1;
  console.warn(
    `[${formatSimTime()}] Group ${group.groupIdx}: deposit cell ` +
      `(${c},${r}) cannot be serviced from an adjacent reachable cell ` +
      `(${reason}); skipping only this cell.`
  );
}

function findReachableUnloadDepositApproach(h, targetC, targetR) {
  const reach = buildWalkerReachability(h.c, h.r);
  const preferred = [
    { c: targetC - 1, r: targetR },
    { c: targetC, r: targetR - 1 },
    { c: targetC, r: targetR + 1 },
    { c: targetC - 1, r: targetR - 1 },
    { c: targetC - 1, r: targetR + 1 },
    { c: targetC + 1, r: targetR },
    { c: targetC + 1, r: targetR - 1 },
    { c: targetC + 1, r: targetR + 1 },
  ];
  const candidates = [];
  for (const p of preferred) {
    if (p.c < 0 || p.c >= grid.cols || p.r < 0 || p.r >= grid.rows) continue;
    if (isBlocked(p.c, p.r)) continue;
    const key = `${p.c},${p.r}`;
    if (!reach.has(key)) continue;
    const occupied =
      humanGrid[p.r] &&
      humanGrid[p.r][p.c] !== null &&
      humanGrid[p.r][p.c] !== h.id;
    candidates.push({ c: p.c, r: p.r, occupied, d: reach.get(key) });
  }
  if (candidates.length === 0) return null;
  candidates.sort(
    (a, b) =>
      Number(a.occupied) - Number(b.occupied) ||
      a.d - b.d ||
      a.c - b.c ||
      a.r - b.r
  );

  return { c: candidates[0].c, r: candidates[0].r, path: null };
}

function prepareCurrentUnloadDropGoal(h, group) {
  let guard = 0;
  const guardMax = Math.max(8, group.depositQueue.length + 2);
  while (guard++ < guardMax) {
    const target = h.dropTargets[h.dropIdx];
    if (!target) return false;

    const directPath = aStarPath(
      h.c,
      h.r,
      target.c,
      target.r,
      -1,
      "walker",
      -1
    );
    if (directPath) {
      target.approachC = undefined;
      target.approachR = undefined;
      h.goalC = target.c;
      h.goalR = target.r;
      h.plannedPath = directPath;
      h.plannedGoalC = h.goalC;
      h.plannedGoalR = h.goalR;
      h.plannedMode = "walker";
      h.plannedStep = 0;
      return true;
    }

    const approach = findReachableUnloadDepositApproach(h, target.c, target.r);
    if (approach) {
      target.approachC = approach.c;
      target.approachR = approach.r;
      h.goalC = approach.c;
      h.goalR = approach.r;
      h.plannedPath = approach.path;
      h.plannedGoalC = h.goalC;
      h.plannedGoalR = h.goalR;
      h.plannedMode = "walker";
      h.plannedStep = 0;
      return true;
    }

    noteUnreachableDepositCell(
      group,
      target.c,
      target.r,
      "no_direct_or_adjacent_static_path"
    );
    releaseDepositCell(group, target.c, target.r);
    const replacement = claimNextDepositCell(group);
    if (!replacement) return false;
    target.c = replacement.c;
    target.r = replacement.r;
    target.approachC = undefined;
    target.approachR = undefined;
  }
  return false;
}

function distributeAnimals(n, total) {
  const out = new Array(n).fill(0);
  let remaining = total;
  const base = Math.floor(total / n);
  for (let i = 0; i < n; i++) {
    out[i] = base;
    remaining -= base;
  }
  while (remaining > 0) {
    const i = Math.floor(randExogenous() * n);
    if (out[i] < 4) {
      out[i]++;
      remaining--;
    } else if (out.every((v) => v >= 4)) break;
  }
  return out;
}

function stepAllGroups() {
  for (let s = 0; s < STEPS_PER_FRAME; s++) {
    if (simulationHalted) break;

    for (const g of groups) {
      for (const h of g.humans) stepHumanActivity(h);
    }

    for (const g of groups) {
      if (
        g.phase === "settled" &&
        simAbsHour() >= g.departAtAbsHour &&
        !isCurfew()
      ) {
        beginDeparture(g);
      }
    }
    for (const g of groups) {
      switch (g.phase) {
        case "arriving":
          stepArriving(g);
          break;
        case "unloading":
          stepUnloading(g);
          break;
        case "parking":
          stepParking(g);
          break;
        case "settled":
          break;
        case "departing":
          stepDeparting(g);
          break;
      }
    }
    if (simulationHalted) break;

    stepMovementNoProgressWatchdogs();

    for (let i = groups.length - 1; i >= 0; i--) {
      if (groups[i].phase === "gone") reapGroup(i);
    }
  }
}

function stepArriving(group) {
  for (const h of group.humans) {
    if (h.state === "walking_to_staging") {
      if (h.c === h.stagingC && h.r === h.stagingR) {
        h.state = "staged";
        h.goalC = -1;
        h.goalR = -1;
        continue;
      }
      const oldC = h.c,
        oldR = h.r;
      if (humanStepTowardGoal(h, true)) {
        h.myTrail.unshift({ c: oldC, r: oldR });
        if (h.myTrail.length > TRAIL_MAX) h.myTrail.length = TRAIL_MAX;
      }
    }
  }
  if (group.humans.every((h) => h.state === "staged")) {
    console.log(
      `[${formatSimTime()}] Group ${group.groupIdx}: all humans staged. ` +
        `Beginning unloading.`
    );
    for (const h of group.humans) {
      h.state = "idle_unload";
      h.goalC = -1;
      h.goalR = -1;
      h._unloadRetryAfterAbsHour = undefined;
    }
    group._unloadLastDepositedCount = group.goods.reduce(
      (n, g) => n + (g.state === "deposited" ? 1 : 0),
      0
    );
    group._unloadLastProgressAbsHour = simAbsHour();
    group._unloadWatchdogTrips = 0;
    group.phase = "unloading";
  }
}

const UNLOAD_NO_PROGRESS_WATCHDOG_MIN = 90;
const UNLOAD_RETRY_MIN = 1;
const RELOAD_NO_PROGRESS_WATCHDOG_MIN = 90;

const ARRIVAL_GROUP_WATCHDOG_FAIL_COUNT = 2;
const DEPARTURE_GROUP_WATCHDOG_FAIL_COUNT = 1;
let unloadWatchdogTripsByGroup = Object.create(null);
let reloadWatchdogTripsByGroup = Object.create(null);
let unreachableDepositCellsByGroup = Object.create(null);

const MOVEMENT_RECOVERY_NO_PROGRESS_MIN = 60;

const MOVEMENT_RECOVERY_REPEAT_EARLY_FAIL_COUNT = 4;
let movementWatchdogRecoveryCount = 0;
let movementWatchdogRecoveriesByState = Object.create(null);
let movementWatchdogRecoveriesByHuman = Object.create(null);

const EARLY_ABORT_ON_MOVEMENT_STALL = false;
let simulationHalted = false;

function stepUnloading(group) {
  const depositedBefore = group.goods.reduce(
    (n, g) => n + (g.state === "deposited" ? 1 : 0),
    0
  );
  if (group._unloadLastDepositedCount === undefined) {
    group._unloadLastDepositedCount = depositedBefore;
    group._unloadLastProgressAbsHour = simAbsHour();
    group._unloadWatchdogTrips = 0;
  }

  for (const h of group.humans) {
    switch (h.state) {
      case "idle_unload":
        stepHumanUnloadingIdle(h, group);
        break;
      case "fetching":
        stepHumanFetching(h, group);
        break;
      case "returning":
        stepHumanReturning(h, group);
        break;
      case "walking_back":
        stepHumanWalkingBack(h, group);
        break;
    }
  }

  const depositedNow = group.goods.reduce(
    (n, g) => n + (g.state === "deposited" ? 1 : 0),
    0
  );
  if (depositedNow > group._unloadLastDepositedCount) {
    group._unloadLastDepositedCount = depositedNow;
    group._unloadLastProgressAbsHour = simAbsHour();
  }

  const allDeposited = group.goods.every((g) => g.state === "deposited");
  const allAtStaging = group.humans.every(
    (h) => h.state === "waiting_after_unload"
  );

  if (!allDeposited) {
    const quietMin = (simAbsHour() - group._unloadLastProgressAbsHour) * 60;
    if (quietMin >= UNLOAD_NO_PROGRESS_WATCHDOG_MIN) {
      group._unloadWatchdogTrips = (group._unloadWatchdogTrips || 0) + 1;
      unloadWatchdogTripsByGroup[group.groupIdx] = group._unloadWatchdogTrips;
      console.warn(
        `[${formatSimTime()}] Group ${group.groupIdx}: ARRIVAL unloading ` +
          `made no deposit progress for ${quietMin.toFixed(0)} sim min; ` +
          `resetting unload claims/positions (watchdog trip ${group._unloadWatchdogTrips}).`
      );

      if (group._unloadWatchdogTrips >= ARRIVAL_GROUP_WATCHDOG_FAIL_COUNT) {
        simulationHalted = true;
        console.warn(
          `[SIMULATION STOP] ` +
            `group ${group.groupIdx} reached the ARRIVAL unloading no-progress watchdog ` +
            `${group._unloadWatchdogTrips} times. The bounded arrival retry failed; ` +
            `simulation halted for inspection.`
        );
        if (typeof noLoop === "function") noLoop();
        return;
      }

      resetArrivalUnloadingForRecovery(group);
      group._unloadLastDepositedCount = group.goods.reduce(
        (n, g) => n + (g.state === "deposited" ? 1 : 0),
        0
      );
      group._unloadLastProgressAbsHour = simAbsHour();
      return;
    }
  }

  if (allDeposited && allAtStaging && !group.parkingStarted) {
    console.log(
      `[${formatSimTime()}] Group ${group.groupIdx}: all goods ` +
        `deposited and all humans at staging. Beginning parking.`
    );
    startParking(group);
  }
}

function resetArrivalUnloadingForRecovery(group) {
  if (group.claimedDepositKeys) group.claimedDepositKeys.clear();
  for (const good of group.goods) {
    if (good.state === "claimed" || good.state === "carried") {
      good.state = "on_animal";
      good.c = -1;
      good.r = -1;
      good.carrierId = null;
    }
  }

  for (const h of group.humans) {
    if (h.c !== h.stagingC || h.r !== h.stagingR) {
      setHumanCell(h, h.stagingC, h.stagingR);
    }
    h.fetchTargets = [];
    h.dropTargets = [];
    h.fetchIdx = 0;
    h.dropIdx = 0;
    h.goalC = -1;
    h.goalR = -1;
    h.plannedPath = null;
    h.plannedStep = 0;
    h.waitCount = 0;
    h.pathBlockedCount = 0;
    h.giveUpCount = 0;
    h._unloadRetryAfterAbsHour = undefined;
    h.state = "idle_unload";
  }
}

const MAX_CARRY = 2;

function stepHumanUnloadingIdle(h, group) {
  if (
    h._unloadRetryAfterAbsHour !== undefined &&
    simAbsHour() < h._unloadRetryAfterAbsHour
  ) {
    return;
  }
  h._unloadRetryAfterAbsHour = undefined;

  h.fetchTargets = [];
  h.dropTargets = [];
  h.fetchIdx = 0;
  h.dropIdx = 0;

  let probeC = h.c;
  let probeR = h.r;
  let firstPath = null;

  for (let n = 0; n < MAX_CARRY; n++) {
    const choice = nextReachableGoodOnAnimals(h, group, probeC, probeR);
    if (!choice) break;

    const drop = claimNextDepositCell(group);
    if (!drop) {
      console.warn(
        `[${formatSimTime()}] Human ${h.id} (group ${
          h.groupIdx
        }) cannot find a deposit cell; bay is full.`
      );
      for (const ft of h.fetchTargets) {
        const g = group.goods.find((gg) => gg.id === ft.goodId);
        if (g && g.state === "claimed") {
          g.state = "on_animal";
          g.carrierId = null;
        }
      }
      for (const dt of h.dropTargets) releaseDepositCell(group, dt.c, dt.r);
      h.fetchTargets = [];
      h.dropTargets = [];
      h.goalC = h.stagingC;
      h.goalR = h.stagingR;
      h.state = "walking_back";
      return;
    }

    choice.good.state = "claimed";
    choice.good.carrierId = h.id;
    h.fetchTargets.push({
      goodId: choice.good.id,
      c: choice.fetchCell.c,
      r: choice.fetchCell.r,
    });
    h.dropTargets.push({
      goodId: choice.good.id,
      c: drop.c,
      r: drop.r,
    });

    if (!firstPath) firstPath = choice.path;
    probeC = choice.fetchCell.c;
    probeR = choice.fetchCell.r;
  }

  if (h.fetchTargets.length === 0) {
    const goodsRemain = group.goods.some((g) => g.state === "on_animal");
    if (goodsRemain) {
      h._unloadRetryAfterAbsHour = simAbsHour() + UNLOAD_RETRY_MIN / 60;

      if (h.c === h.stagingC && h.r === h.stagingR) {
        h.goalC = -1;
        h.goalR = -1;
        h.state = "idle_unload";
      } else {
        h.goalC = h.stagingC;
        h.goalR = h.stagingR;
        h.state = "walking_back";
      }
      return;
    }

    h.goalC = h.stagingC;
    h.goalR = h.stagingR;
    h.state = "walking_back";
    return;
  }

  h.goalC = h.fetchTargets[0].c;
  h.goalR = h.fetchTargets[0].r;
  if (firstPath && firstPath.length > 0) {
    h.plannedPath = firstPath;
    h.plannedGoalC = h.goalC;
    h.plannedGoalR = h.goalR;
    h.plannedMode = "walker";
    h.plannedStep = 0;
  } else {
    h.plannedPath = null;
  }
  h.state = "fetching";
}

function stepHumanFetching(h, group) {
  if (h.c === h.goalC && h.r === h.goalR) {
    const target = h.fetchTargets[h.fetchIdx];
    const good = group.goods.find((g) => g.id === target.goodId);
    if (good) {
      good.state = "carried";
      good.carrierId = h.id;
    }
    h.fetchIdx++;
    if (h.fetchIdx < h.fetchTargets.length) {
      const nextTarget = h.fetchTargets[h.fetchIdx];
      h.goalC = nextTarget.c;
      h.goalR = nextTarget.r;
      h.plannedPath = null;
      return;
    }

    h.state = "returning";
    if (!prepareCurrentUnloadDropGoal(h, group)) {
      handleStuck(h, { hard: true, reason: "unreachable_deposit_approach" });
    }
    return;
  }
  humanStepTowardGoal(h, false);
}

function stepHumanReturning(h, group) {
  if (h.c === h.goalC && h.r === h.goalR) {
    const target = h.dropTargets[h.dropIdx];
    const good = group.goods.find((g) => g.id === target.goodId);
    if (good) {
      good.state = "deposited";
      good.c = target.c;
      good.r = target.r;
      good.carrierId = null;
      grid.blocked[target.r][target.c] = true;
    }
    releaseDepositCell(group, target.c, target.r);
    h.dropIdx++;
    if (h.dropIdx < h.dropTargets.length) {
      nudgeHumanOffBlocked(h);
      if (!prepareCurrentUnloadDropGoal(h, group)) {
        handleStuck(h, { hard: true, reason: "unreachable_deposit_approach" });
      }
      return;
    }
    h.fetchTargets = [];
    h.dropTargets = [];
    h.fetchIdx = 0;
    h.dropIdx = 0;

    nudgeHumanOffBlocked(h);
    h.goalC = -1;
    h.goalR = -1;
    h.plannedPath = null;
    h.state = "idle_unload";
    return;
  }
  humanStepTowardGoal(h, false);
}

function stepHumanWalkingBack(h, group) {
  if (h.c === h.goalC && h.r === h.goalR) {
    const goodsStillOnAnimals =
      group && group.goods.some((g) => g.state === "on_animal");
    h.goalC = -1;
    h.goalR = -1;
    h.plannedPath = null;
    h.waitCount = 0;
    if (goodsStillOnAnimals) {
      const remaining = group.goods.reduce(
        (n, g) => n + (g.state === "on_animal" ? 1 : 0),
        0
      );
      console.log(
        `[${formatSimTime()}] Human ${h.id} (group ${
          h.groupIdx
        }) returned to staging ` +
          `with ${remaining} goods still on animals; resuming unloading.`
      );
      h.state = "idle_unload";
    } else {
      h.state = "waiting_after_unload";
    }
    return;
  }
  humanStepTowardGoal(h, false);
}

function nextGoodOnMyAnimals(h, group) {
  const here = cellToMetric(h.c, h.r);

  for (let pass = 0; pass < 2; pass++) {
    let best = null,
      bestD = Infinity;
    for (const good of group.goods) {
      if (good.state !== "on_animal") continue;
      if (pass === 0 && !h.ownsAnimalIds.includes(good.animalRef)) continue;
      const animal = group.animals.find((a) => a.id === good.animalRef);
      if (!animal) continue;
      const pose = getAnimalPose(animal);
      if (!pose) continue;
      const d = Math.hypot(pose.x - here.x, pose.y - here.y);
      if (d < bestD) {
        bestD = d;
        best = good;
      }
    }
    if (best) return best;
  }
  return null;
}

function nextReachableGoodOnAnimals(h, group, startC, startR) {
  for (let pass = 0; pass < 2; pass++) {
    const candidates = [];
    const seenAnimals = new Set();

    for (const good of group.goods) {
      if (good.state !== "on_animal") continue;
      if (pass === 0 && !h.ownsAnimalIds.includes(good.animalRef)) continue;
      if (seenAnimals.has(good.animalRef)) continue;

      const animal = group.animals.find((a) => a.id === good.animalRef);
      if (!animal) continue;
      const pose = getAnimalPose(animal);
      if (!pose) continue;
      const cell = metricToCell(pose.x, pose.y);
      if (!cell) continue;

      seenAnimals.add(good.animalRef);
      const d = Math.hypot(cell.c - startC, cell.r - startR);
      candidates.push({ animal, cell, d });
    }

    candidates.sort((a, b) => a.d - b.d || a.animal.id - b.animal.id);

    for (const candidate of candidates) {
      const pickup = findReachableUnloadingPickup(
        candidate.cell,
        h,
        startC,
        startR
      );
      if (!pickup) continue;

      const good = group.goods.find(
        (g) => g.state === "on_animal" && g.animalRef === candidate.animal.id
      );
      if (!good) continue;

      return {
        good,
        fetchCell: { c: pickup.c, r: pickup.r },
        path: pickup.path,
      };
    }
  }
  return null;
}

function findReachableUnloadingPickup(
  animalCell,
  requestingHuman,
  startC,
  startR
) {
  const preferred = [
    { c: animalCell.c - 1, r: animalCell.r },
    { c: animalCell.c - 1, r: animalCell.r - 1 },
    { c: animalCell.c - 1, r: animalCell.r + 1 },
    { c: animalCell.c, r: animalCell.r - 1 },
    { c: animalCell.c, r: animalCell.r + 1 },
    { c: animalCell.c + 1, r: animalCell.r },
    { c: animalCell.c + 1, r: animalCell.r - 1 },
    { c: animalCell.c + 1, r: animalCell.r + 1 },
  ];

  const cells = [];
  for (const p of preferred) {
    if (p.c < 0 || p.c >= grid.cols || p.r < 0 || p.r >= grid.rows) continue;
    if (isBlocked(p.c, p.r)) continue;
    const occupied =
      humanGrid[p.r] &&
      humanGrid[p.r][p.c] !== null &&
      humanGrid[p.r][p.c] !== requestingHuman.id;
    const d = Math.hypot(p.c - startC, p.r - startR);
    cells.push({ c: p.c, r: p.r, occupied, d });
  }

  cells.sort((a, b) => Number(a.occupied) - Number(b.occupied) || a.d - b.d);

  for (const p of cells) {
    const path = aStarPath(startC, startR, p.c, p.r, -1, "walker", -1);
    if (path) return { c: p.c, r: p.r, path };
  }
  return null;
}

function startParking(group) {
  group.parkingStarted = true;
  const totalAnimals = group.animals.length;
  const slots = pickParkingSlots(totalAnimals);
  if (!slots || slots.length < totalAnimals) {
    console.warn(
      `[${formatSimTime()}] Group ${
        group.groupIdx
      }: insufficient parking slots; parking cannot begin.`
    );
    group.phase = "settled";
    return;
  }

  reserveParkingSlotsForGroup(slots, group.groupIdx);

  let watchCx = 0,
    watchCy = 0;
  for (const slot of slots) {
    watchCx += slot.x;
    watchCy += slot.y;
  }
  watchCx /= slots.length;
  watchCy /= slots.length;
  const dx = COURT_W / 2 - watchCx;
  const dy = COURT_H / 2 - watchCy;
  const dlen = Math.hypot(dx, dy) || 1;
  watchCx += (dx / dlen) * 3.5;
  watchCy += (dy / dlen) * 3.5;
  const watchCells = makeHelpWatchCells(watchCx, watchCy, group.humans.length);

  let cursor = 0;
  let watchIdx = 0;
  for (const h of group.humans) {
    const need = h.ownsAnimalIds.length;
    h.parkingSlots = slots.slice(cursor, cursor + need);
    cursor += need;
    h.parkingIdx = 0;

    const wc = watchCells[watchIdx++];
    h.watchC = wc ? wc.c : h.stagingC;
    h.watchR = wc ? wc.r : h.stagingR;

    if (h.parkingSlots.length === 0) {
      h.goalC = -1;
      h.goalR = -1;
      h.plannedPath = null;
      enterActivityLoop(h);
      continue;
    }

    h.myTrail = [];
    let trailOff = 1;
    for (const animalId of h.ownsAnimalIds) {
      const animal = group.animals.find((a) => a.id === animalId);
      if (!animal || animal.parked) continue;
      animal.trailIndex = trailOff * STRING_SPACING - 1;
      trailOff++;
    }
    const slot = h.parkingSlots[0];
    h.goalC = slot.standC;
    h.goalR = slot.standR;
    h.state = "leading_to_park";
  }
  group.phase = "parking";
}

function reserveParkingSlotsForGroup(slots, groupIdx) {
  for (const slot of slots) {
    reservedParkingKeys.set(`${slot.standC},${slot.standR}`, groupIdx);
    if (slot.zone === "hall") continue;
    const footprintKeys = footprintCellKeys(slot.x, slot.y, slot.angle);
    for (const k of footprintKeys) reservedParkingKeys.set(k, groupIdx);
  }
}

function footprintCellKeys(x, y, angle) {
  const keys = [];
  const half = Math.hypot(ANIMAL_L, ANIMAL_W) / 2;
  const minCorner = metricToCell(x - half, y - half);
  const maxCorner = metricToCell(x + half, y + half);
  if (!minCorner || !maxCorner) return keys;
  const cosA = Math.cos(-angle);
  const sinA = Math.sin(-angle);
  for (let r = minCorner.r; r <= maxCorner.r; r++) {
    for (let c = minCorner.c; c <= maxCorner.c; c++) {
      const p = cellToMetric(c, r);
      const lx = (p.x - x) * cosA - (p.y - y) * sinA;
      const ly = (p.x - x) * sinA + (p.y - y) * cosA;
      if (Math.abs(lx) <= ANIMAL_L / 2 && Math.abs(ly) <= ANIMAL_W / 2) {
        keys.push(`${c},${r}`);
      }
    }
  }
  return keys;
}

function makeHelpWatchCells(cx, cy, n) {
  const cells = [];
  const seen = new Set();
  const offsets = [
    [0, 0],
    [1.0, 0],
    [-1.0, 0],
    [0, 1.0],
    [0, -1.0],
    [1.0, 1.0],
    [-1.0, 1.0],
    [1.0, -1.0],
    [-1.0, -1.0],
  ];
  for (let i = 0; i < n; i++) {
    const [dx, dy] = offsets[i % offsets.length];
    const cell = metricToCell(cx + dx, cy + dy);
    if (
      cell &&
      !isBlocked(cell.c, cell.r) &&
      !seen.has(`${cell.c},${cell.r}`)
    ) {
      cells.push(cell);
      seen.add(`${cell.c},${cell.r}`);
    } else {
      const fb = findNearbyFreeCell(metricToCell(cx, cy), seen);
      if (fb) {
        cells.push(fb);
        seen.add(`${fb.c},${fb.r}`);
      }
    }
  }
  return cells;
}

function stepParking(group) {
  for (const h of group.humans) {
    switch (h.state) {
      case "walking_to_watch":
        stepHumanWalkingToWatch(h);
        break;
      case "returning_for_parking":
        stepHumanReturningForParking(h, group);
        break;
      case "leading_to_park":
        stepHumanLeadingToPark(h, group);
        break;
      case "parking_at_slot":
        stepHumanParkingAtSlot(h, group);
        break;
    }
  }

  if (group.animals.every((a) => a.parked)) {
    console.log(
      `[${formatSimTime()}] Group ${group.groupIdx}: all animals parked. ` +
        `Group settled.`
    );
    group.phase = "settled";
    purgeBlockedAnchors();

    for (const h of group.humans) {
      if (!h.hasJoinedActivityLoop) enterActivityLoop(h);
    }
  }
}

function purgeBlockedAnchors() {
  let removed = 0;
  for (const type of Object.keys(anchorRegistry)) {
    const list = anchorRegistry[type];
    const kept = [];
    for (const a of list) {
      if (isBlocked(a.c, a.r)) {
        removed++;
        continue;
      }
      kept.push(a);
    }
    anchorRegistry[type] = kept;
  }
  if (removed > 0) {
    console.log(
      `[${formatSimTime()}] Purged ${removed} anchor cells now blocked by ` +
        `animals or deposited goods.`
    );
  }
}

function stepHumanWalkingToWatch(h) {
  if (h.c === h.goalC && h.r === h.goalR) {
    h.state = "watching";
    h.goalC = -1;
    h.goalR = -1;
    return;
  }
  humanStepTowardGoal(h, false);
}

function stepHumanReturningForParking(h, group) {
  if (h.c === h.stagingC && h.r === h.stagingR) {
    h.myTrail = [];
    let trailOff = 1;
    for (const animalId of h.ownsAnimalIds) {
      const animal = group.animals.find((a) => a.id === animalId);
      if (!animal || animal.parked) continue;
      animal.trailIndex = trailOff * STRING_SPACING - 1;
      trailOff++;
    }
    const slot = h.parkingSlots[h.parkingIdx];
    if (!slot) {
      h.goalC = -1;
      h.goalR = -1;
      h.plannedPath = null;
      enterActivityLoop(h);
      return;
    }
    h.goalC = slot.standC;
    h.goalR = slot.standR;
    h.plannedPath = null;
    h.leadStuckCount = 0;
    h.state = "leading_to_park";
    console.log(
      `[${formatSimTime()}] Human ${h.id} (group ${h.groupIdx}) ` +
        `back at staging; retrying parking slot (${slot.standC},${slot.standR}).`
    );
    return;
  }

  const oldC = h.c,
    oldR = h.r;
  if (humanStepTowardGoal(h, true)) {
    h.myTrail.unshift({ c: oldC, r: oldR });
    if (h.myTrail.length > TRAIL_MAX) h.myTrail.length = TRAIL_MAX;
  }
}

function stepHumanLeadingToPark(h, group) {
  const slot = h.parkingSlots[h.parkingIdx];
  if (!slot) {
    h.state = "returning_for_parking";
    h.goalC = h.stagingC;
    h.goalR = h.stagingR;
    h.plannedPath = null;
    return;
  }
  if (h.c === slot.standC && h.r === slot.standR) {
    h.state = "parking_at_slot";
    return;
  }
  h.leadStuckCount = (h.leadStuckCount || 0) + 1;
  if (h.leadStuckCount === 60) {
    console.warn(
      `[${formatSimTime()}] Human ${h.id} (group ${
        h.groupIdx
      }) leading to park slot (${slot.standC},${slot.standR}) ` +
        `but at (${h.c},${h.r}) after 60 steps. ` +
        `goal=(${h.goalC},${h.goalR}) pathLen=${
          h.plannedPath ? h.plannedPath.length : "null"
        }`
    );
  }
  const oldC = h.c,
    oldR = h.r;
  if (humanStepTowardGoal(h, true)) {
    h.myTrail.unshift({ c: oldC, r: oldR });
    if (h.myTrail.length > TRAIL_MAX) h.myTrail.length = TRAIL_MAX;
    h.leadStuckCount = 0;
  }
}

function stepHumanParkingAtSlot(h, group) {
  const slot = h.parkingSlots[h.parkingIdx];
  const animalId = h.ownsAnimalIds.find((id) => {
    const a = group.animals.find((aa) => aa.id === id);
    return a && !a.parked;
  });
  if (animalId !== undefined) {
    const animal = group.animals.find((a) => a.id === animalId);
    if (slot.zone === "hall") {
      animal.parked = {
        hallStored: true,
        standC: slot.standC,
        standR: slot.standR,
      };
      animal.parkedFootprintCells = null;

      reservedParkingKeys.delete(`${slot.standC},${slot.standR}`);
      console.log(
        `[${formatSimTime()}] Human ${h.id} (group ${h.groupIdx}) sent animal ${
          animal.id
        } into the covered hall.`
      );
    } else {
      animal.parked = {
        x: slot.x,
        y: slot.y,
        angle: slot.angle,
        standC: slot.standC,
        standR: slot.standR,
      };
      blockAnimalFootprint(animal.parked);
      animal.parkedFootprintCells = footprintCellKeys(
        slot.x,
        slot.y,
        slot.angle
      );
      reservedParkingKeys.delete(`${slot.standC},${slot.standR}`);
      for (const k of footprintCellKeys(slot.x, slot.y, slot.angle)) {
        reservedParkingKeys.delete(k);
      }
      console.log(
        `[${formatSimTime()}] Human ${h.id} (group ${
          h.groupIdx
        }) parked animal ${animal.id} at ` +
          `(${slot.x.toFixed(1)}, ${slot.y.toFixed(1)}).`
      );
    }
  }
  h.parkingIdx++;
  if (h.parkingIdx >= h.parkingSlots.length) {
    const escape = findEscapeCellBFS(h.c, h.r, 6);
    if (escape) {
      setHumanCell(h, escape.c, escape.r);
    }
    h.goalC = -1;
    h.goalR = -1;
    h.plannedPath = null;
    enterActivityLoop(h);
    return;
  }
  const next = h.parkingSlots[h.parkingIdx];
  h.goalC = next.standC;
  h.goalR = next.standR;
  h.state = "leading_to_park";
}

const DEPART_EXIT_BUFFER = 0.5;

function exitCellMetric() {
  return {
    x: COURT_W / 2,
    y: COURT_H + WALL_T + STAFF_DEPTH + MAIN_PORTAL_PROJ + DEPART_EXIT_BUFFER,
  };
}

function beginDeparture(group) {
  console.log(
    `[${formatSimTime()}] Group ${group.groupIdx}: departure time. ` +
      `Interrupting activities and beginning unparking.`
  );
  group.phase = "departing";
  group.departureSubphase = "unparking";

  for (const h of group.humans) {
    interruptActivityForDeparture(h);
    h.state = "depart_unpark_idle";
    h.goalC = -1;
    h.goalR = -1;
    h.plannedPath = null;
    h.myTrail = [];
    h.sleepRoomIdx = null;
    h._noProgressLastC = h.c;
    h._noProgressLastR = h.r;
    h._noProgressTicks = 0;

    let trailOff = 1;
    for (const animalId of h.ownsAnimalIds) {
      const animal = findAnimalById(animalId);
      if (!animal) continue;
      animal.trailIndex = trailOff * STRING_SPACING - 1;
      trailOff++;
    }
  }
}

function interruptActivityForDeparture(h) {
  const group = groupOf(h);
  const finished = h.currentActivity;

  if (finished === "socialize") {
    for (let i = conversationAnchors.length - 1; i >= 0; i--) {
      const origin = conversationAnchors[i];
      if (origin.starterHumanId === h.id) {
        conversationAnchors.splice(i, 1);
      } else {
        const ji = origin.joinerIds.indexOf(h.id);
        if (ji >= 0) origin.joinerIds.splice(ji, 1);
      }
    }
  }
  if (finished === "campfire" && globalCampfire) {
    globalCampfire.occupantIds.delete(h.id);
    if (globalCampfire.occupantIds.size === 0) {
      console.log(
        `[${formatSimTime()}] Last occupant left the campfire; fire dies.`
      );
      globalCampfire = null;
    }
  }
  if (finished === "stall_tend" || finished === "stall_browse") {
    leaveStall(h);
  }

  if (group && group.mealReady && group.mealReady.cookId === h.id) {
    const ref = group.mealReady._registryAnchorRef;
    if (ref) releaseAnchor(ref);
    group.mealReady = null;
  }
  if (h.activityAnchor) releaseAnchor(h.activityAnchor);
  h.activityAnchor = null;
  h.currentActivity = null;
  h.activitySubphase = null;
  h.activityTimer = 0;
  h.lastFinishedActivity = null;
}

function stepDeparting(group) {
  switch (group.departureSubphase) {
    case "unparking":
      stepDeparting_Unparking(group);
      break;
    case "reloading":
      stepDeparting_Reloading(group);
      break;
    case "exiting":
      stepDeparting_Exiting(group);
      break;
  }
}

function stepDeparting_Unparking(group) {
  for (const h of group.humans) {
    if (h.state !== "depart_at_stage") {
      const prevC = h._noProgressLastC,
        prevR = h._noProgressLastR;
      if (h.c !== prevC || h.r !== prevR) {
        h._noProgressLastC = h.c;
        h._noProgressLastR = h.r;
        h._noProgressTicks = 0;
      } else {
        h._noProgressTicks = (h._noProgressTicks || 0) + 1;
        if (h._noProgressTicks > 600) {
          console.warn(
            `[${formatSimTime()}] Human ${h.id} (group ${group.groupIdx}) ` +
              `no-progress timeout in ${h.state}; forcing recovery.`
          );
          h._noProgressTicks = 0;
          handleStuck(h);
          continue;
        }
      }
    }
    switch (h.state) {
      case "depart_unpark_idle":
        stepDeparting_UnparkIdle(h, group);
        break;
      case "depart_walking_to_unpark":
        stepDeparting_WalkingToUnpark(h, group);
        break;
      case "depart_unpark_at_slot":
        stepDeparting_UnparkAtSlot(h, group);
        break;
      case "depart_returning_to_stage":
        stepDeparting_ReturningToStage(h, group);
        break;
    }
  }

  let allAtStage = group.humans.every((h) => h.state === "depart_at_stage");
  const allUnparked = group.animals.every((a) => !a.parked);

  if (allAtStage && !allUnparked) {
    let rearmed = 0;
    for (const h of group.humans) {
      const ownsParked = h.ownsAnimalIds.some((id) => {
        const a = findAnimalById(id);
        return !!(a && a.parked);
      });
      if (ownsParked) {
        h.state = "depart_unpark_idle";
        rearmed++;
      }
    }
    if (rearmed > 0) {
      console.warn(
        `[${formatSimTime()}] Group ${group.groupIdx}: departure ` +
          `unparking repair re-armed ${rearmed} staged human(s) with ` +
          `parked animals still outstanding.`
      );
      allAtStage = false;
    }
  }

  if (allAtStage && allUnparked) {
    console.log(
      `[${formatSimTime()}] Group ${group.groupIdx}: all animals unparked, ` +
        `humans at staging. Beginning reload.`
    );
    group.departureSubphase = "reloading";
    for (const h of group.humans) {
      h.state = "depart_reload_idle";
      h.goalC = -1;
      h.goalR = -1;
      h.plannedPath = null;
      h.fetchTargets = [];
      h.dropTargets = [];
      h.fetchIdx = 0;
      h.dropIdx = 0;
    }
  }
}

function stepDeparting_UnparkIdle(h, group) {
  const stillParked = h.ownsAnimalIds
    .map((id) => findAnimalById(id))
    .filter((a) => a && a.parked);
  if (stillParked.length === 0) {
    h.goalC = h.stagingC;
    h.goalR = h.stagingR;
    h.plannedPath = null;
    h.state = "depart_returning_to_stage";
    return;
  }

  const here = cellToMetric(h.c, h.r);
  let bestA = null,
    bestD = Infinity;
  for (const a of stillParked) {
    const ax = a.parked.hallStored ? HALL_PARK_THRESHOLD_X : a.parked.x;
    const ay = a.parked.hallStored ? HALL_PARK_THRESHOLD_Y : a.parked.y;
    const d = Math.hypot(ax - here.x, ay - here.y);
    if (d < bestD) {
      bestD = d;
      bestA = a;
    }
  }

  const cell = standCellForParkedAnimal(bestA);
  if (!cell) {
    if (bestA.parked.hallStored) {
      const hallCell = metricToCell(HALL_PARK_STAND_X, HALL_PARK_STAND_Y);
      h._unparkTargetAnimalId = bestA.id;
      h.goalC = hallCell.c;
      h.goalR = hallCell.r;
      h.plannedPath = null;
      h.state = "depart_walking_to_unpark";
      return;
    }
    const near = findNearbyFreeCell(
      metricToCell(bestA.parked.x, bestA.parked.y),
      new Set()
    );
    if (!near) {
      console.warn(
        `[${formatSimTime()}] Human ${h.id} (group ${
          h.groupIdx
        }) cannot find a standing cell for animal ${
          bestA.id
        }; skipping this animal.`
      );

      clearAnimalFootprint(bestA);
      bestA.parked = null;
      return;
    }
    h._unparkTargetAnimalId = bestA.id;
    h.goalC = near.c;
    h.goalR = near.r;
  } else {
    h._unparkTargetAnimalId = bestA.id;
    h.goalC = cell.c;
    h.goalR = cell.r;
  }
  h.plannedPath = null;
  h.state = "depart_walking_to_unpark";
}

function standCellForParkedAnimal(animal) {
  if (!animal.parked) return null;

  if (
    animal.parked.standC !== undefined &&
    animal.parked.standR !== undefined
  ) {
    const c = animal.parked.standC,
      r = animal.parked.standR;
    if (!isBlocked(c, r)) return { c, r };
  }
  if (animal.parked.hallStored) {
    return metricToCell(HALL_PARK_STAND_X, HALL_PARK_STAND_Y);
  }
  const pose = animal.parked;

  const standDist = ANIMAL_L / 2 + PARK_STAND_OFFSET;
  let sx, sy;
  if (Math.abs(pose.angle) < 0.01) {
    sx = pose.x + standDist;
    sy = pose.y;
  } else {
    sx = pose.x;
    sy = pose.y + standDist;
  }
  const cell = metricToCell(sx, sy);
  if (!cell) return null;
  if (isBlocked(cell.c, cell.r)) {
    return findNearbyFreeCell(cell, new Set());
  }
  return cell;
}

function stepDeparting_WalkingToUnpark(h, group) {
  if (h.c === h.goalC && h.r === h.goalR) {
    h.state = "depart_unpark_at_slot";
    return;
  }

  const leading = h.ownsAnimalIds.some((id) => {
    const a = findAnimalById(id);
    return a && !a.parked;
  });
  const oldC = h.c,
    oldR = h.r;
  if (humanStepTowardGoal(h, leading)) {
    h.myTrail.unshift({ c: oldC, r: oldR });
    if (h.myTrail.length > TRAIL_MAX) h.myTrail.length = TRAIL_MAX;
  }
}

function stepDeparting_UnparkAtSlot(h, group) {
  const animal = findAnimalById(h._unparkTargetAnimalId);
  if (!animal || !animal.parked) {
    h.state = "depart_unpark_idle";
    return;
  }

  clearAnimalFootprint(animal);
  animal.parked = null;
  console.log(
    `[${formatSimTime()}] Human ${h.id} (group ${h.groupIdx}) unparked animal ${
      animal.id
    }.`
  );
  h._unparkTargetAnimalId = null;
  h.state = "depart_unpark_idle";
}

function clearAnimalFootprint(animal) {
  if (!animal.parkedFootprintCells) return;
  for (const key of animal.parkedFootprintCells) {
    const [c, r] = key.split(",").map(Number);
    if (r >= 0 && r < grid.rows && c >= 0 && c < grid.cols) {
      grid.blocked[r][c] = false;
    }
  }
  animal.parkedFootprintCells = null;
}

function stepDeparting_ReturningToStage(h, group) {
  if (h.c === h.stagingC && h.r === h.stagingR) {
    const stillOwnsParkedAnimal = h.ownsAnimalIds.some((id) => {
      const a = findAnimalById(id);
      return !!(a && a.parked);
    });
    h.goalC = -1;
    h.goalR = -1;
    h.plannedPath = null;
    h.state = stillOwnsParkedAnimal ? "depart_unpark_idle" : "depart_at_stage";
    return;
  }
  const oldC = h.c,
    oldR = h.r;
  if (humanStepTowardGoal(h, true)) {
    h.myTrail.unshift({ c: oldC, r: oldR });
    if (h.myTrail.length > TRAIL_MAX) h.myTrail.length = TRAIL_MAX;
  }
}

function stepDeparting_Reloading(group) {
  const loadedBefore = group.goods.reduce(
    (n, g) => n + (g.state === "on_animal" || g.state === "abandoned" ? 1 : 0),
    0
  );
  if (group._reloadLastLoadedCount === undefined) {
    group._reloadLastLoadedCount = loadedBefore;
    group._reloadLastProgressAbsHour = simAbsHour();
    group._reloadWatchdogTrips = 0;
  }

  for (const h of group.humans) {
    if (h.state !== "depart_reload_done") {
      const prevC = h._noProgressLastC,
        prevR = h._noProgressLastR;
      if (h.c !== prevC || h.r !== prevR) {
        h._noProgressLastC = h.c;
        h._noProgressLastR = h.r;
        h._noProgressTicks = 0;
      } else {
        h._noProgressTicks = (h._noProgressTicks || 0) + 1;
        if (h._noProgressTicks > 600) {
          console.warn(
            `[${formatSimTime()}] Human ${h.id} (group ${group.groupIdx}) ` +
              `no-progress timeout in ${h.state}; forcing recovery.`
          );
          h._noProgressTicks = 0;
          handleStuck(h);
          continue;
        }
      }
    }
    switch (h.state) {
      case "depart_reload_idle":
        stepDeparting_ReloadIdle(h, group);
        break;
      case "depart_fetching_good":
        stepDeparting_FetchingGood(h, group);
        break;
      case "depart_loading_at_animal":
        stepDeparting_LoadingAtAnimal(h, group);
        break;
    }
  }

  const loadedNow = group.goods.reduce(
    (n, g) => n + (g.state === "on_animal" || g.state === "abandoned" ? 1 : 0),
    0
  );
  if (loadedNow > group._reloadLastLoadedCount) {
    group._reloadLastLoadedCount = loadedNow;
    group._reloadLastProgressAbsHour = simAbsHour();
  }

  const allLoaded = group.goods.every(
    (gd) => gd.state === "on_animal" || gd.state === "abandoned"
  );
  const allReady = group.humans.every((h) => h.state === "depart_reload_done");

  if (!allLoaded) {
    const quietMin = (simAbsHour() - group._reloadLastProgressAbsHour) * 60;
    if (quietMin >= RELOAD_NO_PROGRESS_WATCHDOG_MIN) {
      group._reloadWatchdogTrips = (group._reloadWatchdogTrips || 0) + 1;
      reloadWatchdogTripsByGroup[group.groupIdx] = group._reloadWatchdogTrips;

      if (group._reloadWatchdogTrips >= DEPARTURE_GROUP_WATCHDOG_FAIL_COUNT) {
        simulationHalted = true;
        console.warn(
          `[SIMULATION STOP] ` +
            `group ${group.groupIdx} reached the DEPARTURE reload no-progress watchdog ` +
            `${group._reloadWatchdogTrips} time(s). Departure group-level no-progress is a hard stop; ` +
            `simulation halted for inspection.`
        );
        if (typeof noLoop === "function") noLoop();
        return;
      }

      const blockedHelpers = group.humans.filter(
        (h) =>
          h.state === "depart_reload_idle" &&
          h._reloadBlockedSinceAbsHour !== undefined
      );

      if (
        blockedHelpers.length > 0 &&
        group.goods.some((g) => g.state === "deposited")
      ) {
        console.warn(
          `[${formatSimTime()}] Group ${
            group.groupIdx
          }: DEPARTURE collective reload ` +
            `made no loading progress for ${quietMin.toFixed(0)} sim min; ` +
            `${blockedHelpers.length} helper(s) currently blocked ` +
            `(watchdog trip ${group._reloadWatchdogTrips}).`
        );
        recoverBlockedGroupReloadGoods(group);
        group._reloadLastLoadedCount = group.goods.reduce(
          (n, g) =>
            n + (g.state === "on_animal" || g.state === "abandoned" ? 1 : 0),
          0
        );
        group._reloadLastProgressAbsHour = simAbsHour();
        return;
      }

      console.warn(
        `[${formatSimTime()}] Group ${group.groupIdx}: DEPARTURE reload ` +
          `made no loading progress for ${quietMin.toFixed(0)} sim min; ` +
          `resetting inconsistent reload state (watchdog trip ` +
          `${group._reloadWatchdogTrips}).`
      );
      resetDepartureReloadForRecovery(group);
      group._reloadLastLoadedCount = group.goods.reduce(
        (n, g) =>
          n + (g.state === "on_animal" || g.state === "abandoned" ? 1 : 0),
        0
      );
      group._reloadLastProgressAbsHour = simAbsHour();
      return;
    }
  }

  if (allLoaded && allReady) {
    console.log(
      `[${formatSimTime()}] Group ${group.groupIdx}: all goods reloaded. ` +
        `Beginning exit.`
    );
    group.departureSubphase = "exiting";
    const exitM = exitCellMetric();
    const exitCell = metricToCell(exitM.x, exitM.y);
    for (const h of group.humans) {
      h.state = "depart_walking_to_exit";
      h.goalC = exitCell.c;
      h.goalR = exitCell.r;
      h.plannedPath = null;
    }
  }
}

function resetDepartureReloadForRecovery(group) {
  for (const good of group.goods) {
    if (good.state === "claimed") {
      good.state = "deposited";
      good.carrierId = null;
    } else if (good.state === "carried") {
      good.state = "on_animal";
      good.c = -1;
      good.r = -1;
      good.carrierId = null;
    }
  }

  for (const h of group.humans) {
    h.fetchTargets = [];
    h.dropTargets = [];
    h.fetchIdx = 0;
    h.dropIdx = 0;
    h._loadTargetAnimalId = null;
    h._reloadRetryAfterAbsHour = undefined;
    h._reloadBlockedSinceAbsHour = undefined;
    h._noProgressTicks = 0;
    h.plannedPath = null;
    h.goalC = -1;
    h.goalR = -1;

    if (h.c !== h.stagingC || h.r !== h.stagingR) {
      setHumanCell(h, h.stagingC, h.stagingR);
    }
    h.state = "depart_reload_idle";
  }
}

function stepDeparting_ReloadIdle(h, group) {
  if (
    h._reloadRetryAfterAbsHour !== undefined &&
    simAbsHour() < h._reloadRetryAfterAbsHour
  ) {
    h._noProgressTicks = 0;
    return;
  }
  h._reloadRetryAfterAbsHour = undefined;

  h.fetchTargets = [];
  h.dropTargets = [];
  h.fetchIdx = 0;
  h.dropIdx = 0;

  const deposited = group.goods.filter((g) => g.state === "deposited");
  if (deposited.length === 0) {
    h._reloadBlockedSinceAbsHour = undefined;
    h._loadTargetAnimalId = null;
    h.state = "depart_reload_done";
    return;
  }

  const activeAnimalLoaders = new Set(
    group.humans
      .filter(
        (other) =>
          other.id !== h.id &&
          other._loadTargetAnimalId !== null &&
          other._loadTargetAnimalId !== undefined &&
          other.state !== "depart_reload_done"
      )
      .map((other) => other._loadTargetAnimalId)
  );

  const animalIdsWithGoods = [...new Set(deposited.map((g) => g.animalRef))];
  const ownAnimals = animalIdsWithGoods.filter((id) =>
    h.ownsAnimalIds.includes(id)
  );
  const helpAnimals = animalIdsWithGoods.filter(
    (id) => !h.ownsAnimalIds.includes(id)
  );

  const animalDistance = (animalId) => {
    const goods = deposited.filter((g) => g.animalRef === animalId);
    if (goods.length === 0) return Infinity;
    return Math.min(...goods.map((g) => Math.hypot(g.c - h.c, g.r - h.r)));
  };
  ownAnimals.sort((a, b) => animalDistance(a) - animalDistance(b) || a - b);
  helpAnimals.sort((a, b) => animalDistance(a) - animalDistance(b) || a - b);
  const orderedAnimals = ownAnimals.concat(helpAnimals);

  let selectedAnimalId = null;
  let firstPath = null;
  let selectedTargets = [];

  const reloadReach = buildWalkerReachability(h.c, h.r);

  for (const animalId of orderedAnimals) {
    if (activeAnimalLoaders.has(animalId)) continue;
    const candidates = deposited
      .filter((g) => g.animalRef === animalId)
      .filter(
        (g) =>
          !group._reloadDeferredGoodUntil ||
          !group._reloadDeferredGoodUntil[g.id] ||
          simAbsHour() >= group._reloadDeferredGoodUntil[g.id]
      )
      .sort((a, b) => {
        const da = Math.hypot(a.c - h.c, a.r - h.r);
        const db = Math.hypot(b.c - h.c, b.r - h.r);
        return da - db || a.id - b.id;
      });

    const targets = [];
    let candidateFirstPath = null;
    for (const good of candidates) {
      if (targets.length >= MAX_CARRY) break;
      if (good.state !== "deposited") continue;
      const target = findReachableReloadPickup(good, h, reloadReach);
      if (!target) continue;
      targets.push({ good, target });
      if (!candidateFirstPath) candidateFirstPath = target.path;
    }
    if (targets.length > 0) {
      selectedAnimalId = animalId;
      selectedTargets = targets;
      firstPath = candidateFirstPath;
      break;
    }
  }

  if (selectedAnimalId === null) {
    const unreservedExists = orderedAnimals.some(
      (id) => !activeAnimalLoaders.has(id)
    );
    if (unreservedExists) {
      if (h._reloadBlockedSinceAbsHour === undefined) {
        h._reloadBlockedSinceAbsHour = simAbsHour();
      }
    } else {
      h._reloadBlockedSinceAbsHour = undefined;
    }
    h._reloadRetryAfterAbsHour = simAbsHour() + 1 / 60;
    h._noProgressTicks = 0;
    return;
  }

  h._loadTargetAnimalId = selectedAnimalId;
  for (const { good, target } of selectedTargets) {
    if (good.state !== "deposited") continue;
    good.state = "claimed";
    good.carrierId = h.id;
    h.fetchTargets.push({
      goodId: good.id,
      c: target.c,
      r: target.r,
      goodC: good.c,
      goodR: good.r,
    });
  }

  if (h.fetchTargets.length === 0) {
    h._loadTargetAnimalId = null;
    h._reloadRetryAfterAbsHour = simAbsHour() + 1 / 60;
    return;
  }

  h._reloadBlockedSinceAbsHour = undefined;
  h.goalC = h.fetchTargets[0].c;
  h.goalR = h.fetchTargets[0].r;
  if (firstPath && firstPath.length > 0) {
    h.plannedPath = firstPath;
    h.plannedGoalC = h.goalC;
    h.plannedGoalR = h.goalR;
    h.plannedMode = "walker";
    h.plannedStep = 0;
  } else {
    h.plannedPath = null;
  }
  h.state = "depart_fetching_good";
}

function recoverBlockedGroupReloadGoods(group) {
  const stranded = group.goods.filter(
    (g) =>
      g.state === "deposited" || g.state === "claimed" || g.state === "carried"
  );
  if (stranded.length === 0) return;

  for (const good of stranded) {
    if (
      (good.state === "deposited" || good.state === "claimed") &&
      good.r >= 0 &&
      good.r < grid.rows &&
      good.c >= 0 &&
      good.c < grid.cols
    ) {
      grid.blocked[good.r][good.c] = false;
      releaseDepositCell(group, good.c, good.r);
    }
    good.state = "on_animal";
    good.c = -1;
    good.r = -1;
    good.carrierId = null;
  }

  console.warn(
    `[${formatSimTime()}] Group ${
      group.groupIdx
    } collective reload recovery: ` +
      `completed ${stranded.length} remaining load(s) after group-level no-progress timeout.`
  );

  for (const h of group.humans) {
    h.fetchTargets = [];
    h.dropTargets = [];
    h.fetchIdx = 0;
    h.dropIdx = 0;
    h.goalC = -1;
    h.goalR = -1;
    h.plannedPath = null;
    h._loadTargetAnimalId = null;
    h._reloadRetryAfterAbsHour = undefined;
    h._reloadBlockedSinceAbsHour = undefined;
    h._noProgressTicks = 0;
    if (h.state !== "depart_reload_done") h.state = "depart_reload_idle";
  }
}

function findReachableReloadPickup(good, requestingHuman, reachMap = null) {
  const reach =
    reachMap || buildWalkerReachability(requestingHuman.c, requestingHuman.r);
  const cell = reachableAdjacentFetchCell(good, requestingHuman, reach);
  if (!cell) return null;
  return { c: cell.c, r: cell.r, path: null };
}

function buildWalkerReachability(startC, startR) {
  const dist = new Map();
  if (startC < 0 || startC >= grid.cols || startR < 0 || startR >= grid.rows) {
    return dist;
  }

  const key0 = `${startC},${startR}`;
  dist.set(key0, 0);
  const queue = [{ c: startC, r: startR }];
  let qi = 0;
  const steps = [
    [-1, -1],
    [0, -1],
    [1, -1],
    [-1, 0],
    [1, 0],
    [-1, 1],
    [0, 1],
    [1, 1],
  ];

  while (qi < queue.length) {
    const cur = queue[qi++];
    const curD = dist.get(`${cur.c},${cur.r}`) || 0;
    for (const [dc, dr] of steps) {
      const nc = cur.c + dc;
      const nr = cur.r + dr;
      if (nc < 0 || nc >= grid.cols || nr < 0 || nr >= grid.rows) continue;
      const key = `${nc},${nr}`;
      if (dist.has(key)) continue;
      if (isBlocked(nc, nr)) continue;
      if (dc !== 0 && dr !== 0) {
        if (isBlocked(cur.c + dc, cur.r) || isBlocked(cur.c, cur.r + dr))
          continue;
      }
      dist.set(key, curD + 1);
      queue.push({ c: nc, r: nr });
    }
  }
  return dist;
}

function reachableAdjacentFetchCell(good, requestingHuman, reach) {
  const preferred = [
    { c: good.c - 1, r: good.r },
    { c: good.c, r: good.r - 1 },
    { c: good.c, r: good.r + 1 },
    { c: good.c - 1, r: good.r - 1 },
    { c: good.c - 1, r: good.r + 1 },
    { c: good.c + 1, r: good.r },
    { c: good.c + 1, r: good.r - 1 },
    { c: good.c + 1, r: good.r + 1 },
  ];

  const reachable = [];
  for (const p of preferred) {
    if (p.c < 0 || p.c >= grid.cols || p.r < 0 || p.r >= grid.rows) continue;
    if (isBlocked(p.c, p.r)) continue;
    const key = `${p.c},${p.r}`;
    if (!reach.has(key)) continue;
    const occupied =
      humanGrid[p.r] &&
      humanGrid[p.r][p.c] !== null &&
      humanGrid[p.r][p.c] !== requestingHuman.id;
    reachable.push({ c: p.c, r: p.r, d: reach.get(key), occupied });
  }

  if (reachable.length === 0) return null;

  reachable.sort(
    (a, b) => Number(a.occupied) - Number(b.occupied) || a.d - b.d
  );
  return { c: reachable[0].c, r: reachable[0].r };
}

function releaseUncollectedReloadClaims(h, group, fromIndex) {
  for (let i = fromIndex; i < h.fetchTargets.length; i++) {
    const ft = h.fetchTargets[i];
    const good = group.goods.find((g) => g.id === ft.goodId);
    if (good && good.state === "claimed" && good.carrierId === h.id) {
      good.state = "deposited";
      good.carrierId = null;
    }
  }
}

function sendReloadCarrierToAnimal(h, group) {
  const firstGood = group.goods.find(
    (g) => g.state === "carried" && g.carrierId === h.id
  );
  if (!firstGood) {
    recoverCarriedReloadGoodsToAnimals(h, group, "missing_carried_good");
    return;
  }
  const targetAnimalId = h._loadTargetAnimalId ?? firstGood.animalRef;
  const dropCell = cellNextToAnimal(targetAnimalId, group, h);
  if (!dropCell) {
    console.warn(
      `[${formatSimTime()}] Human ${h.id} (group ${group.groupIdx}) ` +
        `has no reachable loading cell beside animal ${targetAnimalId}; ` +
        `completing carried load as recovery.`
    );
    recoverCarriedReloadGoodsToAnimals(h, group, "no_loading_cell");
    return;
  }
  h._loadTargetAnimalId = targetAnimalId;
  h.goalC = dropCell.c;
  h.goalR = dropCell.r;
  if (dropCell.path && dropCell.path.length > 0) {
    h.plannedPath = dropCell.path;
    h.plannedGoalC = h.goalC;
    h.plannedGoalR = h.goalR;
    h.plannedMode = "walker";
    h.plannedStep = 0;
  } else {
    h.plannedPath = null;
  }
  h.state = "depart_loading_at_animal";
}

function stepDeparting_FetchingGood(h, group) {
  if (h.c === h.goalC && h.r === h.goalR) {
    const target = h.fetchTargets[h.fetchIdx];
    const good = group.goods.find((g) => g.id === target.goodId);
    if (good) {
      const storedC = target.goodC;
      const storedR = target.goodR;
      good.state = "carried";
      good.c = -1;
      good.r = -1;
      good.carrierId = h.id;
      refreshDepositedGoodBlock(group, storedC, storedR);
    }

    h.fetchIdx++;
    if (h.fetchIdx < h.fetchTargets.length) {
      const nextTarget = h.fetchTargets[h.fetchIdx];
      const nextGood = group.goods.find((g) => g.id === nextTarget.goodId);
      const fresh = nextGood ? findReachableReloadPickup(nextGood, h) : null;
      if (fresh) {
        nextTarget.c = fresh.c;
        nextTarget.r = fresh.r;
        nextTarget.goodC = nextGood.c;
        nextTarget.goodR = nextGood.r;
        h.goalC = fresh.c;
        h.goalR = fresh.r;
        h.plannedPath = fresh.path;
        h.plannedGoalC = h.goalC;
        h.plannedGoalR = h.goalR;
        h.plannedMode = "walker";
        h.plannedStep = 0;
        return;
      }

      releaseUncollectedReloadClaims(h, group, h.fetchIdx);
      h.fetchTargets = h.fetchTargets.slice(0, h.fetchIdx);
    }

    sendReloadCarrierToAnimal(h, group);
    return;
  }
  humanStepTowardGoal(h, false);
}

function cellNextToAnimal(animalId, group, h) {
  const animal = group.animals.find((a) => a.id === animalId);
  if (!animal) return null;

  const pose = getAnimalPose(animal);
  if (!pose) return null;
  const cell = metricToCell(pose.x, pose.y);
  if (!cell) return null;

  const preferred = [
    { c: cell.c - 1, r: cell.r },
    { c: cell.c - 1, r: cell.r - 1 },
    { c: cell.c - 1, r: cell.r + 1 },
    { c: cell.c, r: cell.r - 1 },
    { c: cell.c, r: cell.r + 1 },
    { c: cell.c + 1, r: cell.r },
    { c: cell.c + 1, r: cell.r - 1 },
    { c: cell.c + 1, r: cell.r + 1 },
  ];

  const reach = buildWalkerReachability(h.c, h.r);
  const cells = [];
  for (const p of preferred) {
    if (p.c < 0 || p.c >= grid.cols || p.r < 0 || p.r >= grid.rows) continue;
    if (isBlocked(p.c, p.r)) continue;
    const key = `${p.c},${p.r}`;
    if (!reach.has(key)) continue;
    const occupied =
      humanGrid[p.r] &&
      humanGrid[p.r][p.c] !== null &&
      humanGrid[p.r][p.c] !== h.id;
    const d = Math.hypot(p.c - h.c, p.r - h.r);
    cells.push({ c: p.c, r: p.r, occupied, d });
  }

  cells.sort((a, b) => Number(a.occupied) - Number(b.occupied) || a.d - b.d);
  if (cells.length === 0) return null;
  return { c: cells[0].c, r: cells[0].r, path: null };
}

function recoverCarriedReloadGoodsToAnimals(h, group, reason) {
  const carried = group.goods.filter(
    (g) => g.state === "carried" && g.carrierId === h.id
  );
  for (const good of carried) {
    good.state = "on_animal";
    good.c = -1;
    good.r = -1;
    good.carrierId = null;
  }

  const claimed = group.goods.filter(
    (g) => g.state === "claimed" && g.carrierId === h.id
  );
  for (const good of claimed) {
    good.state = "deposited";
    good.carrierId = null;
  }

  if (carried.length > 0 || claimed.length > 0) {
    console.warn(
      `[${formatSimTime()}] Human ${h.id} (group ${group.groupIdx}) ` +
        `reload recovery ${reason}: loaded ${carried.length} carried good(s), ` +
        `released ${claimed.length} uncollected claim(s).`
    );
  }

  h._loadTargetAnimalId = null;
  h.fetchTargets = [];
  h.dropTargets = [];
  h.fetchIdx = 0;
  h.dropIdx = 0;
  h.goalC = -1;
  h.goalR = -1;
  h.plannedPath = null;
  h._reloadRetryAfterAbsHour = undefined;
  h._reloadBlockedSinceAbsHour = undefined;
  h.state = "depart_reload_idle";
}

function stepDeparting_LoadingAtAnimal(h, group) {
  if (h.c === h.goalC && h.r === h.goalR) {
    const carried = group.goods.filter(
      (g) => g.state === "carried" && g.carrierId === h.id
    );
    for (const good of carried) {
      if (good.animalRef !== h._loadTargetAnimalId) continue;
      good.state = "on_animal";
      good.c = -1;
      good.r = -1;
      good.carrierId = null;
    }

    const stillCarried = group.goods.filter(
      (g) => g.state === "carried" && g.carrierId === h.id
    );
    if (stillCarried.length > 0) {
      const next = stillCarried[0];
      const dropCell = cellNextToAnimal(next.animalRef, group, h);
      if (!dropCell) {
        console.warn(
          `[${formatSimTime()}] Human ${h.id} (group ${group.groupIdx}) ` +
            `has no reachable loading cell beside animal ${next.animalRef}; ` +
            `completing remaining carried load as recovery.`
        );
        recoverCarriedReloadGoodsToAnimals(h, group, "no_next_loading_cell");
        return;
      }
      h._loadTargetAnimalId = next.animalRef;
      h.goalC = dropCell.c;
      h.goalR = dropCell.r;
      if (dropCell.path && dropCell.path.length > 0) {
        h.plannedPath = dropCell.path;
        h.plannedGoalC = h.goalC;
        h.plannedGoalR = h.goalR;
        h.plannedMode = "walker";
        h.plannedStep = 0;
      } else {
        h.plannedPath = null;
      }
      return;
    }
    h._loadTargetAnimalId = null;
    h.state = "depart_reload_idle";
    return;
  }
  humanStepTowardGoal(h, false);
}

function stepDeparting_Exiting(group) {
  for (const h of group.humans) {
    if (h.state === "depart_walking_to_exit") {
      if (h.c === h.goalC && h.r === h.goalR) {
        h.state = "exited";
        h.goalC = -1;
        h.goalR = -1;
        console.log(
          `[${formatSimTime()}] Human ${h.id} (group ${group.groupIdx}) exited.`
        );
        continue;
      }
      const oldC = h.c,
        oldR = h.r;
      if (humanStepTowardGoal(h, true)) {
        h.myTrail.unshift({ c: oldC, r: oldR });
        if (h.myTrail.length > TRAIL_MAX) h.myTrail.length = TRAIL_MAX;
      }
    }
  }
  if (group.humans.every((h) => h.state === "exited")) {
    group.phase = "gone";
  }
}

function reapGroup(idx) {
  const group = groups[idx];
  console.log(
    `[${formatSimTime()}] Group ${group.groupIdx} fully departed. Reaping.`
  );

  for (const bay of bays) {
    if (bay.occupiedBy === group.groupIdx) bay.occupiedBy = null;
  }

  for (const h of group.humans) {
    if (h.r >= 0 && h.c >= 0 && humanGrid[h.r]) {
      humanGrid[h.r][h.c] = null;
    }
  }
  groups.splice(idx, 1);

  pendingSpawns++;
  if (frameCount + 30 > nextSpawnFrame) {
    nextSpawnFrame = frameCount + 30;
  }
}

function enterActivityLoop(h) {
  h.hasJoinedActivityLoop = true;
  h.state = "idle";
  h.goalC = -1;
  h.goalR = -1;
  h.currentActivity = null;
  h.activitySubphase = null;
  h.activityAnchor = null;
  h.activityTimer = 0;
  h.lastFinishedActivity = null;
  h.activityHistory = [];
  console.log(
    `[${formatSimTime()}] Human ${h.id} (group ${h.groupIdx}) ` +
      `joined activity loop.`
  );
}

function stepHumanActivity(h) {
  if (!h.hasJoinedActivityLoop) return;
  if (h.state && h.state.startsWith("depart_")) return;
  if (h.state === "exited") return;

  const stateKey = `${h.state}@${h.c},${h.r}`;
  if (h._lastStateKey !== stateKey) {
    h._lastStateKey = stateKey;
    h._stuckFrames = 0;
    h._stuckDumped = false;
  } else {
    h._stuckFrames = (h._stuckFrames || 0) + 1;
    const dwelling = h.state === "doing_activity" && h.activityTimer > 0;
    if (h._stuckFrames === 150 && !h._stuckDumped && !dwelling) {
      h._stuckDumped = true;
      const anchor = h.activityAnchor;
      const occGoal =
        h.goalR >= 0 && humanGrid[h.goalR]
          ? humanGrid[h.goalR][h.goalC]
          : "OOB";
      const goalBlocked = h.goalR >= 0 ? isBlocked(h.goalC, h.goalR) : "n/a";
      let planHereStr = "no-path";
      if (h.plannedPath && h.plannedStep < h.plannedPath.length) {
        const ph = h.plannedPath[h.plannedStep];
        planHereStr = `(${ph.c},${ph.r})@step${h.plannedStep}`;
      }
      console.warn(
        `STUCK DUMP [${formatSimTime()}] Human ${h.id} (group ${
          h.groupIdx
        }): ` +
          `state=${h.state} activity=${h.currentActivity} ` +
          `at (${h.c},${h.r}) goal=(${h.goalC},${h.goalR}) ` +
          `goalBlocked=${goalBlocked} goalOccBy=${occGoal} ` +
          `anchor=${
            anchor
              ? `(${anchor.c},${anchor.r}) claimedBy=${anchor.claimedBy}`
              : "null"
          } ` +
          `timer=${h.activityTimer} pathLen=${
            h.plannedPath ? h.plannedPath.length : "null"
          } ` +
          `planHere=${planHereStr} ` +
          `waitCount=${h.waitCount} giveUpCount=${h.giveUpCount} ` +
          `finishingTries=${h.finishingTries}`
      );
    }
  }

  switch (h.state) {
    case "idle":
      pickAndStartActivity(h);
      break;
    case "walking_to_activity":
      stepWalkToActivity(h);
      break;
    case "doing_activity":
      stepDoActivity(h);
      break;
    case "finishing_activity":
      stepFinishingActivity(h);
      break;
  }
}

function pickAndStartActivity(h) {
  const group = groupOf(h);
  if (!group) return;

  if (group.phase === "departing") {
    if (group.departureSubphase === "unparking") {
      h.state = "depart_unpark_idle";
    } else if (group.departureSubphase === "reloading") {
      h.state = "depart_reload_idle";
    } else if (group.departureSubphase === "exiting") {
      const exitM = exitCellMetric();
      const exitCell = metricToCell(exitM.x, exitM.y);
      if (exitCell) {
        h.goalC = exitCell.c;
        h.goalR = exitCell.r;
        h.plannedPath = null;
        h.state = "depart_walking_to_exit";
      }
    }
    return;
  }

  if (isBlocked(h.c, h.r)) {
    const escape = findEscapeCellBFS(h.c, h.r, 12);
    if (escape) {
      console.warn(
        `[${formatSimTime()}] Human ${h.id} (group ${
          h.groupIdx
        }) found blocked at ` +
          `(${h.c},${h.r}) before activity pick; escape-teleporting to ` +
          `(${escape.c},${escape.r}).`
      );
      setHumanCell(h, escape.c, escape.r);
    }
  }

  const phase = phaseForHour(simHourFloat);
  const phaseIdx = DAY_PHASES.indexOf(phase);

  if (group.mealReady && simHourFloat >= group.mealReady.expiresAt) {
    const wrapped = group.mealReady.expiresAt < group.mealReady.setAt;
    let expired = false;
    if (!wrapped) {
      expired = true;
    } else if (
      simHourFloat < group.mealReady.setAt &&
      simHourFloat >= group.mealReady.expiresAt
    ) {
      expired = true;
    }
    if (expired) {
      console.log(`[${formatSimTime()}] Group ${group.groupIdx} meal expired.`);
      const ref = group.mealReady._registryAnchorRef;
      const cook = group.humans.find((hh) => hh.id === group.mealReady.cookId);
      const cookIsHolding = cook && cook.activityAnchor === ref;
      if (ref && !cookIsHolding) releaseAnchor(ref);
      group.mealReady = null;
    }
  }

  const weights = [];
  let totalW = 0;
  for (const act of ACTIVITIES) {
    let w = (PHASE_WEIGHTS[act] && PHASE_WEIGHTS[act][phaseIdx]) || 0;
    if (h.activityHistory) {
      const histIdx = h.activityHistory.indexOf(act);
      if (histIdx >= 0 && histIdx < HISTORY_DECAY.length) {
        w *= HISTORY_DECAY[histIdx];
      }
    }
    if (group.mealReady) {
      if (act === "cook") w = 0;
      if (act === "eat") w *= MEAL_EAT_BONUS;
    }
    const bonusTable = CHAIN_BONUS[h.lastFinishedActivity];
    if (bonusTable && bonusTable[act]) w *= bonusTable[act];
    weights.push(w);
    totalW += w;
  }
  if (totalW <= 0) return;
  let pick = randActivity() * totalW;
  let choice = ACTIVITIES[ACTIVITIES.length - 1];
  for (let i = 0; i < ACTIVITIES.length; i++) {
    pick -= weights[i];
    if (pick <= 0) {
      choice = ACTIVITIES[i];
      break;
    }
  }

  let anchor = null;
  if (choice === "animal_tend") {
    anchor = pickAnimalTendAnchor(h, group);
  } else if (choice === "cook") {
    anchor = claimAnchor("cook_kitchen", h.c, h.r);
    if (anchor) anchor.claimedBy = h.id;
  } else if (choice === "eat") {
    if (group.mealReady) {
      anchor = pickMealAnchor(h, group.mealReady);
    } else {
      anchor = claimAnchor("wall_rest", h.c, h.r);
      if (anchor) anchor.claimedBy = h.id;
    }
  } else if (choice === "socialize") {
    let anyOtherResident = false;
    for (const other of allHumans()) {
      if (other.id === h.id) continue;
      if (!other.hasJoinedActivityLoop) continue;
      anyOtherResident = true;
      break;
    }
    if (!anyOtherResident) return;
    anchor = pickSocializeAnchor(h);
  } else if (choice === "campfire") {
    anchor = pickCampfireAnchor(h);
  } else if (choice === "stall_tend") {
    anchor = pickStallTendAnchor(h);
  } else if (choice === "stall_browse") {
    anchor = pickStallBrowseAnchor(h);
  } else if (choice === "sleep") {
    anchor = pickSleepAnchor(h);
    if (anchor) anchor.claimedBy = h.id;
  } else {
    anchor = claimAnchor(choice, h.c, h.r);
    if (anchor) anchor.claimedBy = h.id;
  }

  if (!anchor) return;
  registerAnchorCellClaim(anchor, h.id);

  h.lastFinishedActivity = null;

  h.currentActivity = choice;
  h.activityAnchor = anchor;
  h.activitySubphase = null;
  h.goalC = anchor.c;
  h.goalR = anchor.r;
  h.state = "walking_to_activity";
  h.waitCount = 0;
  h.giveUpCount = 0;
  h.pathBlockedCount = 0;
  h.plannedPath = null;
  h.plannedStep = 0;

  console.log(
    `[${formatSimTime()} ${phase}] ` +
      `Human ${h.id} (group ${h.groupIdx}) → ${choice}, ` +
      `target (${anchor.c}, ${anchor.r}).`
  );
}

function pickAnimalTendAnchor(h, group) {
  for (const animalId of h.ownsAnimalIds) {
    const animal = group.animals.find((a) => a.id === animalId);
    if (!animal || !animal.parked) continue;

    if (animal.parked.hallStored) continue;
    const pose = animal.parked;
    const tryOffsets = [
      [+1.2, 0],
      [-1.2, 0],
      [0, +0.8],
      [0, -0.8],
      [+1.2, +0.6],
      [-1.2, +0.6],
      [+1.2, -0.6],
      [-1.2, -0.6],
    ];
    for (const [dx, dy] of tryOffsets) {
      const cell = metricToCell(pose.x + dx, pose.y + dy);
      if (!cell) continue;
      if (isBlocked(cell.c, cell.r)) continue;
      const key = `${cell.c},${cell.r}`;
      if (activeAnchorCells.has(key)) continue;
      return { c: cell.c, r: cell.r, claimedBy: h.id, _adhoc: true };
    }
  }
  return null;
}

function pickMealAnchor(h, mealReady) {
  if (h.id === mealReady.cookId && mealReady._registryAnchorRef) {
    return mealReady._registryAnchorRef;
  }
  const spotC = mealReady.spot.c;
  const spotR = mealReady.spot.r;
  for (let radius = 1; radius <= 2; radius++) {
    const candidates = [];
    for (let dc = -radius; dc <= radius; dc++) {
      for (let dr = -radius; dr <= radius; dr++) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) !== radius) continue;
        const c = spotC + dc,
          r = spotR + dr;
        if (isBlocked(c, r)) continue;
        if (activeAnchorCells.has(`${c},${r}`)) continue;
        candidates.push({ c, r });
      }
    }
    if (candidates.length > 0) {
      const pick = candidates[Math.floor(randSpatial() * candidates.length)];
      return { c: pick.c, r: pick.r, claimedBy: h.id, _adhoc: true };
    }
  }
  return null;
}

function pickSocializeAnchor(h) {
  const here = cellToMetric(h.c, h.r);
  let nearestAnchor = null,
    bestD = Infinity;
  for (const origin of conversationAnchors) {
    if (origin.starterHumanId === h.id) continue;
    if (1 + origin.joinerIds.length >= SOCIALIZE_MAX_CLUSTER) continue;
    const p = cellToMetric(origin.c, origin.r);
    const d = Math.hypot(p.x - here.x, p.y - here.y);
    if (d > SOCIALIZE_JOIN_RADIUS_M) continue;
    if (d < bestD) {
      bestD = d;
      nearestAnchor = origin;
    }
  }
  if (nearestAnchor) {
    const cell = pickClusterRingCell(nearestAnchor.c, nearestAnchor.r);
    if (cell) {
      nearestAnchor.joinerIds.push(h.id);
      return {
        c: cell.c,
        r: cell.r,
        claimedBy: h.id,
        _adhoc: true,
        _conversationAnchorRef: nearestAnchor,
        _socializeRole: "joiner",
      };
    }
  }
  const a = claimAnchor("wall_rest", h.c, h.r);
  if (!a) return null;
  a.claimedBy = h.id;
  registerAnchorCellClaim(a, h.id);
  const origin = {
    gatheringId: nextSocializeGatheringId++,
    starterHumanId: h.id,
    c: a.c,
    r: a.r,
    joinerIds: [],
    _registryAnchorRef: a,
  };
  a._conversationAnchorRef = origin;
  a._socializeRole = "starter";
  conversationAnchors.push(origin);
  return a;
}

function pickClusterRingCell(cx, cy) {
  const candidates = [];
  for (let dc = -1; dc <= 1; dc++) {
    for (let dr = -1; dr <= 1; dr++) {
      if (dc === 0 && dr === 0) continue;
      const c = cx + dc,
        r = cy + dr;
      if (isBlocked(c, r)) continue;
      if (activeAnchorCells.has(`${c},${r}`)) continue;
      candidates.push({ c, r });
    }
  }
  if (candidates.length === 0) return null;
  return candidates[Math.floor(randSpatial() * candidates.length)];
}

function pickCampfireAnchor(h) {
  if (
    globalCampfire &&
    globalCampfire.occupantIds.size >= CAMPFIRE_MAX_CLUSTER
  ) {
    return null;
  }
  const fireCell = metricToCell(CAMPFIRE_POS.x, CAMPFIRE_POS.y);
  if (!fireCell) return null;

  for (const [rMin, rMax] of [
    [CAMPFIRE_SEAT_MIN_R, CAMPFIRE_SEAT_R_INNER + 0.1],
    [CAMPFIRE_SEAT_R_INNER + 0.1, CAMPFIRE_SEAT_R_OUTER + 0.1],
  ]) {
    const candidates = [];
    const reach = Math.ceil(CAMPFIRE_SEAT_R_OUTER / CELL_M) + 1;
    for (let dc = -reach; dc <= reach; dc++) {
      for (let dr = -reach; dr <= reach; dr++) {
        const c = fireCell.c + dc,
          r = fireCell.r + dr;
        if (isBlocked(c, r)) continue;
        if (activeAnchorCells.has(`${c},${r}`)) continue;
        const p = cellToMetric(c, r);
        const d = Math.hypot(p.x - CAMPFIRE_POS.x, p.y - CAMPFIRE_POS.y);
        if (d < rMin || d > rMax) continue;
        candidates.push({ c, r });
      }
    }
    if (candidates.length > 0) {
      const pick = candidates[Math.floor(randSpatial() * candidates.length)];
      if (!globalCampfire) {
        globalCampfire = {
          gatheringId: nextCampfireGatheringId++,
          starterHumanId: h.id,
          occupantIds: new Set([h.id]),
        };
        console.log(
          `[${formatSimTime()}] Human ${h.id} (group ${h.groupIdx}) ` +
            `lit the campfire.`
        );
      } else {
        globalCampfire.occupantIds.add(h.id);
      }
      return {
        c: pick.c,
        r: pick.r,
        claimedBy: h.id,
        _adhoc: true,
        _campfire: true,
        _campfireGatheringId: globalCampfire.gatheringId,
        _campfireRole:
          globalCampfire.starterHumanId === h.id ? "starter" : "participant",
      };
    }
  }
  return null;
}

function stallGeometryForBay(bayIndex) {
  const bayH = COURT_H / N_BAYS;
  const i = N_BAYS - bayIndex;
  const cy = (i + 0.5) * bayH;
  const cx = COURT_W - STALL_COUNTER_X_OFF;

  const tendX = cx + STALL_COUNTER_D / 2 + 0.4;
  const tendCell = metricToCell(tendX, cy);

  const browseX = cx - STALL_COUNTER_D / 2 - 0.8;
  return {
    counterCx: cx,
    counterCy: cy,
    counterW: STALL_COUNTER_W,
    counterD: STALL_COUNTER_D,
    tendStandC: tendCell ? tendCell.c : -1,
    tendStandR: tendCell ? tendCell.r : -1,
    browseAreaCx: browseX,
    browseAreaCy: cy,
  };
}

function stallCounterCellKeys(geo) {
  const keys = [];
  const halfW = geo.counterW / 2;
  const halfD = geo.counterD / 2;
  const tl = metricToCell(geo.counterCx - halfD, geo.counterCy - halfW);
  const br = metricToCell(geo.counterCx + halfD, geo.counterCy + halfW);
  if (!tl || !br) return keys;
  for (let r = tl.r; r <= br.r; r++) {
    for (let c = tl.c; c <= br.c; c++) {
      keys.push(`${c},${r}`);
    }
  }
  return keys;
}

function findStallForGroup(groupIdx) {
  for (const s of globalStalls) if (s.groupIdx === groupIdx) return s;
  return null;
}

function pickStallTendAnchor(h) {
  const group = groupOf(h);
  if (!group) return null;
  let stall = findStallForGroup(group.groupIdx);
  if (stall) {
    if (stall.tenderIds.size >= 1) return null;
  } else {
    const bay = bays.find((b) => b.occupiedBy === group.groupIdx);
    if (!bay) return null;
    const geo = stallGeometryForBay(bay.index);
    if (geo.tendStandC < 0) return null;

    const counterKeys = new Set();
    for (const key of stallCounterCellKeys(geo)) {
      const [c, r] = key.split(",").map(Number);
      if (!isBlocked(c, r)) {
        grid.blocked[r][c] = true;
        counterKeys.add(key);
      }
    }
    if (isBlocked(geo.tendStandC, geo.tendStandR)) {
      for (const key of counterKeys) {
        const [c, r] = key.split(",").map(Number);
        grid.blocked[r][c] = false;
      }
      return null;
    }
    stall = {
      gatheringId: nextStallGatheringId++,
      groupIdx: group.groupIdx,
      ...geo,
      tenderIds: new Set(),
      browserIds: new Map(),
      counterCellKeys: counterKeys,
    };
    globalStalls.push(stall);
    console.log(
      `[${formatSimTime()}] Human ${h.id} (group ${group.groupIdx}) ` +
        `opened a stall at bay ${bay.index}.`
    );
  }
  stall.tenderIds.add(h.id);
  return {
    c: stall.tendStandC,
    r: stall.tendStandR,
    claimedBy: h.id,
    _adhoc: true,
    _stallRef: stall,
    _stallRole: "tend",
  };
}

function pickStallBrowseAnchor(h) {
  const candidates = [];
  for (const stall of globalStalls) {
    if (stall.groupIdx === h.groupIdx) continue;
    if (stall.tenderIds.size === 0) continue;
    if (stall.browserIds.size >= STALL_BROWSER_MAX) continue;
    candidates.push(stall);
  }
  if (candidates.length === 0) return null;

  const here = cellToMetric(h.c, h.r);
  let best = null,
    bestD = Infinity;
  for (const stall of candidates) {
    const d = Math.hypot(
      stall.browseAreaCx - here.x,
      stall.browseAreaCy - here.y
    );
    if (d < bestD) {
      bestD = d;
      best = stall;
    }
  }

  const cell = pickBrowserCell(best);
  if (!cell) return null;
  const role = randActivity() < STALL_BUY_PROBABILITY ? "buy" : "browse";
  best.browserIds.set(h.id, role);
  return {
    c: cell.c,
    r: cell.r,
    claimedBy: h.id,
    _adhoc: true,
    _stallRef: best,
    _stallRole: role,
  };
}

function pickBrowserCell(stall) {
  const reach = Math.ceil(STALL_BROWSER_RADIUS_M / CELL_M) + 1;
  const centerCell = metricToCell(stall.browseAreaCx, stall.browseAreaCy);
  if (!centerCell) return null;
  const candidates = [];
  for (let dc = -reach; dc <= reach; dc++) {
    for (let dr = -reach; dr <= reach; dr++) {
      const c = centerCell.c + dc,
        r = centerCell.r + dr;
      if (isBlocked(c, r)) continue;
      if (activeAnchorCells.has(`${c},${r}`)) continue;
      const p = cellToMetric(c, r);
      const d = Math.hypot(p.x - stall.browseAreaCx, p.y - stall.browseAreaCy);
      if (d > STALL_BROWSER_RADIUS_M) continue;

      if (p.x >= stall.counterCx - stall.counterD / 2) continue;
      candidates.push({ c, r });
    }
  }
  if (candidates.length === 0) return null;
  return candidates[Math.floor(randSpatial() * candidates.length)];
}

function leaveStall(h) {
  for (let i = globalStalls.length - 1; i >= 0; i--) {
    const stall = globalStalls[i];
    const wasTender = stall.tenderIds.delete(h.id);
    const wasBrowser = stall.browserIds.delete(h.id);

    if (wasTender && stall.tenderIds.size === 0) {
      closeStallAndInterruptBrowsers(stall, h.id);
      globalStalls.splice(i, 1);
      continue;
    }

    if (
      !wasTender &&
      wasBrowser &&
      stall.tenderIds.size === 0 &&
      stall.browserIds.size === 0
    ) {
      teardownStall(stall);
      globalStalls.splice(i, 1);
    }
  }
}

function closeStallAndInterruptBrowsers(stall, closingTenderId) {
  const browserIds = Array.from(stall.browserIds.keys());
  let interrupted = 0;

  for (const browserId of browserIds) {
    if (browserId === closingTenderId) continue;
    const b = findHumanById(browserId);
    if (!b) continue;

    const attached =
      b.currentActivity === "stall_browse" &&
      b.activityAnchor &&
      b.activityAnchor._stallRef === stall;
    if (!attached) continue;

    releaseAnchor(b.activityAnchor);
    b.activityAnchor = null;
    b.currentActivity = null;
    b.activitySubphase = null;
    b.activityTimer = 0;
    b.goalC = -1;
    b.goalR = -1;
    b.plannedPath = null;
    b.plannedStep = 0;
    b.waitCount = 0;
    b.giveUpCount = 0;
    b.lastFinishedActivity = null;

    if (b.state !== "exited" && !String(b.state).startsWith("depart_")) {
      b.state = "idle";
    }
    interrupted++;
  }

  stall.browserIds.clear();
  stall.tenderIds.clear();
  if (interrupted > 0) {
    console.log(
      `[${formatSimTime()}] Stall (group ${
        stall.groupIdx
      }) lost its last tender; ` + `interrupting ${interrupted} browser(s).`
    );
  }
  teardownStall(stall);
}

function teardownStall(stall) {
  for (const key of stall.counterCellKeys) {
    const [c, r] = key.split(",").map(Number);
    if (r >= 0 && r < grid.rows && c >= 0 && c < grid.cols) {
      grid.blocked[r][c] = false;
    }
  }
  console.log(
    `[${formatSimTime()}] Stall (group ${stall.groupIdx}) closed and torn down.`
  );
}

function countSleepersByRoom() {
  const counts = new Map();
  for (const a of anchorRegistry.sleep) {
    if (a.claimedBy === null) continue;
    if (!activeAnchorCells.has(`${a.c},${a.r}`)) continue;
    counts.set(a._roomIdx, (counts.get(a._roomIdx) || 0) + 1);
  }
  return counts;
}

function pickSleepAnchor(h) {
  const counts = countSleepersByRoom();

  if (h.sleepRoomIdx !== undefined && h.sleepRoomIdx !== null) {
    if ((counts.get(h.sleepRoomIdx) || 0) < SLEEP_ROOM_CAP) {
      const cand = pickFreeSleepCellInRoom(h.sleepRoomIdx);
      if (cand) return cand;
    }
  }

  const here = cellToMetric(h.c, h.r);
  let best = null,
    bestD = Infinity;
  for (const a of anchorRegistry.sleep) {
    if (a.claimedBy !== null) continue;
    if (isBlocked(a.c, a.r)) continue;
    const key = `${a.c},${a.r}`;
    if (activeAnchorCells.has(key)) continue;
    if ((counts.get(a._roomIdx) || 0) >= SLEEP_ROOM_CAP) continue;
    const p = cellToMetric(a.c, a.r);
    const d = Math.hypot(p.x - here.x, p.y - here.y);
    if (d < bestD) {
      bestD = d;
      best = a;
    }
  }
  if (best) {
    h.sleepRoomIdx = best._roomIdx;
  }
  return best;
}

function pickFreeSleepCellInRoom(roomIdx) {
  const candidates = [];
  for (const a of anchorRegistry.sleep) {
    if (a._roomIdx !== roomIdx) continue;
    if (a.claimedBy !== null) continue;
    if (isBlocked(a.c, a.r)) continue;
    if (activeAnchorCells.has(`${a.c},${a.r}`)) continue;
    candidates.push(a);
  }
  if (candidates.length === 0) return null;

  return candidates[Math.floor(randSpatial() * candidates.length)];
}

function stepWalkToActivity(h) {
  if (h.c === h.goalC && h.r === h.goalR) {
    onArriveAtActivityAnchor(h);
    return;
  }
  const dx = Math.abs(h.c - h.goalC);
  const dy = Math.abs(h.r - h.goalR);
  if (Math.max(dx, dy) === 1) {
    const occ = humanGrid[h.goalR] && humanGrid[h.goalR][h.goalC];
    if (occ !== null && occ !== undefined && occ !== h.id) {
      onArriveAtActivityAnchor(h);
      return;
    }
  }
  humanStepTowardGoal(h, false);
}

function stepDoActivity(h) {
  h.activityTimer--;
  const expected = durationForActivity(h.currentActivity);
  if (h.activityTimer < -2 * expected) {
    console.warn(
      `[${formatSimTime()}] Human ${h.id} (group ${h.groupIdx}) safety-ended ` +
        `${h.currentActivity} after overrun ` +
        `(timer=${h.activityTimer}, expected=${expected}, ` +
        `at cell ${h.c},${h.r}, goal ${h.goalC},${h.goalR}).`
    );
    endActivity(h);
    return;
  }

  if (h.currentActivity === "socialize") {
    h._socializeAloneCount = h._socializeAloneCount || 0;
    const ticksDoing = expected - h.activityTimer;
    if (ticksDoing > 0 && ticksDoing % 10 === 0) {
      let companion = false;
      for (const other of allHumans()) {
        if (other.id === h.id) continue;
        if (other.currentActivity !== "socialize") continue;
        if (
          other.state !== "doing_activity" &&
          other.state !== "walking_to_activity"
        )
          continue;
        const dc = Math.abs(other.c - h.c);
        const dr = Math.abs(other.r - h.r);

        if (Math.max(dc, dr) <= Math.ceil(SOCIALIZE_JOIN_RADIUS_M / CELL_M)) {
          companion = true;
          break;
        }
      }
      if (!companion) {
        h._socializeAloneCount++;
        h._socializeHasCompanion = false;
        if (h._socializeAloneCount > SOCIALIZE_LONE_GRACE) {
          console.log(
            `[${formatSimTime()}] Human ${h.id} (group ${h.groupIdx}) ` +
              `gave up on socialize — nobody came.`
          );
          endActivity(h);
          return;
        }
      } else {
        h._socializeAloneCount = 0;
        h._socializeHasCompanion = true;
      }
    }
  } else {
    h._socializeAloneCount = 0;
    h._socializeHasCompanion = false;
  }
  if (h.activityTimer > 0) return;
  endActivity(h);
}

function onArriveAtActivityAnchor(h) {
  h.state = "doing_activity";
  h.activityTimer = durationForActivity(h.currentActivity);
}

function durationForActivity(activity) {
  if (activity === "toilet") return DUR_SHORT;
  if (activity === "pray") return DUR_SHORT;
  if (activity === "wall_rest") return DUR_MED;
  if (activity === "animal_tend") return DUR_MED;
  if (activity === "cook") return DUR_MED;
  if (activity === "eat") return DUR_MED;
  if (activity === "sleep") return DUR_SLEEP;
  return DUR_MED;
}

function endActivity(h) {
  const group = groupOf(h);
  if (!group) return;
  const finished = h.currentActivity;
  console.log(
    `[${formatSimTime()}] Human ${h.id} (group ${h.groupIdx}) ` +
      `finished ${finished}.`
  );

  if (finished === "cook" && !group.mealReady) {
    const mealAnchor = claimAnchor("wall_rest", h.c, h.r);
    if (mealAnchor) {
      mealAnchor.claimedBy = h.id;
      registerAnchorCellClaim(mealAnchor, h.id);
      const setAt = simHourFloat;
      let expiresAt = setAt + MEAL_TTL_HOURS;
      if (expiresAt >= 24) expiresAt -= 24;
      group.mealReady = {
        spot: { c: mealAnchor.c, r: mealAnchor.r },
        cookId: h.id,
        setAt,
        expiresAt,
        _registryAnchorRef: mealAnchor,
      };
      console.log(
        `[${formatSimTime()}] Cook ${h.id} (group ${group.groupIdx}) ` +
          `announced meal at (${mealAnchor.c}, ${mealAnchor.r}); ` +
          `good until ${expiresAt.toFixed(1)}h.`
      );
    } else {
      console.log(
        `[${formatSimTime()}] Cook ${h.id} (group ${group.groupIdx}) ` +
          `finished but no free wall_rest anchor available for meal spot.`
      );
    }
  }

  if (finished === "socialize") {
    for (let i = conversationAnchors.length - 1; i >= 0; i--) {
      const origin = conversationAnchors[i];
      if (origin.starterHumanId === h.id) {
        conversationAnchors.splice(i, 1);
      } else {
        const ji = origin.joinerIds.indexOf(h.id);
        if (ji >= 0) origin.joinerIds.splice(ji, 1);
      }
    }
  }

  if (finished === "campfire" && globalCampfire) {
    globalCampfire.occupantIds.delete(h.id);
    if (globalCampfire.occupantIds.size === 0) {
      console.log(
        `[${formatSimTime()}] Last occupant left the campfire; fire dies.`
      );
      globalCampfire = null;
    } else if (globalCampfire.starterHumanId === h.id) {
      console.log(
        `[${formatSimTime()}] Human ${h.id} (group ${
          h.groupIdx
        }), the campfire starter, left; ` +
          `${globalCampfire.occupantIds.size} others still around it.`
      );
    }
  }

  if (finished === "stall_tend" || finished === "stall_browse") {
    leaveStall(h);
  }

  const nudged = nudgeHumanOffBlocked(h);
  if (nudged) {
    releaseAnchor(h.activityAnchor);
    h.activityAnchor = null;
    h.currentActivity = null;
    h.activitySubphase = null;
    h.activityTimer = 0;
    h.goalC = -1;
    h.goalR = -1;
    h.lastFinishedActivity = finished;
    pushActivityHistory(h, finished);
    h.state = "idle";
    h.plannedPath = null;
    h.plannedStep = 0;
  } else {
    h.state = "finishing_activity";
    h.lastFinishedActivity = finished;
  }
}

function pushActivityHistory(h, activity) {
  if (!h.activityHistory) h.activityHistory = [];
  h.activityHistory.unshift(activity);
  if (h.activityHistory.length > HISTORY_DECAY.length) {
    h.activityHistory.length = HISTORY_DECAY.length;
  }
}

function stepFinishingActivity(h) {
  const nudged = nudgeHumanOffBlocked(h);
  if (nudged) {
    const finished = h.lastFinishedActivity;
    releaseAnchor(h.activityAnchor);
    h.activityAnchor = null;
    h.currentActivity = null;
    h.activitySubphase = null;
    h.activityTimer = 0;
    h.goalC = -1;
    h.goalR = -1;
    h.finishingTries = 0;
    if (finished) pushActivityHistory(h, finished);
    h.state = "idle";
    h.plannedPath = null;
    h.plannedStep = 0;
    return;
  }
  h.finishingTries = (h.finishingTries || 0) + 1;
  if (h.finishingTries > 30) {
    const escape = findEscapeCellBFS(h.c, h.r, 12);
    if (escape) {
      console.warn(
        `[${formatSimTime()}] Human ${h.id} (group ${
          h.groupIdx
        }) finishing-stuck at ` +
          `(${h.c},${h.r}); escape-teleporting to (${escape.c},${escape.r}).`
      );
      setHumanCell(h, escape.c, escape.r);
    } else {
      console.warn(
        `[${formatSimTime()}] Human ${h.id} (group ${
          h.groupIdx
        }) finishing-stuck at ` +
          `(${h.c},${h.r}); no escape cell within radius — going idle in place.`
      );
    }
    const finished = h.lastFinishedActivity;
    releaseAnchor(h.activityAnchor);
    h.activityAnchor = null;
    h.currentActivity = null;
    h.activitySubphase = null;
    h.activityTimer = 0;
    h.goalC = -1;
    h.goalR = -1;
    h.finishingTries = 0;
    if (finished) pushActivityHistory(h, finished);
    h.state = "idle";
    h.plannedPath = null;
    h.plannedStep = 0;
  }
}

function findEscapeCellBFS(startC, startR, maxRadius) {
  if (maxRadius > 8) maxRadius = 8;
  const visited = new Set();
  visited.add(`${startC},${startR}`);
  const queue = [{ c: startC, r: startR, d: 0 }];
  let iterations = 0;
  const MAX_ITERS = 2000;
  const NEIGHBORS = [
    [-1, -1],
    [0, -1],
    [1, -1],
    [-1, 0],
    [1, 0],
    [-1, 1],
    [0, 1],
    [1, 1],
  ];
  while (queue.length > 0 && iterations++ < MAX_ITERS) {
    const cur = queue.shift();
    if (cur.d > maxRadius) return null;
    if (cur.d > 0) {
      if (!isBlocked(cur.c, cur.r)) {
        const occ = humanGrid[cur.r] && humanGrid[cur.r][cur.c];
        if (occ === null || occ === undefined) {
          return { c: cur.c, r: cur.r };
        }
      }
    }
    for (const [dc, dr] of NEIGHBORS) {
      const nc = cur.c + dc;
      const nr = cur.r + dr;
      if (nc < 0 || nc >= grid.cols || nr < 0 || nr >= grid.rows) continue;
      const key = `${nc},${nr}`;
      if (visited.has(key)) continue;
      visited.add(key);

      queue.push({ c: nc, r: nr, d: cur.d + 1 });
    }
  }
  return null;
}

function abortCurrentActivity(h) {
  if (h.activityAnchor) releaseAnchor(h.activityAnchor);
  h.activityAnchor = null;
  h.currentActivity = null;
  h.activitySubphase = null;
  h.activityTimer = 0;
}

function clearMovementWatch(h) {
  h._movementWatchLastC = undefined;
  h._movementWatchLastR = undefined;
  h._movementWatchLastProgressAbsHour = undefined;
}

function stepMovementNoProgressWatchdogs() {
  const now = simAbsHour();

  for (const h of allHumans()) {
    if (!MOVEMENT_PROGRESS_STATES.has(h.state)) {
      clearMovementWatch(h);
      continue;
    }

    const movedCell =
      h._movementWatchLastC !== h.c || h._movementWatchLastR !== h.r;

    if (movedCell || h._movementWatchLastProgressAbsHour === undefined) {
      h._movementWatchLastC = h.c;
      h._movementWatchLastR = h.r;
      h._movementWatchLastProgressAbsHour = now;
      continue;
    }

    const quietMin = (now - h._movementWatchLastProgressAbsHour) * 60;
    if (quietMin + 1e-9 < MOVEMENT_RECOVERY_NO_PROGRESS_MIN) continue;

    const stalledState = h.state;
    movementWatchdogRecoveryCount += 1;
    movementWatchdogRecoveriesByState[stalledState] =
      (movementWatchdogRecoveriesByState[stalledState] || 0) + 1;
    movementWatchdogRecoveriesByHuman[h.id] =
      (movementWatchdogRecoveriesByHuman[h.id] || 0) + 1;

    if (
      movementWatchdogRecoveriesByHuman[h.id] >=
      MOVEMENT_RECOVERY_REPEAT_EARLY_FAIL_COUNT
    ) {
      simulationHalted = true;
      console.warn(
        `[SIMULATION STOP] ` +
          `human ${h.id} required ${movementWatchdogRecoveriesByHuman[h.id]} ` +
          `physical no-progress recoveries in one run. Repeated recovery indicates ` +
          `a persistent movement cycle; simulation halted for inspection.`
      );
      if (typeof noLoop === "function") noLoop();
      return;
    }

    console.warn(
      `[${formatSimTime()}] Human ${h.id} (group ${h.groupIdx}) ` +
        `movement watchdog: no PHYSICAL cell progress for ${quietMin.toFixed(
          0
        )} sim min ` +
        `in ${h.state} at (${h.c},${h.r}) toward (${h.goalC},${h.goalR}).`
    );

    if (EARLY_ABORT_ON_MOVEMENT_STALL) {
      simulationHalted = true;
      console.warn(
        `[SIMULATION STOP] Stopped at ` +
          `${formatSimTime()}: h${h.id} remained at (${h.c},${h.r}) for ` +
          `${quietMin.toFixed(0)} sim min while ${
            h.state
          }. Simulation halted for inspection.`
      );
      if (typeof noLoop === "function") noLoop();
      return;
    }

    clearMovementWatch(h);
    handleStuck(h, { hard: true, reason: "physical_movement_no_progress" });
  }
}

function safeStagingCellForHuman(h, maxRadius = 8) {
  const startC = h.stagingC;
  const startR = h.stagingR;
  const available = (c, r) => {
    if (c < 0 || c >= grid.cols || r < 0 || r >= grid.rows) return false;
    if (isBlocked(c, r)) return false;
    const occ = humanGrid[r] ? humanGrid[r][c] : null;
    return occ === null || occ === undefined || occ === h.id;
  };

  if (available(startC, startR)) return { c: startC, r: startR };

  for (let radius = 1; radius <= maxRadius; radius++) {
    for (let dc = -radius; dc <= radius; dc++) {
      for (let dr = -radius; dr <= radius; dr++) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) !== radius) continue;
        const c = startC + dc;
        const r = startR + dr;
        if (available(c, r)) return { c, r };
      }
    }
  }
  return null;
}

function hardRecoverHumanToStaging(h) {
  const target = safeStagingCellForHuman(h, 8);
  if (!target) return false;

  if (h.r >= 0 && h.c >= 0 && humanGrid[h.r] && humanGrid[h.r][h.c] === h.id) {
    humanGrid[h.r][h.c] = null;
  }
  setHumanCell(h, target.c, target.r);

  h.stagingC = target.c;
  h.stagingR = target.r;
  h.goalC = -1;
  h.goalR = -1;
  h.plannedPath = null;
  h.plannedStep = 0;
  h.waitCount = 0;
  h.pathBlockedCount = 0;
  h.giveUpCount = 0;
  return true;
}

function humanStepTowardGoal(h, leadingAnimals) {
  const arrived = h.c === h.goalC && h.r === h.goalR;
  if (arrived && h.state === "walking_to_activity") {
    onArriveAtActivityAnchor(h);
    return true;
  }
  return humanStepOnPlannedPath(h, leadingAnimals ? "leader" : "walker");
}

function humanStepOnPlannedPath(h, mode) {
  const leaderGroupIdx = mode === "leader" ? h.groupIdx : -1;

  if (h.plannedPath && h.plannedStep < h.plannedPath.length) {
    const here = h.plannedPath[h.plannedStep];
    if (here.c !== h.c || here.r !== h.r) {
      h.plannedPath = null;
    }
  }

  const needsPlan =
    !h.plannedPath ||
    h.plannedGoalC !== h.goalC ||
    h.plannedGoalR !== h.goalR ||
    h.plannedMode !== mode;
  if (needsPlan) {
    h.plannedPath = aStarPath(
      h.c,
      h.r,
      h.goalC,
      h.goalR,
      h.id,
      mode,
      leaderGroupIdx
    );
    h.plannedGoalC = h.goalC;
    h.plannedGoalR = h.goalR;
    h.plannedMode = mode;
    h.plannedStep = 0;
    if (!h.plannedPath) {
      h.plannedPath = aStarPath(
        h.c,
        h.r,
        h.goalC,
        h.goalR,
        -1,
        mode,
        leaderGroupIdx
      );
      if (!h.plannedPath) {
        h.waitCount = (h.waitCount || 0) + 1;
        if (h.waitCount > 60) handleStuck(h);
        return false;
      }
    }
  }
  if (h.c === h.goalC && h.r === h.goalR) return true;
  const nextIdx = h.plannedStep + 1;
  if (nextIdx >= h.plannedPath.length) return true;
  const next = h.plannedPath[nextIdx];

  const blockedHere = isBlockedForMode(next.c, next.r, mode, leaderGroupIdx);
  if (blockedHere) {
    h.plannedPath = null;
    h.pathBlockedCount = (h.pathBlockedCount || 0) + 1;
    if (h.pathBlockedCount > 20) {
      console.warn(
        `[${formatSimTime()}] Human ${h.id} (group ${
          h.groupIdx
        }) path-blocked-loop ` +
          `at (${h.c},${h.r}) goal=(${h.goalC},${h.goalR}); ` +
          `killing anchor & re-picking.`
      );
      if (h.state === "walking_to_activity" && h.activityAnchor) {
        if (
          h.currentActivity === "stall_tend" ||
          h.currentActivity === "stall_browse"
        ) {
          leaveStall(h);
        }
        killAnchor(h.activityAnchor);
        h.activityAnchor = null;
        h.currentActivity = null;
        h.activitySubphase = null;
        h.plannedPath = null;
        h.pathBlockedCount = 0;
        h.state = "idle";
      } else {
        h.pathBlockedCount = 0;
        handleStuck(h);
      }
    }
    return false;
  }
  h.pathBlockedCount = 0;
  if (
    humanGrid[next.r] &&
    humanGrid[next.r][next.c] !== null &&
    humanGrid[next.r][next.c] !== h.id
  ) {
    h.waitCount = (h.waitCount || 0) + 1;
    if (h.waitCount > 8) {
      h.plannedPath = null;
      h.waitCount = 0;
    }
    if (h.state === "walking_to_activity" && (h.giveUpCount || 0) >= 15) {
      console.log(
        `[${formatSimTime()}] Human ${h.id} (group ${h.groupIdx}) gave up on ${
          h.currentActivity
        }; selecting another activity.`
      );
      if (
        h.currentActivity === "stall_tend" ||
        h.currentActivity === "stall_browse"
      ) {
        leaveStall(h);
      }
      releaseAnchor(h.activityAnchor);
      h.activityAnchor = null;
      h.currentActivity = null;
      h.activitySubphase = null;
      h.plannedPath = null;
      h.giveUpCount = 0;
      h.state = "idle";
      return false;
    }
    h.giveUpCount = (h.giveUpCount || 0) + 1;
    if (h.waitCount > 60) handleStuck(h);
    return false;
  }
  setHumanCell(h, next.c, next.r);
  h.plannedStep = nextIdx;
  h.waitCount = 0;
  return true;
}

function isBlockedForMode(c, r, mode, leaderGroupIdx) {
  if (mode === "leader") {
    if (isBlockedForLeader(c, r)) return true;
    if (isArcadeBlockedForParking(c, r)) return true;

    const owner = reservedParkingKeys.get(`${c},${r}`);
    if (owner !== undefined && owner !== leaderGroupIdx) return true;
    return false;
  }
  return isBlocked(c, r);
}

function isArcadeBlockedForParking(c, r) {
  return false;
}

function handleStuck(h, options = {}) {
  const group = groupOf(h);
  const hardRecovery = !!options.hard;
  const recoveryReason = options.reason || "path_stuck";

  const activeDropTarget =
    h.state === "returning" && Array.isArray(h.dropTargets)
      ? h.dropTargets[h.dropIdx]
      : null;
  if (group && recoveryReason === "path_stuck" && activeDropTarget) {
    if (!group.unreachableDepositKeys) group.unreachableDepositKeys = new Set();
    const badKey = depositKey(activeDropTarget.c, activeDropTarget.r);
    if (!group.unreachableDepositKeys.has(badKey)) {
      group.unreachableDepositKeys.add(badKey);
      unreachableDepositCellsByGroup[group.groupIdx] =
        (unreachableDepositCellsByGroup[group.groupIdx] || 0) + 1;
      console.warn(
        `[${formatSimTime()}] Group ${group.groupIdx}: deposit cell ` +
          `(${activeDropTarget.c},${activeDropTarget.r}) proved structurally unreachable; ` +
          `blacklisting it for the remainder of this arrival.`
      );
    }
  }

  console.warn(
    `[${formatSimTime()}] Human ${h.id} (group ${h.groupIdx}) stuck ` +
      `(state ${h.state}, at ${h.c},${h.r}, goal ${h.goalC},${h.goalR}, ` +
      `reason=${recoveryReason}, hard=${hardRecovery}) — recovering.`
  );

  if (group && h.dropTargets) {
    const unloadingRecovery =
      h.state === "fetching" ||
      h.state === "returning" ||
      h.state === "walking_back" ||
      h.state === "idle_unload";
    for (const dt of h.dropTargets) {
      const g = group.goods.find((gg) => gg.id === dt.goodId);
      if (!g) continue;
      if (g.state === "carried" && g.carrierId === h.id) {
        if (unloadingRecovery) {
          g.state = "on_animal";
          g.c = -1;
          g.r = -1;
          g.carrierId = null;
        } else {
          g.state = "deposited";
          g.c = h.c;
          g.r = h.r;
          g.carrierId = null;
          grid.blocked[g.r][g.c] = true;
        }
      } else if (g.state === "claimed" && g.carrierId === h.id) {
        g.state = "on_animal";
        g.c = -1;
        g.r = -1;
        g.carrierId = null;
      }
      releaseDepositCell(group, dt.c, dt.r);
    }
    h.fetchTargets = [];
    h.dropTargets = [];
    h.fetchIdx = 0;
    h.dropIdx = 0;
  }
  if (h.activityAnchor) {
    killAnchor(h.activityAnchor);
    h.activityAnchor = null;
  }

  if (
    h.currentActivity === "stall_tend" ||
    h.currentActivity === "stall_browse"
  ) {
    leaveStall(h);
  }
  h.currentActivity = null;
  h.activitySubphase = null;
  h.plannedPath = null;
  h.waitCount = 0;
  if (h.state === "walking_to_staging") {
    if (hardRecovery && hardRecoverHumanToStaging(h)) {
      h.state = "staged";
    } else {
      const escape = findEscapeCellBFS(h.c, h.r, 8);
      if (escape) setHumanCell(h, escape.c, escape.r);
      h.goalC = h.stagingC;
      h.goalR = h.stagingR;
      h.plannedPath = null;
      h.state = "walking_to_staging";
    }
  } else if (h.state === "leading_to_park") {
    if (hardRecovery) {
      if (!hardRecoverHumanToStaging(h)) {
        h.goalC = h.stagingC;
        h.goalR = h.stagingR;
      }
    } else {
      const escape = findEscapeCellBFS(h.c, h.r, 15);
      if (escape) setHumanCell(h, escape.c, escape.r);
      h.goalC = h.stagingC;
      h.goalR = h.stagingR;
    }
    h.plannedPath = null;
    h.leadStuckCount = 0;
    h.state = "returning_for_parking";
    console.warn(
      `[${formatSimTime()}] Human ${h.id} (group ${h.groupIdx}) ` +
        `parking path failed; returning to staging to retry.`
    );
  } else if (h.state === "returning_for_parking") {
    if (!hardRecoverHumanToStaging(h)) {
      h.goalC = h.stagingC;
      h.goalR = h.stagingR;
    }
    h.plannedPath = null;
    h.leadStuckCount = 0;
    h.state = "returning_for_parking";
    console.warn(
      `[${formatSimTime()}] Human ${h.id} (group ${h.groupIdx}) ` +
        `parking return path failed; reset to staging for retry.`
    );
  } else if (
    h.state === "fetching" ||
    h.state === "returning" ||
    h.state === "walking_back" ||
    h.state === "idle_unload"
  ) {
    if (hardRecovery && hardRecoverHumanToStaging(h)) {
      const goodsStillOnAnimals =
        group && group.goods.some((g) => g.state === "on_animal");
      h.state = goodsStillOnAnimals ? "idle_unload" : "waiting_after_unload";
    } else {
      const escape = findEscapeCellBFS(h.c, h.r, 15);
      if (escape) setHumanCell(h, escape.c, escape.r);
      h.goalC = h.stagingC;
      h.goalR = h.stagingR;
      h.plannedPath = null;
      h.state = "walking_back";
    }
  } else if (
    h.state === "depart_walking_to_unpark" ||
    h.state === "depart_unpark_at_slot" ||
    h.state === "depart_unpark_idle"
  ) {
    const escape = findEscapeCellBFS(h.c, h.r, 12);
    if (escape) setHumanCell(h, escape.c, escape.r);
    h._unparkTargetAnimalId = null;
    h.goalC = h.stagingC;
    h.goalR = h.stagingR;
    h.plannedPath = null;
    h.state = "depart_returning_to_stage";
  } else if (h.state === "depart_returning_to_stage") {
    if (hardRecoverHumanToStaging(h)) {
      h.goalC = -1;
      h.goalR = -1;
      h.plannedPath = null;
      h.state = "depart_at_stage";
    } else {
      h.goalC = h.stagingC;
      h.goalR = h.stagingR;
      h.plannedPath = null;
      h.state = "depart_returning_to_stage";
    }
  } else if (
    h.state === "depart_fetching_good" ||
    h.state === "depart_loading_at_animal"
  ) {
    if (
      group &&
      h.state === "depart_fetching_good" &&
      Array.isArray(h.fetchTargets)
    ) {
      const ft = h.fetchTargets[h.fetchIdx];
      if (ft) {
        if (!group._reloadDeferredGoodUntil)
          group._reloadDeferredGoodUntil = Object.create(null);
        group._reloadDeferredGoodUntil[ft.goodId] = simAbsHour() + 10 / 60;
      }
    }

    if (group) {
      recoverCarriedReloadGoodsToAnimals(h, group, "movement_stuck");
    }
    if (hardRecovery) {
      hardRecoverHumanToStaging(h);
    } else {
      const escape = findEscapeCellBFS(h.c, h.r, 12);
      if (escape) setHumanCell(h, escape.c, escape.r);
    }
    h._loadTargetAnimalId = null;
    h.fetchTargets = [];
    h.dropTargets = [];
    h.fetchIdx = 0;
    h.dropIdx = 0;
    h.goalC = -1;
    h.goalR = -1;
    h.plannedPath = null;
    h.state = "depart_reload_idle";
  } else if (h.state === "depart_walking_to_exit") {
    const exitM = exitCellMetric();
    const exitCell = metricToCell(exitM.x, exitM.y);
    if (exitCell) setHumanCell(h, exitCell.c, exitCell.r);
    h.state = "exited";
    h.goalC = -1;
    h.goalR = -1;
    h.plannedPath = null;
    console.warn(
      `[${formatSimTime()}] Human ${h.id} (group ${
        h.groupIdx
      }) force-exited from stuck recovery.`
    );
  } else if (
    h.state === "depart_at_stage" ||
    h.state === "depart_reload_done" ||
    h.state === "depart_reload_idle"
  ) {
  } else if (h.state === "walking_to_activity") {
    if (hardRecovery) {
      const escape = findEscapeCellBFS(h.c, h.r, 8);
      if (escape) {
        setHumanCell(h, escape.c, escape.r);
      } else {
        hardRecoverHumanToStaging(h);
      }
    }
    h.goalC = -1;
    h.goalR = -1;
    h.plannedPath = null;
    h.plannedStep = 0;
    h.waitCount = 0;
    h.pathBlockedCount = 0;
    h.giveUpCount = 0;
    h.state = "idle";
  } else h.state = "idle";
}

function killAnchor(anchorRef) {
  if (!anchorRef) return;
  const key = `${anchorRef.c},${anchorRef.r}`;
  activeAnchorCells.delete(key);
  anchorRef.claimedBy = -1;
  console.warn(
    `[${formatSimTime()}] Anchor (${anchorRef.c},${
      anchorRef.r
    }) marked unavailable.`
  );
}

// Movement and pathfinding

function aStarPath(
  startC,
  startR,
  goalC,
  goalR,
  ignoreHumanId,
  mode,
  leaderGroupIdx
) {
  if (leaderGroupIdx === undefined) leaderGroupIdx = -1;
  if (isBlockedForMode(startC, startR, mode, leaderGroupIdx)) return null;
  if (isBlockedForMode(goalC, goalR, mode, leaderGroupIdx)) return null;
  if (startC === goalC && startR === goalR) return [{ c: startC, r: startR }];

  const cols = grid.cols;
  const keyOf = (c, r) => r * cols + c;

  const humanBlocks = (c, r) => {
    if (ignoreHumanId < 0) return false;
    if (!humanGrid[r]) return false;
    const occ = humanGrid[r][c];
    return occ !== null && occ !== ignoreHumanId;
  };

  if (humanBlocks(goalC, goalR)) return null;

  const gScore = new Map();
  const cameFrom = new Map();

  const heuristic = (c, r) => {
    const dc = Math.abs(c - goalC);
    const dr = Math.abs(r - goalR);
    return dc + dr + (Math.SQRT2 - 2) * Math.min(dc, dr);
  };

  const heap = [];
  const heapPush = (node) => {
    heap.push(node);
    let i = heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (heap[parent].f <= heap[i].f) break;
      const tmp = heap[parent];
      heap[parent] = heap[i];
      heap[i] = tmp;
      i = parent;
    }
  };
  const heapPop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      const n = heap.length;
      while (true) {
        const l = 2 * i + 1,
          r = 2 * i + 2;
        let smallest = i;
        if (l < n && heap[l].f < heap[smallest].f) smallest = l;
        if (r < n && heap[r].f < heap[smallest].f) smallest = r;
        if (smallest === i) break;
        const tmp = heap[smallest];
        heap[smallest] = heap[i];
        heap[i] = tmp;
        i = smallest;
      }
    }
    return top;
  };

  const startKey = keyOf(startC, startR);
  gScore.set(startKey, 0);
  heapPush({ c: startC, r: startR, f: heuristic(startC, startR) });

  const NEIGHBORS = [
    [-1, -1, Math.SQRT2],
    [0, -1, 1],
    [1, -1, Math.SQRT2],
    [-1, 0, 1],
    [1, 0, 1],
    [-1, 1, Math.SQRT2],
    [0, 1, 1],
    [1, 1, Math.SQRT2],
  ];

  const MAX_EXPAND = 10000;
  let expanded = 0;

  if (
    typeof aStarPath._frameBudget === "undefined" ||
    aStarPath._frameBudgetFrame !== frameCount
  ) {
    aStarPath._frameBudget = 200000;
    aStarPath._frameBudgetFrame = frameCount;
  }
  if (aStarPath._frameBudget <= 0) return null;

  while (heap.length > 0 && expanded < MAX_EXPAND) {
    const cur = heapPop();
    const curKey = keyOf(cur.c, cur.r);

    if (cur.f > (gScore.get(curKey) || 0) + heuristic(cur.c, cur.r) + 0.0001)
      continue;

    if (cur.c === goalC && cur.r === goalR) {
      const path = [];
      let k = curKey;
      let c = cur.c,
        r = cur.r;
      path.push({ c, r });
      while (cameFrom.has(k)) {
        const prev = cameFrom.get(k);
        path.push({ c: prev.c, r: prev.r });
        c = prev.c;
        r = prev.r;
        k = keyOf(c, r);
      }
      path.reverse();
      return path;
    }

    const curG = gScore.get(curKey);

    for (const [dc, dr, cost] of NEIGHBORS) {
      const nc = cur.c + dc;
      const nr = cur.r + dr;
      if (nc < 0 || nc >= grid.cols || nr < 0 || nr >= grid.rows) continue;
      if (isBlockedForMode(nc, nr, mode, leaderGroupIdx)) continue;
      if (humanBlocks(nc, nr)) continue;
      if (dc !== 0 && dr !== 0) {
        if (isBlockedForMode(cur.c + dc, cur.r, mode, leaderGroupIdx)) continue;
        if (isBlockedForMode(cur.c, cur.r + dr, mode, leaderGroupIdx)) continue;
      }
      const tentativeG = curG + cost;
      const nKey = keyOf(nc, nr);
      if (!gScore.has(nKey) || tentativeG < gScore.get(nKey)) {
        gScore.set(nKey, tentativeG);
        cameFrom.set(nKey, { c: cur.c, r: cur.r });
        heapPush({ c: nc, r: nr, f: tentativeG + heuristic(nc, nr) });
      }
    }
    expanded++;
    aStarPath._frameBudget--;
    if (aStarPath._frameBudget <= 0) return null;
  }
  return null;
}

function walkableNeighborsForHuman(h, leadingAnimals) {
  const out = [];
  for (let dc = -1; dc <= 1; dc++) {
    for (let dr = -1; dr <= 1; dr++) {
      if (dc === 0 && dr === 0) continue;
      const nc = h.c + dc;
      const nr = h.r + dr;
      const blockedHere = leadingAnimals
        ? isBlockedForLeader(nc, nr)
        : isBlocked(nc, nr);
      if (blockedHere) continue;
      if (
        humanGrid[nr] &&
        humanGrid[nr][nc] !== null &&
        humanGrid[nr][nc] !== h.id
      )
        continue;
      out.push({ c: nc, r: nr });
    }
  }
  return out;
}

function nudgeHumanOffBlocked(h) {
  const ns = walkableNeighborsForHuman(h, false);
  if (ns.length === 0) return false;
  const anchorCells = collectAllAnchorCellKeys();
  const nonAnchor = ns.filter((n) => !anchorCells.has(`${n.c},${n.r}`));
  const pool = nonAnchor.length > 0 ? nonAnchor : ns;
  const target = cellToMetric(h.stagingC, h.stagingR);
  let best = pool[0],
    bestD = Infinity;
  for (const n of pool) {
    const p = cellToMetric(n.c, n.r);
    const d = Math.hypot(p.x - target.x, p.y - target.y);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  setHumanCell(h, best.c, best.r);
  return true;
}

let _anchorKeyCache = null;
let _anchorKeyCacheFrame = -1;
function collectAllAnchorCellKeys() {
  if (_anchorKeyCacheFrame === frameCount && _anchorKeyCache)
    return _anchorKeyCache;
  const keys = new Set();
  if (!anchorRegistry) {
    _anchorKeyCache = keys;
    _anchorKeyCacheFrame = frameCount;
    return keys;
  }
  for (const type of Object.keys(anchorRegistry)) {
    for (const a of anchorRegistry[type]) keys.add(`${a.c},${a.r}`);
  }
  _anchorKeyCache = keys;
  _anchorKeyCacheFrame = frameCount;
  return keys;
}

function pickFetchCell(animalC, animalR, requestingHuman) {
  const preferred = [
    { c: animalC - 1, r: animalR },
    { c: animalC - 1, r: animalR - 1 },
    { c: animalC - 1, r: animalR + 1 },
    { c: animalC, r: animalR - 1 },
    { c: animalC, r: animalR + 1 },
    { c: animalC + 1, r: animalR },
    { c: animalC + 1, r: animalR - 1 },
    { c: animalC + 1, r: animalR + 1 },
  ];
  for (const p of preferred) {
    if (isBlocked(p.c, p.r)) continue;
    if (
      humanGrid[p.r] &&
      humanGrid[p.r][p.c] !== null &&
      humanGrid[p.r][p.c] !== requestingHuman.id
    )
      continue;
    return p;
  }
  return null;
}

function hasLineOfSight(startC, startR, endC, endR) {
  let c = startC,
    r = startR;
  const dc = Math.abs(endC - startC),
    dr = Math.abs(endR - startR);
  const sc = startC < endC ? 1 : -1;
  const sr = startR < endR ? 1 : -1;
  let err = dc - dr;
  while (true) {
    if ((c !== startC || r !== startR) && (c !== endC || r !== endR)) {
      if (isBlocked(c, r)) return false;
    }
    if (c === endC && r === endR) return true;
    const e2 = 2 * err;
    if (e2 > -dr) {
      err -= dr;
      c += sc;
    }
    if (e2 < dc) {
      err += dc;
      r += sr;
    }
  }
}

function localDensity(c, r) {
  return 0;
}

function pickParkingSlots(n) {
  const slots = generateAllSlots();
  const usable = slots.filter((s) => slotIsFree(s));

  let chosen = [];
  if (usable.length > 0) {
    const origin = usable[Math.floor(randSpatial() * usable.length)];
    chosen = collectAdjacentSlots(origin, usable, n);
  }

  let hallStandIdx = 0;
  while (chosen.length < n) {
    const standCell = hallStandCellByIndex(hallStandIdx++);
    if (!standCell) break;
    chosen.push({
      zone: "hall",
      segmentId: "hall-0",
      x: HALL_PARK_THRESHOLD_X,
      y: HALL_PARK_THRESHOLD_Y,
      angle: 0,
      standC: standCell.c,
      standR: standCell.r,
    });
  }
  return chosen.length >= n ? chosen : null;
}

function hallStandCellByIndex(idx) {
  const cols = 3;
  const dc = (idx % cols) - 1;
  const dr = Math.floor(idx / cols);
  const baseCell = metricToCell(HALL_PARK_STAND_X, HALL_PARK_STAND_Y);
  if (!baseCell) return null;
  for (let attempt = 0; attempt < 20; attempt++) {
    const c = baseCell.c + dc;
    const r = baseCell.r + dr + attempt;
    if (r < 0 || r >= grid.rows) return null;
    const key = `${c},${r}`;
    if (!isBlocked(c, r) && !reservedParkingKeys.has(key)) return { c, r };
  }
  return null;
}

function collectAdjacentSlots(origin, usable, n) {
  const sameZone = usable.filter((s) => s.zone === origin.zone);
  const axis = origin.zone === "west" ? "y" : "x";
  sameZone.sort((a, b) => a[axis] - b[axis]);
  const originIdx = sameZone.indexOf(origin);

  const collected = [origin];
  const collectedSet = new Set([origin]);
  let lo = originIdx,
    hi = originIdx;
  const goRightFirst = randSpatial() < 0.5;

  while (collected.length < n) {
    const tryRight = () => {
      if (hi + 1 >= sameZone.length) return false;
      hi++;
      const s = sameZone[hi];
      collected.push(s);
      collectedSet.add(s);
      return true;
    };
    const tryLeft = () => {
      if (lo - 1 < 0) return false;
      lo--;
      const s = sameZone[lo];
      collected.push(s);
      collectedSet.add(s);
      return true;
    };
    const sameSegRight =
      hi + 1 < sameZone.length &&
      sameZone[hi + 1].segmentId === sameZone[hi].segmentId;
    const sameSegLeft =
      lo - 1 >= 0 && sameZone[lo - 1].segmentId === sameZone[lo].segmentId;

    let progressed = false;
    if (sameSegRight || sameSegLeft) {
      if (goRightFirst) {
        if (sameSegRight) progressed = tryRight();
        else if (sameSegLeft) progressed = tryLeft();
      } else {
        if (sameSegLeft) progressed = tryLeft();
        else if (sameSegRight) progressed = tryRight();
      }
    } else {
      if (goRightFirst) progressed = tryRight() || tryLeft();
      else progressed = tryLeft() || tryRight();
    }
    if (!progressed) break;
  }

  if (collected.length < n) {
    const originPos = origin[axis];
    const remainder = sameZone
      .filter((s) => !collectedSet.has(s))
      .sort(
        (a, b) => Math.abs(a[axis] - originPos) - Math.abs(b[axis] - originPos)
      );
    for (const s of remainder) {
      if (collected.length >= n) break;
      collected.push(s);
      collectedSet.add(s);
    }
  }

  if (collected.length < n) {
    const other = usable.filter(
      (s) => s.zone !== origin.zone && !collectedSet.has(s)
    );

    other.sort((a, b) => {
      const da = Math.hypot(a.x - origin.x, a.y - origin.y);
      const db = Math.hypot(b.x - origin.x, b.y - origin.y);
      return da - db;
    });
    for (const s of other) {
      if (collected.length >= n) break;
      collected.push(s);
      collectedSet.add(s);
    }
  }

  return collected;
}

function getDoorClearanceZones() {
  const zones = [];
  zones.push({
    x1: TOILET_DOOR_X1 - 0.5,
    x2: TOILET_DOOR_X2 + 0.5,
    y1: COURT_H - 1.5,
    y2: COURT_H,
  });
  for (let i = 0; i < N_WEST_ROOMS; i++) {
    const cy = (roomYBoundaries[i] + roomYBoundaries[i + 1]) / 2;
    zones.push({
      x1: 0,
      x2: 1.5,
      y1: cy - ROOM_DOOR_W / 2 - 0.4,
      y2: cy + ROOM_DOOR_W / 2 + 0.4,
    });
  }
  const hL = (COURT_W - HALL_PORTAL_W) / 2;
  const hR = (COURT_W + HALL_PORTAL_W) / 2;
  zones.push({
    x1: hL - 0.5,
    x2: hR + 0.5,
    y1: 0,
    y2: 2.0,
  });
  const mL = (COURT_W - MAIN_PORTAL_W) / 2;
  const mR = (COURT_W + MAIN_PORTAL_W) / 2;
  zones.push({
    x1: mL - 0.5,
    x2: mR + 0.5,
    y1: COURT_H - 2.0,
    y2: COURT_H,
  });
  return zones;
}

function generateAllSlots() {
  const slots = [];

  const SLOT_PITCH = ANIMAL_W + 0.15;
  const DOOR_CLEARANCE = ANIMAL_W / 2 + 0.15;

  {
    const x = PARK_WALL_OFFSET + ANIMAL_L / 2;
    const angle = 0;
    const standX = x + ANIMAL_L / 2 + PARK_STAND_OFFSET;

    const exclusions = [];
    for (let i = 0; i < N_WEST_ROOMS; i++) {
      const labelNum = N_WEST_ROOMS - i;
      if (labelNum === KITCHEN_LABEL) {
        exclusions.push({
          lo: roomYBoundaries[i] - DOOR_CLEARANCE,
          hi: roomYBoundaries[i + 1] + DOOR_CLEARANCE,
        });
      } else {
        const cy = (roomYBoundaries[i] + roomYBoundaries[i + 1]) / 2;
        exclusions.push({
          lo: cy - ROOM_DOOR_W / 2 - DOOR_CLEARANCE,
          hi: cy + ROOM_DOOR_W / 2 + DOOR_CLEARANCE,
        });
      }
    }
    const segs = freeSegments1D(0, COURT_H, exclusions);
    let segId = 0;
    for (const seg of segs) {
      const segLen = seg.hi - seg.lo;
      if (segLen < ANIMAL_W + 0.1) continue;
      const id = `west-${segId++}`;
      for (
        let y = seg.lo + ANIMAL_W / 2;
        y <= seg.hi - ANIMAL_W / 2;
        y += SLOT_PITCH
      ) {
        const standCell = metricToCell(standX, y);
        if (!standCell) continue;
        slots.push({
          zone: "west",
          segmentId: id,
          x,
          y,
          angle,
          standC: standCell.c,
          standR: standCell.r,
        });
      }
    }
  }

  {
    const y = PARK_WALL_OFFSET + ANIMAL_L / 2;
    const angle = Math.PI / 2;
    const standY = y + ANIMAL_L / 2 + PARK_STAND_OFFSET;
    const portalCx = COURT_W / 2;
    const portalHalf = HALL_PORTAL_W / 2 + DOOR_CLEARANCE;
    const segs = freeSegments1D(0, COURT_W, [
      {
        lo: portalCx - portalHalf,
        hi: portalCx + portalHalf,
      },
    ]);
    let segId = 0;
    for (const seg of segs) {
      const segLen = seg.hi - seg.lo;
      if (segLen < ANIMAL_W + 0.1) continue;
      const id = `north-${segId++}`;
      for (
        let x = seg.lo + ANIMAL_W / 2;
        x <= seg.hi - ANIMAL_W / 2;
        x += SLOT_PITCH
      ) {
        const standCell = metricToCell(x, standY);
        if (!standCell) continue;
        slots.push({
          zone: "north",
          segmentId: id,
          x,
          y,
          angle,
          standC: standCell.c,
          standR: standCell.r,
        });
      }
    }
  }
  return slots;
}

function freeSegments1D(start, end, obstacles) {
  const sorted = obstacles
    .map((o) => ({ lo: Math.max(start, o.lo), hi: Math.min(end, o.hi) }))
    .filter((o) => o.hi > o.lo)
    .sort((a, b) => a.lo - b.lo);
  const segs = [];
  let cursor = start;
  for (const o of sorted) {
    if (o.lo > cursor) segs.push({ lo: cursor, hi: o.lo });
    cursor = Math.max(cursor, o.hi);
  }
  if (cursor < end) segs.push({ lo: cursor, hi: end });
  return segs;
}

function slotIsFree(slot) {
  if (isBlocked(slot.standC, slot.standR)) return false;

  if (reservedParkingKeys.has(`${slot.standC},${slot.standR}`)) return false;

  const cosA = Math.cos(slot.angle);
  const sinA = Math.sin(slot.angle);
  const samples = [
    [0, 0],
    [ANIMAL_L / 2 - 0.1, 0],
    [-ANIMAL_L / 2 + 0.1, 0],
    [0, ANIMAL_W / 2 - 0.1],
    [0, -ANIMAL_W / 2 + 0.1],
  ];
  for (const [lx, ly] of samples) {
    const wx = slot.x + lx * cosA - ly * sinA;
    const wy = slot.y + lx * sinA + ly * cosA;
    const cell = metricToCell(wx, wy);
    if (!cell || isBlocked(cell.c, cell.r)) return false;

    if (reservedParkingKeys.has(`${cell.c},${cell.r}`)) return false;
  }
  const half = Math.hypot(ANIMAL_L, ANIMAL_W) / 2;
  const bbx1 = slot.x - half,
    bbx2 = slot.x + half;
  const bby1 = slot.y - half,
    bby2 = slot.y + half;
  for (const z of getDoorClearanceZones()) {
    if (bbx1 < z.x2 && bbx2 > z.x1 && bby1 < z.y2 && bby2 > z.y1) {
      return false;
    }
  }
  return true;
}

function blockAnimalFootprint(pose) {
  const half = Math.hypot(ANIMAL_L, ANIMAL_W) / 2;
  const minCorner = metricToCell(pose.x - half, pose.y - half);
  const maxCorner = metricToCell(pose.x + half, pose.y + half);
  if (!minCorner || !maxCorner) return;
  const cosA = Math.cos(-pose.angle);
  const sinA = Math.sin(-pose.angle);
  for (let r = minCorner.r; r <= maxCorner.r; r++) {
    for (let c = minCorner.c; c <= maxCorner.c; c++) {
      const p = cellToMetric(c, r);
      const lx = (p.x - pose.x) * cosA - (p.y - pose.y) * sinA;
      const ly = (p.x - pose.x) * sinA + (p.y - pose.y) * cosA;
      if (Math.abs(lx) <= ANIMAL_L / 2 && Math.abs(ly) <= ANIMAL_W / 2) {
        if (r >= 0 && r < grid.rows && c >= 0 && c < grid.cols) {
          grid.blocked[r][c] = true;
        }
      }
    }
  }
}

// Rendering

function drawSolidObstacles() {
  noStroke();
  fill(COL_WALL);
  for (const o of obstacles) {
    if (o.kind === "wall" || o.kind === "decor") {
      mrect(o.x, o.y, o.w, o.h);
    }
  }
}

function drawPierOutlines() {
  fill(255);
  stroke(COL_PIER);
  strokeWeight(1.2);
  for (const o of obstacles) {
    if (o.kind === "pier") {
      mrect(o.x, o.y, o.w, o.h);
    }
  }
}

function drawArcadeFrontPierLine() {
  stroke(COL_DECOR);
  strokeWeight(1);
  drawingContext.setLineDash([5, 4]);
  mline(COURT_W, 0, COURT_W, COURT_H);
  drawingContext.setLineDash([]);
}

function drawMasjidOutline() {
  const mHalf = (IWAN_SIZE + 0.6) / 2;
  noFill();
  stroke(COL_DECOR);
  strokeWeight(1);
  drawingContext.setLineDash([5, 4]);
  mrect(IWAN_CX - mHalf, IWAN_CY - mHalf, IWAN_SIZE + 0.6, IWAN_SIZE + 0.6);
  drawingContext.setLineDash([]);
}

function drawHallCutLine() {
  const xL = (COURT_W - HALL_W) / 2;
  const xR = (COURT_W + HALL_W) / 2;
  stroke(COL_DECOR);
  strokeWeight(1);
  drawingContext.setLineDash([6, 5]);
  mline(xL, -WALL_T - HALL_STUB, xR, -WALL_T - HALL_STUB);
  drawingContext.setLineDash([]);
}

function drawGridOverlay() {
  noStroke();
  fill(COL_BLOCKED);
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      if (grid.blocked[r][c]) {
        const x = grid.originX + c * CELL_M;
        const y = grid.originY + r * CELL_M;
        mrect(x, y, CELL_M, CELL_M);
      }
    }
  }
}

function drawClaimedBayHighlight() {
  const bayH = COURT_H / N_BAYS;
  noStroke();
  fill(COL_BAY_CLAIM);
  for (const bay of bays) {
    if (bay.occupiedBy === null) continue;
    const i = N_BAYS - bay.index;
    const yTop = i * bayH;
    mrect(COURT_W, yTop, ARCADE_DEPTH, bayH);
  }
}

function getAnimalPose(animal) {
  if (animal.parked) {
    if (animal.parked.hallStored) return null;
    return animal.parked;
  }

  const owner = findHumanById(animal.ownerHumanId);
  if (!owner) return null;
  const trail = owner.myTrail || [];
  const idx = animal.trailIndex;

  let here;
  if (trail.length > idx) {
    here = trail[idx];
  } else if (trail.length > 0) {
    here = trail[trail.length - 1];
  } else {
    here = { c: owner.c, r: owner.r };
  }

  const behind = trail[idx + 1];
  const ahead = idx === 0 ? { c: owner.c, r: owner.r } : trail[idx - 1];
  let dx, dy;
  if (behind) {
    dx = here.c - behind.c;
    dy = here.r - behind.r;
  } else if (ahead) {
    dx = ahead.c - here.c;
    dy = ahead.r - here.r;
  } else {
    dx = 0;
    dy = -1;
  }
  if (dx === 0 && dy === 0) {
    dx = 0;
    dy = -1;
  }

  const p = cellToMetric(here.c, here.r);
  return { x: p.x, y: p.y, angle: Math.atan2(dy, dx) };
}

function drawAnimals() {
  for (const group of groups) {
    for (const animal of group.animals) {
      const owner = animal.parked ? null : findHumanById(animal.ownerHumanId);
      if (owner && owner.state === "exited") continue;
      const pose = getAnimalPose(animal);
      if (!pose) continue;
      push();
      translate(m2p(pose.x), m2p(pose.y));
      rotate(pose.angle);
      fill(COL_ANIMAL);
      stroke(COL_ANIMAL_EDGE);
      strokeWeight(0.8);
      rectMode(CENTER);
      rect(0, 0, m2p(ANIMAL_L), m2p(ANIMAL_W));
      rectMode(CORNER);
      pop();
    }
  }
}

function drawGoods() {
  for (const group of groups) {
    for (const good of group.goods) {
      if (good.state === "on_animal" || good.state === "claimed") {
        const animal = group.animals.find((a) => a.id === good.animalRef);
        if (!animal) continue;
        const owner = animal.parked ? null : findHumanById(animal.ownerHumanId);
        if (owner && owner.state === "exited") continue;
        const pose = getAnimalPose(animal);
        if (!pose) continue;
        const sideSign = good.side === "L" ? -1 : +1;
        const localY = sideSign * (ANIMAL_W / 2 + GOOD_S / 2);
        const localX = (good.sideSlot - (GOODS_PER_SIDE - 1) / 2) * GOOD_PITCH;
        push();
        translate(m2p(pose.x), m2p(pose.y));
        rotate(pose.angle);
        translate(m2p(localX), m2p(localY));
        fill(COL_GOOD);
        stroke(COL_GOOD_EDGE);
        strokeWeight(0.6);
        rectMode(CENTER);
        rect(0, 0, m2p(GOOD_S), m2p(GOOD_S));
        rectMode(CORNER);
        pop();
      } else if (good.state === "carried") {
        const carrier = group.humans.find((h) => h.id === good.carrierId);
        if (!carrier) continue;
        const p = cellToMetric(carrier.c, carrier.r);
        const carriedSiblings = group.goods
          .filter((gg) => gg.state === "carried" && gg.carrierId === carrier.id)
          .sort((a, b) => a.id - b.id);
        const idx = carriedSiblings.indexOf(good);
        const dx = idx === 0 ? 0.35 : -0.35;
        fill(COL_GOOD);
        stroke(COL_GOOD_EDGE);
        strokeWeight(0.6);
        rectMode(CENTER);
        rect(m2p(p.x + dx), m2p(p.y - 0.05), m2p(GOOD_S), m2p(GOOD_S));
        rectMode(CORNER);
      } else if (good.state === "deposited") {
        const p = cellToMetric(good.c, good.r);

        const stack = group.goods
          .filter(
            (gg) =>
              gg.state === "deposited" && gg.c === good.c && gg.r === good.r
          )
          .sort((a, b) => a.id - b.id);
        const layer = Math.max(
          0,
          stack.findIndex((gg) => gg.id === good.id)
        );
        const visualLayer = Math.min(layer, 5);
        const off = visualLayer * 0.035;
        fill(COL_GOOD);
        stroke(COL_GOOD_EDGE);
        strokeWeight(0.6);
        rectMode(CENTER);
        rect(m2p(p.x + off), m2p(p.y - off), m2p(GOOD_S), m2p(GOOD_S));
        rectMode(CORNER);
      }
    }
  }
}

function drawHumans() {
  for (const group of groups) {
    for (const h of group.humans) {
      if (h.state === "exited") continue;
      drawOneHuman(h);
    }
  }
}

function drawOneHuman(h) {
  const showGoal =
    h.goalC >= 0 &&
    h.goalR >= 0 &&
    h.state !== "staged" &&
    h.state !== "idle" &&
    h.state !== "doing_activity";
  if (showGoal) {
    const g = cellToMetric(h.goalC, h.goalR);
    noFill();
    stroke(200, 50, 50);
    strokeWeight(1.0);
  }
  const p = cellToMetric(h.c, h.r);
  noStroke();
  fill(0);
  ellipse(m2p(p.x), m2p(p.y), m2p(HUMAN_R * 2) * 2.2, m2p(HUMAN_R * 2) * 2.2);

  if (h.state === "doing_activity") {
    noStroke();
    fill(COL_ACT_LABEL);
    textSize(8);
    textAlign(CENTER, BOTTOM);
    let base = activityDisplayName(h.currentActivity);
    if (h.currentActivity === "socialize") {
      base = h._socializeHasCompanion ? "chat" : "rest";
    }

    if (h.currentActivity === "campfire") {
      const occCount = globalCampfire ? globalCampfire.occupantIds.size : 0;
      if (occCount <= 1) {
        base = "rest";
      } else {
        const choices = ["rest", "chat", "eat"];
        base = choices[h.id % choices.length];
      }
    }

    if (h.currentActivity === "stall_tend") {
      base = "sell";
    } else if (h.currentActivity === "stall_browse") {
      const role = h.activityAnchor && h.activityAnchor._stallRole;
      base = role || "browse";
    }
    const lbl = h.activitySubphase ? `${base}:${h.activitySubphase}` : base;
    text(lbl, m2p(p.x), m2p(p.y) - m2p(HUMAN_R) * 2.2 - 1);
  }
}

function activityDisplayName(activity) {
  switch (activity) {
    case "wall_rest":
      return "rest";
    case "animal_tend":
      return "tend";
    case "cook":
      return "cook";
    case "eat":
      return "eat";
    case "pray":
      return "pray";
    case "sleep":
      return "sleep";
    case "toilet":
      return "toilet";
    case "socialize":
      return "chat";
    case "campfire":
      return "fire";
    case "stall_tend":
      return "sell";
    case "stall_browse":
      return "browse";
    default:
      return activity;
  }
}

function drawLabels() {
  noStroke();
  textSize(9);
  textAlign(CENTER, CENTER);

  fill(COL_LABEL);
  for (let i = 0; i < N_WEST_ROOMS; i++) {
    const cy = (roomYBoundaries[i] + roomYBoundaries[i + 1]) / 2;
    const labelNum = N_WEST_ROOMS - i;
    let label = `R${labelNum}`;
    if (labelNum === KITCHEN_LABEL) label += "\nkitchen";
    text(label, m2p(-WALL_T - ROOM_DEPTH / 2), m2p(cy));
  }

  const bayH = COURT_H / N_BAYS;
  for (let i = 0; i < N_BAYS; i++) {
    const cy = (i + 0.5) * bayH;
    const labelNum = N_BAYS - i;
    text(`bay ${labelNum}`, m2p(COURT_W + ARCADE_DEPTH / 2 + 2.2), m2p(cy));
  }

  fill(COL_LABEL);
  text("iwan", m2p(IWAN_CX), m2p(IWAN_CY));

  textSize(9);
  text("hall portal", m2p(COURT_W / 2), m2p(HALL_PORTAL_PROJ / 2));
  text(
    "main portal",
    m2p(COURT_W / 2),
    m2p(COURT_H + 1.5 * WALL_T + STAFF_DEPTH + MAIN_PORTAL_PROJ / 2)
  );

  fill(COL_DECOR);
  text("covered hall", m2p(COURT_W / 2), m2p(-WALL_T - HALL_STUB / 2));

  textSize(9);
  const yStaffMid = COURT_H + WALL_T + STAFF_DEPTH / 2;
  const blockL = -WALL_T - ROOM_DEPTH - WALL_T;
  const blockR = COURT_W + ARCADE_DEPTH + WALL_T;
  const vL = (COURT_W - VESTIBULE_W) / 2;
  const vR = (COURT_W + VESTIBULE_W) / 2;

  fill(COL_LABEL);
  text(
    "toilet",
    m2p((blockL + WALL_T + TOILET_PARTITION_X) / 2),
    m2p(yStaffMid)
  );
  fill(COL_STAFF);
  text(
    "staff only",
    m2p((TOILET_PARTITION_X + (vL - WALL_T)) / 2),
    m2p(yStaffMid)
  );
  fill(COL_LABEL);
  text("vestibule", m2p(COURT_W / 2), m2p(yStaffMid));
  fill(COL_STAFF);
  text(
    "staff only",
    m2p((vR + WALL_T + EAST_STAFF_PARTITION_X) / 2),
    m2p(yStaffMid)
  );
  text(
    "staff only",
    m2p((EAST_STAFF_PARTITION_X + (blockR - WALL_T)) / 2),
    m2p(yStaffMid)
  );

  const compassX = m2p(COURT_W + ARCADE_DEPTH + WALL_T + BUTTRESS_PROJ) - 20;
  const compassY = m2p(-WALL_T - HALL_STUB - BUTTRESS_PROJ) + 12;
  const compassR = 14;
  push();
  translate(compassX, compassY);

  noFill();
  stroke(0);
  strokeWeight(1.2);
  ellipse(0, 0, compassR * 2, compassR * 2);

  strokeWeight(0.8);
  line(-compassR, 0, compassR, 0);
  line(0, 0, 0, compassR);

  noStroke();
  fill(0);
  const needleHalfW = 2.2;
  triangle(0, -compassR, -needleHalfW, 0, needleHalfW, 0);
  pop();

  fill(0);
  noStroke();
  textSize(12);
  textStyle(BOLD);
  textAlign(CENTER, BOTTOM);
  text("N", compassX, compassY - compassR - 2);
  textStyle(NORMAL);
  textAlign(LEFT, TOP);
}

function drawStatus() {
  resetMatrix();
  noStroke();
  textSize(11);
  textAlign(LEFT, TOP);

  const totalH = groups.reduce(
    (s, g) => s + g.humans.filter((h) => h.state !== "exited").length,
    0
  );
  const totalA = groups.reduce((s, g) => s + g.animals.length, 0);
  const totalG = groups.reduce(
    (s, g) => s + g.goods.filter((gd) => gd.state !== "abandoned").length,
    0
  );

  const phase = phaseForHour(simHourFloat);
  const x0 = 40;
  let y = 20;
  const lineH = 14;

  fill(0);
  textStyle(BOLD);
  const dayStr = `Day ${simDay}`;
  text(dayStr, x0, y);
  const dayW = textWidth(dayStr);

  textStyle(NORMAL);
  const timeStr = ` - ${formatSimTime()}  ${phase}`;
  text(timeStr, x0 + dayW, y);
  const timeW = textWidth(timeStr);

  if (isCurfew()) {
    textStyle(BOLD);
    fill(200, 0, 0);
    text("  CURFEW", x0 + dayW + timeW, y);
    fill(0);
  }

  const drawLabelValue = (label, value, yPos) => {
    textStyle(BOLD);
    fill(0);
    text(label, x0, yPos);
    const labelW = textWidth(label);
    textStyle(NORMAL);
    text(` = ${value}`, x0 + labelW, yPos);
  };

  y += lineH;
  drawLabelValue("Travelers", totalH, y + 12);
  y += lineH;
  drawLabelValue("Animals", totalA, y + 12);
  y += lineH;
  drawLabelValue("Goods", totalG, y + 12);

  textStyle(NORMAL);
  fill(70);
  text(`Display rate: ${targetFps} fps`, x0, y + 660);
  text(`G grid   P pause/resume   1 slow   2 normal   3 fast`, x0, y + 675);
}
