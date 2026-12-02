/*
 * Slime Volleyball core — JavaScript port of slimevolleygym/slimevolley.py
 * (David Ha, 2020; original game: otoro.net/slimevolley).
 *
 * Original work: https://github.com/hardmaru/slimevolleygym
 * Copyright David Ha, licensed under the Apache License, Version 2.0
 * (http://www.apache.org/licenses/LICENSE-2.0).
 * Modifications: ported from Python to JavaScript; rendering removed;
 * a feed-forward MLPPolicy class added for the GA-trained agent.
 *
 * Physics, observations, the built-in baseline RNN policy and the
 * environment step logic follow the Python source line by line, so a
 * policy trained in slimevolleygym behaves the same here.
 *
 * Works in the browser (window.SlimeCore) and in Node (module.exports).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.SlimeCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // ---- game settings (identical to slimevolley.py) ----
  const REF_W = 24 * 2;
  const REF_H = REF_W;
  const REF_U = 1.5; // ground height
  const REF_WALL_WIDTH = 1.0;
  const REF_WALL_HEIGHT = 3.5;
  const PLAYER_SPEED_X = 10 * 1.75;
  const PLAYER_SPEED_Y = 10 * 1.35;
  const MAX_BALL_SPEED = 15 * 1.5;
  const TIMESTEP = 1 / 30;
  const NUDGE = 0.1;
  const FRICTION = 1.0;
  const INIT_DELAY_FRAMES = 30;
  const GRAVITY = -9.8 * 2 * 1.5;
  const MAXLIVES = 5;
  const T_LIMIT = 3000;

  class DelayScreen {
    constructor(life = INIT_DELAY_FRAMES) {
      this.life = 0;
      this.reset(life);
    }
    reset(life = INIT_DELAY_FRAMES) {
      this.life = life;
    }
    status() {
      if (this.life === 0) return true;
      this.life -= 1;
      return false;
    }
  }

  class Particle {
    constructor(x, y, vx, vy, r) {
      this.x = x;
      this.y = y;
      this.prev_x = x;
      this.prev_y = y;
      this.vx = vx;
      this.vy = vy;
      this.r = r;
    }
    move() {
      this.prev_x = this.x;
      this.prev_y = this.y;
      this.x += this.vx * TIMESTEP;
      this.y += this.vy * TIMESTEP;
    }
    applyAcceleration(ax, ay) {
      this.vx += ax * TIMESTEP;
      this.vy += ay * TIMESTEP;
    }
    checkEdges() {
      if (this.x <= this.r - REF_W / 2) {
        this.vx *= -FRICTION;
        this.x = this.r - REF_W / 2 + NUDGE * TIMESTEP;
      }
      if (this.x >= REF_W / 2 - this.r) {
        this.vx *= -FRICTION;
        this.x = REF_W / 2 - this.r - NUDGE * TIMESTEP;
      }
      if (this.y <= this.r + REF_U) {
        this.vy *= -FRICTION;
        this.y = this.r + REF_U + NUDGE * TIMESTEP;
        if (this.x <= 0) return -1;
        return 1;
      }
      if (this.y >= REF_H - this.r) {
        this.vy *= -FRICTION;
        this.y = REF_H - this.r - NUDGE * TIMESTEP;
      }
      // fence
      if (this.x <= REF_WALL_WIDTH / 2 + this.r && this.prev_x > REF_WALL_WIDTH / 2 + this.r && this.y <= REF_WALL_HEIGHT) {
        this.vx *= -FRICTION;
        this.x = REF_WALL_WIDTH / 2 + this.r + NUDGE * TIMESTEP;
      }
      if (this.x >= -REF_WALL_WIDTH / 2 - this.r && this.prev_x < -REF_WALL_WIDTH / 2 - this.r && this.y <= REF_WALL_HEIGHT) {
        this.vx *= -FRICTION;
        this.x = -REF_WALL_WIDTH / 2 - this.r - NUDGE * TIMESTEP;
      }
      return 0;
    }
    getDist2(p) {
      const dy = p.y - this.y;
      const dx = p.x - this.x;
      return dx * dx + dy * dy;
    }
    isColliding(p) {
      const r = this.r + p.r;
      return r * r > this.getDist2(p);
    }
    bounce(p) {
      let abx = this.x - p.x;
      let aby = this.y - p.y;
      const abd = Math.sqrt(abx * abx + aby * aby);
      abx /= abd;
      aby /= abd;
      const nx = abx;
      const ny = aby;
      abx *= NUDGE;
      aby *= NUDGE;
      while (this.isColliding(p)) {
        this.x += abx;
        this.y += aby;
      }
      let ux = this.vx - p.vx;
      let uy = this.vy - p.vy;
      const un = ux * nx + uy * ny;
      const unx = nx * (un * 2.0);
      const uny = ny * (un * 2.0);
      ux -= unx;
      uy -= uny;
      this.vx = ux + p.vx;
      this.vy = uy + p.vy;
    }
    limitSpeed(minSpeed, maxSpeed) {
      const mag2 = this.vx * this.vx + this.vy * this.vy;
      if (mag2 > maxSpeed * maxSpeed) {
        const mag = Math.sqrt(mag2);
        this.vx /= mag;
        this.vy /= mag;
        this.vx *= maxSpeed;
        this.vy *= maxSpeed;
      }
      if (mag2 < minSpeed * minSpeed) {
        const mag = Math.sqrt(mag2);
        this.vx /= mag;
        this.vy /= mag;
        this.vx *= minSpeed;
        this.vy *= minSpeed;
      }
    }
  }

  class RelativeState {
    constructor() {
      this.x = 0; this.y = 0; this.vx = 0; this.vy = 0;
      this.bx = 0; this.by = 0; this.bvx = 0; this.bvy = 0;
      this.ox = 0; this.oy = 0; this.ovx = 0; this.ovy = 0;
    }
    getObservation() {
      const s = 10.0;
      return [this.x, this.y, this.vx, this.vy, this.bx, this.by, this.bvx, this.bvy,
              this.ox, this.oy, this.ovx, this.ovy].map((v) => v / s);
    }
  }

  class Agent {
    constructor(dir, x, y) {
      this.dir = dir; // -1 left, 1 right
      this.x = x;
      this.y = y;
      this.r = 1.5;
      this.vx = 0;
      this.vy = 0;
      this.desired_vx = 0;
      this.desired_vy = 0;
      this.state = new RelativeState();
      this.emotion = "happy";
      this.life = MAXLIVES;
    }
    lives() {
      return this.life;
    }
    setAction(action) {
      const forward = action[0] > 0;
      const backward = action[1] > 0;
      const jump = action[2] > 0;
      this.desired_vx = 0;
      this.desired_vy = 0;
      if (forward && !backward) this.desired_vx = -PLAYER_SPEED_X;
      if (backward && !forward) this.desired_vx = PLAYER_SPEED_X;
      if (jump) this.desired_vy = PLAYER_SPEED_Y;
    }
    move() {
      this.x += this.vx * TIMESTEP;
      this.y += this.vy * TIMESTEP;
    }
    update() {
      this.vy += GRAVITY * TIMESTEP;
      if (this.y <= REF_U + NUDGE * TIMESTEP) this.vy = this.desired_vy;
      this.vx = this.desired_vx * this.dir;
      this.move();
      if (this.y <= REF_U) {
        this.y = REF_U;
        this.vy = 0;
      }
      // stay in their own half
      if (this.x * this.dir <= REF_WALL_WIDTH / 2 + this.r) {
        this.vx = 0;
        this.x = this.dir * (REF_WALL_WIDTH / 2 + this.r);
      }
      if (this.x * this.dir >= REF_W / 2 - this.r) {
        this.vx = 0;
        this.x = this.dir * (REF_W / 2 - this.r);
      }
    }
    updateState(ball, opponent) {
      const st = this.state;
      st.x = this.x * this.dir;
      st.y = this.y;
      st.vx = this.vx * this.dir;
      st.vy = this.vy;
      st.bx = ball.x * this.dir;
      st.by = ball.y;
      st.bvx = ball.vx * this.dir;
      st.bvy = ball.vy;
      st.ox = opponent.x * -this.dir;
      st.oy = opponent.y;
      st.ovx = opponent.vx * -this.dir;
      st.ovy = opponent.vy;
    }
    getObservation() {
      return this.state.getObservation();
    }
  }

  // Built-in opponent: 120-parameter RNN from otoro.net/slimevolley
  const BASELINE_WEIGHT = [
    7.5719, 4.4285, 2.2716, -0.3598, -7.8189, -2.5422, -3.2034, 0.3935, 1.2202, -0.49, -0.0316, 0.5221, 0.7026, 0.4179, -2.1689,
    1.646, -13.3639, 1.5151, 1.1175, -5.3561, 5.0442, 0.8451, 0.3987, -2.9501, -3.7811, -5.8994, 6.4167, 2.5014, 7.338, -2.9887,
    2.4586, 13.4191, 2.7395, -3.9708, 1.6548, -2.7554, -1.5345, -6.4708, 9.2426, -0.7392, 0.4452, 1.8828, -2.6277, -10.851, -3.2353,
    -4.4653, -3.1153, -1.3707, 7.318, 16.0902, 1.4686, 7.0391, 1.7765, -1.155, 2.6697, -8.8877, 1.1958, -3.2839, -5.4425, 1.6809,
    7.6812, -2.4732, 1.738, 0.3781, 0.8718, 2.5886, 1.6911, 1.2953, -9.0052, -4.6038, -6.7447, -2.5528, 0.4391, -4.9278, -3.6695,
    -4.8673, -1.6035, 1.5011, -5.6124, 4.9747, 1.8998, 3.0359, 6.2983, -4.8568, -2.1888, -4.1143, -3.9874, -0.0459, 4.7134, 2.8952,
    -9.3627, -4.685, 0.3601, -1.3699, 9.7294, 11.5596, 0.1918, 3.0783, 0.0329, -0.1362, -0.1188, -0.7579, 0.3278, -0.977, -0.9377,
  ];
  const BASELINE_BIAS = [2.2935, -2.0353, -1.7786, 5.4567, -3.6368, 3.4996, -0.0685];

  class BaselinePolicy {
    constructor() {
      this.nGameInput = 8;
      this.nGameOutput = 3;
      this.nRecurrentState = 4;
      this.nOutput = this.nGameOutput + this.nRecurrentState; // 7
      this.nInput = this.nGameInput + this.nOutput; // 15
      this.reset();
    }
    reset() {
      this.inputState = new Array(this.nInput).fill(0);
      this.outputState = new Array(this.nOutput).fill(0);
      this.prevOutputState = new Array(this.nOutput).fill(0);
    }
    _forward() {
      this.prevOutputState = this.outputState;
      const out = new Array(this.nOutput);
      for (let i = 0; i < this.nOutput; i++) {
        let s = 0;
        for (let j = 0; j < this.nInput; j++) s += BASELINE_WEIGHT[i * this.nInput + j] * this.inputState[j];
        out[i] = Math.tanh(s + BASELINE_BIAS[i]);
      }
      this.outputState = out;
    }
    _setInputState(obs) {
      for (let i = 0; i < this.nGameInput; i++) this.inputState[i] = obs[i];
      for (let i = 0; i < this.nOutput; i++) this.inputState[this.nGameInput + i] = this.outputState[i];
    }
    _getAction() {
      return [this.outputState[0] > 0.75 ? 1 : 0, this.outputState[1] > 0.75 ? 1 : 0, this.outputState[2] > 0.75 ? 1 : 0];
    }
    predict(obs) {
      this._setInputState(obs);
      this._forward();
      return this._getAction();
    }
  }

  // Feed-forward policy trained by GA self-play: h = h @ W + b, ReLU between layers,
  // linear output, a button is pressed when its output > 0 (same as slime_policy.act).
  class MLPPolicy {
    constructor(shapes, genes, activation = "relu") {
      this.layers = [];
      let start = 0;
      for (let k = 0; k < shapes.length; k += 2) {
        const [nin, nout] = shapes[k];
        const W = genes.slice(start, start + nin * nout);
        start += nin * nout;
        const b = genes.slice(start, start + nout);
        start += nout;
        this.layers.push({ nin, nout, W, b });
      }
      if (start !== genes.length) throw new Error(`gene count mismatch: used ${start}, got ${genes.length}`);
      this.activation = activation;
    }
    scores(obs) {
      let h = obs;
      for (let k = 0; k < this.layers.length; k++) {
        const { nin, nout, W, b } = this.layers[k];
        const out = new Array(nout);
        for (let j = 0; j < nout; j++) {
          let s = 0;
          for (let i = 0; i < nin; i++) s += h[i] * W[i * nout + j];
          out[j] = s + b[j];
        }
        if (k !== this.layers.length - 1) {
          for (let j = 0; j < nout; j++) out[j] = this.activation === "tanh" ? Math.tanh(out[j]) : Math.max(0, out[j]);
        }
        h = out;
      }
      return h;
    }
    predict(obs) {
      return this.scores(obs).map((v) => (v > 0 ? 1 : 0));
    }
    reset() {}
  }

  class Game {
    constructor(rand) {
      // rand(low, high): uniform sampler, replaceable for reproducible tests
      this.rand = rand || ((low, high) => low + Math.random() * (high - low));
      this.reset();
    }
    reset() {
      this.fenceStub = new Particle(0, REF_WALL_HEIGHT, 0, 0, REF_WALL_WIDTH / 2);
      const ball_vx = this.rand(-20, 20);
      const ball_vy = this.rand(10, 25);
      this.ball = new Particle(0, REF_W / 4, ball_vx, ball_vy, 0.5);
      this.agent_left = new Agent(-1, -REF_W / 4, 1.5);
      this.agent_right = new Agent(1, REF_W / 4, 1.5);
      this.agent_left.updateState(this.ball, this.agent_right);
      this.agent_right.updateState(this.ball, this.agent_left);
      this.delayScreen = new DelayScreen();
    }
    newMatch() {
      const ball_vx = this.rand(-20, 20);
      const ball_vy = this.rand(10, 25);
      this.ball = new Particle(0, REF_W / 4, ball_vx, ball_vy, 0.5);
      this.delayScreen.reset();
    }
    step() {
      this.betweenGameControl();
      this.agent_left.update();
      this.agent_right.update();
      if (this.delayScreen.status()) {
        this.ball.applyAcceleration(0, GRAVITY);
        this.ball.limitSpeed(0, MAX_BALL_SPEED);
        this.ball.move();
      }
      if (this.ball.isColliding(this.agent_left)) this.ball.bounce(this.agent_left);
      if (this.ball.isColliding(this.agent_right)) this.ball.bounce(this.agent_right);
      if (this.ball.isColliding(this.fenceStub)) this.ball.bounce(this.fenceStub);

      const result = -this.ball.checkEdges();
      if (result !== 0) {
        this.newMatch();
        if (result < 0) {
          this.agent_left.emotion = "happy";
          this.agent_right.emotion = "sad";
          this.agent_right.life -= 1;
        } else {
          this.agent_left.emotion = "sad";
          this.agent_right.emotion = "happy";
          this.agent_left.life -= 1;
        }
        return result; // note: as in the original, states are not updated on a scoring frame
      }
      this.agent_left.updateState(this.ball, this.agent_right);
      this.agent_right.updateState(this.ball, this.agent_left);
      return result;
    }
    betweenGameControl() {
      if (!(this.delayScreen.life > 0)) {
        this.agent_left.emotion = "happy";
        this.agent_right.emotion = "happy";
      }
    }
  }

  // Mirrors SlimeVolleyEnv.reset/step (reward from the right agent's view).
  class SlimeVolleyEnv {
    constructor(rand, tLimit = T_LIMIT) {
      this.rand = rand;
      this.tLimit = tLimit; // Infinity = play until someone loses all lives
      this.game = new Game(rand);
      this.t = 0;
    }
    reset() {
      this.t = 0;
      this.game.reset();
      return this.game.agent_right.getObservation();
    }
    leftObs() {
      return this.game.agent_left.getObservation();
    }
    step(action, otherAction) {
      this.t += 1;
      this.game.agent_left.setAction(otherAction);
      this.game.agent_right.setAction(action);
      const reward = this.game.step();
      const obs = this.game.agent_right.getObservation();
      let done = this.t >= this.tLimit;
      if (this.game.agent_left.life <= 0 || this.game.agent_right.life <= 0) done = true;
      return { obs, reward, done, otherObs: this.game.agent_left.getObservation() };
    }
  }

  return {
    constants: { REF_W, REF_H, REF_U, REF_WALL_WIDTH, REF_WALL_HEIGHT, MAXLIVES, T_LIMIT, TIMESTEP, INIT_DELAY_FRAMES },
    Particle, Agent, Game, SlimeVolleyEnv, BaselinePolicy, MLPPolicy,
  };
});
