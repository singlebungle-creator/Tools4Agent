(function () {
  "use strict";
  const S = window.SlimeCore;
  const C = S.constants;
  const W = window.SLIME_WEIGHTS;

  // ---- drawing (day palette from slimevolley.py) ----
  const COLORS = {
    background: "#ffffff",
    fence: "#f0d282",
    ground: "#80e399",
    left: "#f04b00",
    right: "#0096ff",
    ball: "#ffc814",
    ink: "#1d2b34",
  };
  const canvas = document.getElementById("court");
  const ctx = canvas.getContext("2d");
  const WIDTH = canvas.width; // 1200
  const HEIGHT = canvas.height; // 500
  const FACTOR = WIDTH / C.REF_W; // 25 px per game unit
  const toX = (x) => (x + C.REF_W / 2) * FACTOR;
  const toY = (y) => HEIGHT - y * FACTOR;
  const toP = (d) => d * FACTOR;

  function drawSlime(agent, color, ball) {
    const x = agent.x, y = agent.y, r = agent.r;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(toX(x), toY(y), toP(r), Math.PI, 0);
    ctx.closePath();
    ctx.fill();

    const angle = agent.dir === 1 ? (Math.PI * 120) / 180 : (Math.PI * 60) / 180;
    const c = Math.cos(angle), s = Math.sin(angle);
    const ex = x + 0.6 * r * c, ey = y + 0.6 * r * s;
    let bx = ball.x - ex, by = ball.y - ey;
    if (agent.emotion === "sad") { bx = -agent.dir; by = -3; }
    const d = Math.sqrt(bx * bx + by * by) || 1;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(toX(ex), toY(ey), toP(r) * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#000000";
    ctx.beginPath();
    ctx.arc(toX(ex + (bx / d) * 0.15 * r), toY(ey + (by / d) * 0.15 * r), toP(r) * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }

  function draw(game) {
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    // fence: centred at y = 0.75 + 3.5/2, height 3.5 - 1.5 (as in Game.reset)
    const fy = 0.75 + C.REF_WALL_HEIGHT / 2, fh = C.REF_WALL_HEIGHT - 1.5;
    ctx.fillStyle = COLORS.fence;
    ctx.fillRect(toX(-C.REF_WALL_WIDTH / 2), toY(fy + fh / 2), toP(C.REF_WALL_WIDTH), toP(fh));
    ctx.beginPath();
    ctx.arc(toX(0), toY(C.REF_WALL_HEIGHT), toP(C.REF_WALL_WIDTH / 2), 0, Math.PI * 2);
    ctx.fill();

    drawSlime(game.agent_left, COLORS.left, game.ball);
    drawSlime(game.agent_right, COLORS.right, game.ball);

    const b = game.ball;
    if (toY(b.y) < -toP(b.r)) {
      // ball above the visible court: small marker at the top edge
      ctx.fillStyle = COLORS.ball;
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(toX(b.x), 4);
      ctx.lineTo(toX(b.x) - 9, 20);
      ctx.lineTo(toX(b.x) + 9, 20);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = COLORS.ball;
      ctx.beginPath();
      ctx.arc(toX(b.x), toY(b.y), toP(b.r), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = COLORS.ground;
    ctx.fillRect(0, toY(C.REF_U), WIDTH, toP(C.REF_U));
  }

  // ---- policies ----
  const ai = new S.MLPPolicy(W.shapes, W.genes, W.activation);
  const baseline = new S.BaselinePolicy();
  const keys = new Set();
  // the human plays the LEFT slime: "forward" (toward the net) is the right arrow
  const human = {
    predict() {
      const right = keys.has("ArrowRight") || keys.has("d") || keys.has("D");
      const left = keys.has("ArrowLeft") || keys.has("a") || keys.has("A");
      const up = keys.has("ArrowUp") || keys.has("w") || keys.has("W");
      return [right ? 1 : 0, left ? 1 : 0, up ? 1 : 0];
    },
    reset() {},
  };

  // ---- UI elements ----
  const el = (id) => document.getElementById(id);
  const overlay = el("overlay"), overlayBig = el("overlayBig"), overlaySmall = el("overlaySmall");
  const leftName = el("leftName"), rightName = el("rightName");
  const leftLives = el("leftLives"), rightLives = el("rightLives");
  const clock = el("clock"), record = el("record");
  const keysPlay = el("keysPlay"), speedBox = el("speedBox");
  const modeButtons = document.querySelectorAll(".modes button");
  const speedButtons = document.querySelectorAll(".speed button");

  function showOverlay(big, small) {
    overlayBig.textContent = big;
    overlaySmall.textContent = small || "";
    overlay.hidden = false;
  }
  function hideOverlay() { overlay.hidden = true; }

  function renderLives(box, n) {
    if (box.dataset.n === String(n)) return;
    box.dataset.n = String(n);
    box.innerHTML = "";
    for (let i = 0; i < C.MAXLIVES; i++) {
      const dot = document.createElement("i");
      if (i >= n) dot.className = "lost";
      box.appendChild(dot);
    }
    box.setAttribute("aria-label", `남은 목숨 ${n}개`);
  }

  // ---- match state ----
  const tally = {
    watch: { win: 0, draw: 0, lose: 0 },
    play: { win: 0, draw: 0, lose: 0 },
  };
  let mode = "watch";
  let speed = 1;
  let env, obs, total, leftPolicy;
  let phase = "ready"; // ready | running | paused | over
  let nextGameAt = 0;

  function updateRecord() {
    const t = tally[mode];
    record.textContent = mode === "watch"
      ? `파란 슬라임 ${t.win}승 ${t.draw}무 ${t.lose}패`
      : `나 ${t.lose}승 ${t.draw}무 ${t.win}패`;
  }

  function newGame() {
    env = new S.SlimeVolleyEnv(undefined, mode === "watch" ? C.T_LIMIT : Infinity);
    obs = env.reset();
    total = 0;
    leftPolicy = mode === "watch" ? baseline : human;
    leftPolicy.reset();
    ai.reset();
  }

  function stepOnce() {
    const a = ai.predict(obs);
    const b = leftPolicy.predict(env.leftObs());
    const r = env.step(a, b);
    obs = r.obs;
    total += r.reward;
    if (r.done) finishGame();
  }

  function finishGame() {
    phase = "over";
    const t = tally[mode];
    // reward is from the blue (right, trained AI) side
    if (total > 0) t.win++; else if (total < 0) t.lose++; else t.draw++;
    updateRecord();
    const blue = env.game.agent_right.life, orange = env.game.agent_left.life;
    if (mode === "watch") {
      const head = total > 0 ? "파란 슬라임 승리" : total < 0 ? "주황 슬라임 승리" : "무승부";
      const why = env.t >= C.T_LIMIT ? "시간이 다 됐어요" : "목숨을 다 잃었어요";
      showOverlay(head, `남은 목숨 ${orange} 대 ${blue}, ${why}. 곧 다음 경기를 시작해요.`);
      nextGameAt = performance.now() + 2500;
    } else {
      showOverlay(total < 0 ? "이겼어요!" : "AI가 이겼어요", `남은 목숨 ${orange} 대 ${blue}. Space를 누르면 다시 시작해요.`);
    }
  }

  function setMode(m) {
    mode = m;
    modeButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === m)));
    keysPlay.hidden = m !== "play";
    speedBox.hidden = m !== "watch";
    leftName.textContent = m === "watch" ? "기본 AI" : "나";
    keys.clear();
    newGame();
    updateRecord();
    if (m === "watch") {
      phase = "running";
      hideOverlay();
    } else {
      phase = "ready";
      showOverlay("Space를 눌러 시작", "← → 로 움직이고 ↑ 로 점프해요. 주황 슬라임이 나예요.");
      canvas.focus();
    }
  }

  function setSpeed(s) {
    speed = s;
    speedButtons.forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.speed) === s)));
  }

  modeButtons.forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));
  speedButtons.forEach((b) => b.addEventListener("click", () => setSpeed(Number(b.dataset.speed))));

  const GAME_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "]);
  window.addEventListener("keydown", (e) => {
    if (mode !== "play") return;
    if (e.target instanceof HTMLButtonElement && (e.key === " " || e.key === "Enter")) return;
    if (GAME_KEYS.has(e.key)) e.preventDefault();
    keys.add(e.key);
    if (e.key === " " || e.key === "Enter") {
      if (phase === "ready") { phase = "running"; hideOverlay(); }
      else if (phase === "over") { newGame(); phase = "running"; hideOverlay(); }
    }
    if ((e.key === "p" || e.key === "P") && (phase === "running" || phase === "paused")) {
      if (phase === "running") { phase = "paused"; showOverlay("일시정지", "P를 누르면 계속해요."); }
      else { phase = "running"; hideOverlay(); }
    }
  });
  window.addEventListener("keyup", (e) => keys.delete(e.key));
  window.addEventListener("blur", () => keys.clear());
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && mode === "play" && phase === "running") {
      phase = "paused";
      showOverlay("일시정지", "P를 누르면 계속해요.");
    }
    last = performance.now();
    acc = 0;
  });

  // ---- fixed 30 steps per second, independent of the display refresh rate ----
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    if (phase === "running") {
      const stepsPerSec = 30 * (mode === "watch" ? speed : 1);
      acc += dt * stepsPerSec;
      let n = 0;
      while (acc >= 1 && phase === "running" && n < 40) {
        stepOnce();
        acc -= 1;
        n++;
      }
      if (phase !== "running") acc = 0;
    } else if (phase === "over" && mode === "watch" && now >= nextGameAt) {
      newGame();
      phase = "running";
      hideOverlay();
    }
    draw(env.game);
    renderLives(leftLives, env.game.agent_left.life);
    renderLives(rightLives, env.game.agent_right.life);
    const secs = Math.floor(env.t / 30);
    clock.textContent = mode === "watch"
      ? `${Math.max(0, Math.ceil((C.T_LIMIT - env.t) / 30))}초`
      : `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
    requestAnimationFrame(frame);
  }

  setMode("watch");
  setSpeed(1);
  requestAnimationFrame(frame);
})();
