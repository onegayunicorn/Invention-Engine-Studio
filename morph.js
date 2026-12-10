export function createMorphEngine(canvas, initial = {}) {
  const ctx = canvas?.getContext('2d');
  let intensity = Number.isFinite(initial.intensity) ? initial.intensity : 72;
  let mode = initial.mode || 'prism';
  let playing = initial.playing !== false;
  let motionEnabled = initial.motionEnabled !== false;
  let time = 0;
  let frame = 0;
  let emblemImage = null;
  let emblemUrl = null;
  const particles = Array.from({ length: 90 }, (_, i) => ({ angle: (i * 2.399) % (Math.PI * 2), radius: .12 + ((i * 37) % 80) / 100, speed: .05 + (i % 7) * .008, size: .6 + (i % 4) * .38, phase: i * 1.71 }));
  const colorValue = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  function rgba(color, alpha) {
    const hex = color.startsWith('#') ? color.slice(1) : 'a92bff';
    const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
    const value = Number.parseInt(full, 16);
    return `rgba(${(value >> 16) & 255},${(value >> 8) & 255},${value & 255},${alpha})`;
  }
  function resize() {
    if (!canvas || !ctx) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(rect.width * dpr), height = Math.round(rect.height * dpr);
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    draw();
  }
  function draw() {
    if (!canvas || !ctx || !canvas.width || !canvas.height) return;
    const w = canvas.width, h = canvas.height, dpr = Math.min(window.devicePixelRatio || 1, 2);
    ctx.clearRect(0, 0, w, h);
    const cx = w * .5, cy = h * .51, scale = Math.min(w, h) * (.19 + intensity * .00065);
    const violet = colorValue('--violet') || '#a92bff';
    const pink = colorValue('--magenta') || '#ed3bff';
    const ice = colorValue('--ice') || '#68c8ff';
    const primary = mode === 'nebula' ? pink : mode === 'orbit' ? ice : violet;
    const glow = ctx.createRadialGradient(cx, cy, 3, cx, cy, scale * 2.8);
    glow.addColorStop(0, rgba(primary, .22)); glow.addColorStop(.5, rgba(violet, .08)); glow.addColorStop(1, rgba(violet, 0));
    ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);
    const drift = playing && motionEnabled ? time : 0;
    const points = particles.map((p) => {
      const angle = p.angle + drift * p.speed;
      const radius = p.radius * scale * (1 + Math.sin(drift * .7 + p.phase) * .07);
      return { x: cx + Math.cos(angle) * radius * 1.65, y: cy + Math.sin(angle) * radius * .82 };
    });
    ctx.lineWidth = Math.max(1, dpr * .65);
    for (let i = 0; i < points.length; i++) {
      let links = 0;
      for (let j = i + 1; j < points.length && links < 2; j++) {
        const dx = points[i].x - points[j].x, dy = points[i].y - points[j].y, dist = Math.hypot(dx, dy);
        if (dist < scale * .48) {
          ctx.strokeStyle = rgba(i % 5 === 0 ? ice : violet, .1 * (1 - dist / (scale * .48)));
          ctx.beginPath(); ctx.moveTo(points[i].x, points[i].y); ctx.lineTo(points[j].x, points[j].y); ctx.stroke(); links++;
        }
      }
    }
    points.forEach((p, i) => {
      const twinkle = .4 + .6 * Math.abs(Math.sin(drift * 1.7 + particles[i].phase));
      ctx.beginPath(); ctx.fillStyle = rgba(i % 9 === 0 ? pink : i % 4 === 0 ? ice : violet, .26 + twinkle * .65);
      ctx.shadowColor = i % 4 === 0 ? ice : primary; ctx.shadowBlur = (1.5 + twinkle * 4) * dpr;
      ctx.arc(p.x, p.y, particles[i].size * dpr, 0, Math.PI * 2); ctx.fill();
    });
    ctx.shadowBlur = 0;
    const pulse = motionEnabled && playing ? Math.sin(drift * 1.2) * .04 : 0;
    const r = scale * (.55 + pulse), vertices = [];
    if (emblemImage) {
      ctx.save();
      ctx.globalAlpha = .78;
      ctx.drawImage(emblemImage, cx - r * 1.08, cy - r * .61, r * 2.16, r * 1.22);
      ctx.restore();
    }
    for (let i = 0; i < 6; i++) {
      const angle = -Math.PI / 2 + i * Math.PI / 3 + (mode === 'lattice' ? .08 : 0);
      vertices.push({ x: cx + Math.cos(angle) * r * .72, y: cy + Math.sin(angle) * r * 1.02 });
    }
    const crystalGlow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 1.5);
    crystalGlow.addColorStop(0, rgba(primary, .28)); crystalGlow.addColorStop(1, rgba(primary, 0));
    ctx.fillStyle = crystalGlow; ctx.beginPath(); ctx.arc(cx, cy, r * 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 1.25 * dpr; ctx.strokeStyle = rgba(ice, .75); ctx.shadowColor = primary; ctx.shadowBlur = 16 * dpr;
    for (let i = 0; i < vertices.length; i++) {
      const a = vertices[i], b = vertices[(i + 1) % vertices.length];
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(cx, cy); ctx.closePath();
      ctx.fillStyle = i % 2 ? rgba(violet, .12) : rgba(pink, .11); ctx.fill(); ctx.stroke();
    }
    ctx.shadowBlur = 0;
    [1.34, 1.56].forEach((factor, index) => {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(drift * .18 * (index ? -1 : 1)); ctx.scale(1, .42);
      ctx.beginPath(); ctx.ellipse(0, 0, r * factor, r * factor, 0, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(index ? pink : ice, .36); ctx.lineWidth = 1 * dpr; ctx.stroke(); ctx.restore();
    });
  }
  function animate() {
    if (playing && motionEnabled) time += .016;
    draw();
    frame = requestAnimationFrame(animate);
  }
  return {
    resize,
    draw,
    start() { if (!frame) frame = requestAnimationFrame(animate); },
    setIntensity(value) { intensity = Math.max(0, Math.min(100, Number(value) || 0)); draw(); },
    setMode(value) { mode = value; draw(); },
    setPlaying(value) { playing = Boolean(value); draw(); },
    setMotionPreference(value) { motionEnabled = Boolean(value); draw(); },
    setEmblem(svgText) {
      if (emblemUrl) URL.revokeObjectURL(emblemUrl);
      emblemUrl = null;
      emblemImage = null;
      if (typeof svgText !== 'string' || svgText.length > 1000000 || !svgText.includes('<svg')) { draw(); return; }
      try {
        const parsed = new DOMParser().parseFromString(svgText, 'image/svg+xml');
        const root = parsed.documentElement;
        const allowed = new Set(['svg','g','defs','pattern','path','circle','polygon','rect','text','ellipse','linearGradient','radialGradient','stop','mask']);
        if (root.localName !== 'svg' || parsed.querySelector('parsererror,script,foreignObject,iframe,object,embed') || Array.from(parsed.querySelectorAll('*')).some((node) => !allowed.has(node.localName) || Array.from(node.attributes).some((attr) => /^on/i.test(attr.name) || (attr.name.toLowerCase() !== 'xmlns' && /javascript:|https?:|url\s*\(\s*(?!#)/i.test(attr.value)) || attr.name.toLowerCase() === 'href'))) { draw(); return; }
        const image = new Image();
        const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }));
        emblemUrl = url;
        image.onload = () => { if (emblemUrl === url) { emblemImage = image; draw(); } else URL.revokeObjectURL(url); };
        image.onerror = () => { if (emblemUrl === url) emblemUrl = null; URL.revokeObjectURL(url); draw(); };
        image.src = url;
      } catch { draw(); }
      draw();
    },
    reset() { time = 0; draw(); },
    stop() { if (frame) cancelAnimationFrame(frame); frame = 0; if (emblemUrl) URL.revokeObjectURL(emblemUrl); emblemUrl = null; emblemImage = null; },
  };
}
