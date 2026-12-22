const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// Шум живого фона обязан давать одно значение в общем узле соседних клеток на любой видеокарте.
// Для этого все промежуточные числа — целые, которые float32 хранит точно (до 2^24)
const source = fs.readFileSync(path.join(__dirname, "..", "web", "js", "RxBackdrop.js"), "utf8");
const lattice = source.match(/^float h\(vec2 p\)\{.*$/m)?.[0];
assert.ok(lattice, "the lattice hash exists");
assert.ok(!/sin|fract/.test(lattice), "the lattice hash must not depend on the GPU's sin precision");

const f = Math.fround;
const exact = (v) => { assert.ok(Number.isInteger(v) && Math.abs(v) < 2 ** 24, `inexact ${v}`); return v; };
const m = (v) => { const r = exact(exact(v) - 251 * Math.floor(f(f(v + .5) / 251))); assert.ok(r >= 0 && r < 251, `mod ${v} -> ${r}`); return r; };
const q3 = (v) => { v = m(v); return m(exact(m(exact(v * v)) * v)); };
const h = (px, py) => { const x = m(px), y = m(py), a = q3(q3(x + 17) + y), b = q3(a + x + 91); return (a + (b + .5) / 251) / 251; };

const buckets = new Array(10).fill(0);
let pairs = 0, count = 0;
for (let x = -300; x < 300; x++) for (let y = -300; y < 300; y += 7) {
    const value = h(x, y);
    assert.ok(value >= 0 && value < 1);
    buckets[Math.floor(value * 10)]++;
    pairs += (value - .5) * (h(x + 1, y) - .5);
    count++;
}
assert.ok(buckets.every(n => Math.abs(n / count - .1) < .02), `uniform: ${buckets}`);
assert.ok(Math.abs(pairs / count * 12) < .05, "neighbour cells are not correlated");

console.log("Backdrop noise tests passed");
