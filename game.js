(() => {
  "use strict";

  const canvas = document.getElementById("poolCanvas");
  const ctx = canvas.getContext("2d");
  const spinCanvas = document.getElementById("spinCanvas");
  const spinCtx = spinCanvas.getContext("2d");
  const shootButton = document.getElementById("shootButton");
  const resetButton = document.getElementById("resetButton");
  const rulesButton = document.getElementById("rulesButton");
  const rulesDialog = document.getElementById("rulesDialog");
  const endDialog = document.getElementById("endDialog");
  const newGameButton = document.getElementById("newGameButton");
  const statusText = document.getElementById("statusText");
  const powerFill = document.getElementById("powerMeterFill");
  const powerBadge = document.getElementById("powerPercent");
  const powerLabel = document.getElementById("pullPowerValue");
  const powerMeter = document.querySelector(".power-meter");
  const spinLabel = document.getElementById("spinLabel");
  const soundButton = document.getElementById("soundButton");
  const soundNote = document.getElementById("soundNote");

  const W = 1100;
  const H = 650;
  const TABLE = { left: 112, right: 988, top: 108, bottom: 542 };
  const MID_X = (TABLE.left + TABLE.right) / 2;
  const MID_Y = (TABLE.top + TABLE.bottom) / 2;
  const BALL_R = 11.5;
  const BALL_MASS = 1;
  const BALL_INERTIA = 0.4 * BALL_MASS * BALL_R * BALL_R;
  const BALL_RESTITUTION = 0.965;
  const BALL_FRICTION = 0.105;
  const RAIL_RESTITUTION = 0.87;
  const POCKETS = [
    { x: TABLE.left, y: TABLE.top, r: 19, label: "TL" },
    { x: MID_X, y: TABLE.top, r: 18, label: "TM" },
    { x: TABLE.right, y: TABLE.top, r: 19, label: "TR" },
    { x: TABLE.left, y: TABLE.bottom, r: 19, label: "BL" },
    { x: MID_X, y: TABLE.bottom, r: 18, label: "BM" },
    { x: TABLE.right, y: TABLE.bottom, r: 19, label: "BR" }
  ];

  const BALL_COLORS = {
    1: "#f4d329", 2: "#2869d6", 3: "#d73335", 4: "#7446c7",
    5: "#ef862b", 6: "#168b59", 7: "#7c293a", 8: "#17191e",
    9: "#f4d329", 10: "#2869d6", 11: "#d73335", 12: "#7446c7",
    13: "#ef862b", 14: "#168b59", 15: "#7c293a"
  };

  let soundEnabled = true;
  let audioContext = null;
  let lastCollisionSoundAt = 0;

  const state = {
    balls: [],
    hitEffects: [],
    cueBall: null,
    fallingBalls: [],
    turn: 0,
    groups: [null, null],
    scores: [0, 0],
    aimPoint: { x: 700, y: MID_Y },
    placePreview: { x: 315, y: MID_Y },
    strike: { x: 0, y: 0 },
    pull: { active: false, pointerId: null, origin: null, dir: null, distance: 0 },
    shotInProgress: false,
    pocketedThisShot: [],
    scratchThisShot: false,
    cueContactThisShot: false,
    shooter: 0,
    gameOver: false,
    winner: null,
    lastFrame: 0,
    pocketEffects: [],
    lastImpactEventAt: 0,
    status: "APUNTA · TIRA DEL TACO HACIA ATRÁS"
  };

  function audioReady() {
    if (!soundEnabled) return null;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!audioContext) audioContext = new AudioContextClass();
    if (audioContext.state === "suspended") audioContext.resume().catch(() => {});
    return audioContext;
  }

  function playTone(frequency, duration, volume, wave, sweepTo) {
    const audio = audioReady();
    if (!audio) return;
    const now = audio.currentTime;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = wave || "sine";
    oscillator.frequency.setValueAtTime(Math.max(25, frequency), now);
    if (sweepTo) oscillator.frequency.exponentialRampToValueAtTime(Math.max(25, sweepTo), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.015);
  }

  function recordImpact(x, y, strength, kind) {
    const now = performance.now();
    if (now - state.lastImpactEventAt < 45) return;
    state.lastImpactEventAt = now;
    state.hitEffects.push({
      x, y, life: 1,
      strength: Math.max(0.3, Math.min(1.5, strength)),
      kind: kind || "ball"
    });
    if (state.hitEffects.length > 18) state.hitEffects.shift();

    if (!soundEnabled || kind === "pocket") return;
    if (kind === "rail") {
      playTone(110 + Math.min(70, strength * 8), 0.075, 0.035, "triangle", 65);
    } else {
      if (now - lastCollisionSoundAt < 58) return;
      lastCollisionSoundAt = now;
      playTone(145 + Math.min(100, strength * 13), 0.052, 0.042, "sine", 72);
    }
  }

  function playCueSound(power) {
    playTone(165 + power * 0.8, 0.085, 0.045, "triangle", 52);
  }

  function playPocketSound(isCue) {
    if (isCue) {
      playTone(235, 0.16, 0.055, "sine", 48);
      return;
    }
    playTone(360, 0.13, 0.04, "sine", 92);
  }

  function makeBall(x, y, number, isCue) {
    return {
      x, y, vx: 0, vy: 0, number: number || 0, r: BALL_R,
      mass: BALL_MASS, inertia: BALL_INERTIA,
      color: isCue ? "#f8f8f2" : BALL_COLORS[number],
      cue: !!isCue,
      group: isCue ? "cue" : (number === 8 ? "eight" : number <= 7 ? "solid" : "stripe"),
      omega: 0,
      spinFollow: 0,
      spinSide: 0,
      spinDirX: 1,
      spinDirY: 0,
      spinTriggered: false,
      pocketed: false
    };
  }

  function rackBalls() {
    const rows = [
      [1],
      [9, 2],
      [3, 8, 10],
      [11, 4, 12, 5],
      [6, 13, 7, 14, 15]
    ];
    const balls = [];
    const spacingX = 22.65;
    const spacingY = 23.15;
    const apexX = 700;
    rows.forEach((row, rowIndex) => {
      row.forEach((number, columnIndex) => {
        const x = apexX + rowIndex * spacingX;
        const y = MID_Y + (columnIndex - rowIndex / 2) * spacingY;
        balls.push(makeBall(x, y, number, false));
      });
    });
    return balls;
  }

  function setStatus(message) {
    state.status = message;
    statusText.textContent = message;
  }

  function groupName(group) {
    return group === "solid" ? "LISAS 1–7" : group === "stripe" ? "RAYADAS 9–15" : "SIN GRUPO";
  }

  function updateHud() {
    document.getElementById("playerOne").classList.toggle("active", state.turn === 0);
    document.getElementById("playerTwo").classList.toggle("active", state.turn === 1);
    document.getElementById("turnLabel").textContent = "TURNO DE " + (state.turn === 0 ? "EMILY" : "MIKE");
    document.getElementById("playerOneScore").textContent = state.scores[0];
    document.getElementById("playerTwoScore").textContent = state.scores[1];
    document.getElementById("playerOneGroup").textContent = groupName(state.groups[0]);
    document.getElementById("playerTwoGroup").textContent = groupName(state.groups[1]);
  }

  function resetPowerMeter() {
    powerFill.style.width = "0%";
    powerBadge.textContent = "0%";
    powerLabel.textContent = "LISTO PARA APUNTAR";
    powerMeter.setAttribute("aria-valuenow", "0");
  }

  function resetGame() {
    state.cueBall = makeBall(315, MID_Y, 0, true);
    state.balls = [state.cueBall, ...rackBalls()];
    state.fallingBalls = [];
    state.turn = 0;
    state.groups = [null, null];
    state.scores = [0, 0];
    state.aimPoint = { x: 690, y: MID_Y };
    state.placePreview = { x: 315, y: MID_Y };
    state.strike = { x: 0, y: 0 };
    state.pull = { active: false, pointerId: null, origin: null, dir: null, distance: 0 };
    state.shotInProgress = false;
    state.pocketedThisShot = [];
    state.scratchThisShot = false;
    state.cueContactThisShot = false;
    state.gameOver = false;
    state.winner = null;
    state.pocketEffects = [];
    state.hitEffects = [];
    state.lastImpactEventAt = 0;
    setStatus("APUNTA · TIRA DEL TACO HACIA ATRÁS");
    resetPowerMeter();
    updateHud();
    if (endDialog.open) endDialog.close();
    shootButton.disabled = false;
    drawSpinSelector();
  }

  function pointerToTable(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / rect.width * W,
      y: (event.clientY - rect.top) / rect.height * H
    };
  }

  function isSpotFree(x, y) {
    const margin = BALL_R + 3;
    if (x < TABLE.left + margin || x > TABLE.right - margin ||
        y < TABLE.top + margin || y > TABLE.bottom - margin) return false;
    return state.balls.every(ball => ball.cue || Math.hypot(ball.x - x, ball.y - y) > BALL_R * 2 + 3);
  }

  function placeCueBall(point) {
    const x = Math.max(TABLE.left + BALL_R + 2, Math.min(TABLE.right - BALL_R - 2, point.x));
    const y = Math.max(TABLE.top + BALL_R + 2, Math.min(TABLE.bottom - BALL_R - 2, point.y));
    if (!isSpotFree(x, y)) {
      setStatus("ESE LUGAR ESTÁ OCUPADO · ELIGE OTRO");
      return false;
    }
    state.cueBall.x = x;
    state.cueBall.y = y;
    state.cueBall.vx = 0;
    state.cueBall.vy = 0;
    state.cueBall.omega = 0;
    state.cueBall.spinFollow = 0;
    state.cueBall.spinSide = 0;
    state.cueBall.spinTriggered = false;
    state.cueBall.pocketed = false;
    state.cueBall.inHand = false;
    if (!state.balls.includes(state.cueBall)) state.balls.push(state.cueBall);
    state.placePreview = { x, y };
    setStatus("BLANCA COLOCADA · PREPARA EL SIGUIENTE TIRO");
    return true;
  }

  function updatePowerMeter(distance) {
    const percent = Math.round(Math.min(100, Math.max(0, distance / 104 * 100)));
    powerFill.style.width = percent + "%";
    powerBadge.textContent = percent + "%";
    powerLabel.textContent = percent < 8 ? "AGARRA EL TACO PARA CARGAR" :
      percent < 36 ? "TIRO SUAVE" : percent < 72 ? "TIRO MEDIO" : "TIRO POTENTE";
    powerMeter.setAttribute("aria-valuenow", String(percent));
  }

  function shoot(power) {
    if (state.gameOver || state.shotInProgress || state.cueBall.inHand || !state.balls.includes(state.cueBall)) return;
    const dx = state.aimPoint.x - state.cueBall.x;
    const dy = state.aimPoint.y - state.cueBall.y;
    const length = Math.hypot(dx, dy);
    if (length < 8) return;

    const dirX = dx / length;
    const dirY = dy / length;
    const boundedPower = Math.max(8, Math.min(100, power));
    const speed = 2.15 + boundedPower * 0.122;
    const spinStrength = boundedPower / 100;
    state.cueBall.vx = dirX * speed;
    state.cueBall.vy = dirY * speed;
    state.cueBall.spinDirX = dirX;
    state.cueBall.spinDirY = dirY;
    state.cueBall.omega = state.strike.x * spinStrength * 0.19;
    state.cueBall.spinSide = state.strike.x * spinStrength;
    state.cueBall.spinFollow = -state.strike.y * spinStrength;
    state.cueBall.spinTriggered = false;
    playCueSound(boundedPower);

    state.pocketedThisShot = [];
    state.scratchThisShot = false;
    state.cueContactThisShot = false;
    state.shotInProgress = true;
    state.shooter = state.turn;
    state.pull.distance = 0;
    resetPowerMeter();
    setStatus("¡GOLPE! LAS BOLAS ESTÁN EN MOVIMIENTO");
    shootButton.disabled = true;
  }

  function pointSegmentDistance(point, a, b) {
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const lengthSq = abx * abx + aby * aby || 1;
    const t = Math.max(0, Math.min(1, ((point.x - a.x) * abx + (point.y - a.y) * aby) / lengthSq));
    const x = a.x + abx * t;
    const y = a.y + aby * t;
    return Math.hypot(point.x - x, point.y - y);
  }

  function cueStickSegment() {
    const dir = getAimDirection();
    const offsetX = state.strike.x * state.cueBall.r * 0.56;
    const offsetY = state.strike.y * state.cueBall.r * 0.56;
    return {
      a: { x: state.cueBall.x + offsetX - dir.x * 18, y: state.cueBall.y + offsetY - dir.y * 18 },
      b: { x: state.cueBall.x + offsetX - dir.x * 188, y: state.cueBall.y + offsetY - dir.y * 188 }
    };
  }

  function beginCuePull(event, point) {
    if (state.shotInProgress || state.gameOver || state.cueBall.inHand) return false;
    const segment = cueStickSegment();
    if (pointSegmentDistance(point, segment.a, segment.b) > 17) return false;
    const dir = getAimDirection();
    state.pull.active = true;
    state.pull.pointerId = event.pointerId;
    state.pull.origin = point;
    state.pull.dir = dir;
    state.pull.distance = 0;
    canvas.classList.add("pulling");
    canvas.setPointerCapture(event.pointerId);
    setStatus("TIRA DEL TACO HACIA ATRÁS...");
    return true;
  }

  function moveCuePull(point) {
    if (!state.pull.active || !state.pull.origin || !state.pull.dir) return;
    const dx = point.x - state.pull.origin.x;
    const dy = point.y - state.pull.origin.y;
    const projectedBack = -(dx * state.pull.dir.x + dy * state.pull.dir.y);
    state.pull.distance = Math.max(0, Math.min(104, projectedBack));
    updatePowerMeter(state.pull.distance);
  }

  function releaseCuePull(event) {
    if (!state.pull.active) return;
    if (state.pull.pointerId !== null && event.pointerId !== undefined &&
        state.pull.pointerId !== event.pointerId) return;
    const distance = state.pull.distance;
    state.pull.active = false;
    state.pull.pointerId = null;
    state.pull.origin = null;
    state.pull.dir = null;
    canvas.classList.remove("pulling");
    if (distance >= 7) {
      const power = 8 + (distance / 104) * 92;
      shoot(power);
    } else {
      resetPowerMeter();
      setStatus("POCA FUERZA · PUEDES VOLVER A TIRAR DEL TACO");
    }
    state.pull.distance = 0;
  }

  function pocketOpening(ball, side) {
    if (side === "top" || side === "bottom") {
      const yEdge = side === "top" ? TABLE.top : TABLE.bottom;
      return POCKETS.some(p => Math.abs(p.y - yEdge) < 1 && Math.abs(ball.x - p.x) < p.r + ball.r * 0.52);
    }
    const xEdge = side === "left" ? TABLE.left : TABLE.right;
    return POCKETS.some(p => Math.abs(p.x - xEdge) < 1 && Math.abs(ball.y - p.y) < p.r + ball.r * 0.52);
  }

  function pocketBall(ball, index, pocket) {
    if (ball.pocketed) return;
    ball.pocketed = true;
    ball.vx = 0;
    ball.vy = 0;
    ball.omega = 0;
    state.balls.splice(index, 1);
    if (ball.cue) state.scratchThisShot = true;
    else state.pocketedThisShot.push(ball);
    state.fallingBalls.push({ ball, pocket, progress: 0, duration: 23, startX: ball.x, startY: ball.y });
    state.pocketEffects.push({ x: pocket.x, y: pocket.y, life: 1, scale: 1 });
    playPocketSound(ball.cue);
    recordImpact(pocket.x, pocket.y, 0.45, "pocket");
  }

  function updateFallingBalls(dt) {
    for (let i = state.fallingBalls.length - 1; i >= 0; i--) {
      const fall = state.fallingBalls[i];
      fall.progress = Math.min(1, fall.progress + dt / fall.duration);
      if (fall.progress >= 1) {
        if (fall.ball.cue) {
          state.cueBall.inHand = true;
          state.cueReady = true;
          state.placePreview = { x: 315, y: MID_Y };
        }
        state.fallingBalls.splice(i, 1);
      }
    }
  }

  function resolveShot() {
    state.shotInProgress = false;
    const sunk = state.pocketedThisShot;
    const eightBall = sunk.some(ball => ball.number === 8);
    const shooter = state.shooter;
    const ownGroupBefore = state.groups[shooter];

    if (eightBall) {
      const ownGroup = state.groups[shooter];
      const ownBallsLeft = ownGroup ? state.balls.some(ball => ball.group === ownGroup) : true;
      state.winner = ownBallsLeft ? 1 - shooter : shooter;
      state.gameOver = true;
      state.turn = state.winner;
      updateHud();
      shootButton.disabled = true;
      document.getElementById("endTitle").textContent = state.winner === shooter ? "¡VICTORIA!" : "BOLA 8 PREMATURA";
      document.getElementById("endMessage").textContent = state.winner === shooter
        ? (shooter === 0 ? "Emily" : "Mike") + " ganó la partida. ¡Gran tiro!"
        : "La bola 8 entró antes de limpiar tu grupo. Gana " + (state.winner === 0 ? "Emily" : "Mike") + ".";
      endDialog.showModal();
      setStatus("PARTIDA TERMINADA");
      return;
    }

    if (!ownGroupBefore && sunk.length > 0) {
      const firstGroup = sunk.find(ball => ball.group === "solid" || ball.group === "stripe");
      if (firstGroup) {
        state.groups[shooter] = firstGroup.group;
        state.groups[1 - shooter] = firstGroup.group === "solid" ? "stripe" : "solid";
      }
    }

    const ownGroup = state.groups[shooter];
    const ownPocketed = sunk.some(ball => ball.group === ownGroup);
    state.scores[shooter] += sunk.filter(ball => ball.group === ownGroup).length;
    const foul = state.scratchThisShot || !state.cueContactThisShot;

    if (foul) {
      state.turn = 1 - shooter;
      setStatus(state.scratchThisShot
        ? "FALTA · LA BLANCA CAYÓ · COLOCA LA BLANCA"
        : "FALTA · NO HUBO CONTACTO · CAMBIO DE TURNO");
    } else if (ownPocketed) {
      state.turn = shooter;
      setStatus("¡BUENA! CONSERVAS EL TURNO");
    } else {
      state.turn = 1 - shooter;
      setStatus(sunk.length ? "CAMBIO DE TURNO" : "SIN BOLA EMBOCADA · CAMBIO DE TURNO");
    }
    updateHud();
    shootButton.disabled = false;
  }

  function resolveBallCollision(a, b) {
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    let distance = Math.hypot(dx, dy);
    const minDistance = a.r + b.r;
    if (distance >= minDistance) return false;

    if (distance < 0.0001) {
      dx = 0.001;
      dy = 0;
      distance = 0.001;
    }
    const nx = dx / distance;
    const ny = dy / distance;
    const tx = -ny;
    const ty = nx;
    const overlap = minDistance - distance;

    // Split positional correction prevents balls from remaining interpenetrated.
    const correction = Math.max(0, overlap - 0.015) * 0.52;
    a.x -= nx * correction;
    a.y -= ny * correction;
    b.x += nx * correction;
    b.y += ny * correction;

    const relativeNormal = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (relativeNormal >= 0) return true;

    const normalImpulse = -(1 + BALL_RESTITUTION) * relativeNormal / (1 / a.mass + 1 / b.mass);
    if (normalImpulse > 0.55) recordImpact((a.x + b.x) / 2, (a.y + b.y) / 2, normalImpulse, "ball");
    a.vx -= normalImpulse * nx / a.mass;
    a.vy -= normalImpulse * ny / a.mass;
    b.vx += normalImpulse * nx / b.mass;
    b.vy += normalImpulse * ny / b.mass;

    // Tangential impulse includes each ball's angular velocity (English).
    const relativeTangent =
      (b.vx - a.vx) * tx + (b.vy - a.vy) * ty -
      (a.omega + b.omega) * BALL_R;
    const tangentDenominator = 1 / a.mass + 1 / b.mass +
      BALL_R * BALL_R / a.inertia + BALL_R * BALL_R / b.inertia;
    let tangentImpulse = -relativeTangent / tangentDenominator;
    const maxTangentImpulse = BALL_FRICTION * normalImpulse;
    tangentImpulse = Math.max(-maxTangentImpulse, Math.min(maxTangentImpulse, tangentImpulse));

    a.vx -= tangentImpulse * tx / a.mass;
    a.vy -= tangentImpulse * ty / a.mass;
    b.vx += tangentImpulse * tx / b.mass;
    b.vy += tangentImpulse * ty / b.mass;
    a.omega -= BALL_R * tangentImpulse / a.inertia;
    b.omega -= BALL_R * tangentImpulse / b.inertia;

    // Follow/draw spin modifies the cue ball after its first object-ball contact.
    const cue = a.cue ? a : b.cue ? b : null;
    if (cue) {
      state.cueContactThisShot = true;
      if (!cue.spinTriggered) {
        const followImpulse = cue.spinFollow * 0.78;
        cue.vx += cue.spinDirX * followImpulse;
        cue.vy += cue.spinDirY * followImpulse;
        cue.spinTriggered = true;
      }
    }
    return true;
  }

  function applyRailCollision(ball, side) {
    const incomingSpeed = Math.hypot(ball.vx, ball.vy);
    if (side === "left") {
      ball.x = TABLE.left + ball.r;
      ball.vx = Math.abs(ball.vx) * RAIL_RESTITUTION;
      ball.vy += ball.omega * ball.r * 1.45;
    } else if (side === "right") {
      ball.x = TABLE.right - ball.r;
      ball.vx = -Math.abs(ball.vx) * RAIL_RESTITUTION;
      ball.vy -= ball.omega * ball.r * 1.45;
    } else if (side === "top") {
      ball.y = TABLE.top + ball.r;
      ball.vy = Math.abs(ball.vy) * RAIL_RESTITUTION;
      ball.vx -= ball.omega * ball.r * 1.45;
    } else if (side === "bottom") {
      ball.y = TABLE.bottom - ball.r;
      ball.vy = -Math.abs(ball.vy) * RAIL_RESTITUTION;
      ball.vx += ball.omega * ball.r * 1.45;
    }
    ball.omega *= 0.52;
    ball.spinSide *= 0.72;
    if (incomingSpeed > 0.75) recordImpact(ball.x, ball.y, incomingSpeed, "rail");
  }

  function physicsSubstep(dt) {
    for (let i = state.balls.length - 1; i >= 0; i--) {
      const ball = state.balls[i];
      if (ball.pocketed || (ball.cue && ball.inHand)) continue;

      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;

      let caught = false;
      for (const pocket of POCKETS) {
        const distance = Math.hypot(ball.x - pocket.x, ball.y - pocket.y);
        if (distance < pocket.r + ball.r * 0.75) {
          pocketBall(ball, i, pocket);
          caught = true;
          break;
        }
      }
      if (caught) continue;

      if (ball.x < TABLE.left + ball.r && !pocketOpening(ball, "left")) applyRailCollision(ball, "left");
      if (ball.x > TABLE.right - ball.r && !pocketOpening(ball, "right")) applyRailCollision(ball, "right");
      if (ball.y < TABLE.top + ball.r && !pocketOpening(ball, "top")) applyRailCollision(ball, "top");
      if (ball.y > TABLE.bottom - ball.r && !pocketOpening(ball, "bottom")) applyRailCollision(ball, "bottom");

      const speed = Math.hypot(ball.vx, ball.vy);
      if (speed > 0.12 && Math.abs(ball.spinSide) > 0.002) {
        const curve = ball.spinSide * speed * 0.0011 * dt;
        const oldVx = ball.vx;
        const oldVy = ball.vy;
        ball.vx += (-oldVy / speed) * curve;
        ball.vy += (oldVx / speed) * curve;
      }

      const rollFriction = Math.pow(0.9935, dt);
      ball.vx *= rollFriction;
      ball.vy *= rollFriction;
      ball.omega *= Math.pow(0.985, dt);
      ball.spinSide *= Math.pow(0.989, dt);
      ball.spinFollow *= Math.pow(0.985, dt);

      if (Math.hypot(ball.vx, ball.vy) < 0.026) {
        ball.vx = 0;
        ball.vy = 0;
      }
      if (Math.abs(ball.omega) < 0.0008) ball.omega = 0;
      if (Math.abs(ball.spinSide) < 0.003) ball.spinSide = 0;
    }

    // Two solver passes keep dense racks stable without visible overlap.
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < state.balls.length; i++) {
        const a = state.balls[i];
        if (a.cue && a.inHand) continue;
        for (let j = i + 1; j < state.balls.length; j++) {
          const b = state.balls[j];
          if (b.cue && b.inHand) continue;
          resolveBallCollision(a, b);
        }
      }
    }
  }

  function updatePhysics(dt) {
    updateFallingBalls(dt);
    if (!state.shotInProgress) return;
    const substeps = 2;
    const smallStep = dt / substeps;
    for (let i = 0; i < substeps; i++) physicsSubstep(smallStep);

    const moving = state.balls.some(ball => Math.hypot(ball.vx, ball.vy) > 0.055);
    if (!moving && state.fallingBalls.length === 0) {
      state.balls.forEach(ball => {
        ball.vx = 0;
        ball.vy = 0;
        if (Math.abs(ball.omega) < 0.02) ball.omega = 0;
      });
      resolveShot();
    }
  }

  function roundedRect(context, x, y, width, height, radius) {
    context.beginPath();
    context.roundRect(x, y, width, height, radius);
  }

  function drawBackground() {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#0d1a2b");
    bg.addColorStop(1, "#101d2c");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(MID_X, MID_Y, 80, MID_X, MID_Y, 690);
    glow.addColorStop(0, "rgba(39,72,91,.2)");
    glow.addColorStop(1, "rgba(2,8,16,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.globalAlpha = 0.14;
    for (let i = 0; i < 24; i++) {
      const y = 25 + i * 26;
      ctx.strokeStyle = i % 2 ? "#63768d" : "#162a40";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawWoodGrain() {
    ctx.save();
    ctx.globalAlpha = 0.2;
    for (let i = 0; i < 30; i++) {
      const y = 79 + i * 16;
      ctx.strokeStyle = i % 2 ? "#f3c879" : "#57331d";
      ctx.lineWidth = i % 3 === 0 ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(75 + Math.sin(i) * 4, y);
      ctx.bezierCurveTo(330, y + Math.sin(i * 2) * 3, 720, y - Math.cos(i) * 4, 1025, y + Math.sin(i) * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawRailOrnaments() {
    ctx.save();
    for (let x = 145, i = 0; x <= 955; x += 54, i++) {
      [83, 567].forEach(y => {
        ctx.fillStyle = "#59301d";
        ctx.beginPath();
        ctx.arc(x, y, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#dca657";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = i % 2 ? "#db9a4d" : "#f0c46f";
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255,238,188,.65)";
        ctx.beginPath();
        ctx.arc(x - 3, y - 4, 1.8, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    for (let y = 145; y <= 510; y += 48) {
      [83, 1017].forEach(x => {
        ctx.fillStyle = "#dba55b";
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#5f3822";
        ctx.lineWidth = 2;
        ctx.stroke();
      });
    }
    ctx.restore();
  }

  function drawPocket(pocket) {
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.9)";
    ctx.shadowBlur = 17;
    ctx.shadowOffsetY = 5;
    const outer = ctx.createRadialGradient(pocket.x - 4, pocket.y - 5, 2, pocket.x, pocket.y, pocket.r + 8);
    outer.addColorStop(0, "#070a0d");
    outer.addColorStop(.62, "#261b13");
    outer.addColorStop(.88, "#b17a3d");
    outer.addColorStop(1, "#3d2818");
    ctx.fillStyle = outer;
    ctx.beginPath();
    ctx.arc(pocket.x, pocket.y, pocket.r + 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    ctx.strokeStyle = "#d5a25e";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(pocket.x, pocket.y, pocket.r + 2, 0, Math.PI * 2);
    ctx.stroke();

    const hole = ctx.createRadialGradient(pocket.x - 5, pocket.y - 7, 1, pocket.x, pocket.y, pocket.r + 1);
    hole.addColorStop(0, "#010204");
    hole.addColorStop(.64, "#030507");
    hole.addColorStop(.86, "#0b0b0b");
    hole.addColorStop(1, "#21170f");
    ctx.fillStyle = hole;
    ctx.beginPath();
    ctx.arc(pocket.x, pocket.y, pocket.r - 1, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(255,226,177,.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(pocket.x - 1, pocket.y - 1, pocket.r - 4, Math.PI * 1.08, Math.PI * 1.85);
    ctx.stroke();
    ctx.restore();
  }

  function drawTable() {
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.62)";
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 18;
    const frame = ctx.createLinearGradient(0, 64, 0, 590);
    frame.addColorStop(0, "#f0c276");
    frame.addColorStop(.12, "#8a4e27");
    frame.addColorStop(.3, "#c48643");
    frame.addColorStop(.58, "#704020");
    frame.addColorStop(.83, "#d39a50");
    frame.addColorStop(1, "#4e2c1c");
    roundedRect(ctx, 55, 55, 990, 540, 31);
    ctx.fillStyle = frame;
    ctx.fill();
    ctx.restore();

    const border = ctx.createLinearGradient(0, 60, 0, 585);
    border.addColorStop(0, "#482816");
    border.addColorStop(.16, "#e3b46d");
    border.addColorStop(.35, "#71401f");
    border.addColorStop(.7, "#e2ab61");
    border.addColorStop(1, "#381f16");
    roundedRect(ctx, 68, 68, 964, 514, 25);
    ctx.fillStyle = border;
    ctx.fill();

    roundedRect(ctx, 79, 79, 942, 492, 19);
    const cushion = ctx.createLinearGradient(0, 80, 0, 570);
    cushion.addColorStop(0, "#1e542f");
    cushion.addColorStop(.14, "#0e3825");
    cushion.addColorStop(.5, "#164a2b");
    cushion.addColorStop(.86, "#0d3824");
    cushion.addColorStop(1, "#225b36");
    ctx.fillStyle = cushion;
    ctx.fill();

    drawWoodGrain();
    drawRailOrnaments();

    const felt = ctx.createLinearGradient(0, TABLE.top, 0, TABLE.bottom);
    felt.addColorStop(0, "#07934d");
    felt.addColorStop(.48, "#12b65f");
    felt.addColorStop(1, "#078d4a");
    roundedRect(ctx, TABLE.left - 1, TABLE.top - 1, TABLE.right - TABLE.left + 2, TABLE.bottom - TABLE.top + 2, 7);
    ctx.fillStyle = felt;
    ctx.fill();

    const feltGlow = ctx.createRadialGradient(510, 302, 20, 550, 320, 540);
    feltGlow.addColorStop(0, "rgba(95,255,159,.13)");
    feltGlow.addColorStop(1, "rgba(0,48,28,.18)");
    ctx.fillStyle = feltGlow;
    ctx.fillRect(TABLE.left, TABLE.top, TABLE.right - TABLE.left, TABLE.bottom - TABLE.top);

    ctx.save();
    ctx.globalAlpha = 0.07;
    for (let y = TABLE.top + 8; y < TABLE.bottom; y += 7) {
      ctx.strokeStyle = "#d9ffe4";
      ctx.lineWidth = .5;
      ctx.beginPath();
      ctx.moveTo(TABLE.left + 2, y);
      ctx.lineTo(TABLE.right - 2, y);
      ctx.stroke();
    }
    ctx.restore();

    // Diamonds on the rail make the table easier to read from above.
    for (let x = 180; x < 950; x += 95) {
      [91, 559].forEach(y => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = "#f1c778";
        ctx.fillRect(-4, -4, 8, 8);
        ctx.fillStyle = "rgba(79,43,23,.55)";
        ctx.fillRect(-2, -2, 4, 4);
        ctx.restore();
      });
    }
    POCKETS.forEach(drawPocket);
    ctx.strokeStyle = "rgba(240,190,112,.65)";
    ctx.lineWidth = 1.3;
    roundedRect(ctx, 88, 88, 924, 474, 15);
    ctx.stroke();
    ctx.restore();
  }

  function lighten(hex, amount) {
    const value = parseInt(hex.slice(1), 16);
    const r = Math.min(255, (value >> 16) + amount);
    const g = Math.min(255, ((value >> 8) & 255) + amount);
    const b = Math.min(255, (value & 255) + amount);
    return "rgb(" + r + "," + g + "," + b + ")";
  }

  function darken(hex, amount) {
    const value = parseInt(hex.slice(1), 16);
    const r = Math.max(0, (value >> 16) - amount);
    const g = Math.max(0, ((value >> 8) & 255) - amount);
    const b = Math.max(0, (value & 255) - amount);
    return "rgb(" + r + "," + g + "," + b + ")";
  }

  function drawBall(ball, ghost) {
    ctx.save();
    const r = ball.r;
    if (!ghost) {
      ctx.fillStyle = "rgba(0,0,0,.29)";
      ctx.beginPath();
      ctx.ellipse(ball.x + 3, ball.y + 5, r * 1.08, r * .76, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const gradient = ctx.createRadialGradient(ball.x - r * .38, ball.y - r * .48, r * .08, ball.x, ball.y, r * 1.18);
    gradient.addColorStop(0, "#ffffff");
    gradient.addColorStop(.18, ball.cue ? "#ffffff" : lighten(ball.color, 45));
    gradient.addColorStop(.58, ball.color);
    gradient.addColorStop(1, darken(ball.color, 65));
    ctx.globalAlpha = ghost ? .5 : 1;
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(255,255,255,.22)";
    ctx.lineWidth = .7;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, r - .35, 0, Math.PI * 2);
    ctx.stroke();

    if (!ball.cue && ball.number > 8) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, r - .4, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = "#f4f0df";
      ctx.fillRect(ball.x - r - 1, ball.y - r * .43, r * 2 + 2, r * .86);
      ctx.fillStyle = ball.color;
      ctx.globalAlpha = .28;
      ctx.fillRect(ball.x - r - 1, ball.y - r * .43, r * 2 + 2, 2);
      ctx.restore();
    }

    if (!ball.cue) {
      ctx.fillStyle = "#fbfaf1";
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, r * .43, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#17191d";
      ctx.font = "700 " + Math.max(5, r * .55) + "px Arial";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(ball.number), ball.x, ball.y + .25);
    } else {
      // The gold marker shows the selected contact point on the cue ball.
      const markerX = ball.x + state.strike.x * r * .56;
      const markerY = ball.y + state.strike.y * r * .56;
      ctx.strokeStyle = "rgba(74,55,24,.7)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(markerX, markerY, 3.3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#e6a944";
      ctx.beginPath();
      ctx.arc(markerX, markerY, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = ghost ? .45 : .72;
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.ellipse(ball.x - r * .36, ball.y - r * .45, r * .22, r * .12, -.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function getAimDirection() {
    const dx = state.aimPoint.x - state.cueBall.x;
    const dy = state.aimPoint.y - state.cueBall.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    return { x: dx / len, y: dy / len };
  }

  function findFirstTarget(dir) {
    const cue = state.cueBall;
    let best = null;
    let bestDistance = 420;
    for (const ball of state.balls) {
      if (ball.cue || ball.pocketed) continue;
      const rx = ball.x - cue.x;
      const ry = ball.y - cue.y;
      const along = rx * dir.x + ry * dir.y;
      const across = Math.abs(rx * dir.y - ry * dir.x);
      if (along <= 0 || across >= cue.r + ball.r) continue;
      const contact = along - Math.sqrt(Math.max(0, (cue.r + ball.r) ** 2 - across ** 2));
      if (contact > 0 && contact < bestDistance) {
        bestDistance = contact;
        best = { ball, distance: contact };
      }
    }
    return best;
  }

  function drawCueStick(dir) {
    const cue = state.cueBall;
    const pull = state.pull.distance;
    const gap = 17 + pull;
    const offsetX = state.strike.x * cue.r * 0.56;
    const offsetY = state.strike.y * cue.r * 0.56;
    const startX = cue.x + offsetX - dir.x * (192 + pull);
    const startY = cue.y + offsetY - dir.y * (192 + pull);
    const tipX = cue.x + offsetX - dir.x * (gap + 1);
    const tipY = cue.y + offsetY - dir.y * (gap + 1);
    const stick = ctx.createLinearGradient(startX, startY, tipX, tipY);
    stick.addColorStop(0, "#422719");
    stick.addColorStop(.16, "#d6a36a");
    stick.addColorStop(.45, "#9a6034");
    stick.addColorStop(.82, "#eac48c");
    stick.addColorStop(1, "#f5e4c2");
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(0,0,0,.5)";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(startX + 3, startY + 4);
    ctx.lineTo(tipX + 3, tipY + 4);
    ctx.stroke();
    ctx.strokeStyle = stick;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
    ctx.strokeStyle = "#e7e9e9";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX + dir.x * 7, tipY + dir.y * 7);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,229,177,.32)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(startX + dir.y * 2, startY - dir.x * 2);
    ctx.lineTo(tipX + dir.y * 2, tipY - dir.x * 2);
    ctx.stroke();
  }

  function tracePrediction(start, direction, ignoredBall, maxBounces, maxLength) {
    const segments = [];
    let origin = { x: start.x, y: start.y };
    const length = Math.hypot(direction.x, direction.y) || 1;
    let dir = { x: direction.x / length, y: direction.y / length };
    let ignored = ignoredBall;

    for (let bounce = 0; bounce <= maxBounces; bounce++) {
      let bestDistance = maxLength;
      let hitSide = null;
      let hitBall = null;

      if (dir.x > 0.00001) {
        const d = (TABLE.right - BALL_R - origin.x) / dir.x;
        if (d > 2 && d < bestDistance) { bestDistance = d; hitSide = "right"; }
      } else if (dir.x < -0.00001) {
        const d = (TABLE.left + BALL_R - origin.x) / dir.x;
        if (d > 2 && d < bestDistance) { bestDistance = d; hitSide = "left"; }
      }

      if (dir.y > 0.00001) {
        const d = (TABLE.bottom - BALL_R - origin.y) / dir.y;
        if (d > 2 && d < bestDistance) { bestDistance = d; hitSide = "bottom"; }
      } else if (dir.y < -0.00001) {
        const d = (TABLE.top + BALL_R - origin.y) / dir.y;
        if (d > 2 && d < bestDistance) { bestDistance = d; hitSide = "top"; }
      }

      for (const ball of state.balls) {
        if (ball === ignored || ball.cue || ball.pocketed || (ball.cue && ball.inHand)) continue;
        const rx = ball.x - origin.x;
        const ry = ball.y - origin.y;
        const along = rx * dir.x + ry * dir.y;
        if (along <= 0 || along > bestDistance) continue;
        const perpendicularSq = rx * rx + ry * ry - along * along;
        const radius = BALL_R * 2;
        if (perpendicularSq > radius * radius) continue;
        const distance = along - Math.sqrt(Math.max(0, radius * radius - perpendicularSq));
        if (distance > 2 && distance < bestDistance) {
          bestDistance = distance;
          hitBall = ball;
          hitSide = null;
        }
      }

      const finish = {
        x: origin.x + dir.x * bestDistance,
        y: origin.y + dir.y * bestDistance
      };
      const pocket = POCKETS.find(p => Math.hypot(finish.x - p.x, finish.y - p.y) < p.r + BALL_R * 0.72);
      segments.push({ from: origin, to: finish, side: hitSide, ball: hitBall, pocket });

      if (hitBall || pocket || !hitSide || bounce >= maxBounces) break;

      if (hitSide === "left" || hitSide === "right") dir.x *= -1;
      else dir.y *= -1;

      origin = { x: finish.x + dir.x * 2, y: finish.y + dir.y * 2 };
      ignored = null;
    }
    return segments;
  }

  function drawPredictionSegments(segments, color, width) {
    if (!segments.length) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width || 2;
    ctx.setLineDash([6, 6]);
    ctx.lineCap = "round";
    for (const segment of segments) {
      ctx.beginPath();
      ctx.moveTo(segment.from.x, segment.from.y);
      ctx.lineTo(segment.to.x, segment.to.y);
      ctx.stroke();

      if (segment.side) {
        ctx.setLineDash([]);
        ctx.globalAlpha = .8;
        ctx.beginPath();
        ctx.arc(segment.to.x, segment.to.y, 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.setLineDash([6, 6]);
      }
      if (segment.ball) {
        ctx.setLineDash([]);
        ctx.globalAlpha = .8;
        ctx.beginPath();
        ctx.arc(segment.to.x, segment.to.y, 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      if (segment.pocket) {
        ctx.setLineDash([]);
        ctx.globalAlpha = .7;
        ctx.beginPath();
        ctx.arc(segment.pocket.x, segment.pocket.y, segment.pocket.r + 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    const last = segments[segments.length - 1];
    const dx = last.to.x - last.from.x;
    const dy = last.to.y - last.from.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    const ux = dx / len;
    const uy = dy / len;
    const tip = last.to;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(tip.x - ux * 9 - uy * 4, tip.y - uy * 9 + ux * 4);
    ctx.lineTo(tip.x - ux * 9 + uy * 4, tip.y - uy * 9 - ux * 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawGhostContact(x, y) {
    ctx.save();
    ctx.strokeStyle = "rgba(111,220,194,.9)";
    ctx.fillStyle = "rgba(80,214,180,.10)";
    ctx.lineWidth = 1.8;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(x, y, BALL_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(x, y, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(140,255,224,.95)";
    ctx.fill();
    ctx.restore();
  }

  function drawAim() {
    if (state.shotInProgress || state.gameOver || state.cueBall.inHand || !state.balls.includes(state.cueBall)) return;
    const cue = state.cueBall;
    const dir = getAimDirection();
    const target = findFirstTarget(dir);

    ctx.save();
    if (!target) {
      const cuePath = tracePrediction(
        { x: cue.x + dir.x * 14, y: cue.y + dir.y * 14 },
        dir, cue, 1, 520
      );
      drawPredictionSegments(cuePath, "rgba(244,250,235,.86)", 1.7);
    } else {
      const object = target.ball;
      const nx = object.x - cue.x;
      const ny = object.y - cue.y;
      const norm = Math.max(1, Math.hypot(nx, ny));
      const odx = nx / norm;
      const ody = ny / norm;

      // White path: cue ball to the calculated collision point.
      const ghostX = object.x - odx * (cue.r + object.r + .3);
      const ghostY = object.y - ody * (cue.r + object.r + .3);
      ctx.strokeStyle = "rgba(244,250,235,.86)";
      ctx.lineWidth = 1.8;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.moveTo(cue.x + dir.x * 14, cue.y + dir.y * 14);
      ctx.lineTo(ghostX, ghostY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Ghost ball marks the exact centre position needed for a full hit.
      drawGhostContact(ghostX, ghostY);

      // Amber path predicts the object ball's direction and first cushion / object contact.
      const objectStart = {
        x: object.x + odx * (object.r + 2),
        y: object.y + ody * (object.r + 2)
      };
      const objectPath = tracePrediction(objectStart, { x: odx, y: ody }, object, 1, 520);
      drawPredictionSegments(objectPath, "rgba(239,190,105,.9)", 2.1);

      // A thin teal path shows the cue-ball's tangent path on a cut shot.
      const projection = dir.x * odx + dir.y * ody;
      const tangent = { x: dir.x - odx * projection, y: dir.y - ody * projection };
      const tangentLength = Math.hypot(tangent.x, tangent.y);
      if (tangentLength > .16) {
        tangent.x /= tangentLength;
        tangent.y /= tangentLength;
        const cuePath = tracePrediction(
          { x: ghostX + tangent.x * (BALL_R + 2), y: ghostY + tangent.y * (BALL_R + 2) },
          tangent, cue, 0, 180
        );
        drawPredictionSegments(cuePath, "rgba(103,214,194,.72)", 1.35);
      }

      ctx.fillStyle = "rgba(245,248,236,.9)";
      ctx.font = "800 9px Arial";
      ctx.textAlign = "center";
      ctx.fillText("CONTACTO", ghostX, ghostY - BALL_R - 9);
      ctx.fillStyle = "rgba(255,225,168,.92)";
      ctx.fillText("BOLA " + object.number, object.x, object.y - object.r - 13);
    }

    drawCueStick(dir);
    ctx.restore();
  }

  function drawHitEffects(dt) {
    for (let i = state.hitEffects.length - 1; i >= 0; i--) {
      const effect = state.hitEffects[i];
      effect.life -= dt * (effect.kind === "rail" ? .075 : .095);
      if (effect.life <= 0) {
        state.hitEffects.splice(i, 1);
        continue;
      }
      const radius = 3 + (1 - effect.life) * 13 * effect.strength;
      ctx.save();
      ctx.globalAlpha = effect.life * .62;
      ctx.strokeStyle = effect.kind === "rail" ? "#f5c77a" : "#f8f4db";
      ctx.lineWidth = 1 + effect.life * 1.3;
      ctx.beginPath();
      ctx.arc(effect.x, effect.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = effect.kind === "rail" ? "rgba(255,204,120,.6)" : "rgba(255,255,255,.75)";
      for (let spark = 0; spark < 4; spark++) {
        const angle = spark * Math.PI / 2 + (1 - effect.life) * .7;
        ctx.beginPath();
        ctx.arc(effect.x + Math.cos(angle) * radius, effect.y + Math.sin(angle) * radius, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawFallingBalls() {
    for (const fall of state.fallingBalls) {
      const p = fall.progress;
      const eased = p * p * (3 - 2 * p);
      const x = fall.startX + (fall.pocket.x - fall.startX) * eased;
      const y = fall.startY + (fall.pocket.y - fall.startY) * eased;
      const r = Math.max(1.2, fall.ball.r * (1 - p * .82));
      ctx.save();
      ctx.beginPath();
      ctx.arc(fall.pocket.x, fall.pocket.y, fall.pocket.r + 2, 0, Math.PI * 2);
      ctx.clip();
      const shadow = ctx.createRadialGradient(fall.pocket.x, fall.pocket.y, 2, fall.pocket.x, fall.pocket.y, fall.pocket.r);
      shadow.addColorStop(0, "rgba(0,0,0,.88)");
      shadow.addColorStop(1, "rgba(0,0,0,.12)");
      ctx.fillStyle = shadow;
      ctx.beginPath();
      ctx.arc(fall.pocket.x, fall.pocket.y, fall.pocket.r, 0, Math.PI * 2);
      ctx.fill();
      drawBall({ ...fall.ball, x, y, r }, false);
      ctx.restore();
    }
  }

  function drawPocketEffects(dt) {
    for (let i = state.pocketEffects.length - 1; i >= 0; i--) {
      const effect = state.pocketEffects[i];
      effect.life -= dt * .025;
      if (effect.life <= 0) {
        state.pocketEffects.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = effect.life * .38;
      ctx.strokeStyle = "#ffe0a1";
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.arc(effect.x, effect.y, 17 + (1 - effect.life) * 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawCueBallInHand() {
    if (!state.cueBall.inHand) return;
    const preview = state.placePreview;
    const ghost = { x: preview.x, y: preview.y, r: BALL_R, color: "#f8f8f2", cue: true, number: 0 };
    ctx.save();
    ctx.strokeStyle = isSpotFree(preview.x, preview.y) ? "rgba(110,255,174,.7)" : "rgba(255,112,112,.8)";
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.arc(preview.x, preview.y, BALL_R + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    drawBall(ghost, true);
    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,.9)";
    ctx.font = "700 11px Arial";
    ctx.textAlign = "center";
    ctx.fillText("COLOCA LA BLANCA", preview.x, preview.y - 24);
    ctx.restore();
  }

  function drawTableLabel() {
    ctx.save();
    ctx.fillStyle = "rgba(240,215,164,.72)";
    ctx.font = "800 10px Arial";
    ctx.textAlign = "center";
    ctx.letterSpacing = "2px";
    ctx.fillText("POOL 8  •  BOLA LOCA", MID_X, 625);
    ctx.restore();
  }

  function render(dt) {
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    drawBackground();
    drawTable();
    drawAim();
    state.balls.forEach(ball => drawBall(ball, false));
    drawCueBallInHand();
    drawFallingBalls();
    drawPocketEffects(dt);
    drawHitEffects(dt);
    drawTableLabel();
  }

  function strikeDescription() {
    const { x, y } = state.strike;
    const parts = [];
    if (y < -0.22) parts.push("ALTO · FOLLOW");
    if (y > 0.22) parts.push("BAJO · DRAW");
    if (x < -0.22) parts.push("IZQUIERDA");
    if (x > 0.22) parts.push("DERECHA");
    return parts.length ? parts.join(" · ") : "CENTRO";
  }

  function drawSpinSelector() {
    const rect = spinCanvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = 164;
    spinCanvas.width = Math.max(1, Math.round((rect.width || size) * dpr));
    spinCanvas.height = Math.max(1, Math.round((rect.height || size) * dpr));
    spinCtx.setTransform(spinCanvas.width / size, 0, 0, spinCanvas.height / size, 0, 0);
    spinCtx.clearRect(0, 0, size, size);

    const cx = size / 2;
    const cy = size / 2;
    const radius = 61;

    const pad = spinCtx.createRadialGradient(cx - 16, cy - 20, 5, cx, cy, 82);
    pad.addColorStop(0, "#2b405b");
    pad.addColorStop(1, "#0b1422");
    spinCtx.fillStyle = pad;
    spinCtx.beginPath();
    spinCtx.arc(cx, cy, 79, 0, Math.PI * 2);
    spinCtx.fill();

    const sphere = spinCtx.createRadialGradient(cx - 21, cy - 26, 6, cx + 3, cy + 5, radius);
    sphere.addColorStop(0, "#ffffff");
    sphere.addColorStop(.58, "#f0f0e8");
    sphere.addColorStop(.84, "#c9d0d4");
    sphere.addColorStop(1, "#626f7b");
    spinCtx.fillStyle = sphere;
    spinCtx.beginPath();
    spinCtx.arc(cx, cy, radius, 0, Math.PI * 2);
    spinCtx.fill();

    spinCtx.strokeStyle = "rgba(55,72,91,.28)";
    spinCtx.lineWidth = 1;
    spinCtx.beginPath();
    spinCtx.arc(cx, cy, radius - 9, 0, Math.PI * 2);
    spinCtx.stroke();

    spinCtx.strokeStyle = "rgba(54,69,84,.25)";
    spinCtx.setLineDash([3, 4]);
    spinCtx.beginPath();
    spinCtx.moveTo(cx - radius + 7, cy);
    spinCtx.lineTo(cx + radius - 7, cy);
    spinCtx.moveTo(cx, cy - radius + 7);
    spinCtx.lineTo(cx, cy + radius - 7);
    spinCtx.stroke();
    spinCtx.setLineDash([]);

    spinCtx.fillStyle = "rgba(43,56,72,.55)";
    spinCtx.font = "800 8px Arial";
    spinCtx.textAlign = "center";
    spinCtx.fillText("ALTO", cx, cy - radius + 9);
    spinCtx.fillText("BAJO", cx, cy + radius - 4);
    spinCtx.fillText("IZQ", cx - radius + 12, cy + 3);
    spinCtx.fillText("DER", cx + radius - 12, cy + 3);

    const markerX = cx + state.strike.x * 45;
    const markerY = cy + state.strike.y * 45;
    spinCtx.strokeStyle = "rgba(31,41,54,.38)";
    spinCtx.lineWidth = 2;
    spinCtx.beginPath();
    spinCtx.moveTo(cx, cy);
    spinCtx.lineTo(markerX, markerY);
    spinCtx.stroke();

    spinCtx.shadowColor = "rgba(0,0,0,.35)";
    spinCtx.shadowBlur = 7;
    spinCtx.fillStyle = "#d49a42";
    spinCtx.beginPath();
    spinCtx.arc(markerX, markerY, 7, 0, Math.PI * 2);
    spinCtx.fill();
    spinCtx.shadowBlur = 0;
    spinCtx.strokeStyle = "#fff4d7";
    spinCtx.lineWidth = 2;
    spinCtx.beginPath();
    spinCtx.arc(markerX, markerY, 7, 0, Math.PI * 2);
    spinCtx.stroke();
    spinCtx.fillStyle = "#fff";
    spinCtx.beginPath();
    spinCtx.arc(markerX - 2, markerY - 2, 1.8, 0, Math.PI * 2);
    spinCtx.fill();

    spinLabel.textContent = strikeDescription();
  }

  function spinPointer(event) {
    const rect = spinCanvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width * 164 - 82;
    const y = (event.clientY - rect.top) / rect.height * 164 - 82;
    const max = 45;
    let nx = x / max;
    let ny = y / max;
    const length = Math.hypot(nx, ny);
    if (length > .78) {
      nx = nx / length * .78;
      ny = ny / length * .78;
    }
    state.strike = { x: nx, y: ny };
    drawSpinSelector();
  }

  let spinDragging = false;
  spinCanvas.addEventListener("pointerdown", event => {
    spinDragging = true;
    spinCanvas.setPointerCapture(event.pointerId);
    spinPointer(event);
  });
  spinCanvas.addEventListener("pointermove", event => {
    if (spinDragging) spinPointer(event);
  });
  spinCanvas.addEventListener("pointerup", () => { spinDragging = false; });
  spinCanvas.addEventListener("pointercancel", () => { spinDragging = false; });

  canvas.addEventListener("pointermove", event => {
    const point = pointerToTable(event);
    if (state.pull.active && state.pull.pointerId === event.pointerId) {
      moveCuePull(point);
      return;
    }
    if (state.cueBall.inHand) {
      state.placePreview = {
        x: Math.max(TABLE.left + BALL_R + 2, Math.min(TABLE.right - BALL_R - 2, point.x)),
        y: Math.max(TABLE.top + BALL_R + 2, Math.min(TABLE.bottom - BALL_R - 2, point.y))
      };
    } else if (!state.shotInProgress && !state.gameOver) {
      state.aimPoint = point;
    }
  });

  canvas.addEventListener("pointerdown", event => {
    audioReady();
    const point = pointerToTable(event);
    if (state.cueBall.inHand) {
      if (placeCueBall(point)) {
        state.cueReady = false;
        resetPowerMeter();
      }
      return;
    }
    if (beginCuePull(event, point)) return;
    if (!state.shotInProgress && !state.gameOver) state.aimPoint = point;
  });

  canvas.addEventListener("pointerup", releaseCuePull);
  canvas.addEventListener("pointercancel", releaseCuePull);
  canvas.addEventListener("lostpointercapture", () => {
    if (state.pull.active) releaseCuePull({ pointerId: state.pull.pointerId });
  });

  soundButton.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    soundButton.setAttribute("aria-pressed", soundEnabled ? "true" : "false");
    soundButton.setAttribute("aria-label", soundEnabled ? "Silenciar sonidos" : "Activar sonidos");
    soundButton.textContent = soundEnabled ? "♪" : "♫";
    soundNote.textContent = soundEnabled ? "SONIDO ACTIVADO" : "SONIDO DESACTIVADO";
    soundNote.style.color = soundEnabled ? "#5ed99b" : "#8796aa";
    if (soundEnabled) {
      audioReady();
      playTone(520, 0.055, 0.025, "sine", 680);
    }
  });

  shootButton.addEventListener("click", () => shoot(54));
  resetButton.addEventListener("click", resetGame);
  rulesButton.addEventListener("click", () => rulesDialog.showModal());
  newGameButton.addEventListener("click", event => {
    event.preventDefault();
    resetGame();
  });

  window.addEventListener("keydown", event => {
    if (event.code === "Space") {
      event.preventDefault();
      shoot(54);
    } else if (event.key.toLowerCase() === "r") {
      resetGame();
    }
  });

  function resizeCanvases() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    drawSpinSelector();
  }

  function frame(timestamp) {
    const delta = state.lastFrame ? Math.min((timestamp - state.lastFrame) / 16.667, 2.5) : 1;
    state.lastFrame = timestamp;
    updatePhysics(delta);
    render(delta);
    requestAnimationFrame(frame);
  }

  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(resizeCanvases);
    observer.observe(canvas);
    observer.observe(spinCanvas);
  } else {
    window.addEventListener("resize", resizeCanvases);
  }

  resizeCanvases();
  resetGame();
  requestAnimationFrame(frame);
})();