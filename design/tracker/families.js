/* families.js — the companion's parquet families, for design/tracker.
   Reads /match/<id>/demo.json from the helper (127.0.0.1:47615) or the box, then only the
   artifacts that exist. Attaches window.PSQ; nothing here contacts the provider.
   The parquet reader below is lifted verbatim from this project's js/page.js (renamed pq*), so the
   tracker decodes an artifact exactly the way the main page does. */
(function (root) {
  'use strict';
function pqThrift(bytes, start) {
    var at = start || 0;
    function varint() {
      var x = 0, scale = 1, c;
      do { c = bytes[at++]; x += (c & 127) * scale; scale *= 128; } while (c & 128);
      return x;
    }
    function zigzag() { var u = varint(); return (u % 2) ? -(u + 1) / 2 : u / 2; }
    function value(type) {
      switch (type) {
        case 1: return true;
        case 2: return false;
        case 3: return bytes[at++];
        case 4: case 5: case 6: return zigzag();
        case 7: { var d = new DataView(bytes.buffer, bytes.byteOffset + at); var v = d.getFloat64(0, true); at += 8; return v; }
        case 8: { var n = varint(); var b = bytes.subarray(at, at + n); at += n; return b; }
        case 9: case 10: {
          var h = bytes[at++], count = h >> 4, et = h & 15, list = [];
          if (count === 15) count = varint();
          for (var i = 0; i < count; i++) list.push(value(et));
          return list;
        }
        case 11: {
          var size = varint(), map = {};
          if (!size) return map;
          var kv = bytes[at++], kt = kv >> 4, vt = kv & 15;
          for (var m = 0; m < size; m++) { var key = value(kt); map[key] = value(vt); }
          return map;
        }
        case 12: return struct();
        default: throw new Error("pqThrift " + type);
      }
    }
    function struct() {
      var out = {}, last = 0;
      for (;;) {
        var h = bytes[at++];
        if (h === 0) return out;
        var delta = h >> 4, type = h & 15;
        var id = delta === 0 ? zigzag() : last + delta;
        last = id;
        out[id] = value(type);
      }
    }
    return { struct: struct, pos: function () { return at; } };
  }
function pqHybrid(bytes, width, count) {
    var out = [], at = 0, nbytes = Math.ceil(width / 8);
    while (out.length < count && at < bytes.length) {
      var header = 0, scale = 1, c;
      do { c = bytes[at++]; header += (c & 127) * scale; scale *= 128; } while (c & 128);
      if (header & 1) {
        var groups = header >> 1, start = at;
        for (var i = 0; i < groups * 8; i++) {
          var v = 0;
          for (var k = 0; k < width; k++) {
            var bit = i * width + k;
            v |= ((bytes[start + (bit >> 3)] >> (bit & 7)) & 1) << k;
          }
          out.push(v);
        }
        at = start + groups * width;
      } else {
        var run = header >> 1, rv = 0;
        for (var r = 0; r < nbytes; r++) rv |= bytes[at + r] << (8 * r);
        at += nbytes;
        for (var q = 0; q < run; q++) out.push(rv);
      }
    }
    return out.slice(0, count);
  }
function pqSnappy(bytes) {
    var at = 0, len = 0, scale = 1, c;
    do { c = bytes[at++]; len += (c & 127) * scale; scale *= 128; } while (c & 128);
    var out = new Uint8Array(len), o = 0;
    while (at < bytes.length) {
      var tag = bytes[at++], kind = tag & 3, n, off, i;
      if (kind === 0) {
        n = tag >> 2;
        if (n >= 60) { var nb = n - 59; n = 0; for (i = 0; i < nb; i++) n |= bytes[at + i] << (8 * i); at += nb; }
        n += 1;
        out.set(bytes.subarray(at, at + n), o); at += n; o += n;
      } else {
        if (kind === 1) { n = 4 + ((tag >> 2) & 7); off = ((tag >> 5) << 8) | bytes[at++]; }
        else if (kind === 2) { n = (tag >> 2) + 1; off = bytes[at] | (bytes[at + 1] << 8); at += 2; }
        else { n = (tag >> 2) + 1; off = bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16) | (bytes[at + 3] << 24); at += 4; }
        for (i = 0; i < n; i++) out[o + i] = out[o - off + i];
        o += n;
      }
    }
    return out;
  }
function pqPlain(bytes, type, count) {
    var view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    var out = [], at = 0;
    for (var i = 0; i < count; i++) {
      if (type === 5) { out.push(view.getFloat64(at, true)); at += 8; }
      else if (type === 4) { out.push(view.getFloat32(at, true)); at += 4; }
      else if (type === 1) { out.push(view.getInt32(at, true)); at += 4; }
      else if (type === 2) {
        var lo = view.getUint32(at, true), hi = view.getInt32(at + 4, true);
        out.push(hi * 4294967296 + lo); at += 8;
      } else if (type === 6) {
        var len = view.getUint32(at, true);
        out.push(pqUtf8(bytes.subarray(at + 4, at + 4 + len)));
        at += 4 + len;
      } else throw new Error("pqPlain " + type);
    }
    return out;
  }
function pqUtf8(bytes) {
    var text = "";
    for (var i = 0; i < bytes.length; i++) {
      var b = bytes[i];
      if (b < 0x80) text += String.fromCharCode(b);
      else if (b > 0xbf) {
        var n = b < 0xe0 ? 1 : b < 0xf0 ? 2 : 3;
        var cp = b & (0x3f >> n);
        while (n-- && i + 1 < bytes.length) cp = (cp << 6) | (bytes[++i] & 0x3f);
        text += String.fromCharCode(cp);
      }
    }
    return text;
  }
function rows(bytes) {
    if (bytes.length < 12 || bytes[0] !== 0x50 || bytes[1] !== 0x41 || bytes[2] !== 0x52 || bytes[3] !== 0x31) throw new Error("not parquet");
    var tail = new DataView(bytes.buffer, bytes.byteOffset + bytes.length - 8);
    var meta = pqThrift(bytes, bytes.length - 8 - tail.getUint32(0, true)).struct();
    var leaves = [];
    for (var s = 1; s < meta[2].length; s++) {
      var element = meta[2][s];
      leaves.push({ name: pqString(element[4]), type: element[1], optional: element[3] === 1 });
    }
    var built = [];
    for (var g = 0; g < meta[4].length; g++) {
      var group = meta[4][g], columns = [];
      for (var c = 0; c < group[1].length; c++) columns.push(pqReadColumn(bytes, group[1][c][3], leaves[c]));
      for (var r = 0; r < group[3]; r++) {
        var row = {};
        for (var k = 0; k < leaves.length; k++) row[leaves[k].name] = columns[k][r];
        built.push(row);
      }
    }
    return built;
  }
function pqString(raw) {
    if (!raw) return "";
    var text = "";
    for (var i = 0; i < raw.length; i++) text += String.fromCharCode(raw[i]);
    return text;
  }
function pqReadColumn(bytes, meta, leaf) {
    var out = [], dict = null, maxDef = leaf.optional ? 1 : 0;
    var at = meta[11] !== undefined ? meta[11] : meta[9];
    var codec = meta[4];
    for (var guard = 0; out.length < meta[5] && guard < 1024; guard++) {
      var head = pqThrift(bytes, at), page = head.struct(), body = head.pos();
      var payload = bytes.subarray(body, body + page[3]);
      at = body + page[3];
      if (codec === 1) payload = pqSnappy(payload);
      else if (codec !== 0) throw new Error("codec " + codec);
      if (page[1] === 2) { dict = pqPlain(payload, meta[1], page[7][1]); continue; }
      if (page[1] !== 0) throw new Error("page " + page[1]);
      var header = page[5], at2 = 0, defs = null;
      if (maxDef > 0) {
        var len = payload[0] | (payload[1] << 8) | (payload[2] << 16) | (payload[3] << 24);
        at2 = 4 + len;
        defs = pqHybrid(payload.subarray(4, at2), 1, header[1]);
      }
      var values;
      if (header[2] === 0) values = pqPlain(payload.subarray(at2), meta[1], header[1]);
      else if (header[2] === 8 || header[2] === 2) {
        if (!dict) throw new Error("no dictionary");
        var idx = pqHybrid(payload.subarray(at2 + 1), payload[at2], header[1]);
        values = [];
        for (var v = 0; v < header[1]; v++) values.push(dict[idx[v]]);
      } else throw new Error("encoding " + header[2]);
      var next = 0;
      for (var n = 0; n < header[1]; n++) out.push(!defs || defs[n] === maxDef ? values[next++] : null);
    }
    return out.slice(0, meta[5]);
  }

  var LOCAL_MS = 1500, BOX_MS = 15000;

  function joinArtifact(base, id, artifact) {
    if (!artifact) return null;
    if (artifact.charAt(0) === '/') return base + artifact;
    if (artifact.indexOf('demo/') === 0) return base + '/matches/' + id + '/' + artifact;
    return null;
  }

  async function timed(url, ms, noStore) {
    var c = new AbortController(), t = setTimeout(function () { c.abort(); }, ms);
    try { return await fetch(url, { signal: c.signal, cache: noStore ? 'no-store' : 'force-cache' }); }
    finally { clearTimeout(t); }
  }

  async function getManifest(id, bases) {
    var list = bases || ['http://127.0.0.1:47615', 'https://2d-poststats.fly.dev'];
    for (var i = 0; i < list.length; i++) {
      var local = list[i].indexOf('127.0.0.1') >= 0;
      try {
        var r = await timed(list[i] + '/match/' + id + '/demo.json', local ? LOCAL_MS : BOX_MS, local);
        if (!r.ok) continue;
        var doc = await r.json();
        if (!doc || !doc.families || !doc.families.length) continue;
        return { base: list[i], doc: doc, source: local ? 'companion' : 'box' };
      } catch (e) { /* try the next base */ }
    }
    return { base: null, doc: null, source: '' };
  }

  function familyOf(manifest, name) {
    if (!manifest || !manifest.doc) return null;
    var fam = manifest.doc.families;
    for (var i = 0; i < fam.length; i++) if (fam[i].id === name) return fam[i];
    return null;
  }

  function have(manifest) {
    var out = {};
    if (manifest && manifest.doc) manifest.doc.families.forEach(function (f) { out[f.id] = f; });
    return out;
  }

  async function getFamily(manifest, id, name) {
    var f = familyOf(manifest, name);
    if (!f) return null;
    var url = joinArtifact(manifest.base, id, f.artifact);
    if (!url) return null;
    try {
      var r = await timed(url, 30000, true);
      if (!r.ok) return null;
      return rows(new Uint8Array(await r.arrayBuffer()));
    } catch (e) { return null; }
  }

  async function getFamilies(manifest, id, names) {
    var got = await Promise.all(names.map(function (n) { return getFamily(manifest, id, n); }));
    var out = {};
    names.forEach(function (n, i) { if (got[i]) out[n] = got[i]; });
    return out;
  }

  function bucketWidth(dmgRows) {
    var seen = {}, stamps = [];
    for (var i = 0; i < dmgRows.length; i++) {
      var t = dmgRows[i].t;
      if (!seen[t]) { seen[t] = 1; stamps.push(t); }
    }
    stamps.sort(function (a, b) { return a - b; });
    var width = 0;
    for (var j = 1; j < stamps.length; j++) {
      var d = stamps[j] - stamps[j - 1];
      if (d > 0 && (!width || d < width)) width = d;
    }
    return width || 5;
  }

  function slotMap(manifest, players) {
    var out = {}, byAccount = {};
    (players || []).forEach(function (p) { if (p.account != null) byAccount[String(p.account)] = p; });
    var listed = (manifest && manifest.doc && manifest.doc.players) || [];
    for (var i = 0; i < listed.length; i++) {
      var entry = listed[i], found = byAccount[String(entry.account)];
      out[entry.slot] = found || { slot: entry.slot, team: 0, name: entry.name || '' };
    }
    if (!listed.length) (players || []).forEach(function (p) { out[p.slot] = p; });
    return out;
  }

  function deathsOf(rows) {
    return (rows || []).map(function (r) {
      return {
        t: r.t, victim: r.victim, killer: r.killer && r.killer !== r.victim ? r.killer : 0, headshot: !!r.headshot,
        assists: [r.a1, r.a2, r.a3, r.a4, r.a5].filter(function (x) { return x > 0 && x !== r.victim; })
      };
    });
  }

  function fightsFrom(deaths, heroDamage, bySlot, px, py) {
    var list = (deaths || []).slice().sort(function (a, b) { return a.t - b.t });
    var dmgRows = heroDamage || [];
    var bucket = bucketWidth(dmgRows);
    function wide(t0) { return Math.floor(t0 / bucket) * bucket; }
    function wideUp(t1) { return Math.ceil((t1 + 1) / bucket) * bucket - bucket; }
    function dealtBy(s, t0, t1) {
      var sum = 0;
      for (var i = 0; i < dmgRows.length; i++) {
        var x = dmgRows[i];
        if (x.slot === s && x.t >= t0 && x.t <= t1) sum += x.dealt || 0;
      }
      return sum;
    }
    var groups = [], cur = null;
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (!cur || e.t - cur.end > 8) { if (cur) groups.push(cur); cur = { start: e.t, end: e.t, ev: [] }; }
      cur.end = e.t;
      cur.ev.push(e);
    }
    if (cur) groups.push(cur);
    return groups.map(function (g) {
      var part = new Set(), byP = {}, teamDmg = [0, 0], kills = [0, 0];
      for (var j = 0; j < g.ev.length; j++) {
        var ev = g.ev[j];
        if (ev.killer) part.add(ev.killer);
        if (ev.victim) part.add(ev.victim);
        (ev.assists || []).forEach(function (a) { if (a) part.add(a); });
        var k = bySlot[ev.killer];
        if (k) kills[k.team]++;
      }
      part.forEach(function (s) {
        var p = bySlot[s];
        if (!p) return;
        var d = dealtBy(s, wide(g.start - 2), wideUp(g.end + 3));
        byP[s] = d;
        teamDmg[p.team] += d;
      });
      var vx = [], vy = [];
      for (var v = 0; v < g.ev.length; v++) {
        var x = px ? px(g.ev[v].victim, g.ev[v].t) : NaN;
        var y = py ? py(g.ev[v].victim, g.ev[v].t) : NaN;
        if (isFinite(x) && isFinite(y)) { vx.push(x); vy.push(y); }
      }
      var top = Object.keys(byP).sort(function (a, b) { return byP[b] - byP[a]; })[0];
      return {
        start: g.start, end: g.end, len: g.end - g.start, part: part, dmg: teamDmg, kills: kills,
        first: g.ev[0].killer,
        cx: vx.length ? vx.reduce(function (a, b) { return a + b; }, 0) / vx.length : NaN,
        cy: vy.length ? vy.reduce(function (a, b) { return a + b; }, 0) / vy.length : NaN,
        top: top === undefined ? 0 : +top, topDmg: top === undefined ? 0 : byP[top], byP: byP,
        total: teamDmg[0] + teamDmg[1],
        winner: (kills[0] || kills[1]) ? (kills[0] > kills[1] ? 0 : 1)
          : (teamDmg[0] || teamDmg[1]) ? (teamDmg[0] >= teamDmg[1] ? 0 : 1)
          : null,
        ev: g.ev
      };
    });
  }

  root.PSQ = {
    rows: rows,
    getManifest: getManifest,
    getFamilies: getFamilies,
    getFamily: getFamily,
    familyOf: familyOf,
    slotMap: slotMap,
    deathsOf: deathsOf,
    have: have,
    joinArtifact: joinArtifact,
    fightsFrom: fightsFrom
  };
})(typeof window !== 'undefined' ? window : globalThis);
