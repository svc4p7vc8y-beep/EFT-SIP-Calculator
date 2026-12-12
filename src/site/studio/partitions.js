import { contacts, exteriorEdges } from './furnished.js';

export function partitionSegments(p) {
  const adjacent = contacts(p.rooms);
  const walls = [
    ...p.rooms.flatMap((r) => exteriorEdges(r, adjacent).map((e) => ({ ...e, room: r.id, outer: true }))),
    ...adjacent
      .filter((c) => c.room.id < c.other.id)
      .map((c) => ({ ...c.edge, a: c.start, b: c.end, room: c.room.id, other: c.other.id, outer: false })),
  ];
  return (p.cuts || []).reduce(
    (edges, c) =>
      edges.flatMap((s) => {
        if (
          s.outer ||
          s.vertical !== c.vertical ||
          Math.abs(s.fixed - c.fixed) > 0.001 ||
          s.b <= c.a ||
          s.a >= c.b
        )
          return [s];
        return [
          { ...s, b: c.a },
          { ...s, a: c.b },
        ].filter((t) => t.b - t.a > 0.001);
      }),
    walls,
  );
}

// Anchor open spans to the same room boundaries when the client moves a wall.
export function remapCuts(p, old) {
  const coord = (axis, n) => {
    const size = axis === 'x' ? 'w' : 'h';
    for (const r of old.rooms) {
      const dest = p.rooms.find((q) => q.id === r.id);
      if (Math.abs(r[axis] - n) < 0.001) return dest[axis];
      if (Math.abs(r[axis] + r[size] - n) < 0.001) return dest[axis] + dest[size];
    }
    return n * (axis === 'x' ? p.w / old.w : p.d / old.d);
  };
  for (const c of p.cuts || []) {
    const axis = c.vertical ? 'y' : 'x';
    c.fixed = coord(c.vertical ? 'x' : 'y', c.fixed);
    c.a = coord(axis, c.a);
    c.b = coord(axis, c.b);
  }
}
