// Simulation is independent of the renderer. Distances are metres; time is in seconds.
const LANES = [-2.8, 0, 2.8];
const STORAGE_KEY = 'pelican_runner_best';
const START_SPEED = 10, BOOST_DURATION = 1.7, HOP_DURATION = .85;
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
// Half extents include the wheels. Forgive glancing hits on claws / twigs.
const HIT = {
  crab:     { x:1.25, z:1.04, clearance:.63 },
  log:      { x:1.30, z:1.15, clearance:.55 },
  umbrella: { x:1.24, z:1.18, clearance:Infinity }
};

export function createGame(options = {}) {
  const random = options.random ?? Math.random;
  let storage;
  try {
    storage = options.storage === undefined ? globalThis.localStorage : options.storage;
  } catch { /* Disabled storage should not disable the game. */ }
  function loadBest() {
    try {
      const value = Number(storage?.getItem(STORAGE_KEY));
      if (Number.isSafeInteger(value) && value > 0) return value;
    } catch {}
    return 0;
  }
  let persisted = loadBest(), startBest = persisted, nextSave = 2;
  function saveBest() {
    if (s.best <= persisted) return;
    try {
      persisted = Math.max(loadBest(), s.best);
      storage?.setItem(STORAGE_KEY, String(persisted));
      s.best = persisted;
    } catch { /* Retain the in-memory best even in private / file URL contexts. */ }
  }
  const initial = best => ({
    mode:'start', lane:1, z:0, jumpY:0, lean:0, pitch:0, airborne:false,
    speed:START_SPEED, distance:0, score:0, best, newBest:false, fish:0,
    combo:0, maxCombo:0, boostTime:0, time:0, entities:[]
  });
  const s = initial(persisted);
  let events = [], nextId, nextRow, safeLane, lastChange;
  let lateralSpeed, jumpTime, lastFish, bonus;
  function emit(type, details) {
    events.push({type, x:0, y:s.jumpY, z:s.z, ...details});
  }
  function drainEvents() {
    const result = events;
    events = [];
    return result;
  }

  function spawn(kind, at, lane, high = false) {
    const id = ++nextId;
    const y = kind === 'fish' ? (high ? 4.18 : 1.39) : 0;
    s.entities.push({id, kind, high, x:at - s.distance, y,
                     z:LANES[lane], lane, phase:id * 1.17});
  }
  // Each gate leaves an unblocked lane. Successive safe lanes are at most
  // one step apart. The fish trail advertises this route before the gate.
  function gate(at, clear, obstacles, count = 3) {
    for (const [lane, kind] of obstacles) spawn(kind, at, lane);
    // An occasional high middle fish rewards a hop, but never blocks the route.
    const arc = at > 108 && count === 3 && random() < .44;
    for (let i = count - 1; i >= 0; i--) spawn('fish', at - 6.1 * i, clear, arc && i === 1);
    if (clear !== safeLane) lastChange = at;
    safeLane = clear;
    nextRow = at;
  }
  function extend() {
    while (nextRow - s.distance < 105) {
      const difficulty = Math.min(1, nextRow / 1400);
      const at = nextRow + 25.5 - 4.5 * difficulty + 5 * random();
      let clear = safeLane;
      if (nextRow - lastChange > 30 || random() < .7) {
        clear = safeLane === 1 ? (random() < .5 ? 0 : 2) : 1;
      }
      const other = [0, 1, 2].filter(lane => lane !== clear);
      if (clear !== safeLane ? other[1] === safeLane : random() < .5) other.reverse();
      const count = random() < .28 + .47 * difficulty ? 2 : 1;
      const obstacles = other.slice(0, count).map(lane => {
        const roll = random();
        return [lane, roll < .37 ? 'crab' : roll < .74 ? 'log' : 'umbrella'];
      });
      gate(at, clear, obstacles, random() < .45 ? 2 : 3);
    }
  }
  function start() {
    if (s.mode !== 'start' && s.mode !== 'gameover') return false;
    startBest = Math.max(s.best, loadBest());
    Object.assign(s, initial(startBest), {mode:'playing'});
    nextId = lateralSpeed = jumpTime = bonus = lastChange = 0;
    nextSave = 2;
    lastFish = -Infinity;
    safeLane = 1;
    events.length = 0;
    // An easy introduction: collect, dodge or jump, then learn to sidestep.
    for (const x of [11, 17.1, 23.2]) spawn('fish', x, 1);
    gate(54, 0, [[1, 'crab']]);
    gate(81, 1, [[0, 'log']]);
    gate(108, 2, [[1, 'umbrella'], [0, 'crab']]);
    extend();
    emit('start');
    return true;
  }
  function restart() {
    saveBest();
    s.mode = 'start';
    return start();
  }
  function togglePause() {
    if (s.mode === 'playing') {
      s.mode = 'paused';
      saveBest();
      emit('pause');
    } else if (s.mode === 'paused') {
      s.mode = 'playing';
      emit('resume');
    } else return false;
    return true;
  }
  function move(dir) {
    if (s.mode !== 'playing' || !Number.isFinite(dir)) return false;
    const lane = clamp(s.lane + Math.sign(dir), 0, 2);
    if (lane === s.lane) return false;
    s.lane = lane;
    return true;
  }
  function jump() {
    if (s.mode !== 'playing' || s.airborne) return false;
    s.airborne = true;
    jumpTime = 0;
    emit('jump');
    return true;
  }
  function updateRider(dt) {
    // Critically damped steering, with bounded cross-lane speed on double taps.
    const target = LANES[s.lane];
    lateralSpeed = clamp(lateralSpeed + dt * (400 * (target - s.z) - 40 * lateralSpeed), -18, 18);
    s.z += dt * lateralSpeed;
    if (Math.abs(target - s.z) < .002 && Math.abs(lateralSpeed) < .05) {
      s.z = target;
      lateralSpeed = 0;
    }
    s.lean += (lateralSpeed * .019 - s.lean) * (1 - Math.exp(-dt * 23));
    if (s.airborne) {
      jumpTime += dt;
      const u = Math.min(1, jumpTime / HOP_DURATION);
      s.jumpY = 4 * 1.68 * u * (1 - u);
      s.pitch = .225 * Math.sin(2 * Math.PI * u) + .05 * Math.sin(Math.PI * u);
      if (u >= 1 - 1e-9) {
        s.jumpY = s.pitch = 0;
        s.airborne = false;
        emit('land');
      }
    }
  }
  function collect(e) {
    lastFish = s.time;
    s.fish++;
    s.boostTime = BOOST_DURATION;
    s.combo = Math.min(8, s.combo + 1);
    s.maxCombo = Math.max(s.maxCombo, s.combo);
    const points = 50 * s.combo;
    bonus += points;
    emit('fish', {x:e.x, y:e.y, z:e.z, combo:s.combo, points});
  }
  function simulate(dt) {
    s.time += dt;
    if (s.time - lastFish > 2.6) s.combo = 0;
    s.boostTime = Math.max(0, s.boostTime - dt);
    const base = START_SPEED + 12 * (1 - Math.exp(-s.time / 85));
    const boost = 4 * Math.min(1, s.boostTime / .65);
    s.speed += (base + boost - s.speed) * (1 - Math.exp(-dt * 10));
    const dx = dt * s.speed;
    s.distance += dx;
    updateRider(dt);
    let crash = null, kept = 0;
    for (const e of s.entities) {
      e.x -= dx;
      if (e.x < -12) continue;
      const dz = Math.abs(s.z - e.z), ax = Math.abs(e.x);
      if (e.kind === 'fish') {
        e.y = (e.high ? 4.18 : 1.39) + .33 * Math.sin(4.4 * s.time + e.phase);
        if (ax <= 1.22 && dz < 1.06 && e.y >= s.jumpY - .68 && e.y <= s.jumpY + 3.35) {
          collect(e);
          continue;
        }
      } else {
        const hit = HIT[e.kind];
        if (ax < hit.x && dz < hit.z && s.jumpY < hit.clearance) crash = e;
      }
      s.entities[kept++] = e;
    }
    s.entities.length = kept;
    s.score = Math.floor(s.distance * 2) + bonus;
    s.best = Math.max(s.best, s.score);
    s.newBest = s.score > startBest;
    if (crash) {
      s.mode = 'gameover';
      emit('crash', {kind:crash.kind, x:crash.x, y:s.jumpY + .8});
      saveBest();
    } else {
      extend();
      if (s.time >= nextSave) {
        nextSave = s.time + 2;
        saveBest();
      }
    }
  }
  function step(dt) {
    if (s.mode !== 'playing' || !Number.isFinite(dt) || dt <= 0) return;
    // Substeps prevent tunnelling through obstacles at high speed or low fps.
    const n = Math.ceil(dt * 120);
    for (let i = 0; i < n && s.mode === 'playing'; i++) simulate(dt / n);
  }
  return {state:s, start, restart, togglePause, move, jump, step, drainEvents};
}
