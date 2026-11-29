// Fable.kit.words: numbers as spoken English for `say`. Node only, no browser:  node test/words.test.mjs
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ctx = { window: { Fable: { geo: {} } } };
runInNewContext(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'kit', 'kernel', 'kit.js'), 'utf8'), ctx);
const words = ctx.window.Fable.kit.words;
const cases = [
  [[-1.22, 2], 'minus one point two two'], [['64'], 'sixty-four'], [[11.212, 3], 'eleven point two one two'],
  [['0.87'], 'zero point eight seven'], [['24%'], 'twenty-four percent'], [['105'], 'one hundred and five'],
  [['2000'], 'two thousand'], [['×3'], 'times three'], [['−0.5'], 'minus zero point five'], [[6.71, 2], 'six point seven one'],
  [['1005'], 'one thousand and five'], [['999999'], 'nine hundred and ninety-nine thousand nine hundred and ninety-nine'],
  [['1,000,000'], 'one million'], [['1073741824'], 'one billion seventy-three million seven hundred and forty-one thousand eight hundred and twenty-four'],
  [['2000005'], 'two million and five'], [['250,000'], 'two hundred and fifty thousand'], [['007'], 'seven'],
  [[0, 0], 'zero'], [['12,400'], 'twelve thousand four hundred'], [['abc'], 'abc'],
];
let bad = 0;
for (const [args, want] of cases) {
  const got = words(...args);
  if (got !== want) { bad++; console.log(`FAIL words(${args.map((a) => JSON.stringify(a)).join(', ')}) = "${got}", want "${want}"`); }
}
console.log(`words: ${cases.length - bad}/${cases.length} ok`);
process.exit(bad ? 1 : 0);
