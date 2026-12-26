import type { GameSnapshot, GiftTier } from './types.ts';

interface SnowFlake {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  alpha: number;
  layer: 0 | 1;
}

interface Ember {
  x: number;
  y: number;
  vy: number;
  vx: number;
  life: number;
  maxLife: number;
  r: number;
}

interface DustMote {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
}

interface ZzzParticle {
  x: number;
  y: number;
  vy: number;
  vx: number;
  life: number;
  maxLife: number;
  size: number;
}

interface StarDot {
  x: number;
  y: number;
  r: number;
  phase: number;
}

interface FloatingPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rot: number;
  vrot: number;
  color: string;
  life: number;
  maxLife: number;
}

/**
 * Richly illustrated Christmas Eve storybook diorama renderer.
 * Features wainscot paneling, stone fireplace, swaying knitted stockings,
 * cookies & milk snack beat, arched frosted window with flying Santa sleigh,
 * tinsel-draped Christmas tree, glowing bedside alarm clock, volumetric
 * lantern beam with dust motes, expressive animated Santa, and plaid quilt!
 */
export class StorybookRenderer {
  private snow: SnowFlake[] = [];
  private embers: Ember[] = [];
  private zzzs: ZzzParticle[] = [];
  private dust: DustMote[] = [];
  private stars: StarDot[] = [];
  private confetti: ConfettiPiece[] = [];
  private popups: FloatingPopup[] = [];
  private lastPopupId = 0;
  private lastScoreSeen = 0;
  private scorePopScale = 1;
  private lastZzzCount = 0;
  private eyelidFactor = 0;
  private santaTurn = 0;
  private lanternGlow = 0.25;
  private timeSec = 0;
  private sleighX = -0.2;
  private cookiesEaten = 0;
  private milkLevel = 1;
  private lastState = 'IDLE';

  constructor() {
    for (let i = 0; i < 85; i++) {
      const layer: 0 | 1 = i < 50 ? 0 : 1;
      this.snow.push({
        x: Math.random(),
        y: Math.random(),
        r: layer === 0 ? 1.1 + Math.random() * 1.4 : 2.1 + Math.random() * 2.4,
        vy: layer === 0 ? 0.03 + Math.random() * 0.04 : 0.07 + Math.random() * 0.07,
        vx: -0.015 + Math.random() * 0.03,
        alpha: layer === 0 ? 0.3 + Math.random() * 0.3 : 0.65 + Math.random() * 0.3,
        layer,
      });
    }
    for (let i = 0; i < 24; i++) {
      this.dust.push({
        x: Math.random(),
        y: Math.random(),
        r: 1 + Math.random() * 2.2,
        phase: Math.random() * Math.PI * 2,
        speed: 0.4 + Math.random() * 0.9,
      });
    }
    for (let i = 0; i < 28; i++) {
      this.stars.push({
        x: Math.random(),
        y: Math.random() * 0.58,
        r: 0.8 + Math.random() * 1.4,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public triggerConfettiBurst(width: number, height: number): void {
    const colors = ['#f5c85b', '#ff6b6b', '#7ae2b8', '#fff5d6', '#69b4ff', '#ff9f43'];
    for (let i = 0; i < 95; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 130 + Math.random() * 340;
      this.confetti.push({
        x: width * 0.5,
        y: height * 0.44,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 180,
        w: 6 + Math.random() * 6,
        h: 4 + Math.random() * 4,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 12,
        color: colors[i % colors.length],
        life: 0,
        maxLife: 2.2 + Math.random() * 1.4,
      });
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    dtMs: number,
    snap: GameSnapshot
  ): void {
    const dt = Math.min(0.05, Math.max(0.001, dtMs / 1000));
    this.timeSec += dt;

    // Reset cookies on new round start
    if (snap.santaState === 'ENTERING' && this.lastState !== 'ENTERING') {
      this.cookiesEaten = 0;
      this.milkLevel = 1;
    }
    if (snap.deliveryProgress > 0.38 && this.cookiesEaten === 0 && snap.santaState === 'UNPACKING') {
      this.cookiesEaten = 1;
      this.milkLevel = 0.62;
    }
    if (snap.deliveryProgress > 0.72 && this.cookiesEaten < 2 && snap.santaState === 'UNPACKING') {
      this.cookiesEaten = 2;
      this.milkLevel = 0.25;
    }
    this.lastState = snap.santaState;

    // Sleigh silhouette glides gently across window during IDLE & victory
    if (snap.santaState === 'IDLE' || snap.santaState === 'DROPPED_GIFT') {
      this.sleighX += dt * 0.14;
      if (this.sleighX > 1.35) this.sleighX = -0.35;
    } else {
      this.sleighX = -0.4;
    }

    const targetEyelid =
      snap.santaState === 'IDLE' ||
      snap.santaState === 'DROPPED_GIFT' ||
      snap.santaState === 'CAUGHT'
        ? 0
        : snap.signal.eyesClosed
          ? 1
          : 0;
    this.eyelidFactor += (targetEyelid - this.eyelidFactor) * Math.min(1, dt * 8);

    const targetTurn =
      snap.santaState === 'INSPECTING' || snap.santaState === 'CAUGHT'
        ? 1
        : snap.santaState === 'SUSPICIOUS'
          ? 0.45
          : 0;
    this.santaTurn += (targetTurn - this.santaTurn) * Math.min(1, dt * 6);

    const targetGlow =
      snap.santaState === 'INSPECTING'
        ? 1
        : snap.santaState === 'SUSPICIOUS'
          ? 0.68
          : 0.3;
    this.lanternGlow += (targetGlow - this.lanternGlow) * Math.min(1, dt * 6);

    if (snap.latestPopup && snap.latestPopup.id !== this.lastPopupId) {
      this.lastPopupId = snap.latestPopup.id;
      this.popups.push({
        x: width * snap.latestPopup.xFrac,
        y: height * snap.latestPopup.yFrac,
        text: snap.latestPopup.text,
        color: snap.latestPopup.color,
        life: 0,
        maxLife: 1.25,
      });
    }
    if (snap.score > this.lastScoreSeen) {
      this.scorePopScale = 1.22;
    }
    this.lastScoreSeen = snap.score;
    this.scorePopScale += (1 - this.scorePopScale) * Math.min(1, dt * 10);

    if (snap.zzzEvents > this.lastZzzCount) {
      this.lastZzzCount = snap.zzzEvents;
      this.zzzs.push({
        x: width * (0.24 + Math.random() * 0.1),
        y: height * 0.78,
        vy: -36 - Math.random() * 20,
        vx: 14 + Math.random() * 14,
        life: 0,
        maxLife: 2.5,
        size: 16 + Math.random() * 9,
      });
    } else if (snap.zzzEvents < this.lastZzzCount) {
      this.lastZzzCount = snap.zzzEvents;
    }

    const bpm = snap.signal.pulseBpm ?? 72;
    const pulseWave = Math.pow(Math.max(0, Math.sin(this.timeSec * (bpm / 60) * Math.PI)), 2);

    ctx.save();
    // Subtle suspense tremor when suspicion is high
    if (snap.santaState === 'INSPECTING' && snap.suspicion > 0.35) {
      const mag = (snap.suspicion - 0.35) * 4.5;
      ctx.translate(
        (Math.random() - 0.5) * mag,
        (Math.random() - 0.5) * mag
      );
    }

    this.drawRoomBackdrop(ctx, width, height, pulseWave);
    this.drawWallArt(ctx, width, height);
    this.drawArchedWindow(ctx, width, height, dt);
    this.drawFireplace(ctx, width, height, dt, pulseWave, snap.suspicion);
    this.drawCookiesTable(ctx, width, height);
    this.drawChristmasTree(ctx, width, height, pulseWave, snap.giftTier);
    this.drawGifts(ctx, width, height, snap.giftTier);
    this.drawSanta(ctx, width, height, snap, pulseWave);
    this.drawLanternBeam(ctx, width, height, snap);
    this.drawQuiltAndClock(ctx, width, height, snap, this.eyelidFactor);
    this.drawPeekFeedback(ctx, width, height, snap);
    this.drawZzzParticles(ctx, dt);
    this.drawFloatingPopups(ctx, dt);
    this.drawConfetti(ctx, dt);
    this.drawEyelidCurtain(ctx, width, height, this.eyelidFactor, snap);
    this.drawCanvasStatusBanner(ctx, width, height, snap);
    this.drawScoreBadge(ctx, width, height, snap);
    ctx.restore();
  }

  private drawRoomBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    pulseWave: number
  ): void {
    const floorY = h * 0.72;
    // Deep cozy midnight-spruce wall gradient
    const wall = ctx.createLinearGradient(0, 0, 0, floorY);
    wall.addColorStop(0, '#0a1628');
    wall.addColorStop(0.55, '#132840');
    wall.addColorStop(1, '#1b3145');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, w, h);

    // Subtle damask vertical stripes
    ctx.fillStyle = 'rgba(255, 228, 178, 0.028)';
    const stripeW = Math.max(24, w / 26);
    for (let x = 0; x < w; x += stripeW * 2) {
      ctx.fillRect(x, 0, stripeW, floorY);
    }

    // Wainscot lower wood paneling
    const wainscotY = floorY * 0.68;
    ctx.fillStyle = '#261b18';
    ctx.fillRect(0, wainscotY, w, floorY - wainscotY);
    ctx.fillStyle = '#4e3427';
    ctx.fillRect(0, wainscotY - 4, w, 7);

    const panelW = Math.max(46, w / 14);
    ctx.strokeStyle = 'rgba(240, 198, 134, 0.1)';
    ctx.lineWidth = 2;
    for (let px = 8; px < w - 12; px += panelW) {
      ctx.strokeRect(px, wainscotY + 12, panelW - 14, floorY - wainscotY - 26);
    }

    // Warm fireplace bounce light
    const fx = w * 0.51;
    const fy = h * 0.56;
    const fireSpill = ctx.createRadialGradient(fx, fy, 16, fx, fy, Math.max(w, h) * 0.66);
    fireSpill.addColorStop(0, `rgba(255, 168, 72, ${0.32 + pulseWave * 0.09})`);
    fireSpill.addColorStop(0.38, `rgba(228, 114, 42, ${0.13 + pulseWave * 0.04})`);
    fireSpill.addColorStop(1, 'rgba(10, 22, 40, 0)');
    ctx.fillStyle = fireSpill;
    ctx.fillRect(0, 0, w, h);

    // Plank hardwood floor
    const floorGrad = ctx.createLinearGradient(0, floorY, 0, h);
    floorGrad.addColorStop(0, '#44281a');
    floorGrad.addColorStop(0.45, '#331d13');
    floorGrad.addColorStop(1, '#1c0f0a');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, floorY, w, h - floorY);

    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 1.5;
    for (let i = 1; i <= 5; i++) {
      const py = floorY + (i / 6) * (h - floorY);
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
      ctx.stroke();
    }

    // Rich crimson & gold oval hearth rug
    ctx.save();
    ctx.fillStyle = '#6f2128';
    ctx.beginPath();
    ctx.ellipse(w * 0.52, h * 0.79, w * 0.36, h * 0.072, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(241, 198, 118, 0.52)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(w * 0.52, h * 0.79, w * 0.32, h * 0.056, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 240, 200, 0.22)';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.ellipse(w * 0.52, h * 0.79, w * 0.26, h * 0.042, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Lush ceiling garland + warm fairy bulbs
    const drawGarlandSpan = (x0: number, x1: number, sag: number) => {
      ctx.strokeStyle = '#184e35';
      ctx.lineWidth = Math.max(10, h * 0.02);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x0, h * 0.065);
      ctx.quadraticCurveTo((x0 + x1) / 2, h * 0.065 + sag, x1, h * 0.065);
      ctx.stroke();
      ctx.strokeStyle = '#28754e';
      ctx.lineWidth = Math.max(4, h * 0.008);
      ctx.stroke();
    };
    drawGarlandSpan(-10, w * 0.36, h * 0.06);
    drawGarlandSpan(w * 0.32, w * 0.68, h * 0.045);
    drawGarlandSpan(w * 0.64, w + 10, h * 0.06);

    for (let i = 1; i <= 15; i++) {
      const t = i / 16;
      const gx = w * t;
      const gy = h * 0.072 + Math.abs(Math.sin(t * Math.PI * 3)) * h * 0.036;
      const glow = 0.55 + 0.45 * Math.sin(this.timeSec * 2.4 + i * 0.8 + pulseWave * 1.5);
      const col = i % 3 === 0 ? '#ff6f61' : i % 3 === 1 ? '#ffd86b' : '#7ae7b9';
      ctx.fillStyle = `rgba(255, 224, 145, ${0.3 * glow})`;
      ctx.beginPath();
      ctx.arc(gx, gy + 5, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(gx, gy + 5, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawWallArt(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    if (w < 460) return;
    const fx = w * 0.295;
    const fy = h * 0.23;
    const fw = Math.min(72, w * 0.072);
    const fh = fw * 1.15;

    ctx.fillStyle = '#5e3d28';
    ctx.beginPath();
    ctx.roundRect(fx - 5, fy - 5, fw + 10, fh + 10, 4);
    ctx.fill();
    ctx.strokeStyle = '#d4a658';
    ctx.lineWidth = 2;
    ctx.strokeRect(fx - 2, fy - 2, fw + 4, fh + 4);

    // Mini snowy pine painting
    const grad = ctx.createLinearGradient(fx, fy, fx, fy + fh);
    grad.addColorStop(0, '#1e3a5f');
    grad.addColorStop(1, '#dce9f7');
    ctx.fillStyle = grad;
    ctx.fillRect(fx, fy, fw, fh);

    ctx.fillStyle = '#214d3b';
    ctx.beginPath();
    ctx.moveTo(fx + fw * 0.5, fy + fh * 0.24);
    ctx.lineTo(fx + fw * 0.22, fy + fh * 0.78);
    ctx.lineTo(fx + fw * 0.78, fy + fh * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff5cf';
    ctx.beginPath();
    ctx.arc(fx + fw * 0.74, fy + fh * 0.2, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawArchedWindow(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    dt: number
  ): void {
    const isPortrait = w < 540;
    const wx = isPortrait ? w * 0.045 : w * 0.065;
    const ww = isPortrait ? w * 0.24 : Math.min(w * 0.21, h * 0.31);
    const wh = isPortrait ? h * 0.26 : h * 0.38;
    const wy = isPortrait ? h * 0.22 : h * 0.16;
    const archR = ww / 2;

    const traceArch = () => {
      ctx.beginPath();
      ctx.moveTo(wx, wy + wh);
      ctx.lineTo(wx, wy + archR * 0.72);
      ctx.quadraticCurveTo(wx + ww / 2, wy - archR * 0.3, wx + ww, wy + archR * 0.72);
      ctx.lineTo(wx + ww, wy + wh);
      ctx.closePath();
    };

    ctx.save();
    traceArch();
    ctx.clip();

    const sky = ctx.createLinearGradient(wx, wy, wx, wy + wh);
    sky.addColorStop(0, '#07152e');
    sky.addColorStop(0.6, '#14335b');
    sky.addColorStop(1, '#265180');
    ctx.fillStyle = sky;
    ctx.fillRect(wx, wy - 20, ww, wh + 30);

    // Twinkling stars
    for (const s of this.stars) {
      const tw = 0.4 + 0.6 * Math.sin(this.timeSec * 2.5 + s.phase);
      ctx.fillStyle = `rgba(255, 250, 224, ${tw * 0.9})`;
      ctx.beginPath();
      ctx.arc(wx + s.x * ww, wy + s.y * wh, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Luminous moon + halo
    const mx = wx + ww * 0.68;
    const my = wy + wh * 0.26;
    const mr = Math.min(ww, wh) * 0.12;
    ctx.fillStyle = 'rgba(255, 244, 198, 0.18)';
    ctx.beginPath();
    ctx.arc(mx, my, mr * 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff5cf';
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();

    // Animated flying Santa sleigh & reindeer silhouette crossing the moon!
    if (this.sleighX > -0.3 && this.sleighX < 1.3) {
      const sx = wx + this.sleighX * ww;
      const sy = wy + wh * 0.3 + Math.sin(this.timeSec * 4) * 4;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.fillStyle = '#091529';
      // Sleigh body
      ctx.beginPath();
      ctx.roundRect(-14, -4, 16, 7, 2);
      ctx.fill();
      ctx.fillRect(-10, -9, 6, 6);
      // Reins
      ctx.strokeStyle = '#091529';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(2, -1);
      ctx.lineTo(18, -3);
      ctx.stroke();
      // Reindeer silhouette + glowing Rudolph nose!
      ctx.beginPath();
      ctx.ellipse(20, -3, 6, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(24, -8, 2, 5);
      ctx.fillStyle = '#ff5e57';
      ctx.beginPath();
      ctx.arc(28, -7, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Snowy hills & distant cabin pines
    ctx.fillStyle = '#c5dff4';
    ctx.beginPath();
    ctx.moveTo(wx, wy + wh);
    ctx.quadraticCurveTo(wx + ww * 0.38, wy + wh * 0.72, wx + ww, wy + wh * 0.85);
    ctx.lineTo(wx + ww, wy + wh);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#143045';
    [0.18, 0.33, 0.82].forEach((px, i) => {
      const bx = wx + ww * px;
      const by = wy + wh * (0.86 + (i === 1 ? -0.02 : 0.01));
      ctx.beginPath();
      ctx.moveTo(bx, by - 26);
      ctx.lineTo(bx - 10, by);
      ctx.lineTo(bx + 10, by);
      ctx.closePath();
      ctx.fill();
    });

    // Parallax snowfall
    for (const f of this.snow) {
      f.y += f.vy * dt * 2.1;
      f.x += (f.vx + Math.sin(this.timeSec + f.y * 6) * 0.012) * dt * 1.4;
      if (f.y > 1.04) {
        f.y = -0.05;
        f.x = Math.random();
      }
      if (f.x < -0.04) f.x = 1.02;
      if (f.x > 1.04) f.x = -0.02;
      ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha})`;
      ctx.beginPath();
      ctx.arc(wx + f.x * ww, wy + f.y * wh, f.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft glass frost corners
    const frost = ctx.createRadialGradient(
      wx + ww * 0.5, wy + wh * 0.55, ww * 0.25,
      wx + ww * 0.5, wy + wh * 0.55, ww * 0.82
    );
    frost.addColorStop(0, 'rgba(218, 240, 255, 0)');
    frost.addColorStop(1, 'rgba(218, 240, 255, 0.25)');
    ctx.fillStyle = frost;
    ctx.fillRect(wx, wy, ww, wh);
    ctx.restore();

    // Window frame
    ctx.strokeStyle = '#6c422c';
    ctx.lineWidth = 8;
    traceArch();
    ctx.stroke();

    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(wx + ww / 2, wy + 8);
    ctx.lineTo(wx + ww / 2, wy + wh);
    ctx.moveTo(wx, wy + wh * 0.54);
    ctx.lineTo(wx + ww, wy + wh * 0.54);
    ctx.stroke();

    // Snow-dusted sill
    ctx.fillStyle = '#8b573b';
    ctx.beginPath();
    ctx.roundRect(wx - 10, wy + wh - 2, ww + 20, 13, 4);
    ctx.fill();
  }

  private drawFireplace(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    dt: number,
    pulseWave: number,
    suspicion: number
  ): void {
    const isPortrait = w < 540;
    const fw = isPortrait ? w * 0.35 : Math.min(w * 0.27, 275);
    const fh = isPortrait ? h * 0.31 : h * 0.35;
    const fx = (isPortrait ? w * 0.46 : w * 0.51) - fw / 2;
    const fy = h * 0.72 - fh;

    // Stone chimney breast
    ctx.fillStyle = '#47302c';
    ctx.fillRect(fx + fw * 0.14, 0, fw * 0.72, fy + 10);

    // Individual stone blocks on fireplace body
    ctx.fillStyle = '#5c3c34';
    ctx.beginPath();
    ctx.roundRect(fx, fy, fw, fh, [4, 4, 0, 0]);
    ctx.fill();

    const rows = 6;
    const rowH = fh / rows;
    for (let r = 0; r < rows; r++) {
      const offset = r % 2 === 0 ? 0 : 18;
      for (let bx = fx + 6 - offset; bx < fx + fw - 12; bx += 42) {
        const sx = Math.max(fx + 4, bx);
        const sw = Math.min(fx + fw - 4 - sx, 38);
        if (sw < 10) continue;
        ctx.fillStyle = (r + Math.floor(bx)) % 3 === 0 ? '#74483c' : '#653e34';
        ctx.beginPath();
        ctx.roundRect(sx, fy + r * rowH + 3, sw, rowH - 6, 4);
        ctx.fill();
      }
    }

    // Carved mantle shelf
    ctx.fillStyle = '#4f2f1f';
    ctx.beginPath();
    ctx.roundRect(fx - 16, fy - 14, fw + 32, 22, 6);
    ctx.fill();
    ctx.fillStyle = '#6b412c';
    ctx.fillRect(fx - 14, fy - 12, fw + 28, 5);

    // Evergreen pine swag + holly berries on mantle
    ctx.strokeStyle = '#1f5e3e';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(fx + 8, fy - 14);
    ctx.quadraticCurveTo(fx + fw / 2, fy - 6, fx + fw - 8, fy - 14);
    ctx.stroke();
    [0.2, 0.5, 0.8].forEach((p) => {
      const hx = fx + fw * p;
      ctx.fillStyle = '#d9383a';
      ctx.beginPath();
      ctx.arc(hx - 3, fy - 13, 3.2, 0, Math.PI * 2);
      ctx.arc(hx + 3, fy - 11, 3.2, 0, Math.PI * 2);
      ctx.fill();
    });

    // Two warm pillar candles on mantle
    [fx + 10, fx + fw - 10].forEach((cx, idx) => {
      const ch = idx === 0 ? 28 : 22;
      ctx.fillStyle = '#f6eed9';
      ctx.fillRect(cx - 5, fy - 14 - ch, 10, ch);
      const flick = Math.sin(this.timeSec * 11 + idx * 2) * 1.6;
      ctx.fillStyle = 'rgba(255, 222, 120, 0.35)';
      ctx.beginPath();
      ctx.arc(cx, fy - 20 - ch, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffcb52';
      ctx.beginPath();
      ctx.ellipse(cx + flick * 0.4, fy - 19 - ch, 3.2, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    // Gently swaying knitted stockings
    const stockings = [
      { color: '#c43a3e', stripe: '#f7e090', x: 0.22 },
      { color: '#2b7a52', stripe: '#f7f1e3', x: 0.5 },
      { color: '#d49d3b', stripe: '#a62c32', x: 0.78 },
    ];
    stockings.forEach((st, i) => {
      const sx = fx + fw * st.x;
      const sy = fy + 9;
      const sway = Math.sin(this.timeSec * 1.4 + i * 1.5) * 0.04;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(sway);
      ctx.fillStyle = st.color;
      ctx.beginPath();
      ctx.roundRect(-9, 0, 18, 36, 4);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(6, 32, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = st.stripe;
      ctx.fillRect(-9, 16, 18, 5);
      ctx.fillStyle = '#faf3e4';
      ctx.beginPath();
      ctx.roundRect(-11, -1, 22, 10, 3);
      ctx.fill();
      ctx.restore();
    });

    // Firebox opening
    const bx = fx + fw * 0.16;
    const bw = fw * 0.68;
    const bh = fh * 0.54;
    const by = fy + fh - bh;
    ctx.fillStyle = '#180d0b';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh + 2, [26, 26, 0, 0]);
    ctx.fill();

    // Hearth grate & stacked logs
    ctx.fillStyle = '#3b1f14';
    ctx.beginPath();
    ctx.roundRect(bx + bw * 0.14, by + bh - 18, bw * 0.72, 13, 5);
    ctx.fill();
    ctx.fillStyle = '#502c1d';
    ctx.beginPath();
    ctx.roundRect(bx + bw * 0.22, by + bh - 26, bw * 0.54, 11, 5);
    ctx.fill();

    // Multi-layered dancing fire
    const flameBoost = 1 + pulseWave * 0.22 + suspicion * 0.18;
    const flick = Math.sin(this.timeSec * 12) * 5;
    const cx = bx + bw / 2;
    const baseY = by + bh - 16;

    const layers = [
      { w: 0.28, h: 0.72, c: 'rgba(235, 88, 24, 0.92)' },
      { w: 0.19, h: 0.56, c: 'rgba(255, 168, 46, 0.94)' },
      { w: 0.1, h: 0.36, c: 'rgba(255, 242, 166, 0.96)' },
    ];
    layers.forEach((l, i) => {
      const f = i % 2 === 0 ? flick : -flick * 0.7;
      ctx.fillStyle = l.c;
      ctx.beginPath();
      ctx.moveTo(cx - bw * l.w, baseY);
      ctx.quadraticCurveTo(cx - 10, baseY - bh * l.h * 0.78 * flameBoost + f, cx, baseY - bh * l.h * flameBoost);
      ctx.quadraticCurveTo(cx + 12, baseY - bh * l.h * 0.74 * flameBoost - f, cx + bw * l.w, baseY);
      ctx.closePath();
      ctx.fill();
    });

    if (Math.random() < 0.28) {
      this.embers.push({
        x: cx + (Math.random() - 0.5) * bw * 0.42,
        y: baseY - 12,
        vy: -38 - Math.random() * 44,
        vx: (Math.random() - 0.5) * 20,
        life: 0,
        maxLife: 1.0 + Math.random() * 0.85,
        r: 1.4 + Math.random() * 2.1,
      });
    }
    this.embers = this.embers.filter((e) => e.life < e.maxLife);
    for (const e of this.embers) {
      e.life += dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      const a = 1 - e.life / e.maxLife;
      ctx.fillStyle = `rgba(255, 206, 108, ${a})`;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawCookiesTable(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const tx = w * 0.34;
    const ty = h * 0.67;
    if (w < 360) return;

    // Small wooden side table
    ctx.fillStyle = '#5c3724';
    ctx.fillRect(tx - 24, ty, 48, 7);
    ctx.fillRect(tx - 18, ty + 7, 6, h * 0.065);
    ctx.fillRect(tx + 12, ty + 7, 6, h * 0.065);

    // Plate
    ctx.fillStyle = '#f4efe6';
    ctx.beginPath();
    ctx.ellipse(tx - 7, ty - 1, 14, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Remaining chocolate chip cookies (Santa eats them mid-round!)
    const left = Math.max(0, 3 - this.cookiesEaten);
    for (let i = 0; i < left; i++) {
      ctx.fillStyle = '#c88c48';
      ctx.beginPath();
      ctx.ellipse(tx - 12 + i * 5, ty - 3 - (i === 2 ? 3 : 0), 5.5, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#472a15';
      ctx.beginPath();
      ctx.arc(tx - 13 + i * 5, ty - 3 - (i === 2 ? 3 : 0), 0.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Glass of milk
    ctx.fillStyle = 'rgba(220, 238, 250, 0.38)';
    ctx.fillRect(tx + 9, ty - 18, 10, 18);
    const milkH = 14 * this.milkLevel;
    ctx.fillStyle = '#faf8f2';
    ctx.fillRect(tx + 10, ty - 1 - milkH, 8, milkH);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(tx + 9, ty - 18, 10, 18);
  }

  private drawChristmasTree(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    pulseWave: number,
    giftTier: GiftTier
  ): void {
    const isPortrait = w < 540;
    const tx = isPortrait ? w * 0.84 : w * 0.83;
    const baseY = h * 0.725;
    const treeH = isPortrait ? h * 0.42 : h * 0.54;
    const treeW = isPortrait ? w * 0.3 : Math.min(w * 0.24, treeH * 0.74);

    // Trunk + tree skirt
    ctx.fillStyle = '#8b2932';
    ctx.beginPath();
    ctx.ellipse(tx, baseY + 4, treeW * 0.38, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4e2d1d';
    ctx.fillRect(tx - treeW * 0.09, baseY - 26, treeW * 0.18, 30);

    // Shaded multi-tiered pine boughs
    for (let i = 0; i < 4; i++) {
      const f = i / 4;
      const tierW = treeW * (1.02 - f * 0.54);
      const bottom = baseY - 20 - f * treeH * 0.64;
      const top = bottom - treeH * (0.35 - f * 0.03);

      const boughGrad = ctx.createLinearGradient(tx - tierW * 0.5, top, tx + tierW * 0.5, bottom);
      boughGrad.addColorStop(0, '#226f48');
      boughGrad.addColorStop(0.5, '#195437');
      boughGrad.addColorStop(1, '#103b26');
      ctx.fillStyle = boughGrad;
      ctx.beginPath();
      ctx.moveTo(tx, top);
      ctx.lineTo(tx - tierW * 0.55, bottom);
      ctx.quadraticCurveTo(tx, bottom + 10, tx + tierW * 0.55, bottom);
      ctx.closePath();
      ctx.fill();

      // Golden tinsel swoop
      ctx.strokeStyle = 'rgba(248, 214, 112, 0.7)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(tx - tierW * 0.34, top + (bottom - top) * 0.56);
      ctx.quadraticCurveTo(tx, top + (bottom - top) * 0.85, tx + tierW * 0.34, top + (bottom - top) * 0.56);
      ctx.stroke();
    }

    // Glossy glass ornaments + bokeh fairy lights
    const ornaments = [
      { bx: -0.24, by: 0.18, c: '#e04f4f' },
      { bx: 0.21, by: 0.21, c: '#f5c85b' },
      { bx: -0.02, by: 0.29, c: '#6bd8b8' },
      { bx: -0.19, by: 0.43, c: '#f5c85b' },
      { bx: 0.17, by: 0.46, c: '#e04f4f' },
      { bx: 0.02, by: 0.55, c: '#f7e69b' },
      { bx: -0.12, by: 0.69, c: '#e04f4f' },
      { bx: 0.11, by: 0.71, c: '#6bd8b8' },
    ];
    ornaments.forEach((o, idx) => {
      const px = tx + o.bx * treeW;
      const py = baseY - 26 - o.by * treeH;
      const bright = 0.5 + 0.5 * pulseWave + 0.12 * Math.sin(this.timeSec * 3.1 + idx);
      ctx.fillStyle = `rgba(255, 224, 140, ${0.22 * bright})`;
      ctx.beginPath();
      ctx.arc(px, py, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = o.c;
      ctx.beginPath();
      ctx.arc(px, py, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath();
      ctx.arc(px - 1.6, py - 1.6, 1.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Radiant golden topper star
    const starY = baseY - 20 - treeH * 0.93;
    const glowR = 22 + giftTier * 5 + pulseWave * 6;
    ctx.fillStyle = `rgba(255, 226, 122, ${0.32 + giftTier * 0.1})`;
    ctx.beginPath();
    ctx.arc(tx, starY, glowR, 0, Math.PI * 2);
    ctx.fill();
    this.drawStar(ctx, tx, starY, 5, 14, 6.5, '#ffe280');
  }

  private drawStar(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    spikes: number,
    outerR: number,
    innerR: number,
    color: string
  ): void {
    let rot = (Math.PI / 2) * 3;
    const step = Math.PI / spikes;
    ctx.beginPath();
    ctx.moveTo(cx, cy - outerR);
    for (let i = 0; i < spikes; i++) {
      ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
      rot += step;
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  private drawGifts(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    tier: GiftTier
  ): void {
    const gx = w * 0.78;
    const gy = h * 0.748;

    if (tier === 0) {
      ctx.fillStyle = '#25262e';
      ctx.beginPath();
      ctx.arc(gx, gy, 15, 0, Math.PI * 2);
      ctx.arc(gx + 16, gy + 4, 12, 0, Math.PI * 2);
      ctx.arc(gx - 14, gy + 6, 11, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    this.drawGiftBox(ctx, gx - 30, gy - 20, 32, 26, '#c44545', '#f7e08a');
    if (tier >= 2) {
      this.drawGiftBox(ctx, gx + 10, gy - 28, 44, 34, '#2d7d57', '#f5d276');
    }
    if (tier >= 3) {
      const bob = Math.sin(this.timeSec * 3.2) * 3;
      ctx.fillStyle = 'rgba(255, 224, 120, 0.28)';
      ctx.beginPath();
      ctx.arc(gx - 3, gy - 36 + bob, 48, 0, Math.PI * 2);
      ctx.fill();
      this.drawGiftBox(ctx, gx - 34, gy - 62 + bob, 58, 54, '#f0ba47', '#b82936');
    }
  }

  private drawGiftBox(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    boxColor: string,
    ribbonColor: string
  ): void {
    ctx.fillStyle = boxColor;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(x, y + h * 0.72, w, h * 0.28);
    ctx.fillStyle = ribbonColor;
    ctx.fillRect(x + w * 0.42, y, w * 0.16, h);
    ctx.fillRect(x, y + h * 0.36, w, h * 0.18);
    ctx.beginPath();
    ctx.ellipse(x + w * 0.36, y - 3, w * 0.15, 6.5, -0.32, 0, Math.PI * 2);
    ctx.ellipse(x + w * 0.64, y - 3, w * 0.15, 6.5, 0.32, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawSanta(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    snap: GameSnapshot,
    pulseWave: number
  ): void {
    const isPortrait = w < 540;
    let sx = isPortrait ? w * 0.61 : w * 0.67;
    let sy = h * 0.728;
    let walkBob = 0;

    if (snap.santaState === 'ENTERING') {
      const p = Math.min(1, snap.santaStateElapsedMs / 5500);
      const startX = isPortrait ? 0.46 : 0.51;
      const targetX = isPortrait ? 0.61 : 0.67;
      sx = w * (startX + p * (targetX - startX));
      sy = h * (0.62 + p * 0.108);
      walkBob = Math.abs(Math.sin(this.timeSec * 6.5)) * -7;
    } else if (snap.santaState === 'CAUGHT') {
      const p = Math.min(1, snap.santaStateElapsedMs / 2500);
      const startX = isPortrait ? 0.61 : 0.67;
      sx = w * (startX - p * 0.16);
      sy = h * (0.728 - p * 0.18);
      walkBob = Math.abs(Math.sin(this.timeSec * 12)) * -9;
    } else if (snap.santaState === 'DROPPED_GIFT') {
      sx = isPortrait ? w * 0.58 : w * 0.63;
      walkBob = Math.abs(Math.sin(this.timeSec * 6)) * -8;
    }

    const scale = isPortrait
      ? Math.min(0.76, Math.max(0.56, w / 490))
      : Math.min(1.18, Math.max(0.72, h / 650));
    const breathBob = Math.sin(this.timeSec * (snap.santaState === 'SUSPICIOUS' ? 5 : 2.1)) * 2.5;
    const facing = this.santaTurn > 0.35 ? -1 : 1;

    ctx.save();
    ctx.translate(sx, sy + breathBob + walkBob);
    ctx.scale(scale, scale);

    // Soft floor shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 8 - walkBob * 0.4, 44, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Boots
    ctx.fillStyle = '#1b1414';
    ctx.beginPath();
    ctx.roundRect(-24, -12, 20, 18, 6);
    ctx.roundRect(6, -12, 20, 18, 6);
    ctx.fill();

    // Burlap gift sack behind Santa
    ctx.fillStyle = '#9c6e3c';
    ctx.beginPath();
    ctx.ellipse(facing * -35, -58, 28, 38, facing * -0.24, 0, Math.PI * 2);
    ctx.fill();

    // Red velvet coat
    const coatGrad = ctx.createLinearGradient(-34, -104, 34, -10);
    coatGrad.addColorStop(0, '#d03338');
    coatGrad.addColorStop(1, '#941f24');
    ctx.fillStyle = coatGrad;
    ctx.beginPath();
    ctx.roundRect(-36, -104, 72, 96, 28);
    ctx.fill();

    // White fur trim & belt with brass buckle
    ctx.fillStyle = '#faf5ea';
    ctx.beginPath();
    ctx.roundRect(-37, -21, 74, 13, 6);
    ctx.fill();
    ctx.fillStyle = '#1e1919';
    ctx.fillRect(-36, -56, 72, 12);
    ctx.fillStyle = '#f3cb67';
    ctx.beginPath();
    ctx.roundRect(-11, -59, 22, 18, 4);
    ctx.fill();
    ctx.fillStyle = '#1e1919';
    ctx.fillRect(-5, -54, 10, 8);

    // Head
    ctx.fillStyle = '#f6cba8';
    ctx.beginPath();
    ctx.arc(0, -126, 25, 0, Math.PI * 2);
    ctx.fill();

    // Rosy cheeks
    ctx.fillStyle = 'rgba(232, 105, 105, 0.35)';
    ctx.beginPath();
    ctx.arc(facing * 6 - 11, -122, 5, 0, Math.PI * 2);
    ctx.arc(facing * 6 + 11, -122, 5, 0, Math.PI * 2);
    ctx.fill();

    // Fluffy beard
    ctx.fillStyle = '#faf6ee';
    ctx.beginPath();
    ctx.moveTo(-24, -124);
    ctx.quadraticCurveTo(0, -74, 24, -124);
    ctx.quadraticCurveTo(0, -110, -24, -124);
    ctx.fill();

    // Gold round spectacles + animated eyes & brows
    const ex = facing * 6;
    ctx.strokeStyle = '#d9ae4d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ex - 7, -130, 5.5, 0, Math.PI * 2);
    ctx.arc(ex + 7, -130, 5.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#201818';
    if (snap.santaState === 'DROPPED_GIFT') {
      ctx.strokeStyle = '#201818';
      ctx.beginPath();
      ctx.arc(ex - 7, -129, 3, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ex + 7, -129, 3, Math.PI, 0);
      ctx.stroke();
    } else {
      const eyeR = snap.santaState === 'CAUGHT' ? 3.8 : 2.6;
      ctx.beginPath();
      ctx.arc(ex - 7, -130, eyeR, 0, Math.PI * 2);
      ctx.arc(ex + 7, -130, eyeR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Animated eyebrows
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    const browLift =
      snap.santaState === 'SUSPICIOUS' ? -4 : snap.santaState === 'INSPECTING' ? 2 : 0;
    ctx.beginPath();
    ctx.moveTo(ex - 12, -138 + browLift);
    ctx.lineTo(ex - 2, -138 + (snap.santaState === 'INSPECTING' ? 4 : browLift));
    ctx.moveTo(ex + 2, -138 + (snap.santaState === 'INSPECTING' ? 4 : browLift));
    ctx.lineTo(ex + 12, -138 + browLift);
    ctx.stroke();

    // Hat
    ctx.fillStyle = '#c42f34';
    ctx.beginPath();
    ctx.moveTo(-27, -141);
    ctx.quadraticCurveTo(-4, -186, 34, -159);
    ctx.lineTo(25, -141);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#faf5ea';
    ctx.beginPath();
    ctx.roundRect(-28, -147, 56, 12, 6);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(34, -159, 8.5, 0, Math.PI * 2);
    ctx.fill();

    // Swinging lantern (waves cheerfully on win!)
    const lanternSwing = Math.sin(this.timeSec * 3.2) * (snap.santaState === 'INSPECTING' ? 3 : 6);
    const lx = facing * 44 + lanternSwing * 0.4;
    const ly =
      snap.santaState === 'DROPPED_GIFT'
        ? -92 - Math.sin(this.timeSec * 7) * 8
        : -74;
    ctx.fillStyle = `rgba(255, 224, 128, ${0.26 + this.lanternGlow * 0.36 + pulseWave * 0.08})`;
    ctx.beginPath();
    ctx.arc(lx, ly, 26 + this.lanternGlow * 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe596';
    ctx.beginPath();
    ctx.roundRect(lx - 7, ly - 10, 14, 18, 4);
    ctx.fill();
    ctx.strokeStyle = '#3b2e26';
    ctx.lineWidth = 3;
    ctx.strokeRect(lx - 8, ly - 11, 16, 20);

    // Twinkling golden celebration stars around Santa when gift drops
    if (snap.santaState === 'DROPPED_GIFT') {
      const stars = [
        { ox: -62, oy: -138, r: 8, phase: 0 },
        { ox: 64, oy: -124, r: 9, phase: 1.4 },
        { ox: -48, oy: -186, r: 6.5, phase: 2.6 },
        { ox: 56, oy: -176, r: 7.5, phase: 3.8 },
        { ox: 88, oy: -82, r: 6, phase: 5.0 },
      ];
      for (const st of stars) {
        const pulse = 0.65 + 0.35 * Math.sin(this.timeSec * 5.2 + st.phase);
        const syOff = Math.sin(this.timeSec * 3.4 + st.phase) * 5;
        ctx.save();
        ctx.globalAlpha = pulse;
        this.drawStar(ctx, st.ox, st.oy + syOff, 5, st.r * pulse, st.r * 0.44 * pulse, '#ffe680');
        ctx.restore();
      }
    }

    // Speech bubble
    if (snap.santaState === 'SUSPICIOUS') {
      this.drawThoughtBubble(ctx, 0, -200, 'Hm...?', '#ffd466', '#211912');
    } else if (snap.santaState === 'INSPECTING') {
      const text = snap.suspicion > 0.45 ? 'WHOA!' : 'Zzz?';
      const bg = snap.suspicion > 0.45 ? '#ff6f61' : '#ffe49e';
      this.drawThoughtBubble(ctx, 0, -200, text, bg, '#1e1612');
    } else if (snap.santaState === 'DROPPED_GIFT') {
      this.drawThoughtBubble(ctx, 0, -200, 'Ho ho ho!', '#7de2a7', '#102418');
    } else if (snap.santaState === 'CAUGHT') {
      this.drawThoughtBubble(ctx, 0, -200, 'Busted!', '#ff7675', '#2b0d0d');
    }

    ctx.restore();
  }

  private drawThoughtBubble(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    text: string,
    bg: string,
    fg: string
  ): void {
    ctx.save();
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(x - 46, y - 20, 92, 34, 17);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - 6, y + 12);
    ctx.lineTo(x + 2, y + 24);
    ctx.lineTo(x + 10, y + 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y - 2);
    ctx.restore();
  }

  private drawLanternBeam(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    snap: GameSnapshot
  ): void {
    if (this.santaTurn < 0.25) return;
    const alpha =
      snap.santaState === 'INSPECTING'
        ? 0.26 + snap.suspicion * 0.24
        : 0.12;
    const grad = ctx.createLinearGradient(w * 0.62, h * 0.6, w * 0.16, h * 0.94);
    grad.addColorStop(0, `rgba(255, 224, 128, ${alpha})`);
    grad.addColorStop(1, 'rgba(255, 224, 128, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(w * 0.62, h * 0.58);
    ctx.lineTo(w * 0.02, h * 0.98);
    ctx.lineTo(w * 0.5, h * 1.0);
    ctx.closePath();
    ctx.fill();

    // Floating golden dust motes inside the lantern cone
    for (const d of this.dust) {
      const t = d.x;
      const dx = w * (0.6 - t * 0.5) + Math.sin(this.timeSec * d.speed + d.phase) * 14;
      const dy = h * (0.62 + t * 0.32) + Math.cos(this.timeSec * d.speed + d.phase) * 10;
      const da = (0.25 + 0.5 * Math.sin(this.timeSec * 2 + d.phase)) * (alpha * 2.5);
      ctx.fillStyle = `rgba(255, 240, 178, ${Math.min(0.8, da)})`;
      ctx.beginPath();
      ctx.arc(dx, dy, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawQuiltAndClock(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    snap: GameSnapshot,
    eyelid: number
  ): void {
    const pullUp = eyelid * h * 0.036;
    const bedY = h * 0.87 - pullUp;

    // Plaid tartan red & pine quilt
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, bedY);
    ctx.quadraticCurveTo(w * 0.28, bedY - 22, w * 0.62, bedY + 14);
    ctx.quadraticCurveTo(w * 0.84, bedY + 34, w, bedY + 6);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = '#8f252e';
    ctx.fill();
    ctx.clip();

    // Tartan cross bands
    ctx.fillStyle = 'rgba(22, 66, 46, 0.38)';
    for (let x = 0; x < w; x += 64) {
      ctx.fillRect(x, bedY - 40, 18, h - bedY + 60);
    }
    ctx.fillStyle = 'rgba(245, 200, 91, 0.22)';
    for (let y = bedY - 20; y < h; y += 44) {
      ctx.fillRect(0, y, w, 4);
    }
    ctx.restore();

    // Soft cream folded top sheet
    ctx.strokeStyle = '#f6ebd7';
    ctx.lineWidth = Math.max(9, h * 0.019);
    ctx.beginPath();
    ctx.moveTo(0, bedY + 3);
    ctx.quadraticCurveTo(w * 0.28, bedY - 19, w * 0.62, bedY + 17);
    ctx.quadraticCurveTo(w * 0.84, bedY + 37, w, bedY + 9);
    ctx.stroke();

    // Glowing breath aura along blanket rim
    const breathAmt = Math.max(0, (snap.signal.breathingTrace ?? 0) + 0.5);
    if (snap.signal.eyesClosed && snap.signal.breathingCalmScore > 0.2) {
      ctx.strokeStyle = `rgba(148, 224, 198, ${0.18 + breathAmt * 0.28})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(w * 0.05, bedY - 9 - breathAmt * 6);
      ctx.quadraticCurveTo(w * 0.28, bedY - 31 - breathAmt * 8, w * 0.52, bedY - 2 - breathAmt * 4);
      ctx.stroke();
    }

    // Bedside digital midnight countdown clock (bottom-left corner to stay clear of floating badges)
    const secs = Math.floor(snap.deliveryProgress * 120); // 11:58 -> 12:00
    const clockText = secs >= 120 ? '12:00' : secs >= 60 ? '11:59' : '11:58';
    const cx = 14;
    const cy = h - 42;
    ctx.save();
    ctx.fillStyle = '#1b1414';
    ctx.strokeStyle = '#5c4132';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx, cy, 68, 28, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = secs >= 120 ? '#7ae2b8' : '#ffb86c';
    ctx.font = 'bold 14px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(clockText, cx + 34, cy + 14.5);
    ctx.restore();
  }

  private drawPeekFeedback(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    snap: GameSnapshot
  ): void {
    if (snap.santaState !== 'UNPACKING') return;
    if (snap.signal.eyesClosed) {
      const pulse = 0.65 + 0.35 * Math.sin(this.timeSec * 4);
      ctx.save();
      ctx.fillStyle = `rgba(148, 224, 255, ${pulse})`;
      ctx.font = '600 13px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('All clear! Open eyes to peek & score', w * 0.5, h * 0.78);
      ctx.restore();
    }
  }

  private drawFloatingPopups(ctx: CanvasRenderingContext2D, dt: number): void {
    if (this.popups.length === 0) return;
    this.popups = this.popups.filter((p) => p.life < p.maxLife);
    for (const p of this.popups) {
      p.life += dt;
      p.y -= 44 * dt;
      const alpha = Math.max(0, 1 - Math.pow(p.life / p.maxLife, 1.8));
      const scale = p.life < 0.14 ? 0.8 + (p.life / 0.14) * 0.35 : 1.0;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(scale, scale);
      ctx.globalAlpha = alpha;
      ctx.font = '900 17px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(8, 14, 24, 0.88)';
      ctx.strokeText(p.text, 0, 0);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, 0, 0);
      ctx.restore();
    }
  }

  private drawScoreBadge(
    ctx: CanvasRenderingContext2D,
    w: number,
    _h: number,
    snap: GameSnapshot
  ): void {
    // On narrow mobile screens, Score sits cleanly inside the top HTML HUD pill row
    if (snap.santaState === 'IDLE' || w < 640) return;
    const bx = 16;
    const by = 14;
    const label = `SCORE ${snap.score.toLocaleString()}`;

    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(this.scorePopScale, this.scorePopScale);
    ctx.font = '800 13px ui-monospace, Consolas, monospace';
    const tw = ctx.measureText(label).width;
    const pw = tw + 20;
    const ph = 30;
    ctx.fillStyle = 'rgba(10, 18, 32, 0.82)';
    ctx.strokeStyle = 'rgba(245, 200, 91, 0.72)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(0, 0, pw, ph, 15);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffe285';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 10, ph / 2 + 0.5);
    ctx.restore();
  }

  private drawZzzParticles(ctx: CanvasRenderingContext2D, dt: number): void {
    this.zzzs = this.zzzs.filter((z) => z.life < z.maxLife);
    for (const z of this.zzzs) {
      z.life += dt;
      z.x += z.vx * dt;
      z.y += z.vy * dt;
      const a = Math.sin((z.life / z.maxLife) * Math.PI);
      ctx.save();
      ctx.fillStyle = `rgba(210, 245, 255, ${a * 0.94})`;
      ctx.font = `bold ${Math.round(z.size)}px system-ui, -apple-system, sans-serif`;
      ctx.fillText('Z', z.x, z.y);
      ctx.restore();
    }
  }

  private drawConfetti(ctx: CanvasRenderingContext2D, dt: number): void {
    if (this.confetti.length === 0) return;
    this.confetti = this.confetti.filter((c) => c.life < c.maxLife);
    for (const c of this.confetti) {
      c.life += dt;
      c.vy += 380 * dt; // gravity
      c.vx *= 0.985;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vrot * dt;
      const alpha = Math.max(0, 1 - c.life / c.maxLife);
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }
  }

  private drawEyelidCurtain(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    eyelid: number,
    snap: GameSnapshot
  ): void {
    if (eyelid <= 0.02) return;
    const alpha = eyelid * 0.4;
    const grad = ctx.createRadialGradient(
      w * 0.5, h * 0.48, w * 0.16,
      w * 0.5, h * 0.48, Math.max(w, h) * 0.68
    );
    grad.addColorStop(0, `rgba(10, 14, 28, ${alpha * 0.22})`);
    grad.addColorStop(1, `rgba(6, 8, 18, ${alpha})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const barH = h * 0.145 * eyelid;
    ctx.fillStyle = `rgba(7, 9, 18, ${eyelid * 0.68})`;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, barH);
    ctx.quadraticCurveTo(w * 0.5, barH + 34 * eyelid, 0, barH);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(w, h);
    ctx.lineTo(w, h - barH);
    ctx.quadraticCurveTo(w * 0.5, h - barH - 34 * eyelid, 0, h - barH);
    ctx.closePath();
    ctx.fill();

    if (eyelid > 0.65 && snap.signal.talking) {
      ctx.fillStyle = 'rgba(255, 110, 96, 0.9)';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SHHH! QUIET!', w * 0.5, h * 0.11);
    }
  }

  private drawCanvasStatusBanner(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    snap: GameSnapshot
  ): void {
    if (snap.santaState === 'IDLE') return;

    const pillW = Math.min(w - 28, 390);
    const pillH = 42;
    const px = (w - pillW) / 2;
    const py = 12;

    const accent = snap.pausedByQuality
      ? '#f5b041'
      : snap.santaState === 'INSPECTING' && snap.suspicion > 0.35
        ? '#ff6b6b'
        : snap.santaState === 'SUSPICIOUS'
          ? '#ffd166'
          : snap.santaState === 'DROPPED_GIFT'
            ? '#58d68d'
            : '#9ad8c6';

    ctx.save();
    ctx.fillStyle = 'rgba(10, 18, 32, 0.78)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(px, py, pillW, pillH, 21);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff9ef';
    ctx.font = `600 ${Math.max(12, Math.min(15, Math.round(w * 0.032)))}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(snap.statusMessage, w / 2, py + pillH / 2, pillW - 24);

    if (snap.suspicion > 0.25 && snap.santaState === 'INSPECTING') {
      ctx.strokeStyle = `rgba(255, 92, 82, ${(snap.suspicion - 0.2) * 0.85})`;
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
    }
    ctx.restore();
  }
}
