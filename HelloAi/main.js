class InputHandler {
  constructor() {
    this.keys = new Set();
    this.shooting = false;
    this.bombPressed = false;

    window.addEventListener("keydown", (e) => this.onKeyDown(e));
    window.addEventListener("keyup", (e) => this.onKeyUp(e));
  }

  onKeyDown(e) {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "w", "a", "s", "d"].includes(e.key)) {
      this.keys.add(e.key.toLowerCase());
      e.preventDefault();
    }
    if (e.code === "Space") {
      this.shooting = true;
      e.preventDefault();
    }
    if (e.key.toLowerCase() === "q") {
      this.bombPressed = true;
      e.preventDefault();
    }
  }

  onKeyUp(e) {
    this.keys.delete(e.key.toLowerCase());
    if (e.code === "Space") {
      this.shooting = false;
    }
    if (e.key.toLowerCase() === "q") {
      this.bombPressed = false;
    }
  }

  isLeft() {
    return this.keys.has("arrowleft") || this.keys.has("a");
  }
  isRight() {
    return this.keys.has("arrowright") || this.keys.has("d");
  }
  isUp() {
    return this.keys.has("arrowup") || this.keys.has("w");
  }
  isDown() {
    return this.keys.has("arrowdown") || this.keys.has("s");
  }
}

class AudioManager {
  constructor() {
    this.enabled = false;
    this.volume = 0.4;
    this.ctx = null;
    this.master = null;
    this.lastShotAt = 0;
  }

  ensure() {
    if (this.ctx) return true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(this.ctx.destination);
    return true;
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (!this.enabled) return;
    this.ensure();
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master) this.master.gain.value = this.volume;
  }

  beep({ type = "sine", freq = 440, duration = 0.08, attack = 0.005, decay = 0.08 } = {}) {
    if (!this.enabled) return;
    if (!this.ensure()) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(0.9, t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(attack + 0.01, decay));
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + duration);
  }

  noise({ duration = 0.14, tone = 700 } = {}) {
    if (!this.enabled) return;
    if (!this.ensure()) return;
    const t0 = this.ctx.currentTime;
    const bufferSize = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const biquad = this.ctx.createBiquadFilter();
    biquad.type = "bandpass";
    biquad.frequency.setValueAtTime(tone, t0);
    biquad.Q.setValueAtTime(2.2, t0);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.exponentialRampToValueAtTime(1, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    src.connect(biquad);
    biquad.connect(gain);
    gain.connect(this.master);
    src.start(t0);
    src.stop(t0 + duration);
  }

  play(name) {
    const now = performance.now();
    switch (name) {
      case "shot":
        if (now - this.lastShotAt < 55) return;
        this.lastShotAt = now;
        this.beep({
          type: "square",
          freq: 920 + Math.random() * 120,
          duration: 0.045,
          attack: 0.002,
          decay: 0.055,
        });
        return;
      case "hit":
        this.beep({
          type: "triangle",
          freq: 240 + Math.random() * 80,
          duration: 0.085,
          attack: 0.002,
          decay: 0.09,
        });
        return;
      case "explode":
        this.noise({ duration: 0.18, tone: 520 + Math.random() * 80 });
        this.beep({
          type: "sawtooth",
          freq: 120 + Math.random() * 40,
          duration: 0.13,
          attack: 0.002,
          decay: 0.13,
        });
        return;
      case "levelup":
        this.beep({
          type: "sine",
          freq: 640 + Math.random() * 40,
          duration: 0.08,
          attack: 0.002,
          decay: 0.08,
        });
        setTimeout(
          () =>
            this.beep({
              type: "sine",
              freq: 880 + Math.random() * 40,
              duration: 0.11,
              attack: 0.002,
              decay: 0.11,
            }),
          60
        );
        return;
      case "buy":
        this.beep({
          type: "sine",
          freq: 520 + Math.random() * 40,
          duration: 0.06,
          attack: 0.002,
          decay: 0.06,
        });
        setTimeout(
          () =>
            this.beep({
              type: "sine",
              freq: 720 + Math.random() * 50,
              duration: 0.07,
              attack: 0.002,
              decay: 0.07,
            }),
          50
        );
        return;
      case "bomb":
        // 三段式：预热尖啸 + 大爆炸噪声 + 低频尾音
        this.beep({
          type: "sawtooth",
          freq: 980,
          duration: 0.12,
          attack: 0.002,
          decay: 0.1,
        });
        setTimeout(
          () =>
            this.noise({
              duration: 0.28,
              tone: 520 + Math.random() * 120,
            }),
          40
        );
        setTimeout(
          () =>
            this.beep({
              type: "triangle",
              freq: 260,
              duration: 0.22,
              attack: 0.002,
              decay: 0.22,
            }),
          90
        );
        return;
      case "damage":
        this.beep({
          type: "square",
          freq: 140 + Math.random() * 40,
          duration: 0.095,
          attack: 0.002,
          decay: 0.095,
        });
        return;
      default:
        return;
    }
  }
}

class Bullet {
  constructor(x, y, speed) {
    this.x = x;
    this.y = y;
    this.radius = 4;
    this.speed = speed;
    this.active = true;
  }

  update(delta) {
    this.y -= this.speed * delta;
    if (this.y + this.radius < 0) {
      this.active = false;
    }
  }

  draw(ctx) {
    const gradient = ctx.createLinearGradient(
      this.x,
      this.y - 10,
      this.x,
      this.y + 8
    );
    gradient.addColorStop(0, "#fef9c3");
    gradient.addColorStop(0.4, "#facc15");
    gradient.addColorStop(1, "#f97316");

    ctx.save();
    ctx.beginPath();
    ctx.fillStyle = gradient;
    ctx.shadowColor = "rgba(251, 191, 36, 0.9)";
    ctx.shadowBlur = 14;
    ctx.ellipse(this.x, this.y, 3, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

class Particle {
  constructor(x, y, vx, vy, life, size, color, glow) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.life = life;
    this.maxLife = life;
    this.size = size;
    this.color = color;
    this.glow = glow;
    this.active = true;
  }

  update(delta) {
    this.life -= delta;
    if (this.life <= 0) {
      this.active = false;
      return;
    }
    this.x += this.vx * delta;
    this.y += this.vy * delta;
    this.vx *= Math.pow(0.02, delta);
    this.vy *= Math.pow(0.02, delta);
  }

  draw(ctx) {
    const t = this.life / this.maxLife;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, t));
    ctx.fillStyle = this.color;
    if (this.glow) {
      ctx.shadowColor = this.color;
      ctx.shadowBlur = this.glow;
    }
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size * (0.7 + 0.6 * (1 - t)), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

class Enemy {
  constructor(x, y, speed, hp, size) {
    this.x = x;
    this.y = y;
    this.speed = speed;
    this.hp = hp;
    this.size = size;
    this.active = true;
    this.wobbleTime = Math.random() * Math.PI * 2;
    this.reachedBottom = false;
  }

  update(delta, difficultyFactor, canvasHeight) {
    this.y += this.speed * delta * difficultyFactor;
    this.wobbleTime += delta * 2;
    this.x += Math.sin(this.wobbleTime) * 0.25;

    if (this.y - this.size > canvasHeight + 10) {
      this.active = false;
      this.reachedBottom = true;
    }
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);

    const gradient = ctx.createLinearGradient(
      -this.size,
      -this.size,
      this.size,
      this.size
    );
    gradient.addColorStop(0, "#f97373");
    gradient.addColorStop(0.4, "#fb7185");
    gradient.addColorStop(1, "#b91c1c");

    ctx.fillStyle = gradient;
    ctx.shadowColor = "rgba(248, 113, 113, 0.8)";
    ctx.shadowBlur = 22;

    ctx.beginPath();
    ctx.moveTo(0, -this.size * 0.9);
    ctx.lineTo(this.size * 0.8, this.size * 0.7);
    ctx.lineTo(0, this.size * 0.4);
    ctx.lineTo(-this.size * 0.8, this.size * 0.7);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    ctx.beginPath();
    ctx.ellipse(0, 0, this.size * 0.55, this.size * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

class Player {
  constructor(canvasWidth, canvasHeight) {
    this.canvasWidth = canvasWidth;
    this.canvasHeight = canvasHeight;
    this.width = 40;
    this.height = 48;
    this.x = canvasWidth / 2;
    this.y = canvasHeight - 80;
    this.speed = 280;
    this.bullets = [];
    this.fireCooldown = 0;
    this.fireInterval = 0.18;
    this.invincibleTime = 0;
    this.level = 1;
    this.maxHp = 100;
    this.hp = 100;
    this.hasBombSkill = false;
    this.hasShieldSkill = false;
    this.bombCooldown = 0;
    this.onShoot = null;
  }

  reset() {
    this.x = this.canvasWidth / 2;
    this.y = this.canvasHeight - 80;
    this.bullets = [];
    this.invincibleTime = 1;
    this.setLevel(this.level);
    this.hp = this.maxHp;
    this.bombCooldown = 0;
  }

  setLevel(level) {
    const next = Math.max(1, Math.min(3, level));
    this.level = next;
    if (this.level === 1) {
      this.fireInterval = 0.18;
    } else if (this.level === 2) {
      this.fireInterval = 0.14;
    } else {
      this.fireInterval = 0.11;
    }
  }

  takeHit() {
    this.invincibleTime = 1.2;
  }

  applyDamage(amount) {
    const dmg = Math.max(0, Math.floor(amount));
    if (dmg <= 0) return 0;
    if (this.invincibleTime > 0) return 0;

    let finalDmg = dmg;
    if (this.hasShieldSkill) {
      finalDmg = Math.max(1, Math.floor(dmg * 0.5));
    }

    this.hp = Math.max(0, this.hp - finalDmg);
    this.invincibleTime = this.hasShieldSkill ? 1.6 : 1.2;
    return finalDmg;
  }

  update(delta, input, difficultyFactor) {
    if (input.isLeft()) {
      this.x -= this.speed * delta * difficultyFactor;
    }
    if (input.isRight()) {
      this.x += this.speed * delta * difficultyFactor;
    }
    if (input.isUp()) {
      this.y -= this.speed * delta * 0.9;
    }
    if (input.isDown()) {
      this.y += this.speed * delta * 0.9;
    }

    this.x = Math.max(this.width * 0.6, Math.min(this.canvasWidth - this.width * 0.6, this.x));
    this.y = Math.max(this.height * 0.7, Math.min(this.canvasHeight - this.height * 0.6, this.y));

    this.fireCooldown -= delta;
    if (input.shooting && this.fireCooldown <= 0) {
      this.shoot();
      if (typeof this.onShoot === "function") this.onShoot();
      this.fireCooldown = this.fireInterval / difficultyFactor;
    }

    this.invincibleTime = Math.max(0, this.invincibleTime - delta);
    this.bombCooldown = Math.max(0, this.bombCooldown - delta);

    this.bullets.forEach((b) => b.update(delta));
    this.bullets = this.bullets.filter((b) => b.active);
  }

  shoot() {
    const speed = 560;
    if (this.level === 1) {
      const spread = 10;
      this.bullets.push(new Bullet(this.x - spread, this.y - 24, speed));
      this.bullets.push(new Bullet(this.x + spread, this.y - 24, speed));
      return;
    }
    if (this.level === 2) {
      const spread = 14;
      this.bullets.push(new Bullet(this.x, this.y - 26, speed));
      this.bullets.push(new Bullet(this.x - spread, this.y - 22, speed));
      this.bullets.push(new Bullet(this.x + spread, this.y - 22, speed));
      return;
    }

    const spread = 18;
    this.bullets.push(new Bullet(this.x, this.y - 28, speed));
    this.bullets.push(new Bullet(this.x - spread, this.y - 24, speed));
    this.bullets.push(new Bullet(this.x + spread, this.y - 24, speed));
    this.bullets.push(new Bullet(this.x - spread * 1.75, this.y - 18, speed));
    this.bullets.push(new Bullet(this.x + spread * 1.75, this.y - 18, speed));
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);

    if (this.invincibleTime > 0 && Math.floor(this.invincibleTime * 12) % 2 === 0) {
      ctx.globalAlpha = 0.4;
    }

    const gradient = ctx.createLinearGradient(
      0,
      -this.height,
      0,
      this.height
    );
    gradient.addColorStop(0, "#38bdf8");
    gradient.addColorStop(0.5, "#0ea5e9");
    gradient.addColorStop(1, "#0369a1");

    ctx.fillStyle = gradient;
    ctx.shadowColor = "rgba(56, 189, 248, 0.9)";
    ctx.shadowBlur = 26;

    ctx.beginPath();
    ctx.moveTo(0, -this.height * 0.9);
    ctx.lineTo(this.width * 0.65, this.height * 0.55);
    ctx.lineTo(0, this.height * 0.3);
    ctx.lineTo(-this.width * 0.65, this.height * 0.55);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
    ctx.beginPath();
    ctx.ellipse(0, 0, this.width * 0.45, this.height * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    this.bullets.forEach((b) => b.draw(ctx));
  }

  getHitBox() {
    const w = this.width * 0.4;
    const h = this.height * 0.5;
    return {
      x: this.x - w / 2,
      y: this.y - h / 2,
      w,
      h,
    };
  }
}

class StarField {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.stars = Array.from({ length: 80 }, () => this.createStar());
  }

  createStar() {
    return {
      x: Math.random() * this.width,
      y: Math.random() * this.height,
      speed: 30 + Math.random() * 70,
      size: 0.6 + Math.random() * 1.3,
      alpha: 0.3 + Math.random() * 0.6,
    };
  }

  update(delta) {
    this.stars.forEach((s) => {
      s.y += s.speed * delta;
      if (s.y > this.height) {
        Object.assign(s, this.createStar(), { y: 0 });
      }
    });
  }

  draw(ctx) {
    ctx.save();
    this.stars.forEach((s) => {
      const gradient = ctx.createRadialGradient(
        s.x,
        s.y,
        0,
        s.x,
        s.y,
        s.size * 2
      );
      gradient.addColorStop(0, `rgba(248, 250, 252, ${s.alpha})`);
      gradient.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size * 2, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }
}

class Game {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.ui = ui;
    this.input = new InputHandler();

    this.player = new Player(canvas.width, canvas.height);
    this.starField = new StarField(canvas.width, canvas.height);
    this.audio = new AudioManager();
    this.player.onShoot = () => this.audio.play("shot");

    this.enemies = [];
    this.enemySpawnTimer = 0;
    this.enemySpawnInterval = 0.9;
    this.baseSpawnInterval = 0.9;

    this.score = 0; // 可用积分（会被购买扣除）
    this.totalScore = 0; // 累计得分（用于自动升级，不会回退）
    this.bottomDamage = 8;
    this.collisionDamage = 24;
    this.state = "idle"; // idle | running | over
    this.difficulty = "normal";
    this.lastTime = 0;
    this.particles = [];
    this.shakeTime = 0;
    this.shakeStrength = 0;
    this.levelFlashTime = 0;
    this.shockwaves = [];
    this.paused = false;

    canvas.addEventListener("pointerdown", () => {
      this.input.shooting = true;
    });
    window.addEventListener("pointerup", () => {
      this.input.shooting = false;
    });
  }

  setDifficulty(value) {
    this.difficulty = value;
  }

  get difficultyFactor() {
    switch (this.difficulty) {
      case "easy":
        return 0.85;
      case "hard":
        return 1.35;
      default:
        return 1;
    }
  }

  start() {
    this.score = 0;
    this.totalScore = 0;
    this.enemies = [];
    this.enemySpawnTimer = 0;
    this.player.setLevel(1);
    this.player.reset();
    this.particles = [];
    this.shakeTime = 0;
    this.levelFlashTime = 0;
    this.paused = false;
    this.state = "running";
    this.lastTime = performance.now();
    requestAnimationFrame((ts) => this.loop(ts));
    this.updateUI();
  }

  gameOver() {
    this.state = "over";
    this.paused = false;
    this.ui.showGameOver(this.totalScore);
  }

  addPoints(points) {
    const p = Math.max(0, Math.floor(points));
    this.totalScore += p;
    this.score += p;
    this.applyAutoLevelUp();
    this.updateUI();
  }

  applyAutoLevelUp() {
    const targetLevel = Math.min(3, Math.floor(this.totalScore / 500) + 1);
    if (targetLevel > this.player.level) {
      this.player.setLevel(targetLevel);
      this.levelFlashTime = 0.7;
      this.audio.play("levelup");
      this.spawnLevelUpEffect();
    }
  }

  get levelDifficultyFactor() {
    // 升级后难度提升：等级越高，敌机越密集/更快/漏怪更痛
    if (this.player.level === 1) return 1;
    if (this.player.level === 2) return 1.18;
    return 1.38;
  }

  addShake(strength, time = 0.18) {
    this.shakeStrength = Math.max(this.shakeStrength, strength);
    this.shakeTime = Math.max(this.shakeTime, time);
  }

  addExplosion(x, y, intensity = 1) {
    const n = Math.floor(14 * intensity + Math.random() * 10);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (90 + Math.random() * 260) * (0.6 + intensity);
      const vx = Math.cos(a) * sp;
      const vy = Math.sin(a) * sp;
      const life = 0.25 + Math.random() * 0.45;
      const size = 1.6 + Math.random() * 3.2;
      const color = Math.random() < 0.65 ? "rgba(251, 191, 36, 1)" : "rgba(248, 113, 113, 1)";
      this.particles.push(new Particle(x, y, vx, vy, life, size, color, 18));
    }
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 160;
      this.particles.push(
        new Particle(
          x,
          y,
          Math.cos(a) * sp,
          Math.sin(a) * sp,
          0.18 + Math.random() * 0.22,
          1.2 + Math.random() * 2.2,
          "rgba(56, 189, 248, 1)",
          14
        )
      );
    }
    if (intensity >= 1.2) {
      this.addShockwave(x, y, 1 * intensity);
    }
  }

  addShockwave(x, y, strength = 1) {
    this.shockwaves.push({
      x,
      y,
      r: 24,
      maxR: 140 * strength,
      life: 0.4 + 0.18 * strength,
      maxLife: 0.4 + 0.18 * strength,
    });
  }

  togglePause() {
    if (this.state !== "running") return;
    this.paused = !this.paused;
    this.ui.pauseButton.textContent = this.paused ? "继续" : "暂停";
  }

  spawnLevelUpEffect() {
    const x = this.player.x;
    const y = this.player.y;
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + Math.random() * 0.15;
      const sp = 80 + Math.random() * 140;
      this.particles.push(
        new Particle(
          x,
          y,
          Math.cos(a) * sp,
          Math.sin(a) * sp,
          0.35 + Math.random() * 0.35,
          1.4 + Math.random() * 2.4,
          "rgba(56, 189, 248, 1)",
          20
        )
      );
    }
  }

  canBuyLevel(targetLevel) {
    const level = Math.max(1, Math.min(3, targetLevel));
    if (level <= this.player.level) return { ok: false, reason: "already" };
    const cost = level === 2 ? 500 : 1000;
    if (this.score < cost) return { ok: false, reason: "credits", cost };
    return { ok: true, cost };
  }

  buyLevel(targetLevel) {
    const level = Math.max(1, Math.min(3, targetLevel));
    const result = this.canBuyLevel(level);
    if (!result.ok) return false;
    this.score -= result.cost;
    this.player.setLevel(level);
    this.audio.play("buy");
    this.levelFlashTime = 0.45;
    this.updateUI();
    return true;
  }

  updateUI() {
    this.ui.score.textContent = this.score.toString();
    this.ui.planeLevel.textContent = this.player.level.toString();
    this.ui.hpText.textContent = `${this.player.hp} / ${this.player.maxHp}`;
    const ratio = this.player.maxHp > 0 ? this.player.hp / this.player.maxHp : 0;
    this.ui.hpFill.style.width = `${Math.max(0, Math.min(1, ratio)) * 100}%`;
    if (ratio < 0.3) {
      this.ui.hpFill.classList.add("low");
    } else {
      this.ui.hpFill.classList.remove("low");
    }

    const buy2 = this.canBuyLevel(2);
    const buy3 = this.canBuyLevel(3);

    this.ui.buyLv2.disabled = this.state !== "running" || !buy2.ok;
    this.ui.buyLv3.disabled = this.state !== "running" || !buy3.ok;

    if (this.player.level >= 2) {
      this.ui.buyLv2.textContent = "2 级（已拥有）";
    } else {
      this.ui.buyLv2.textContent = "购买 2 级（500）";
    }

    if (this.player.level >= 3) {
      this.ui.buyLv3.textContent = "3 级（已拥有）";
    } else {
      this.ui.buyLv3.textContent = "购买 3 级（1000）";
    }

    const nextAutoLevelTotal = this.player.level >= 3 ? null : this.player.level * 500;
    if (nextAutoLevelTotal == null) {
      this.ui.shopHint.textContent = "已达到最高 3 级。";
    } else {
      const remaining = Math.max(0, nextAutoLevelTotal - this.totalScore);
      this.ui.shopHint.textContent = `自动升级：累计得分每 500 升 1 级（还差 ${remaining}）`;
    }

    const bombEnabled = this.player.hasBombSkill;
    const shieldEnabled = this.player.hasShieldSkill;
    this.ui.buySkillBomb.disabled =
      this.state !== "running" ||
      bombEnabled ||
      this.player.level < 2 ||
      this.score < 800;
    this.ui.buySkillShield.disabled =
      this.state !== "running" ||
      shieldEnabled ||
      this.player.level < 3 ||
      this.score < 1200;

    this.ui.buySkillBomb.textContent = bombEnabled
      ? "炸弹(Q)（已解锁）"
      : "解锁 炸弹(Q)（800 | ≥2级）";
    this.ui.buySkillShield.textContent = shieldEnabled
      ? "护盾（已解锁）"
      : "解锁 护盾（1200 | ≥3级）";

    if (bombEnabled) {
      const cd = this.player.bombCooldown <= 0 ? "就绪" : `${Math.ceil(this.player.bombCooldown)}s`;
      this.ui.skillHint.textContent = `炸弹(Q)：${cd}；护盾：${shieldEnabled ? "已启用减伤" : "未解锁"}`;
    } else {
      this.ui.skillHint.textContent = "炸弹：清屏并获得少量积分；护盾：减伤并延长无敌时间。";
    }
  }

  spawnEnemy() {
    const w = this.canvas.width;
    const x = 50 + Math.random() * (w - 100);

    const difficultyFactor = this.difficultyFactor * this.levelDifficultyFactor;
    const baseSpeed = 80 + Math.random() * 90;
    const speed = baseSpeed * difficultyFactor;

    let hp = 1;
    let size = 18 + Math.random() * 10;
    const tankChance = 0.2 * difficultyFactor * (0.95 + 0.1 * (this.player.level - 1));
    if (Math.random() < tankChance) {
      hp = 3;
      size = 26 + Math.random() * 10;
    }

    this.enemies.push(new Enemy(x, -size, speed, hp, size));
  }

  handleCollisions() {
    this.player.bullets.forEach((b) => {
      this.enemies.forEach((e) => {
        if (!b.active || !e.active) return;
        const dx = b.x - e.x;
        const dy = b.y - e.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < e.size * 0.9) {
          b.active = false;
          e.hp -= 1;
          if (e.hp <= 0) {
            e.active = false;
            this.addPoints(10);
            this.audio.play("explode");
            this.addExplosion(e.x, e.y, 1);
            this.addShake(6, 0.16);
          } else {
            this.addPoints(3);
            this.audio.play("hit");
            this.addExplosion(b.x, b.y, 0.45);
          }
        }
      });
    });

    if (this.player.invincibleTime > 0) return;

    const box = this.player.getHitBox();
    for (const e of this.enemies) {
      if (!e.active) continue;
      const dx = Math.abs(e.x - (box.x + box.w / 2));
      const dy = Math.abs(e.y - (box.y + box.h / 2));

      if (dx < box.w / 2 + e.size * 0.6 && dy < box.h / 2 + e.size * 0.6) {
        e.active = false;
        this.player.applyDamage(this.collisionDamage);
        this.audio.play("damage");
        this.addExplosion(this.player.x, this.player.y, 0.9);
        this.addShake(10, 0.22);
        if (this.player.hp <= 0) {
          this.updateUI();
          this.gameOver();
          return;
        }
      }
    }

    this.updateUI();
  }

  tryUseBombSkill() {
    if (!this.player.hasBombSkill) return;
    if (this.player.level < 2) return;
    if (this.player.bombCooldown > 0) return;
    if (this.enemies.length === 0) {
      this.player.bombCooldown = 6;
      return;
    }

    const cleared = this.enemies.length;
    this.enemies.forEach((e) => {
      e.active = false;
    });
    this.enemies = [];

    // 清屏给予少量积分奖励（避免刷分过快）
    this.addPoints(Math.min(80, cleared * 6));
    this.player.bombCooldown = 12;
    this.audio.play("bomb");
    this.addShake(14, 0.28);
    this.addExplosion(this.player.x, this.player.y - 40, 1.6);
  }

  update(delta) {
    if (this.paused) {
      // 即使暂停也更新轻微的闪光/抖动衰减和粒子寿命，保持画面自然
      this.particles.forEach((p) => p.update(delta * 0.4));
      this.particles = this.particles.filter((p) => p.active);
      this.shakeTime = Math.max(0, this.shakeTime - delta * 0.6);
      if (this.shakeTime <= 0) this.shakeStrength = 0;
      this.levelFlashTime = Math.max(0, this.levelFlashTime - delta * 0.4);
      this.shockwaves.forEach((s) => {
        s.life -= delta * 0.4;
        if (s.life > 0) {
          const t = 1 - s.life / s.maxLife;
          s.r = 24 + (s.maxR - 24) * t;
        }
      });
      this.shockwaves = this.shockwaves.filter((s) => s.life > 0);
      return;
    }
    const difficultyFactor = this.difficultyFactor * this.levelDifficultyFactor;

    this.starField.update(delta * (0.6 + 0.3 * difficultyFactor));

    this.player.update(delta, this.input, difficultyFactor);
    if (this.input.bombPressed) {
      this.tryUseBombSkill();
    }

    this.enemySpawnTimer -= delta;
    if (this.enemySpawnTimer <= 0) {
      this.spawnEnemy();
      const baseInterval = this.baseSpawnInterval;
      const minInterval = 0.4;
      const factor = 1 / difficultyFactor;
      this.enemySpawnInterval = Math.max(
        minInterval,
        baseInterval * factor * (0.9 + Math.random() * 0.4)
      );
      this.enemySpawnTimer = this.enemySpawnInterval;
    }

    this.enemies.forEach((e) => e.update(delta, difficultyFactor, this.canvas.height));
    const escaped = this.enemies.filter((e) => !e.active && e.reachedBottom).length;
    if (escaped > 0) {
      // 敌机(障碍物)到最底端也扣血
      const dmg = escaped * Math.max(1, Math.floor(this.bottomDamage * difficultyFactor));
      this.player.hp = Math.max(0, this.player.hp - dmg);
      this.audio.play("damage");
      this.addShake(8, 0.18);
      if (this.player.hp <= 0) {
        this.updateUI();
        this.gameOver();
        return;
      }
      this.updateUI();
    }
    this.enemies = this.enemies.filter((e) => e.active);

    this.particles.forEach((p) => p.update(delta));
    this.particles = this.particles.filter((p) => p.active);
    this.shakeTime = Math.max(0, this.shakeTime - delta);
    if (this.shakeTime <= 0) this.shakeStrength = 0;
    this.levelFlashTime = Math.max(0, this.levelFlashTime - delta);

    this.shockwaves.forEach((s) => {
      s.life -= delta;
      if (s.life > 0) {
        const t = 1 - s.life / s.maxLife;
        s.r = 24 + (s.maxR - 24) * t;
      }
    });
    this.shockwaves = this.shockwaves.filter((s) => s.life > 0);

    this.handleCollisions();
  }

  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    if (this.shakeTime > 0) {
      const t = this.shakeTime;
      const strength = this.shakeStrength * (0.4 + 0.6 * Math.min(1, t * 6));
      const ox = (Math.random() * 2 - 1) * strength;
      const oy = (Math.random() * 2 - 1) * strength;
      ctx.save();
      ctx.translate(ox, oy);
    } else {
      ctx.save();
    }

    const grad = ctx.createLinearGradient(
      0,
      0,
      0,
      this.canvas.height
    );
    grad.addColorStop(0, "#020617");
    grad.addColorStop(1, "#020617");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    this.starField.draw(ctx);

    this.enemies.forEach((e) => e.draw(ctx));

    this.player.draw(ctx);

    this.particles.forEach((p) => p.draw(ctx));

    this.shockwaves.forEach((s) => {
      const t = s.life / s.maxLife;
      ctx.save();
      ctx.strokeStyle = `rgba(248, 250, 252, ${0.45 * t})`;
      ctx.lineWidth = 2.2 * t;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });

    if (this.paused && this.state === "running") {
      ctx.save();
      ctx.fillStyle = "rgba(15, 23, 42, 0.45)";
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.font = "20px system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI'";
      ctx.fillStyle = "rgba(226, 232, 240, 0.95)";
      ctx.textAlign = "center";
      ctx.fillText("已暂停 - 按 P 或 点击“继续”恢复", this.canvas.width / 2, this.canvas.height / 2);
      ctx.restore();
    }

    if (this.levelFlashTime > 0) {
      const a = Math.min(1, this.levelFlashTime / 0.7);
      const r = 46 + 30 * (1 - a);
      const g = ctx.createRadialGradient(this.player.x, this.player.y, 10, this.player.x, this.player.y, r);
      g.addColorStop(0, `rgba(56, 189, 248, ${0.55 * a})`);
      g.addColorStop(1, "rgba(56, 189, 248, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(this.player.x, this.player.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  loop(timestamp) {
    if (this.state !== "running") return;
    let delta = (timestamp - this.lastTime) / 1000;
    this.lastTime = timestamp;

    delta = Math.min(delta, 1 / 30);

    this.update(delta);
    this.draw();

    if (this.state === "running") {
      requestAnimationFrame((ts) => this.loop(ts));
    }
  }
}

function setupGame() {
  const canvas = document.getElementById("gameCanvas");
  const scoreEl = document.getElementById("score");
  const hpTextEl = document.getElementById("hpText");
  const hpFillEl = document.getElementById("hpFill");
  const planeLevelEl = document.getElementById("planeLevel");
  const difficultySelect = document.getElementById("difficulty");
  const buyLv2 = document.getElementById("buyLv2");
  const buyLv3 = document.getElementById("buyLv3");
  const shopHint = document.getElementById("shopHint");
  const buySkillBomb = document.getElementById("buySkillBomb");
  const buySkillShield = document.getElementById("buySkillShield");
  const skillHint = document.getElementById("skillHint");
  const audioToggle = document.getElementById("audioToggle");
  const audioVolume = document.getElementById("audioVolume");
  const pauseButton = document.getElementById("pauseButton");
  const startOverlay = document.getElementById("startOverlay");
  const gameOverOverlay = document.getElementById("gameOverOverlay");
  const startButton = document.getElementById("startButton");
  const restartButton = document.getElementById("restartButton");
  const finalScoreEl = document.getElementById("finalScore");

  const ui = {
    score: scoreEl,
    hpText: hpTextEl,
    hpFill: hpFillEl,
    planeLevel: planeLevelEl,
    buyLv2,
    buyLv3,
    shopHint,
    buySkillBomb,
    buySkillShield,
    skillHint,
    pauseButton,
    showGameOver(score) {
      finalScoreEl.textContent = score.toString();
      gameOverOverlay.classList.add("visible");
    },
  };

  const game = new Game(canvas, ui);
  game.updateUI();

  function syncAudioUI() {
    audioToggle.textContent = game.audio.enabled ? "已开启" : "开启";
  }
  syncAudioUI();
  game.audio.setVolume(Number(audioVolume.value) / 100);

  // 首次用户交互时自动启用声音（满足浏览器手势要求）
  let audioPrimed = false;
  function primeAudioOnce() {
    if (audioPrimed) return;
    audioPrimed = true;
    game.audio.setEnabled(true);
    syncAudioUI();
  }
  window.addEventListener("pointerdown", primeAudioOnce, { once: true });
  window.addEventListener("keydown", primeAudioOnce, { once: true });

  // 鼠标移动控制飞机位置
  canvas.addEventListener("pointermove", (e) => {
    if (game.state !== "running") return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    game.player.x = Math.max(
      game.player.width * 0.6,
      Math.min(game.canvas.width - game.player.width * 0.6, x)
    );
    game.player.y = Math.max(
      game.player.height * 0.7,
      Math.min(game.canvas.height - game.player.height * 0.6, y)
    );
  });

  // 右键使用炸弹技能（如果已解锁）
  canvas.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    if (game.state !== "running") return;
    game.tryUseBombSkill();
  });

  difficultySelect.addEventListener("change", (e) => {
    game.setDifficulty(e.target.value);
  });

  startButton.addEventListener("click", () => {
    primeAudioOnce();
    startOverlay.classList.remove("visible");
    gameOverOverlay.classList.remove("visible");
    game.setDifficulty(difficultySelect.value);
    game.start();
  });

  restartButton.addEventListener("click", () => {
    primeAudioOnce();
    gameOverOverlay.classList.remove("visible");
    game.setDifficulty(difficultySelect.value);
    game.start();
  });

  buyLv2.addEventListener("click", () => {
    if (game.state !== "running") return;
    game.buyLevel(2);
  });
  buyLv3.addEventListener("click", () => {
    if (game.state !== "running") return;
    game.buyLevel(3);
  });

  buySkillBomb.addEventListener("click", () => {
    if (game.state !== "running") return;
    if (game.player.hasBombSkill) return;
    if (game.player.level < 2) return;
    if (game.score < 800) return;
    game.score -= 800;
    game.player.hasBombSkill = true;
    game.player.bombCooldown = 0;
    game.audio.play("buy");
    game.updateUI();
  });

  buySkillShield.addEventListener("click", () => {
    if (game.state !== "running") return;
    if (game.player.hasShieldSkill) return;
    if (game.player.level < 3) return;
    if (game.score < 1200) return;
    game.score -= 1200;
    game.player.hasShieldSkill = true;
    game.audio.play("buy");
    game.updateUI();
  });

  pauseButton.addEventListener("click", () => {
    game.togglePause();
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "p" || e.key === "P") {
      game.togglePause();
    }
  });

  // 声音：浏览器需用户手势后才能播放，所以用按钮显式开启
  audioToggle.addEventListener("click", () => {
    const next = !game.audio.enabled;
    game.audio.setEnabled(next);
    syncAudioUI();
    if (next) game.audio.play("levelup");
  });
  audioVolume.addEventListener("input", (e) => {
    const v = Number(e.target.value) / 100;
    game.audio.setVolume(v);
  });

  let lastIdleTime = performance.now();
  function idleLoop(ts) {
    if (game.state !== "idle") return;
    const ctx = canvas.getContext("2d");
    const delta = Math.min((ts - lastIdleTime) / 1000, 1 / 30);
    lastIdleTime = ts;

    game.starField.update(delta * 0.7);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    game.starField.draw(ctx);

    const hint = "点击「开始战斗」开始游戏";
    ctx.save();
    ctx.font = "16px system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI'";
    ctx.fillStyle = "rgba(148, 163, 184, 0.9)";
    ctx.textAlign = "center";
    ctx.fillText(hint, canvas.width / 2, canvas.height * 0.6);
    ctx.restore();

    requestAnimationFrame(idleLoop);
  }
  requestAnimationFrame(idleLoop);
}

window.addEventListener("DOMContentLoaded", setupGame);

