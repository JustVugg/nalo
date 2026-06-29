#!/usr/bin/env node

import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const output = path.join(root, "assets", "nalo-live-room-demo.gif");
const width = 800;
const height = 450;
const frames = 54;
const fps = 15;

const colors = {
  ink: [24, 27, 32],
  muted: [93, 100, 112],
  line: [220, 224, 230],
  panel: [247, 248, 250],
  white: [255, 255, 255],
  stage: [238, 244, 255],
  teal: [21, 155, 140],
  tealDark: [7, 103, 94],
  blue: [55, 114, 255],
  red: [232, 91, 91],
  amber: [239, 174, 71],
  green: [74, 177, 94],
  violet: [126, 101, 246],
  black: [15, 18, 22]
};

const font = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01111", "10000", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "10101", "01010"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  0: ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  1: ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  2: ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  3: ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  4: ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  5: ["11111", "10000", "10000", "11110", "00001", "00001", "11110"],
  6: ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  7: ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  8: ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  9: ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  " ": ["000", "000", "000", "000", "000", "000", "000"],
  ":": ["0", "1", "0", "0", "1", "0", "0"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  ".": ["0", "0", "0", "0", "0", "1", "0"],
  "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"]
};

async function main() {
  await fs.mkdir(path.dirname(output), { recursive: true });
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), "nalo-gif-"));

  for (let index = 0; index < frames; index += 1) {
    const image = new Image(width, height, colors.white);
    const t = index / (frames - 1);
    drawFrame(image, easeInOut(t), index);
    await fs.writeFile(path.join(workDir, `frame_${String(index).padStart(3, "0")}.ppm`), image.toPPM());
  }

  const result = spawnSync(
    "ffmpeg",
    [
      "-y",
      "-framerate",
      String(fps),
      "-i",
      path.join(workDir, "frame_%03d.ppm"),
      "-vf",
      "fps=15,scale=800:-1:flags=lanczos,split[s0][s1];[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=3",
      "-loop",
      "0",
      output
    ],
    { stdio: "inherit" }
  );

  await fs.rm(workDir, { recursive: true, force: true });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }

  console.log(`Wrote ${path.relative(root, output)}`);
}

function drawFrame(image, t, frameIndex) {
  image.fill(colors.white);
  image.roundRect(28, 24, 744, 402, 16, colors.white, colors.line);

  image.fillRect(28, 24, 744, 48, [250, 251, 252]);
  image.line(28, 72, 772, 72, colors.line, 1);
  image.circle(54, 48, 8, colors.teal);
  image.text("NALO", 70, 39, 2, colors.ink);
  image.text("LIVE ROOM  /WS/LIVE-ROOM/DEMO", 204, 41, 1, colors.muted);
  image.roundRect(640, 38, 98, 22, 11, [232, 247, 244], null);
  image.text("3 ONLINE", 654, 45, 1, colors.tealDark);

  image.roundRect(52, 96, 184, 292, 12, colors.panel, colors.line);
  image.text("PRESENCE", 72, 119, 1, colors.muted);
  person(image, 74, 145, colors.teal, "YOU", "MOVING");
  person(image, 74, 190, colors.violet, "MAYA", "VIEWING");
  person(image, 74, 235, colors.amber, "BEN", "TYPING");
  image.line(72, 286, 216, 286, [226, 230, 236], 1);
  image.text("CHAT", 72, 311, 1, colors.muted);
  chatBubble(image, 72, 331, 128, 28, colors.white, "HELLO NALO");
  chatBubble(image, 92, 365, 108, 24, [230, 246, 243], "STATE SYNCED");

  const stage = { x: 260, y: 96, w: 488, h: 292 };
  image.roundRect(stage.x, stage.y, stage.w, stage.h, 12, colors.stage, colors.line);
  image.text("ONE OBJECT OWNS STATE + CLIENTS", stage.x + 26, stage.y + 24, 1, colors.muted);

  image.roundRect(stage.x + 34, stage.y + 62, 190, 42, 8, colors.white, colors.line);
  image.text("DURABLE STORAGE", stage.x + 54, stage.y + 79, 1, colors.ink);
  image.roundRect(stage.x + 262, stage.y + 62, 174, 42, 8, colors.white, colors.line);
  image.text("REALTIME FANOUT", stage.x + 283, stage.y + 79, 1, colors.ink);
  image.line(stage.x + 224, stage.y + 83, stage.x + 262, stage.y + 83, colors.teal, 3);

  remoteCursor(image, stage.x + 324, stage.y + 176, colors.violet, "MAYA");
  remoteCursor(image, stage.x + 406, stage.y + 226, colors.amber, "BEN");

  const pathPoints = [
    [stage.x + 66, stage.y + 215],
    [stage.x + 142, stage.y + 146],
    [stage.x + 240, stage.y + 199],
    [stage.x + 346, stage.y + 136],
    [stage.x + 432, stage.y + 206]
  ];
  const [cx, cy] = bezierPath(pathPoints, t);
  image.line(stage.x + 66, stage.y + 215, cx, cy, [175, 214, 209], 2);
  cursor(image, cx, cy, colors.teal);
  image.roundRect(cx + 18, cy + 14, 52, 20, 10, colors.teal, null);
  image.text("YOU", cx + 31, cy + 21, 1, colors.white);

  const pulse = 8 + Math.round(5 * Math.sin(frameIndex / 4));
  image.circle(cx + 8, cy + 10, Math.max(2, pulse), [183, 232, 225]);
  cursor(image, cx, cy, colors.teal);

  image.roundRect(72, 401, 220, 18, 9, [244, 246, 248], null);
  image.text("NO REDIS  NO STICKY SESSIONS", 82, 407, 1, colors.muted);
  image.roundRect(506, 401, 190, 18, 9, [244, 246, 248], null);
  image.text("ONE ADDRESS  ONE OBJECT", 518, 407, 1, colors.muted);
}

function person(image, x, y, color, name, status) {
  image.circle(x + 11, y + 11, 11, color);
  image.text(name, x + 32, y + 2, 1, colors.ink);
  image.text(status, x + 32, y + 19, 1, colors.muted);
}

function chatBubble(image, x, y, w, h, color, label) {
  image.roundRect(x, y, w, h, 8, color, colors.line);
  image.text(label, x + 12, y + 10, 1, colors.ink);
}

function remoteCursor(image, x, y, color, label) {
  cursor(image, x, y, color);
  image.roundRect(x + 18, y + 14, 58, 20, 10, color, null);
  image.text(label, x + 29, y + 21, 1, colors.white);
}

function cursor(image, x, y, color) {
  const points = [
    [x, y],
    [x, y + 32],
    [x + 9, y + 24],
    [x + 16, y + 39],
    [x + 24, y + 35],
    [x + 17, y + 21],
    [x + 30, y + 21]
  ];
  image.polygon(points, colors.white);
  image.polyline(points.concat([points[0]]), colors.black, 2);
  image.polygon(
    points.map(([px, py]) => [px + 2, py + 2]),
    color
  );
}

function bezierPath(points, t) {
  const sectionCount = points.length - 1;
  const raw = Math.min(sectionCount - 0.001, t * sectionCount);
  const index = Math.floor(raw);
  const local = raw - index;
  const start = points[index];
  const end = points[index + 1];
  return [lerp(start[0], end[0], local), lerp(start[1], end[1], local)];
}

function lerp(a, b, t) {
  return Math.round(a + (b - a) * t);
}

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

class Image {
  constructor(w, h, background) {
    this.w = w;
    this.h = h;
    this.data = Buffer.alloc(w * h * 3);
    this.fill(background);
  }

  fill(color) {
    for (let i = 0; i < this.data.length; i += 3) {
      this.data[i] = color[0];
      this.data[i + 1] = color[1];
      this.data[i + 2] = color[2];
    }
  }

  set(x, y, color) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return;
    const offset = (iy * this.w + ix) * 3;
    this.data[offset] = color[0];
    this.data[offset + 1] = color[1];
    this.data[offset + 2] = color[2];
  }

  fillRect(x, y, w, h, color) {
    for (let yy = y; yy < y + h; yy += 1) {
      for (let xx = x; xx < x + w; xx += 1) {
        this.set(xx, yy, color);
      }
    }
  }

  line(x1, y1, x2, y2, color, thickness = 1) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const steps = Math.max(Math.abs(dx), Math.abs(dy));
    for (let i = 0; i <= steps; i += 1) {
      const x = x1 + (dx * i) / steps;
      const y = y1 + (dy * i) / steps;
      this.circle(x, y, thickness / 2, color);
    }
  }

  polyline(points, color, thickness = 1) {
    for (let i = 0; i < points.length - 1; i += 1) {
      this.line(points[i][0], points[i][1], points[i + 1][0], points[i + 1][1], color, thickness);
    }
  }

  polygon(points, color) {
    const minY = Math.floor(Math.min(...points.map((point) => point[1])));
    const maxY = Math.ceil(Math.max(...points.map((point) => point[1])));

    for (let y = minY; y <= maxY; y += 1) {
      const nodes = [];
      let previous = points.length - 1;
      for (let current = 0; current < points.length; current += 1) {
        const [x1, y1] = points[current];
        const [x2, y2] = points[previous];
        if ((y1 < y && y2 >= y) || (y2 < y && y1 >= y)) {
          nodes.push(Math.round(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1)));
        }
        previous = current;
      }
      nodes.sort((a, b) => a - b);
      for (let i = 0; i < nodes.length; i += 2) {
        if (nodes[i + 1] === undefined) continue;
        for (let x = nodes[i]; x < nodes[i + 1]; x += 1) {
          this.set(x, y, color);
        }
      }
    }
  }

  circle(cx, cy, radius, color) {
    const r = Math.ceil(radius);
    for (let y = Math.floor(cy) - r; y <= Math.ceil(cy) + r; y += 1) {
      for (let x = Math.floor(cx) - r; x <= Math.ceil(cx) + r; x += 1) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2) {
          this.set(x, y, color);
        }
      }
    }
  }

  roundRect(x, y, w, h, radius, fill, stroke) {
    for (let yy = y; yy < y + h; yy += 1) {
      for (let xx = x; xx < x + w; xx += 1) {
        const dx = Math.max(x - xx + radius, 0, xx - (x + w - radius - 1));
        const dy = Math.max(y - yy + radius, 0, yy - (y + h - radius - 1));
        if (dx * dx + dy * dy <= radius * radius) {
          this.set(xx, yy, fill);
        }
      }
    }

    if (stroke) {
      this.line(x + radius, y, x + w - radius, y, stroke, 1);
      this.line(x + radius, y + h - 1, x + w - radius, y + h - 1, stroke, 1);
      this.line(x, y + radius, x, y + h - radius, stroke, 1);
      this.line(x + w - 1, y + radius, x + w - 1, y + h - radius, stroke, 1);
    }
  }

  text(text, x, y, scale, color) {
    let cursorX = x;
    for (const char of text.toUpperCase()) {
      const glyph = font[char] ?? font[" "];
      for (let row = 0; row < glyph.length; row += 1) {
        for (let col = 0; col < glyph[row].length; col += 1) {
          if (glyph[row][col] === "1") {
            this.fillRect(cursorX + col * scale, y + row * scale, scale, scale, color);
          }
        }
      }
      cursorX += (glyph[0].length + 1) * scale;
    }
  }

  toPPM() {
    return Buffer.concat([Buffer.from(`P6\n${this.w} ${this.h}\n255\n`), this.data]);
  }
}

await main();
