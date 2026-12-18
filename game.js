(() => {
  "use strict";

  const canvas = document.getElementById("poolCanvas");
  const ctx = canvas.getContext("2d");
  const powerRange = document.getElementById("powerRange");
  const powerValue = document.getElementById("powerValue");
  const shootButton = document.getElementById("shootButton");
  const resetButton = document.getElementById("resetButton");
  const rulesButton = document.getElementById("rulesButton");
  const rulesDialog = document.getElementById("rulesDialog");
  const endDialog = document.getElementById("endDialog");
  const newGameButton = document.getElementById("newGameButton");
  const statusText = document.getElementById("statusText");

  const W = 1100;
  const H = 650;
  const TABLE = { left: 112, right: 988, top: 108, bottom: 542 };
  const MID_X = (TABLE.left + TABLE.right) / 2;
  const MID_Y = (TABLE.top + TABLE.bottom) / 2;
  const BALL_R = 11.5;
  const POCKETS = [
    { x: TABLE.left, y: TABLE.top, r: 21 },
    { x: MID_X, y: TABLE.top, r: 19 },
    { x: TABLE.right, y: TABLE.top, r: 21 },
    { x: TABLE.left, y: TABLE.bottom, r: 21 },
    { x: MID_X, y: TABLE.bottom, r: 19 },
    { x: TABLE.right, y: TABLE.bottom, r: 21 }
  ];

  const BALL_COLORS = {
    1: "#f4d329", 2: "#2869d6", 3: "#d73335", 4: "#7446c7",
    5: "#ef862b", 6: "#168b59", 7: "#7c293a", 8: "#17191e",
    9: "#f4d329", 10: "#2869d6", 11: "#d73335", 12: "#7446c7",
    13: "#ef862b", 14: "#168b59", 15: "#7c293a"
  };

  let justPlacedCueBall = false;

  const state = {
    balls: [],
    cueBall: null,
    turn: 0,
    groups: [null, null],
    scores: [0, 0],
    aimPoint: { x: 700, y: MID_Y },
    placePreview: { x: 300, y: MID_Y },
    power: 62,
    shotInProgress: false,
    pocketedThisShot: [],
    scratchThisShot: false,
    gameOver: false,
    winner: null,
    lastFrame: 0,
    pocketEffects: [],
    status: "APUNTA Y REALIZA TU TIRO"
  };

  function makeBall(x, y, number, isCue) {
    return {
      x, y, vx: 0, vy: 0, number: number || 0,
      r: BALL_R, color: isCue ? "#f8f8f2" : BALL_COLORS[number],
      cue: !!isCue, group: isCue ? "cue" : (number === 8 ? "eight" : number <= 7 ? "solid" : "stripe"),
      pocketed: false
    };
  }

  function rackBalls() {
    const balls = [];
    const rows = [
      [1],
      [9, 2],
      [3, 8, 10],
      [11, 4, 12, 5],
      [6, 13, 7, 14, 15]
    ];
    const spacingX = 22.4;
    const spacingY = 23.1;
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

  function resetGame() {
    state.cueBall = makeBall(315, MID_Y, 0, true);
    state.balls = [state.cueBall, ...rackBalls()];
    state.turn = 0;
    state.groups = [null, null];
    state.scores = [0, 0];
    state.aimPoint = { x: 690, y: MID_Y };
    state.placePreview = { x: 315, y: MID_Y };
    state.shotInProgress = false;
    state.pocketedThisShot = [];
    state.scratchThisShot = false;
    state.gameOver = false;
    state.winner = null;
    state.pocketEffects = [];
    setStatus("APUNTA Y REALIZA TU TIRO");
    updateHud();
    if (endDialog.open) endDialog.close();
    shootButton.disabled = false;
  }

  function updateHud() {
    const playerOne = document.getElementById("playerOne");
    const playerTwo = document.getElementById("playerTwo");
    playerOne.classList.toggle("active", state.turn === 0);
    playerTwo.classList.toggle("active", state.turn === 1);
    document.getElementById("turnLabel").textContent = "TURNO DE " + (state.turn === 0 ? "EMILY" : "MIKE");
    document.getElementById("playerOneScore").textContent = state.scores[0];
    document.getElementById("playerTwoScore").textContent = state.scores[1];
    const label = group => group === "solid" ? "LISAS 1–7" : group === "stripe" ? "RAYADAS 9–15" : "SIN GRUPO";
    document.getElementById("playerOneGroup").textContent = label(state.groups[0]);
    document.getElementById("playerTwoGroup").textContent = label(state.groups[1]);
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
      return;
    }
    state.cueBall.x = x;
    state.cueBall.y = y;
    state.cueBall.vx = 0;
    state.cueBall.vy = 0;
    state.placePreview = { x, y };
    state.cueBall.inHand = false;
    setStatus("BLANCA COLOCADA · PREPARA TU TIRO");
  }

  function shoot() {
    if (state.gameOver || state.shotInProgress || state.cueBall.inHand) return;
    const dx = state.aimPoint.x - state.cueBall.x;
    const dy = state.aimPoint.y - state.cueBall.y;
    const length = Math.hypot(dx, dy);
    if (length < 8) return;
    const speed = 2.4 + state.power * 0.115;
    state.cueBall.vx = dx / length * speed;
    state.cueBall.vy = dy / length * speed;
    state.pocketedThisShot = [];
    state.scratchThisShot = false;
    state.shotInProgress = true;
    state.shooter = state.turn;
    setStatus("TIRO EN MOVIMIENTO...");
    shootButton.disabled = true;
  }

  function isPocketOpening(ball, side) {
    const x = ball.x;
    const y = ball.y;
    if (side === "left" || side === "right") {
      return Math.abs(y - TABLE.top) < 25 || Math.abs(y - TABLE.bottom) < 25;
    }
    return Math.abs(x - TABLE.left) < 25 ||
      Math.abs(x - TABLE.right) < 25 ||
      Math.abs(x - MID_X) < 24;
  }

  function pocketBall(ball, index) {
    if (ball.cue) {
      state.scratchThisShot = true;
      state.cueBall.inHand = true;
      state.placePreview = { x: 315, y: MID_Y };
      ball.vx = 0;
      ball.vy = 0;
    } else {
      state.pocketedThisShot.push(ball);
      state.pocketEffects.push({ x: ball.x, y: ball.y, life: 1 });
      state.balls.splice(index, 1);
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
      const firstGroup = sunk[0].group;
      state.groups[shooter] = firstGroup;
      state.groups[1 - shooter] = firstGroup === "solid" ? "stripe" : "solid";
    }

    const ownGroup = state.groups[shooter];
    const ownPocketed = sunk.some(ball => ball.group === ownGroup);
    state.scores[shooter] += sunk.filter(ball => ball.group === ownGroup).length;

    if (state.scratchThisShot) {
      state.turn = 1 - shooter;
      setStatus("FALTA · COLOCA LA BLANCA PARA CONTINUAR");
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

  function updatePhysics(step) {
    if (!state.shotInProgress) return;

    for (let i = state.balls.length - 1; i >= 0; i--) {
      const ball = state.balls[i];
      if (ball.cue && ball.inHand) continue;
      ball.x += ball.vx * step;
      ball.y += ball.vy * step;

      let pocketed = false;
      for (const pocket of POCKETS) {
        if (Math.hypot(ball.x - pocket.x, ball.y - pocket.y) < pocket.r + BALL_R * 0.6) {
          pocketBall(ball, i);
          pocketed = true;
          break;
        }
      }
      if (pocketed) continue;

      const leftOpen = isPocketOpening(ball, "left");
      const rightOpen = isPocketOpening(ball, "right");
      const topOpen = isPocketOpening(ball, "top");
      const bottomOpen = isPocketOpening(ball, "bottom");

      if (ball.x < TABLE.left + ball.r && !leftOpen) {
        ball.x = TABLE.left + ball.r;
        ball.vx = Math.abs(ball.vx) * 0.88;
      }
      if (ball.x > TABLE.right - ball.r && !rightOpen) {
        ball.x = TABLE.right - ball.r;
        ball.vx = -Math.abs(ball.vx) * 0.88;
      }
      if (ball.y < TABLE.top + ball.r && !topOpen) {
        ball.y = TABLE.top + ball.r;
        ball.vy = Math.abs(ball.vy) * 0.88;
      }
      if (ball.y > TABLE.bottom - ball.r && !bottomOpen) {
        ball.y = TABLE.bottom - ball.r;
        ball.vy = -Math.abs(ball.vy) * 0.88;
      }

      const friction = Math.pow(0.985, step);
      ball.vx *= friction;
      ball.vy *= friction;
      if (Math.abs(ball.vx) < 0.035) ball.vx = 0;
      if (Math.abs(ball.vy) < 0.035) ball.vy = 0;
    }

    for (let i = 0; i < state.balls.length; i++) {
      const a = state.balls[i];
      for (let j = i + 1; j < state.balls.length; j++) {
        const b = state.balls[j];
        if ((a.cue && a.inHand) || (b.cue && b.inHand)) continue;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let distance = Math.hypot(dx, dy);
        const minDistance = a.r + b.r;
        if (distance >= minDistance) continue;
        if (distance < 0.001) {
          dx = 0.01;
          dy = 0;
          distance = 0.01;
        }
        const nx = dx / distance;
        const ny = dy / distance;
        const overlap = minDistance - distance;
        a.x -= nx * overlap * 0.5;
        a.y -= ny * overlap * 0.5;
        b.x += nx * overlap * 0.5;
        b.y += ny * overlap * 0.5;

        const relativeVelocity = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (relativeVelocity < 0) {
          const impulse = -(1 + 0.965) * relativeVelocity / 2;
          a.vx -= impulse * nx;
          a.vy -= impulse * ny;
          b.vx += impulse * nx;
          b.vy += impulse * ny;
        }
      }
    }

    const moving = state.balls.some(ball => !(ball.cue && ball.inHand) && Math.hypot(ball.vx, ball.vy) > 0.08);
    if (!moving) {
      state.balls.forEach(ball => { ball.vx = 0; ball.vy = 0; });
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
    const centers = [];
    for (let x = 145; x <= 955; x += 54) centers.push(x);
    centers.forEach((x, i) => {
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
    });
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
    ctx.shadowColor = "rgba(0,0,0,.85)";
    ctx.shadowBlur = 13;
    ctx.shadowOffsetY = 5;
    const outer = ctx.createRadialGradient(pocket.x - 4, pocket.y - 5, 3, pocket.x, pocket.y, pocket.r + 5);
    outer.addColorStop(0, "#0a0d12");
    outer.addColorStop(.65, "#201710");
    outer.addColorStop(1, "#080c12");
    ctx.fillStyle = outer;
    ctx.beginPath();
    ctx.arc(pocket.x, pocket.y, pocket.r + 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = "#c58b47";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(pocket.x, pocket.y, pocket.r + 2, 0, Math.PI * 2);
    ctx.stroke();
    const hole = ctx.createRadialGradient(pocket.x - 4, pocket.y - 6, 1, pocket.x, pocket.y, pocket.r);
    hole.addColorStop(0, "#020407");
    hole.addColorStop(.72, "#080b0f");
    hole.addColorStop(1, "#16130f");
    ctx.fillStyle = hole;
    ctx.beginPath();
    ctx.arc(pocket.x, pocket.y, pocket.r - 1, 0, Math.PI * 2);
    ctx.fill();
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

    // Side sights set into the wooden rails.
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

    // Fine gold inlay around the cushion.
    ctx.strokeStyle = "rgba(240,190,112,.65)";
    ctx.lineWidth = 1.3;
    roundedRect(ctx, 88, 88, 924, 474, 15);
    ctx.stroke();
    ctx.restore();
  }

  function drawBall(ball, ghost) {
    ctx.save();
    const r = ball.r;
    if (!ghost) {
      ctx.fillStyle = "rgba(0,0,0,.25)";
      ctx.beginPath();
      ctx.ellipse(ball.x + 3, ball.y + 5, r * 1.06, r * .76, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const gradient = ctx.createRadialGradient(ball.x - r * .38, ball.y - r * .48, r * .08, ball.x, ball.y, r * 1.18);
    gradient.addColorStop(0, "#ffffff");
    gradient.addColorStop(.18, ball.cue ? "#ffffff" : lighten(ball.color, 45));
    gradient.addColorStop(.58, ball.color);
    gradient.addColorStop(1, darken(ball.color, 65));
    ctx.globalAlpha = ghost ? .52 : 1;
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, r, 0, Math.PI * 2);
    ctx.fill();

    if (!ball.cue && ball.number > 8) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, r - .4, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = "#f4f0df";
      ctx.fillRect(ball.x - r - 1, ball.y - r * .42, r * 2 + 2, r * .84);
      ctx.fillStyle = ball.color;
      ctx.globalAlpha = .33;
      ctx.fillRect(ball.x - r - 1, ball.y - r * .42, r * 2 + 2, 2);
      ctx.restore();
    }

    if (!ball.cue) {
      ctx.fillStyle = "#fbfaf1";
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, 5.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#17191d";
      ctx.font = "700 6.2px Arial";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(ball.number), ball.x, ball.y + .25);
    } else {
      ctx.fillStyle = "rgba(80,95,100,.26)";
      ctx.beginPath();
      ctx.arc(ball.x + 2, ball.y + 1, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = ghost ? .5 : .75;
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.ellipse(ball.x - r * .36, ball.y - r * .45, r * .22, r * .12, -.5, 0, Math.PI * 2);
    ctx.fill();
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

  function getAimDirection() {
    const dx = state.aimPoint.x - state.cueBall.x;
    const dy = state.aimPoint.y - state.cueBall.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    return { x: dx / len, y: dy / len };
  }

  function drawAim() {
    if (state.shotInProgress || state.gameOver || state.cueBall.inHand) return;
    const cue = state.cueBall;
    const dir = getAimDirection();
    let length = 390;

    for (const ball of state.balls) {
      if (ball.cue) continue;
      const rx = ball.x - cue.x;
      const ry = ball.y - cue.y;
      const along = rx * dir.x + ry * dir.y;
      const across = Math.abs(rx * dir.y - ry * dir.x);
      if (along > 0 && across < BALL_R * 2) {
        const hitDistance = along - Math.sqrt(Math.max(0, BALL_R * BALL_R * 4 - across * across));
        length = Math.min(length, hitDistance);
      }
    }

    ctx.save();
    ctx.setLineDash([8, 9]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(245,249,226,.8)";
    ctx.beginPath();
    ctx.moveTo(cue.x + dir.x * 14, cue.y + dir.y * 14);
    ctx.lineTo(cue.x + dir.x * Math.max(20, length), cue.y + dir.y * Math.max(20, length));
    ctx.stroke();
    ctx.setLineDash([]);
    const endX = cue.x + dir.x * length;
    const endY = cue.y + dir.y * length;
    ctx.fillStyle = "rgba(255,255,255,.85)";
    ctx.beginPath();
    ctx.arc(endX, endY, 3, 0, Math.PI * 2);
    ctx.fill();

    // Cue stick sits behind the cue ball, aligned to the chosen direction.
    const startX = cue.x - dir.x * (42 + state.power * .32);
    const startY = cue.y - dir.y * (42 + state.power * .32);
    const endStickX = cue.x - dir.x * 19;
    const endStickY = cue.y - dir.y * 19;
    const stick = ctx.createLinearGradient(startX, startY, endStickX, endStickY);
    stick.addColorStop(0, "#462719");
    stick.addColorStop(.16, "#d6a36a");
    stick.addColorStop(.45, "#9a6034");
    stick.addColorStop(.82, "#eac48c");
    stick.addColorStop(1, "#f5e4c2");
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(0,0,0,.42)";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(startX + 2, startY + 3);
    ctx.lineTo(endStickX + 2, endStickY + 3);
    ctx.stroke();
    ctx.strokeStyle = stick;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endStickX, endStickY);
    ctx.stroke();
    ctx.strokeStyle = "#eee9d9";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(endStickX, endStickY);
    ctx.lineTo(cue.x - dir.x * 15, cue.y - dir.y * 15);
    ctx.stroke();
    ctx.restore();
  }

  function drawPocketEffects(step) {
    for (let i = state.pocketEffects.length - 1; i >= 0; i--) {
      const effect = state.pocketEffects[i];
      effect.life -= step * .035;
      if (effect.life <= 0) {
        state.pocketEffects.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = effect.life * .55;
      ctx.strokeStyle = "#ffe0a1";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(effect.x, effect.y, 13 + (1 - effect.life) * 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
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

  function render(step) {
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    drawBackground();
    drawTable();
    drawAim();
    state.balls.forEach(ball => { if (!(ball.cue && ball.inHand)) drawBall(ball, false); });

    if (state.cueBall.inHand) {
      const preview = state.placePreview;
      const ghost = { x: preview.x, y: preview.y, r: BALL_R, color: "#f8f8f2", cue: true, number: 0 };
      ctx.save();
      ctx.strokeStyle = "rgba(255,255,255,.45)";
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.arc(preview.x, preview.y, BALL_R + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      drawBall(ghost, true);
      ctx.save();
      ctx.fillStyle = "rgba(255,255,255,.88)";
      ctx.font = "700 11px Arial";
      ctx.textAlign = "center";
      ctx.fillText("COLOCA LA BLANCA", preview.x, preview.y - 23);
      ctx.restore();
    }

    drawPocketEffects(step);
    drawTableLabel();
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
  }

  function frame(timestamp) {
    const delta = state.lastFrame ? Math.min((timestamp - state.lastFrame) / 16.667, 2) : 1;
    state.lastFrame = timestamp;
    updatePhysics(delta);
    render(delta);
    requestAnimationFrame(frame);
  }

  canvas.addEventListener("pointermove", event => {
    const point = pointerToTable(event);
    if (state.cueBall.inHand) {
      state.placePreview = {
        x: Math.max(TABLE.left + BALL_R + 2, Math.min(TABLE.right - BALL_R - 2, point.x)),
        y: Math.max(TABLE.top + BALL_R + 2, Math.min(TABLE.bottom - BALL_R - 2, point.y))
      };
    } else {
      state.aimPoint = point;
    }
  });

  canvas.addEventListener("pointerdown", event => {
    canvas.setPointerCapture(event.pointerId);
    const point = pointerToTable(event);
    if (state.cueBall.inHand) {
      placeCueBall(point);
      justPlacedCueBall = true;
    } else {
      state.aimPoint = point;
    }
  });

  canvas.addEventListener("click", event => {
    if (justPlacedCueBall) { justPlacedCueBall = false; return; }
    if (state.cueBall.inHand) return;
    shoot();
  });

  powerRange.addEventListener("input", () => {
    state.power = Number(powerRange.value);
    powerValue.textContent = state.power + "%";
  });

  shootButton.addEventListener("click", shoot);
  resetButton.addEventListener("click", resetGame);
  rulesButton.addEventListener("click", () => rulesDialog.showModal());
  newGameButton.addEventListener("click", event => {
    event.preventDefault();
    resetGame();
  });

  window.addEventListener("keydown", event => {
    if (event.code === "Space") {
      event.preventDefault();
      shoot();
    } else if (event.key.toLowerCase() === "r") {
      resetGame();
    }
  });

  if ("ResizeObserver" in window) {
    new ResizeObserver(resizeCanvas).observe(canvas);
  } else {
    window.addEventListener("resize", resizeCanvas);
  }

  resizeCanvas();
  resetGame();
  requestAnimationFrame(frame);
})();