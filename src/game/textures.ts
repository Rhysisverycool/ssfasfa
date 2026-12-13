import * as THREE from 'three';

function resolve4kSize(maxTextureSize: number, target = 4096): number {
  if (maxTextureSize <= 0) return target;
  return Math.min(target, maxTextureSize);
}

export function createPlazaTileTexture(anisotropy: number, maxTextureSize = 4096): THREE.CanvasTexture {
  const size = resolve4kSize(maxTextureSize, 4096);
  const s = size / 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#edf8ff';
  ctx.fillRect(0, 0, size, size);

  const step = size / 4;
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      const x = gx * step;
      const y = gy * step;
      const tileGrad = ctx.createLinearGradient(x, y, x + step, y + step);
      tileGrad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
      tileGrad.addColorStop(1, 'rgba(186, 230, 253, 0.36)');
      ctx.fillStyle = tileGrad;
      ctx.fillRect(x + 2 * s, y + 2 * s, step - 4 * s, step - 4 * s);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = Math.max(2, 1.4 * s);
      ctx.strokeRect(x + 5 * s, y + 5 * s, step - 10 * s, step - 10 * s);
    }
  }

  // Seamless grout lines centered on tile boundaries (half-width at 0 and size)
  ctx.fillStyle = 'rgba(56, 189, 248, 0.34)';
  const groutW = Math.max(4, 2.6 * s);
  for (let i = 0; i < 4; i++) {
    const pos = i * step;
    if (i === 0) {
      ctx.fillRect(0, 0, groutW * 0.5, size);
      ctx.fillRect(size - groutW * 0.5, 0, groutW * 0.5, size);
      ctx.fillRect(0, 0, size, groutW * 0.5);
      ctx.fillRect(0, size - groutW * 0.5, size, groutW * 0.5);
    } else {
      ctx.fillRect(pos - groutW * 0.5, 0, groutW, size);
      ctx.fillRect(0, pos - groutW * 0.5, size, groutW);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = anisotropy;
  return tex;
}

export function createMeadowTexture(anisotropy: number, maxTextureSize = 4096): THREE.CanvasTexture {
  const size = resolve4kSize(maxTextureSize, 4096);
  const s = size / 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Rich saturated Frutiger Aero Vista emerald-lime base (zero tile seams)
  ctx.fillStyle = '#1b8512';
  ctx.fillRect(0, 0, size, size);

  // Toroidally wrapped sunlit lime & deep emerald meadow patches
  for (let i = 0; i < 1600; i++) {
    const x = (Math.sin(i * 12.9898) * 0.5 + 0.5) * size;
    const y = (Math.cos(i * 78.233) * 0.5 + 0.5) * size;
    const r = (6 + (i % 16)) * s;
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(104, 206, 20, 0.28)'
        : i % 3 === 1
          ? 'rgba(8, 72, 16, 0.30)'
          : 'rgba(28, 152, 34, 0.22)';

    for (let ox = -1; ox <= 1; ox++) {
      const wx = x + ox * size;
      if (wx + r < 0 || wx - r > size) continue;
      for (let oy = -1; oy <= 1; oy++) {
        const wy = y + oy * size;
        if (wy + r < 0 || wy - r > size) continue;
        ctx.beginPath();
        ctx.arc(wx, wy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Toroidally wrapped sharp 4K grass blades (deep shadow blades + vibrant lime blades)
  for (let i = 0; i < 3200; i++) {
    const x = (Math.sin(i * 43.17) * 0.5 + 0.5) * size;
    const y = (Math.cos(i * 91.73) * 0.5 + 0.5) * size;
    const dx = ((i % 5) - 2) * 1.45 * s;
    const dy = -(9 + (i % 7)) * s;
    const margin = 20 * s;
    ctx.strokeStyle =
      i % 2 === 0 ? 'rgba(132, 224, 34, 0.40)' : 'rgba(6, 62, 14, 0.38)';
    ctx.lineWidth = Math.max(2, 1.5 * s);

    for (let ox = -1; ox <= 1; ox++) {
      const wx = x + ox * size;
      if (wx < -margin || wx > size + margin) continue;
      for (let oy = -1; oy <= 1; oy++) {
        const wy = y + oy * size;
        if (wy < -margin || wy > size + margin) continue;
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.lineTo(wx + dx, wy + dy);
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(96, 96);
  tex.anisotropy = anisotropy;
  return tex;
}

export function createWaterWaveTexture(anisotropy: number, maxTextureSize = 4096): THREE.CanvasTexture {
  const size = resolve4kSize(maxTextureSize, 4096);
  const s = size / 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Rich cobalt-azure Frutiger Aero ocean body
  ctx.fillStyle = '#025cc4';
  ctx.fillRect(0, 0, size, size);

  // Toroidally wrapped luminous turquoise & crystalline caustic cells
  for (let i = 0; i < 160; i++) {
    const x = ((i * 73) % 256) * s;
    const y = ((i * 137) % 256) * s;
    const rad = (13 + (i % 22)) * s;
    for (let ox = -1; ox <= 1; ox++) {
      const wx = x + ox * size;
      if (wx + rad < 0 || wx - rad > size) continue;
      for (let oy = -1; oy <= 1; oy++) {
        const wy = y + oy * size;
        if (wy + rad < 0 || wy - rad > size) continue;
        const g = ctx.createRadialGradient(wx, wy, 2 * s, wx, wy, rad);
        g.addColorStop(0, 'rgba(155, 238, 255, 0.50)');
        g.addColorStop(0.5, 'rgba(14, 165, 245, 0.30)');
        g.addColorStop(1, 'rgba(2, 92, 196, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(wx, wy, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.anisotropy = anisotropy;
  return tex;
}

export function createGlobeTexture(anisotropy: number, maxTextureSize = 4096): THREE.CanvasTexture {
  const width = resolve4kSize(maxTextureSize, 4096);
  const height = Math.round(width / 2);
  const sx = width / 512;
  const sy = height / 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const oceanGrad = ctx.createLinearGradient(0, 0, 0, height);
  oceanGrad.addColorStop(0, '#7dd3fc');
  oceanGrad.addColorStop(0.5, '#0284c7');
  oceanGrad.addColorStop(1, '#38bdf8');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, width, height);

  const blobs: Array<[number, number, number, number, string]> = [
    [110, 92, 48, 34, '#34d399'],
    [138, 152, 26, 38, '#4ade80'],
    [258, 86, 44, 28, '#2dd4bf'],
    [262, 136, 32, 40, '#34d399'],
    [352, 92, 62, 34, '#4ade80'],
    [396, 162, 26, 22, '#2dd4bf'],
  ];
  blobs.forEach(([cx, cy, rx, ry, col]) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(cx * sx, cy * sy, rx * sx, ry * sy, 0.25, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.strokeStyle = 'rgba(224, 247, 255, 0.35)';
  ctx.lineWidth = Math.max(2, 1.2 * sx);
  for (let x = 0; x <= 512; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x * sx, 0);
    ctx.lineTo(x * sx, height);
    ctx.stroke();
  }
  for (let y = 32; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y * sy);
    ctx.lineTo(width, y * sy);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createSkyscraperFacadeTexture(anisotropy: number, maxTextureSize = 4096): THREE.CanvasTexture {
  const size = resolve4kSize(maxTextureSize, 4096);
  const s = size / 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Sleek metropolitan silver-azure glass curtain wall (like Ref 4 & Ref 1 downtown towers)
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#0c6ba8');
  grad.addColorStop(0.35, '#2b9cd8');
  grad.addColorStop(0.75, '#72c8f4');
  grad.addColorStop(1, '#cdeeff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle vertical specular glass ribbon (no blocky diagonal checks)
  const specBand = ctx.createLinearGradient(0, 0, size, 0);
  specBand.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
  specBand.addColorStop(0.22, 'rgba(255, 255, 255, 0.04)');
  specBand.addColorStop(0.58, 'rgba(224, 242, 254, 0.32)');
  specBand.addColorStop(1, 'rgba(12, 74, 110, 0.22)');
  ctx.fillStyle = specBand;
  ctx.fillRect(0, 0, size, size);

  // Fine high-rise architectural spandrels & mullions (32 floors x 16 bays)
  for (let y = 0; y < 256; y += 8) {
    ctx.fillStyle = y % 32 === 0 ? 'rgba(240, 249, 255, 0.55)' : 'rgba(12, 74, 110, 0.24)';
    ctx.fillRect(0, y * s, size, 1.3 * s);
    if ((y / 8) % 5 === 2) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.fillRect(0, (y + 1.5) * s, size, 5.5 * s);
    }
  }
  for (let x = 0; x < 256; x += 16) {
    ctx.fillStyle = 'rgba(240, 249, 255, 0.35)';
    ctx.fillRect(x * s, 0, 1.1 * s, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  tex.anisotropy = anisotropy;
  return tex;
}

export function createButterflyFishTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#fde047');
  grad.addColorStop(0.55, '#fef08a');
  grad.addColorStop(1, '#ffffff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Classic Frutiger Aero Butterflyfish dark charcoal vertical stripes & golden trim
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(size * 0.68, 0, size * 0.11, size);
  ctx.fillRect(size * 0.14, size * 0.12, size * 0.08, size * 0.76);

  ctx.fillStyle = '#fb923c';
  ctx.fillRect(size * 0.08, 0, size * 0.06, size);

  // Subtle scale shimmer lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 3;
  for (let x = 24; x < size; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createFlyingFishTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Iridescent Frutiger Aero cobalt dorsal, cyan-turquoise flank, gleaming silver-white belly
  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0.0, '#0369a1');
  grad.addColorStop(0.22, '#0ea5e9');
  grad.addColorStop(0.36, '#67e8f9');
  grad.addColorStop(0.5, '#f8fafc');
  grad.addColorStop(0.64, '#67e8f9');
  grad.addColorStop(0.78, '#0ea5e9');
  grad.addColorStop(1.0, '#0369a1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.lineWidth = 2;
  for (let y = 16; y < size; y += 20) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 4K seamlessly periodic tongue-and-groove cedar timber plank texture.
 * Horizontal wood grain & bevel seams repeat seamlessly across both U and V borders.
 */
export function createCedarPlankTexture(anisotropy: number, maxTextureSize = 4096): THREE.CanvasTexture {
  const size = resolve4kSize(maxTextureSize, 4096);
  const s = size / 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#d49a64';
  ctx.fillRect(0, 0, size, size);

  const plankCount = 8;
  const plankH = size / plankCount;
  const tones = ['#d79f68', '#cc9058', '#dda772', '#cb8f57', '#d9a16b', '#cf955d', '#dfa975', '#ce935a'];

  for (let row = 0; row < plankCount; row++) {
    const y0 = row * plankH;
    ctx.fillStyle = tones[row % tones.length];
    ctx.fillRect(0, y0, size, plankH);

    // Strictly periodic wood grain waves so left & right tile edges align 100% seamlessly
    for (let g = 0; g < 24; g++) {
      const gy = y0 + ((g + 0.5) / 24) * plankH;
      ctx.strokeStyle = g % 2 === 0 ? 'rgba(120, 62, 22, 0.14)' : 'rgba(255, 226, 188, 0.18)';
      ctx.lineWidth = Math.max(2, (1.2 + (g % 3) * 0.65) * s);
      ctx.beginPath();
      const segs = 32;
      const amp = (2.0 + (g % 4) * 1.1) * s;
      const freq = 1 + (g % 2);
      const phase = row * 1.3 + g * 0.7;
      for (let k = 0; k <= segs; k++) {
        const t = k / segs;
        const px = t * size;
        const py = gy + (Math.sin(t * Math.PI * 2 * freq + phase) - Math.sin(phase)) * amp;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // Centered bevel seam across top/bottom borders so row 0 & row 7 connect seamlessly
    const seamH = Math.max(3, 2.2 * s);
    ctx.fillStyle = 'rgba(84, 42, 16, 0.45)';
    if (row === 0) {
      ctx.fillRect(0, 0, size, seamH * 0.5);
      ctx.fillRect(0, size - seamH * 0.5, size, seamH * 0.5);
    } else {
      ctx.fillRect(0, y0 - seamH * 0.5, size, seamH);
    }
    ctx.fillStyle = 'rgba(255, 238, 214, 0.32)';
    ctx.fillRect(0, y0 + seamH * 0.6, size, Math.max(2, 1.3 * s));

    // Subtle staggered plank end-joint inside interior of tile
    const jointX = ((row * 167 + 90) % 410 + 50) * s;
    ctx.fillStyle = 'rgba(84, 42, 16, 0.36)';
    ctx.fillRect(jointX, y0, Math.max(3, 2.2 * s), plankH);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.48,
  );
  grad.addColorStop(0, 'rgba(6, 48, 72, 0.55)');
  grad.addColorStop(0.55, 'rgba(6, 48, 72, 0.22)');
  grad.addColorStop(1, 'rgba(6, 48, 72, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createDolphinTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Smooth horizontal gradient around circumference: dorsal cobalt-sky back, luminous pearl belly
  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0.0, '#0284c7');
  grad.addColorStop(0.22, '#0ea5e9');
  grad.addColorStop(0.35, '#bae6fd');
  grad.addColorStop(0.5, '#ffffff');
  grad.addColorStop(0.65, '#bae6fd');
  grad.addColorStop(0.78, '#0ea5e9');
  grad.addColorStop(1.0, '#0284c7');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Sleek cyan side wave stripe
  ctx.fillStyle = 'rgba(56, 189, 248, 0.42)';
  ctx.fillRect(size * 0.25, 0, size * 0.06, size);
  ctx.fillRect(size * 0.69, 0, size * 0.06, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createWhaleTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Deep royal ocean-blue back, aqua flanks, and pleated pearl-white ventral grooves
  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0.0, '#0f4c81');
  grad.addColorStop(0.24, '#0284c7');
  grad.addColorStop(0.38, '#7dd3fc');
  grad.addColorStop(0.5, '#f0f9ff');
  grad.addColorStop(0.62, '#7dd3fc');
  grad.addColorStop(0.76, '#0284c7');
  grad.addColorStop(1.0, '#0f4c81');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Pleated belly grooves
  ctx.strokeStyle = 'rgba(14, 165, 233, 0.35)';
  ctx.lineWidth = 3;
  for (let x = size * 0.38; x <= size * 0.62; x += 14) {
    ctx.beginPath();
    ctx.moveTo(x, size * 0.35);
    ctx.lineTo(x, size * 0.92);
    ctx.stroke();
  }

  // Luminous Frutiger Aero bioluminescent spots along flanks
  ctx.fillStyle = 'rgba(186, 246, 255, 0.55)';
  for (let i = 0; i < 18; i++) {
    const ry = ((i * 37) % 360) + 70;
    const rx = (i % 2 === 0 ? 0.24 : 0.76) * size + ((i % 5) - 2) * 8;
    ctx.beginPath();
    ctx.arc(rx, ry, 5 + (i % 4) * 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}
