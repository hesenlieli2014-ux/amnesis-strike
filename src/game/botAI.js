// Human-like behaviour for bots: smooth turning and route planning that spreads a team out.

// Shortest signed angle from a to b.
export const angleDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);

// Turns like a mouse flick: speeds up, never exceeds maxRate (rad/s), eases onto the target.
// Returns the angle still left to turn.
export function turn(bot, yaw, dt, maxRate) {
  const diff = angleDiff(bot.mesh.rotation.y, yaw);
  const want = Math.max(-maxRate, Math.min(maxRate, diff * 7));
  const accel = maxRate * 6 * dt;
  bot.spin = (bot.spin || 0) + Math.max(-accel, Math.min(accel, want - (bot.spin || 0)));
  let step = bot.spin * dt;
  if (step * diff > 0 && Math.abs(step) > Math.abs(diff)) { step = diff; bot.spin = 0; }
  bot.mesh.rotation.y += step;
  return Math.abs(diff - step);
}

// Cost from every cell to the goal (Dijkstra). Cells in `crowd` cost more, and each
// call adds a little noise, so two bots with the same goal often take different ways.
export function route(goal, crowd) {
  const out = new Map([[goal, 0]]);
  const heap = [[0, goal]];
  const push = (item) => {
    let i = heap.push(item) - 1;
    for (let p = (i - 1) >> 1; i && heap[p][0] > item[0]; p = (i - 1) >> 1) { heap[i] = heap[p]; i = p; }
    heap[i] = item;
  };
  const pop = () => {
    const top = heap[0]; const last = heap.pop();
    if (heap.length) {
      let i = 0;
      for (let c = 1; c < heap.length; c = i * 2 + 1) {
        if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c += 1;
        if (heap[c][0] >= last[0]) break;
        heap[i] = heap[c]; i = c;
      }
      heap[i] = last;
    }
    return top;
  };
  const noise = new Map();
  while (heap.length) {
    const [cost, cell] = pop();
    if (cost > out.get(cell)) continue;
    for (const n of cell.links) {
      if (!noise.has(n)) noise.set(n, 1 + Math.random() * 0.35 + (crowd.get(n) ?? 0));
      const next = cost + noise.get(n);
      if (next < (out.get(n) ?? Infinity)) { out.set(n, next); push([next, n]); }
    }
  }
  return out;
}

export const downhill = (cell, field) => cell.links.reduce((a, b) => ((field.get(b) ?? 1e9) < (field.get(a) ?? 1e9) ? b : a), cell);
