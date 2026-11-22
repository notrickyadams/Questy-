// Canvas pixel pet. Idles at ~3 fps and only redraws when the frame changes;
// short animations (happy hop, level-up flash, reminder shake) run at ~12 fps
// and then stop. Everything pauses while the window is hidden, to stay light on CPU.
(function () {
  'use strict';

  const { FRAMES, FRAME_ORDER, TOP_MARGIN, compose } = window.PetArt;
  const CANVAS = 24;        // logical pixels for the built-in pet; CSS scales to 96px
  const ORIGIN_X = 4;
  const ORIGIN_Y = 4;       // where body row 0 sits when not bobbing
  const IDLE_MS = 300;
  const SLEEPY_MS = 600;
  const ANIM_MS = 80;

  // Per-frame [bob offset, face, flash, 'evolve', x offset] for each one-shot animation.
  const ANIMS = {
    excited: Array.from({ length: 18 }, (_, i) => [i % 4 < 2 ? 0 : -1, 'excited', 0, null, i % 2 ? 1 : -1])
      .concat([[0, 'excited'], [0, 'excited'], [0, 'excited']]),
    happy: [[0, 'happy'], [-1, 'happy'], [-2, 'happy'], [-1, 'happy'], [0, 'happy'],
      [0, 'happy'], [-1, 'happy'], [-2, 'happy'], [-1, 'happy'], [0, 'happy'], [0, 'happy']],
    levelup: [[0, 'happy', 1], [-1, 'happy'], [-2, 'happy', 1], [-2, 'happy'], [-2, 'happy', 1],
      [-2, 'happy'], [-2, 'happy', 1, 'evolve'], [-2, 'happy'], [-2, 'happy', 1], [-1, 'happy'],
      [0, 'happy'], [-1, 'happy'], [-2, 'happy'], [-1, 'happy'], [0, 'happy']],
  };

  // Small "z" drifting up next to a sleepy pet: [x, y] pixels.
  const ZZZ = [[0, 0], [1, 0], [2, 0], [1, 1], [0, 2], [1, 2], [2, 2]];

  class Sprite {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.stage = 0;
      this.mood = 'idle';         // idle | sleepy (happy/excited are one-shot animations)
      this.look = {};             // { hat, skin } from equipped loot
      this.custom = null;         // { image, frameSize, frames } for a PNG sheet
      this.tick = 0;
      this.timer = null;
      this.anim = null;
      this.lastKey = '';
      this.resize(CANVAS);
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) this.stop(); else this.start();
      });
      this.start();
    }

    resize(size) {
      this.size = size;
      this.canvas.width = size;
      this.canvas.height = size;
      this.ctx.imageSmoothingEnabled = false;
      this.lastKey = '';
    }

    start() {
      if (this.timer) return;
      const loop = () => {
        this.step();
        const delay = this.anim ? ANIM_MS : this.mood === 'sleepy' ? SLEEPY_MS : IDLE_MS;
        this.timer = setTimeout(loop, delay);
      };
      loop();
    }

    stop() {
      clearTimeout(this.timer);
      this.timer = null;
    }

    restart() {
      this.stop();
      this.lastKey = '';
      if (!document.hidden) this.start();
    }

    redraw() {
      this.lastKey = '';
      this.step(true);
    }

    setStage(stage) { this.stage = stage; this.redraw(); }
    setLook({ hat = null, skin = null } = {}) { this.look = { hat, skin }; this.redraw(); }
    setMood(mood) {
      if (mood === this.mood) return;
      this.mood = mood;
      this.redraw();
    }

    // Use a PNG sprite sheet ({ dataUrl, frameSize, frames }) or null for the built-in pet.
    setCustomSheet(sheet) {
      if (!sheet) {
        this.custom = null;
        this.resize(CANVAS);
        this.redraw();
        return Promise.resolve();
      }
      return new Promise((resolve) => {
        const image = new Image();
        image.onload = () => {
          this.custom = { image, frameSize: sheet.frameSize, frames: sheet.frames };
          // Same proportions as the built-in pet: frame plus a margin for bobbing and the shadow.
          this.resize(Math.round(sheet.frameSize * 1.5));
          this.redraw();
          resolve();
        };
        image.onerror = () => resolve();
        image.src = sheet.dataUrl;
      });
    }

    // name: 'happy' | 'levelup' | 'excited'. For level-up, `nextStage` is applied mid-animation.
    play(name, { nextStage } = {}) {
      this.anim = { frames: ANIMS[name], i: 0, nextStage };
      this.restart();
    }

    step(redrawOnly) {
      if (!redrawOnly) this.tick++;
      let bob;
      let face = 'idle';
      let flash = false;
      let dx = 0;

      if (this.anim) {
        const frame = this.anim.frames[this.anim.i];
        [bob, face] = frame;
        flash = !!frame[2];
        dx = frame[4] || 0;
        if (frame[3] === 'evolve' && this.anim.nextStage != null) this.stage = this.anim.nextStage;
        if (!redrawOnly && ++this.anim.i >= this.anim.frames.length) this.anim = null;
      } else if (this.mood === 'sleepy') {
        bob = this.tick % 4 < 2 ? 0 : 1;
        face = 'sleepy';
      } else {
        bob = this.tick % 4 < 2 ? 0 : 1;
        if (Math.random() < 0.06) face = 'blink';
      }

      const sparkle = this.stage === 3 && !this.custom ? Math.floor(this.tick / 2) % 4 : -1;
      const zz = face === 'sleepy' ? this.tick % 6 : -1;
      const key = `${bob}|${face}|${flash}|${this.stage}|${sparkle}|${dx}|${zz}`;
      if (key === this.lastKey) return;  // nothing changed, skip the redraw
      this.lastKey = key;
      this.ctx.clearRect(0, 0, this.size, this.size);
      if (this.custom) this.drawCustom(face, bob, dx);
      else this.draw(face, bob, flash, sparkle, dx);
      if (zz >= 0) this.drawZ(zz);
    }

    draw(face, bob, flash, sparkle, dx) {
      const { ctx } = this;
      const art = compose(FRAMES[face], this.stage, this.look);

      // Shadow shrinks as the pet rises.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      const shadowW = 10 + bob * 2;
      ctx.fillRect((CANVAS - shadowW) / 2, ORIGIN_Y + 16, shadowW, 2);

      const x0 = ORIGIN_X + dx;
      const y0 = ORIGIN_Y - TOP_MARGIN + bob;
      for (let y = 0; y < art.rows.length; y++) {
        const row = art.rows[y];
        for (let x = 0; x < row.length; x++) {
          const ch = row[x];
          if (ch === '.') continue;
          ctx.fillStyle = flash && ch !== 'K' ? '#f4f4f4' : art.palette[ch];
          ctx.fillRect(x0 + x, y0 + y, 1, 1);
        }
      }

      // Twinkling sparkles around the final form: 3 of 4 lit at a time.
      ctx.fillStyle = '#ffcd75';
      art.sparkles.forEach(([sx, sy], i) => {
        if (i === sparkle) return;
        const cx = x0 + sx;
        const cy = ORIGIN_Y + sy;
        ctx.fillRect(cx, cy - 1, 1, 3);
        ctx.fillRect(cx - 1, cy, 3, 1);
      });
    }

    drawCustom(face, bob, dx) {
      const { ctx, size } = this;
      const { image, frameSize, frames } = this.custom;
      const index = FRAME_ORDER.indexOf(face);
      const frame = index >= 0 && index < frames ? index : 0;
      const margin = Math.round((size - frameSize) / 2);
      const unit = Math.max(1, Math.round(frameSize / 16)); // bob in "pet pixels"
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      const shadowW = Math.round(frameSize * 0.6) + bob * 2 * unit;
      ctx.fillRect(Math.round((size - shadowW) / 2), margin + frameSize, shadowW, 2 * unit);
      ctx.drawImage(image, frame * frameSize, 0, frameSize, frameSize,
        margin + dx * unit, margin + bob * unit, frameSize, frameSize);
    }

    // A "z" that drifts up and fades over 6 ticks.
    drawZ(t) {
      const { ctx, size } = this;
      const unit = Math.max(1, Math.round(size / CANVAS));
      ctx.fillStyle = t < 4 ? '#94b0c2' : '#566c86';
      const x0 = size - 5 * unit;
      const y0 = Math.round(size * 0.3) - t * unit;
      for (const [x, y] of ZZZ) ctx.fillRect(x0 + x * unit, y0 + y * unit, unit, unit);
    }
  }

  window.Sprite = Sprite;
})();
