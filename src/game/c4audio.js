// Bomb sounds, driven by match state so the host and the joiner both hear them.
export function createBombAudio({ match, player, soundAt }) {
  const working = new Map(); // planter or defuser -> last key press played
  let planted = false; let boomed = false; let defusing = false;
  return function update() {
    const { bomb, phase } = match;
    const live = phase === 'live';
    const now = [];
    if (live) {
      if (match.planting > 0) now.push(['me', player.position, true, match.planting]);
      else if (match.health > 0 && match.action.startsWith('DEFUSING')) now.push(['me', player.position, false, 0]);
      for (const b of match.bots) if (b.hp > 0 && b.work > 0) now.push([b, b.mesh.position, b.team === 't', b.work / 3]);
    }
    for (const [who, pos, plant, progress] of now) {
      if (!working.has(who)) { working.set(who, 0); soundAt(plant ? 'c4_initiate' : 'c4_defuse', pos, 0.9, 40); }
      const key = Math.min(7, Math.floor((progress - 0.2) / 0.08) + 1);
      if (plant && key > working.get(who)) { working.set(who, key); soundAt('c4_key', pos, 0.9, 30); }
    }
    for (const who of working.keys()) if (!now.some(([w]) => w === who)) working.delete(who);

    if (bomb && !planted && live) soundAt('c4_planted', bomb.pos, 1, 200);
    if (bomb && !boomed && bomb.fuse <= 0) {
      boomed = true;
      for (const name of ['c4_boom', 'c4_explode', 'c4_debris']) soundAt(name, bomb.pos, 1, 200);
    }
    if (bomb && phase === 'end' && bomb.fuse > 0 && defusing) soundAt('c4_defused', bomb.pos, 1, 200);
    defusing = now.some(([, , plant]) => !plant);
    planted = !!bomb;
    if (!bomb) boomed = false;
  };
}
