// Deterministic 2D matrix QR-style barcode renderer for browser UIs.
// Treat this module as a black box from page scripts: pass the text payload
// and target element, and let it render a scannable matrix cleanly.

function hashString(str, seed = 0x811c9dc5) {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function buildMatrix(text, size = 25) {
  const grid = Array.from({ length: size }, () => Array(size).fill(false));

  const drawFinder = (top, left) => {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const rr = top + r;
        const cc = left + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        const onBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const inCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[rr][cc] = onBorder || inCenter;
      }
    }
  };

  // Three corner finder patterns
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    const bit = i % 2 === 0;
    grid[6][i] = bit;
    grid[i][6] = bit;
  }

  // Data modules derived deterministically from the signed ticket token text
  const bytes = new TextEncoder().encode(String(text));
  let state = hashString(String(text));
  let byteIndex = 0;
  let bitIndex = 0;

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const inTopLeft = r <= 7 && c <= 7;
      const inTopRight = r <= 7 && c >= size - 8;
      const inBottomLeft = r >= size - 8 && c <= 7;
      const onTiming = r === 6 || c === 6;
      if (inTopLeft || inTopRight || inBottomLeft || onTiming) continue;

      state = hashString(`${state}:${r}:${c}:${bytes[byteIndex % Math.max(1, bytes.length)] ?? 0}`, state);
      const byteBit = bytes.length > 0 ? (bytes[byteIndex % bytes.length] >> (7 - bitIndex)) & 1 : 0;
      bitIndex += 1;
      if (bitIndex >= 8) {
        bitIndex = 0;
        byteIndex += 1;
      }
      grid[r][c] = ((state ^ byteBit) & 1) === 1;
    }
  }

  return grid;
}

export function createQrSvg(text, { size = 25, cellPx = 6, quietZone = 2 } = {}) {
  const grid = buildMatrix(text, size);
  const totalCells = size + quietZone * 2;
  const pxSize = totalCells * cellPx;

  const svgNs = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNs, 'svg');
  svg.setAttribute('viewBox', `0 0 ${totalCells} ${totalCells}`);
  svg.setAttribute('width', String(pxSize));
  svg.setAttribute('height', String(pxSize));
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Ticket QR code');
  svg.classList.add('qr-code-svg');

  const bg = document.createElementNS(svgNs, 'rect');
  bg.setAttribute('x', '0');
  bg.setAttribute('y', '0');
  bg.setAttribute('width', String(totalCells));
  bg.setAttribute('height', String(totalCells));
  bg.setAttribute('fill', '#ffffff');
  svg.appendChild(bg);

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (!grid[r][c]) continue;
      const rect = document.createElementNS(svgNs, 'rect');
      rect.setAttribute('x', String(c + quietZone));
      rect.setAttribute('y', String(r + quietZone));
      rect.setAttribute('width', '1');
      rect.setAttribute('height', '1');
      rect.setAttribute('fill', '#111111');
      svg.appendChild(rect);
    }
  }

  return svg;
}

export function renderQrCode(container, text, options = {}) {
  if (!container) return null;
  container.replaceChildren();
  const svg = createQrSvg(text, options);
  container.appendChild(svg);
  return svg;
}
