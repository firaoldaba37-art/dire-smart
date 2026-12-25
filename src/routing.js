// Client-side road routing for Dire Smart.
// Uses the real OpenStreetMap road lines already in public/data. No invented geometry.

const EARTH = 6371008.8;
const WALK_MS = 4.8 / 3.6;
const CONNECTOR_CAR_MS = 20 / 3.6;
const CONNECTOR_BIKE_MS = 10 / 3.6;

// Typical taxi/car speeds in km/h for a busy city. Estimates, not live traffic.
const CAR_KMH = {
  motorway: 70, motorway_link: 40, trunk: 55, trunk_link: 35,
  primary: 45, primary_link: 30, secondary: 40, secondary_link: 28,
  tertiary: 32, tertiary_link: 25, unclassified: 28, residential: 25,
  living_street: 12, service: 15, track: 18, road: 22,
};
const CAR_DEFAULT_KMH = 22;
const CAR_MAX_MS = 70 / 3.6;
const BIKE_MAX_MS = 25 / 3.6;
const BIKE_KMH = {
  cycleway: 18, path: 12, track: 12, residential: 16,
  living_street: 12, service: 12, tertiary: 18,
  secondary: 18, primary: 16, unclassified: 15,
  road: 14, pedestrian: 8, footway: 8,
};
const NO_BIKE = new Set([
  'motorway', 'motorway_link', 'steps', 'construction',
  'proposed', 'raceway', 'bus_guideway', 'platform',
  'corridor', 'escalator', 'elevator', 'via_ferrata',
]);

const NO_CAR = new Set([
  'footway', 'path', 'steps', 'pedestrian', 'cycleway', 'bridleway',
  'corridor', 'platform', 'proposed', 'construction', 'raceway',
  'bus_guideway', 'escalator', 'elevator', 'via_ferrata',
]);
const NO_WALK = new Set([
  'motorway', 'motorway_link', 'proposed', 'construction', 'raceway', 'bus_guideway',
]);

const rad = (d) => (d * Math.PI) / 180;

export function haversine(lat1, lng1, lat2, lng2) {
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(a)));
}

function bearing(lat1, lng1, lat2, lng2) {
  const y = Math.sin(rad(lng2 - lng1)) * Math.cos(rad(lat2));
  const x =
    Math.cos(rad(lat1)) * Math.sin(rad(lat2)) -
    Math.sin(rad(lat1)) * Math.cos(rad(lat2)) * Math.cos(rad(lng2 - lng1));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function tag(other, key) {
  if (!other || typeof other !== 'string') return null;
  const match = other.match(new RegExp(`"${key}"=>"([^"]*)"`));
  return match ? match[1] : null;
}

function allowed(mode, edge) {
  if (mode === 'car') return !NO_CAR.has(edge.hw) && edge.car;
  if (mode === 'bike') return edge.bike && !NO_BIKE.has(edge.hw);
  return !NO_WALK.has(edge.hw);
}

function edgeSeconds(mode, edge) {
  if (mode === 'car') {
    const kmh = CAR_KMH[edge.hw] || CAR_DEFAULT_KMH;
    return edge.d / (kmh / 3.6);
  }
  if (mode === 'bike') {
    const kmh = BIKE_KMH[edge.hw] || 14;
    return edge.d / (kmh / 3.6);
  }
  return edge.d / WALK_MS;
}

export function buildGraph(data) {
  const index = new Map();
  const lat = [];
  const lng = [];
  const adj = [];

  const nodeId = (x, y) => {
    const key = `${x.toFixed(6)},${y.toFixed(6)}`;
    let id = index.get(key);
    if (id === undefined) {
      id = lat.length;
      index.set(key, id);
      lat.push(y);
      lng.push(x);
      adj.push([]);
    }
    return id;
  };

  for (const feature of data.features || []) {
    const geometry = feature.geometry;
    const p = feature.properties || {};
    if (!geometry || !p.highway) continue;

    const lines =
      geometry.type === 'LineString'
        ? [geometry.coordinates]
        : geometry.type === 'MultiLineString'
          ? geometry.coordinates
          : [];

    const other = p.other_tags;
    const name =
      (typeof p.name === 'string' && p.name.trim()) ||
      tag(other, 'name:en') ||
      tag(other, 'name:om') ||
      tag(other, 'name:am') ||
      '';

    const oneway = tag(other, 'oneway');
    const junction = tag(other, 'junction');
    const bicycle = tag(other, 'bicycle');
    const access = tag(other, 'access');
    const onewayBike = tag(other, 'oneway:bicycle');
    const cycleway = tag(other, 'cycleway');
    const cyclewayLeft = tag(other, 'cycleway:left');
    const cyclewayRight = tag(other, 'cycleway:right');
    let fwdCar = true;
    let backCar = true;
    if (['yes', 'true', '1'].includes(oneway) || junction === 'roundabout') {
      backCar = false;
    } else if (['-1', 'reverse'].includes(oneway)) {
      fwdCar = false;
    }
    let fwdBike = true;
    let backBike = true;
    if (['yes', 'true', '1'].includes(oneway) || junction === 'roundabout') {
      backBike = false;
    } else if (['-1', 'reverse'].includes(oneway)) {
      fwdBike = false;
    }
    if (onewayBike === 'no' || onewayBike === '0') {
      fwdBike = true;
      backBike = true;
    } else if (['opposite', 'opposite_lane', 'opposite_track', 'opposite_share_lane'].includes(onewayBike)
      || [cycleway, cyclewayLeft, cyclewayRight].some((v) => v && v.startsWith('opposite'))) {
      if (oneway === '-1') backBike = true;
      else fwdBike = true, backBike = true;
    }
    const bikeAllowed = bicycle !== 'no' && bicycle !== 'dismount'
      && access !== 'no' && access !== 'private';

    for (const line of lines) {
      for (let i = 1; i < line.length; i += 1) {
        const a = nodeId(line[i - 1][0], line[i - 1][1]);
        const b = nodeId(line[i][0], line[i][1]);
        if (a === b) continue;
        const d = haversine(lat[a], lng[a], lat[b], lng[b]);
        adj[a].push({ to: b, d, hw: p.highway, name, car: fwdCar, bike: bikeAllowed && fwdBike });
        adj[b].push({ to: a, d, hw: p.highway, name, car: backCar, bike: bikeAllowed && backBike });
      }
    }
  }

  // Spatial grid for snapping points to the nearest road node.
  const cell = 0.004;
  const grid = new Map();
  for (let i = 0; i < lat.length; i += 1) {
    const key = `${Math.floor(lng[i] / cell)},${Math.floor(lat[i] / cell)}`;
    const bucket = grid.get(key);
    if (bucket) bucket.push(i);
    else grid.set(key, [i]);
  }

  return { lat, lng, adj, grid, cell, comps: {} };
}

// Largest connected piece of the network for a mode (ignores one-way direction).
function componentsFor(graph, mode) {
  if (graph.comps[mode]) return graph.comps[mode];

  const n = graph.lat.length;
  const parent = new Int32Array(n);
  const used = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) parent[i] = i;

  const find = (x) => {
    let root = x;
    while (parent[root] !== root) root = parent[root];
    let cur = x;
    while (parent[cur] !== root) {
      const next = parent[cur];
      parent[cur] = root;
      cur = next;
    }
    return root;
  };

  for (let a = 0; a < n; a += 1) {
    for (const e of graph.adj[a]) {
      const ok = mode === 'car'
        ? !NO_CAR.has(e.hw) && e.car
        : mode === 'bike'
          ? e.bike && !NO_BIKE.has(e.hw)
          : !NO_WALK.has(e.hw);
      if (!ok) continue;
      used[a] = 1;
      used[e.to] = 1;
      const ra = find(a);
      const rb = find(e.to);
      if (ra !== rb) parent[ra] = rb;
    }
  }

  const sizes = new Map();
  for (let i = 0; i < n; i += 1) {
    if (!used[i]) continue;
    const r = find(i);
    sizes.set(r, (sizes.get(r) || 0) + 1);
  }
  let big = -1;
  let bigSize = 0;
  sizes.forEach((size, r) => {
    if (size > bigSize) {
      big = r;
      bigSize = size;
    }
  });

  const inBig = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) {
    if (used[i] && find(i) === big) inBig[i] = 1;
  }

  graph.comps[mode] = inBig;
  return inBig;
}

function snap(graph, mode, point, maxMeters = 3000) {
  const eligible = componentsFor(graph, mode);
  const ix = Math.floor(point.lng / graph.cell);
  const iy = Math.floor(point.lat / graph.cell);

  const latRadius = maxMeters / 111320;
  const lngRadius = maxMeters /
    (111320 * Math.max(0.1, Math.cos(rad(point.lat))));

  const xCells = Math.ceil(lngRadius / graph.cell) + 1;
  const yCells = Math.ceil(latRadius / graph.cell) + 1;

  let best = null;
  let bestD = Infinity;

  for (let dx = -xCells; dx <= xCells; dx++) {
    for (let dy = -yCells; dy <= yCells; dy++) {
      const bucket = graph.grid.get(`${ix + dx},${iy + dy}`);
      if (!bucket) continue;

      for (const id of bucket) {
        if (!eligible[id]) continue;
        const d = haversine(
          point.lat, point.lng, graph.lat[id], graph.lng[id]
        );
        if (d < bestD) {
          bestD = d;
          best = id;
        }
      }
    }
  }

  if (best === null || bestD > maxMeters) return null;
  return { id: best, distance: bestD };
}

class MinHeap {
  constructor() {
    this.keys = [];
    this.vals = [];
  }

  get size() {
    return this.keys.length;
  }

  push(key, val) {
    const k = this.keys;
    const v = this.vals;
    let i = k.length;
    k.push(key);
    v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= k[i]) break;
      [k[p], k[i]] = [k[i], k[p]];
      [v[p], v[i]] = [v[i], v[p]];
      i = p;
    }
  }

  pop() {
    const k = this.keys;
    const v = this.vals;
    const topVal = v[0];
    const lastK = k.pop();
    const lastV = v.pop();
    if (k.length) {
      k[0] = lastK;
      v[0] = lastV;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < k.length && k[l] < k[m]) m = l;
        if (r < k.length && k[r] < k[m]) m = r;
        if (m === i) break;
        [k[m], k[i]] = [k[i], k[m]];
        [v[m], v[i]] = [v[i], v[m]];
        i = m;
      }
    }
    return topVal;
  }
}

function astar(graph, mode, start, goal) {
  const n = graph.lat.length;
  const cost = new Float64Array(n).fill(Infinity);
  const prevNode = new Int32Array(n).fill(-1);
  const prevEdge = new Array(n);
  const done = new Uint8Array(n);
  const vmax = mode === 'car' ? CAR_MAX_MS : mode === 'bike' ? BIKE_MAX_MS : WALK_MS;
  const h = (i) =>
    haversine(graph.lat[i], graph.lng[i], graph.lat[goal], graph.lng[goal]) / vmax;

  const heap = new MinHeap();
  cost[start] = 0;
  heap.push(h(start), start);

  while (heap.size) {
    const u = heap.pop();
    if (done[u]) continue;
    done[u] = 1;
    if (u === goal) break;

    for (const e of graph.adj[u]) {
      if (!allowed(mode, e)) continue;
      const nd = cost[u] + edgeSeconds(mode, e);
      if (nd < cost[e.to]) {
        cost[e.to] = nd;
        prevNode[e.to] = u;
        prevEdge[e.to] = e;
        heap.push(nd + h(e.to), e.to);
      }
    }
  }

  if (!Number.isFinite(cost[goal])) return null;

  const nodes = [];
  const edges = [];
  for (let cur = goal; cur !== -1; cur = prevNode[cur]) {
    nodes.push(cur);
    if (prevEdge[cur] && cur !== start) edges.push(prevEdge[cur]);
    if (cur === start) break;
  }
  nodes.reverse();
  edges.reverse();
  return { nodes, edges, seconds: cost[goal] };
}

function turnWord(delta) {
  const a = Math.abs(delta);
  const side = delta > 0 ? 'right' : 'left';
  if (a < 25) return 'Continue';
  if (a < 60) return `Bear ${side}`;
  if (a < 135) return `Turn ${side}`;
  return `Sharp ${side}`;
}

function roadLabel(edge) {
  if (edge.name) return edge.name;
  return edge.hw ? `unnamed ${edge.hw.replace(/_/g, ' ')}` : 'unnamed road';
}

export function findRoute(graph, mode, from, to) {
  const s = snap(graph, mode, from);
  const t = snap(graph, mode, to);
  if (!s || !t) {
    return { mode, error: 'No mapped road near one of the points.' };
  }

  let result = { nodes: [s.id], edges: [], seconds: 0 };
  if (s.id !== t.id) {
    result = astar(graph, mode, s.id, t.id);
    if (!result) {
      return {
        mode,
        error: 'No connected road path was found. A road may be unmapped or one-way restricted.',
      };
    }
  }

  const coords = [[from.lat, from.lng]];
  result.nodes.forEach((id) => coords.push([graph.lat[id], graph.lng[id]]));
  coords.push([to.lat, to.lng]);

  const connectorMs = mode === 'car'
    ? CONNECTOR_CAR_MS
    : mode === 'bike' ? CONNECTOR_BIKE_MS : WALK_MS;
  const connectorSeconds = (s.distance + t.distance) / connectorMs;

  let roadMeters = 0;
  result.edges.forEach((e) => {
    roadMeters += e.d;
  });

  // Group consecutive edges on the same road into turn-by-turn steps.
  const steps = [];
  if (s.distance > 60) {
    steps.push({
      text: `Go to the nearest road (${Math.round(s.distance)} m)`,
      meters: s.distance,
    });
  }

  let group = null;
  let prevBearing = null;
  result.edges.forEach((e, i) => {
    const a = result.nodes[i];
    const b = result.nodes[i + 1];
    const brg = bearing(graph.lat[a], graph.lng[a], graph.lat[b], graph.lng[b]);
    const label = roadLabel(e);

    if (!group || group.label !== label) {
      if (group) steps.push({ text: group.text, meters: group.meters });
      let text;
      if (prevBearing === null) {
        text = `Head along ${label}`;
      } else {
        const delta = ((brg - prevBearing + 540) % 360) - 180;
        text = `${turnWord(delta)} onto ${label}`;
      }
      group = { label, text, meters: 0 };
    }
    group.meters += e.d;
    prevBearing = brg;
  });
  if (group) steps.push({ text: group.text, meters: group.meters });

  steps.push({
    text:
      t.distance > 60
        ? `Arrive. Your destination is ${Math.round(t.distance)} m from the road`
        : 'Arrive at your destination',
    meters: t.distance > 60 ? t.distance : 0,
  });

  return {
    mode,
    meters: roadMeters + s.distance + t.distance,
    seconds: result.seconds + connectorSeconds,
    coords,
    steps,
    startOffRoad: s.distance,
    endOffRoad: t.distance,
  };
}

export function formatDistance(meters) {
  if (meters < 1000) return `${Math.round(meters / 10) * 10} m`;
  return `${(meters / 1000).toFixed(meters < 10000 ? 1 : 0)} km`;
}

export function formatDuration(seconds) {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}
