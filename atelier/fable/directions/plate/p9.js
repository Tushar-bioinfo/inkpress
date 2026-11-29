/* kernel swatch test (not a deliverable) */
Fable.page({ id: 'plate-p9', seed: 3, furniture: false, draw: function (S) {
  var pens = ['outline', 'data', 'guide', 'hair', 'hand', 'accent'];
  pens.forEach(function (p, i) {
    var y = 110 + i * 56;
    S.text(p, 90, y, { size: 30, baseline: 'middle' });
    S.line(300, y, 760, y, { pen: p });
    S.stroke(S.geo.fn(function (x) { return y + 16 * Math.sin((x - 800) / 40); }, 800, 1180, 60), { pen: p, color: 'a1' });
    S.line(1220, y, 1560, y, { pen: p, color: 'a2', dash: [16, 12] });
    S.arrow([1600, y], [1820, y - 8], { pen: p, head: i % 2 ? 'solid' : 'open', bend: 0.1 });
  });
  var fills = ['body', 'tint', 'shade', 'crayon', 'absent', ['tint', 'crayon']];
  fills.forEach(function (f, i) {
    var x = 90 + i * 300;
    S.rect(x, 480, 230, 150, { fill: f, r: 14, seed: 'r' + i });
    S.circle(x + 115, 740, 70, { fill: f, fillColor: i % 2 ? 'a2' : 'a1', seed: 'c' + i });
    S.rect(x, 850, 230, 90, { fill: f, fillColor: 'a3', sharp: true, shadow: true });
  });
  S.circle(1500, 560, 80, { fill: 'body', fillColor: 'a1' }); S.circle(1580, 560, 80, { fill: 'body', fillColor: 'a2' });
  S.text('0.66', 1200, 1010, { role: 'num', size: 150, color: 'ink', under: { color: 'a1', dx: 7, dy: 7 } });
  S.text([{ t: 'slope ' }, { t: 'm', color: 'a1' }, { t: ' = 0.81' }], 90, 1010, { role: 'label', size: 40, underline: true });
  S.math('\\hat{y} = \\textcolor{#F0468F}{m}x + b \\quad \\frac{e^{z_i}}{\\sum_j e^{z_j}}', 560, 1000, { size: 54 });
  S.text('hand note, like this', 1500, 1020, { role: 'hand', size: 36, color: 'a2' });
} });
