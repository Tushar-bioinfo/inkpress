(function (global) {
  'use strict';

  // Tiles: the pictures a figure is built from. A tile draws a SHAPE OF DATA (a grid, a list, a count, a
  // curve, a sequence), so any subject can use it; domain names (encoder, helix) are tiles or aliases on top.
  // A tile is never a plain circle, a plain box or a bare word: it has an outline or frame and inner structure
  // that depends on its data. Tile files: engine/tiles-core.js, engine/tiles-bio.js (loaded after this one).
  //
  // Ink.tile(name, {
  //   pack: 'core' | 'dl' | 'bio',
  //   use: 'one line, at most 90 characters, shown on the card',
  //   w: 1, h: 1,                       // footprint in units of T (the figure's tile side)
  //   schema: { type: 'object', ... },  // the block's own fields, same schema language as form data
  //   nums(p, subject) { return { id: { value, dec } }; },   // optional: every number the tile prints
  //   draw(S, p, T, q, ctx) {}          // centred on (0, 0), inside w*T x h*T; q = draw-on progress 0..1
  // })
  // ctx = { subject, main, minFont, index, val(id, x, y, opts) }. `main` is the colour token of the figure's
  // subject (default 'c1'). Numbers are printed only through ctx.val (the host maps it to S.val), never as
  // label text. No text under ctx.minFont: a tile whose text cannot fit at T calls S.issue(what, fix).
  // Draw-on order under q: outline or frame first, then the inside in an order that shows structure.
  const Ink = (global.Ink = global.Ink || {});
  Ink._tiles = Ink._tiles || {};
  Ink._tileAlias = Ink._tileAlias || {};

  Ink.tile = function (name, def) {
    if (def === undefined) {
      const al = Ink._tileAlias[name];
      const d = Ink._tiles[al ? al.of : name];
      if (!d) throw new Error(`Unknown tile: ${name}`);
      return al ? Object.assign({}, d, { name, preset: al.preset }) : d;
    }
    if (!def || typeof def.draw !== 'function' || !def.pack || !def.use) {
      throw new Error(`Ink.tile(${name}) requires { pack, use, draw(S, p, T, q, ctx) }`);
    }
    Ink._tiles[name] = Object.assign({ name, w: 1, h: 1, schema: { type: 'object' } }, def);
    return Ink._tiles[name];
  };

  // An alias is another name for a tile with some fields preset: Ink.tileAlias('net', 'graph', { layout: 'layers' }).
  Ink.tileAlias = function (name, of, preset) {
    Ink._tileAlias[name] = { of, preset: preset || {} };
  };

  // Detailed drawings (engine/detail-net.js, engine/detail-tissue.js; tiles-bio.js draws its own tiles detailed).
  // Ink.detail.<name>(S, box, opts) draws one detailed part inside box = {x, y, w, h} and returns
  // { parts: { id: { cx, cy, r?, pts?, box? } } }, the geometry a later overlay reuses. Slots may call these.
  // Ink.kindDraw(kind, { draw(S, env), geom?(b, T, mf, k) }) makes a built-in blocks kind use one of them;
  // forms/blocks.js asks for it at draw time, so load order does not matter.
  Ink.detail = Ink.detail || {};
  Ink._kindDraw = Ink._kindDraw || {};
  Ink.kindDraw = function (kind, def) {
    if (def === undefined) return Ink._kindDraw[kind] || null;
    if (!def || typeof def.draw !== 'function') throw new Error(`Ink.kindDraw(${kind}) requires { draw(S, env) }`);
    Ink._kindDraw[kind] = def;
    return def;
  };

  Ink.tiles = function (pack) {
    return Object.values(Ink._tiles).filter((d) => !pack || d.pack === pack).map((d) => d.name);
  };
})(typeof window !== 'undefined' ? window : globalThis);
