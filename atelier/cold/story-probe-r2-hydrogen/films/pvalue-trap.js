/*
question:  What does a p-value of 0.05 really mean, and why does it not mean there is a 5% chance the null hypothesis is true?
hook:      A new sleep pill raises a group's sleep score by +3 points, giving p = 0.05 -- does that mean only a 5% chance the pill is a dud?
trap:      Learners flip the conditional: they read "5% chance of this score if the pill is a dud" backwards as "5% chance the pill is a dud given this score", missing that the denominator changes from all duds (80) to all alarms (20).
rungs:     1. Random variation under zero effect (knows = 0 -> Scene 1: 100 sugar-pill scores spread from -4 to +4 by chance)
           2. Null hypothesis H_0 (knows = 0 -> Scene 1: naming the "no real effect" baseline assumption)
           3. "This extreme or more" tail & p-value (knows = 0 -> Scene 2: counting +3 and +4 together = 5 / 100 = 0.05)
           4. False positives vs. true hits & base rate (knows = 0 -> Scene 3: 100 screened pills = 80 duds + 20 working; 4 duds and 16 working cross +3)
           5. Flipping the denominator (knows = 0 -> Scene 4: P(extreme | H_0) = 4 / 80 = 0.05 vs. P(H_0 | extreme) = 4 / 20 = 0.20)
           6. Where the 5% myth breaks completely (knows = 0 -> Scene 5: 100 duds, 0 working -> 5 alarms, 5 / 5 = 100% chance H_0 is true)
toy:       Sugar-pill baseline: N = 100 tests across scores [-4..+4] with counts [1, 4, 10, 20, 30, 20, 10, 4, 1]; tail >= +3 is 4 + 1 = 5 / 100 = 0.05.
           Screening tray: 100 pills = 80 duds (5% false alarms -> 80 * 0.05 = 4) + 20 working (80% hits -> 20 * 0.80 = 16); alarms = 4 + 16 = 20; P(H_0 | alarm) = 4 / 20 = 0.20 (20%).
           Break case: 100 duds + 0 working -> 100 * 0.05 = 5 alarms; P(H_0 | alarm) = 5 / 5 = 1.00 (100%).
picture:   A 10 x 10 tray of 100 pills (80 violet duds, 20 pink working pills) sorting into a 20-pill alarm box beside a 9-column sugar-pill histogram.
chain:     give sugar pill -> natural noise spreads scores (-4..+4 dots drop into 9 columns)
           assume no effect -> count score +3 or higher (dots at +3 and +4 light pink: 4 + 1 = 5 / 100 = 0.05)
           screen 80 duds + 20 working -> 5% of duds + 80% of working cross cutoff (4 violet + 16 pink pills fly into 20-pill alarm box)
           flip the question -> keep 4 false positives on top, shrink denominator from 80 duds to 20 alarms (4/80 = 0.05 becomes 4/20 = 0.20)
           remove all working pills -> 5 duds still trigger p = 0.05, giving 5/5 = 1.00 chance H_0 is true
moments:   S1: 100 sugar-pill dots drop into the 9-column bell mound from -4 to +4.
           S2: The cutoff sweep at +3 scoops both +3 (4 dots) and +4 (1 dot) into one pink tail of 5 / 100 = 0.05.
           S3: Out of the 100-pill tray, 4 violet duds and 16 pink working pills lift out and gather into 20 alarms.
           S4: The 4 violet false positives stay fixed on top while the denominator bar shrinks from 80 duds (0.05) to 20 alarms (0.20).
           S5: The 20 pink pills vanish, leaving 5 violet alarms out of 5 = 100%.
terms:     null hypothesis (H_0): the "no real effect" baseline assumption that the pill does nothing.
           p-value (p): the probability of getting a result this extreme or higher, assuming the null hypothesis is true.
           false positive: a no-effect dud that crosses the extreme cutoff by pure luck.
           base rate: the starting share of working pills versus duds before the test runs.
breaks:    When all 100 screened pills are duds (base rate = 0), 5 duds still cross the cutoff with p = 0.05, and 5 out of 5 alarms are duds (100% chance H_0 is true).
remember:  A p-value assumes the pill is a dud and counts rare luck; it never tells you the chance the pill actually is a dud.
*/
(function () {
  var F = Fable, fmt = F.kit.fmt, words = F.kit.words;

  // Computed toy constants
  var SCORES = [-4, -3, -2, -1, 0, 1, 2, 3, 4];
  var COUNTS = [1, 4, 10, 20, 30, 20, 10, 4, 1];
  var N_BASE = COUNTS.reduce(function (a, b) { return a + b; }, 0); // 100
  var MID_CENTER = COUNTS[4]; // 30
  var MID_SIDE = COUNTS[3]; // 20
  var TEST_SCORE = 3;
  var TAIL_3 = COUNTS[7]; // 4
  var TAIL_4 = COUNTS[8]; // 1
  var TAIL_SUM = TAIL_3 + TAIL_4; // 5
  var P_VAL = TAIL_SUM / N_BASE; // 0.05
  var P_PCT = P_VAL * 100; // 5

  var N_SCREEN = 100;
  var N_DUDS = 80;
  var N_REAL = 20;
  var HIT_RATE = 0.80;
  var FP_RATE = P_VAL; // 0.05
  var FP = N_DUDS * FP_RATE; // 4
  var TP = N_REAL * HIT_RATE; // 16
  var ALARMS = FP + TP; // 20
  var P_NULL_GIVEN_ALARM = FP / ALARMS; // 0.20
  var PCT_NULL_GIVEN_ALARM = P_NULL_GIVEN_ALARM * 100; // 20

  var ALL_DUD_ALARMS = N_SCREEN * FP_RATE; // 5
  var P_NULL_ALL_DUDS = ALL_DUD_ALARMS / ALL_DUD_ALARMS; // 1.00
  var PCT_NULL_ALL_DUDS = P_NULL_ALL_DUDS * 100; // 100

  function stubBaseline(S, c) {
    c.part('pill:test', function () {});
    c.part('pill:sugar', function () {});
    c.part('axis', function () {});
    c.part('mark:3', function () {});
    c.part('dots', function () {});
    c.part('dots:mid', function () {});
    c.part('dots:hi', function () {});
    c.part('term:null', function () {});
  }

  function stubPval(S, c) {
    c.part('hist', function () {});
    c.part('hist:tail3', function () {});
    c.part('hist:tail', function () {});
    c.part('cutoff', function () {});
    c.part('eq:count', function () {});
    c.part('eq:pval', function () {});
    c.part('term:pval', function () {});
    c.part('card:pval', function () {});
    c.part('card:myth', function () {});
  }

  function stubTray(S, c) {
    c.part('tray', function () {});
    c.part('tray:duds', function () {});
    c.part('tray:dudsAlarm', function () {});
    c.part('tray:real', function () {});
    c.part('tray:realAlarm', function () {});
    c.part('tag:duds', function () {});
    c.part('tag:real', function () {});
    c.part('term:base', function () {});
    c.part('eq:dudAlarm', function () {});
    c.part('term:fp', function () {});
    c.part('eq:realAlarm', function () {});
    c.part('alarms', function () {});
    c.part('eq:twentySum', function () {});
    c.part('eq:twentyDiv', function () {});
  }

  function stubCompare(S, c) {
    c.part('left:box', function () {});
    c.part('left:eq', function () {});
    c.part('right:box', function () {});
    c.part('right:eq', function () {});
    c.part('bridge', function () {});
    c.part('sym:pval', function () {});
    c.part('sym:post', function () {});
  }

  function stubBreaks(S, c) {
    c.part('tray100', function () {});
    c.part('alarms5', function () {});
    c.part('eq:hundred', function () {});
    c.part('rule:left', function () {});
    c.part('rule:right', function () {});
  }

  F.film({
    id: 'pvalue-trap',
    name: 'What a p-value really means',
    voice: 'af_heart',
    pronounce: { 'p-value': 'pee value' },
    shots: [
      {
        id: 'title',
        card: true,
        say: 'A new sleep pill gives a p-value of ' + words(fmt(P_VAL, 2)) + '. Does that mean only a ' + words(fmt(P_PCT, 0)) + ' percent chance it is a dud?',
        draw: function (S) { F.look.card(S, ['What does', 'p = 0.05 mean?']); }
      },
      {
        id: 'hook-pill',
        scene: 'baseline',
        draw: stubBaseline,
        beats: [
          {
            say: 'Imagine a new pill claims to boost sleep scores.',
            show: ['pill:test', 'axis'],
            focus: ['pill:test', 'axis'],
            cam: 'wide',
            pause: 'short'
          },
          {
            say: 'In one test, the sleep score rises by plus ' + words(fmt(TEST_SCORE, 0)) + '.',
            show: 'mark:3',
            set: { score: TEST_SCORE, over: 1.0 },
            focus: ['pill:test', 'mark:3'],
            pause: 'short'
          },
          {
            say: 'Before you celebrate, ask a simpler question. Could scores jump by plus ' + words(fmt(TEST_SCORE, 0)) + ' even if the pill does nothing?',
            show: 'pill:sugar',
            focus: 'pill:sugar',
            pause: 'land'
          }
        ]
      },
      {
        id: 'sugar-drop',
        scene: 'baseline',
        draw: stubBaseline,
        beats: [
          {
            say: 'Give a plain sugar pill to ' + words(fmt(N_BASE, 0)) + ' people. Measure each person\'s change from ' + words(fmt(SCORES[0], 0)) + ' to plus ' + words(fmt(SCORES[8], 0)) + '.',
            hide: ['pill:test', 'mark:3'],
            show: 'dots',
            set: { drop: 1, over: 1.8 },
            focus: 'dots',
            pause: 'short'
          },
          {
            say: 'Most people land near zero. ' + words(fmt(MID_CENTER, 0)) + ' stay right at zero, and ' + words(fmt(MID_SIDE, 0)) + ' each land at minus one or plus one.',
            show: 'dots:mid',
            cam: { on: 'dots:mid', z: 1.35 },
            focus: 'dots:mid',
            pause: 'short'
          },
          {
            say: 'Only a lucky few drift far right. ' + words(fmt(TAIL_3, 0)) + ' reach plus ' + words(fmt(TEST_SCORE, 0)) + ', and just ' + words(fmt(TAIL_4, 0)) + ' reaches plus ' + words(fmt(SCORES[8], 0)) + '.',
            show: 'dots:hi',
            cam: { on: 'dots:hi', z: 1.45 },
            focus: 'dots:hi',
            pause: 'land'
          }
        ]
      },
      {
        id: 'null-term',
        scene: 'baseline',
        draw: stubBaseline,
        beats: [
          {
            say: 'This quiet world where the pill has no real effect is your starting assumption.',
            cam: 'wide',
            hide: 'pill:sugar',
            focus: 'dots',
            pause: 'short'
          },
          {
            say: 'Scientists call this no-effect baseline the null hypothesis, written H zero.',
            show: 'term:null',
            focus: ['dots', 'term:null'],
            pause: 'breath'
          }
        ]
      },
      {
        id: 'tail-rule',
        scene: 'pvalue',
        draw: stubPval,
        beats: [
          {
            say: 'Now bring back your test score of plus ' + words(fmt(TEST_SCORE, 0)) + '. Step inside the null hypothesis world to judge it.',
            show: ['hist', 'cutoff'],
            focus: ['hist', 'cutoff'],
            cam: 'wide',
            pause: 'short'
          },
          {
            say: 'At plus ' + words(fmt(TEST_SCORE, 0)) + ' itself, only ' + words(fmt(TAIL_3, 0)) + ' out of ' + words(fmt(N_BASE, 0)) + ' sugar-pill tests landed here.',
            show: 'hist:tail3',
            cam: { on: 'hist:tail', z: 1.6 },
            focus: 'hist:tail3',
            pause: 'short'
          },
          {
            say: 'Look further right too. Any higher score, like plus ' + words(fmt(SCORES[8], 0)) + ', would seem even less likely by chance.',
            show: 'hist:tail',
            set: { tailSweep: 1, over: 1.2 },
            focus: 'hist:tail',
            pause: 'land'
          }
        ]
      },
      {
        id: 'p-math',
        scene: 'pvalue',
        draw: stubPval,
        beats: [
          {
            say: 'Add those extreme counts together. ' + words(fmt(TAIL_3, 0)) + ' at plus ' + words(fmt(TEST_SCORE, 0)) + ' plus ' + words(fmt(TAIL_4, 0)) + ' at plus ' + words(fmt(SCORES[8], 0)) + ' makes ' + words(fmt(TAIL_SUM, 0)) + ' out of ' + words(fmt(N_BASE, 0)) + '.',
            show: 'eq:count',
            focus: ['hist:tail', 'eq:count'],
            pause: 'short'
          },
          {
            say: words(fmt(TAIL_SUM, 0)) + ' divided by ' + words(fmt(N_BASE, 0)) + ' is ' + words(fmt(P_VAL, 2)) + ', or ' + words(fmt(P_PCT, 0)) + ' percent.',
            cam: 'wide',
            show: 'eq:pval',
            focus: 'eq:pval',
            pause: 'land'
          },
          {
            say: 'That tail share, counted assuming the pill does nothing, is called the p-value.',
            show: 'term:pval',
            focus: ['eq:pval', 'term:pval'],
            pause: 'breath'
          }
        ]
      },
      {
        id: 'trap-question',
        scene: 'pvalue',
        draw: stubPval,
        think: 4,
        beats: [
          {
            say: 'Your test gave a p-value of ' + words(fmt(P_VAL, 2)) + '. Does that mean a ' + words(fmt(P_PCT, 0)) + ' percent chance the null hypothesis is true?',
            hide: ['hist', 'cutoff', 'eq:count', 'eq:pval', 'term:pval'],
            show: ['card:pval', 'card:myth'],
            focus: ['card:pval', 'card:myth'],
            pause: 'short'
          },
          {
            say: 'Pause and check what you just divided by. Which group sat on the bottom of that fraction?',
            focus: 'card:myth',
            set: { highlightDenom: 1, over: 0.8 }
          }
        ]
      },
      {
        id: 'tray-setup',
        scene: 'tray',
        draw: stubTray,
        beats: [
          {
            say: 'To see the trap, picture a lab screening ' + words(fmt(N_SCREEN, 0)) + ' new sleep pills.',
            show: 'tray',
            focus: 'tray',
            cam: 'wide',
            pause: 'short'
          },
          {
            say: 'Suppose ' + words(fmt(N_DUDS, 0)) + ' pills are duds that do nothing, and only ' + words(fmt(N_REAL, 0)) + ' actually work.',
            set: { revealTruth: 1, over: 1.4 },
            show: ['tag:duds', 'tag:real'],
            focus: ['tray', 'tag:duds', 'tag:real'],
            pause: 'land'
          },
          {
            say: 'That starting mix before any test runs, ' + words(fmt(N_REAL, 0)) + ' working out of ' + words(fmt(N_SCREEN, 0)) + ', is the base rate.',
            show: 'term:base',
            focus: ['tag:real', 'term:base'],
            pause: 'land'
          }
        ]
      },
      {
        id: 'dud-alarms',
        scene: 'tray',
        draw: stubTray,
        beats: [
          {
            say: 'First test the ' + words(fmt(N_DUDS, 0)) + ' dud pills. Each dud still hits plus ' + words(fmt(TEST_SCORE, 0)) + ' or higher ' + words(fmt(P_PCT, 0)) + ' percent of the time.',
            show: 'tray:duds',
            cam: { on: 'tray:duds', z: 1.25 },
            focus: 'tray:duds',
            pause: 'short'
          },
          {
            say: words(fmt(N_DUDS, 0)) + ' times ' + words(fmt(FP_RATE, 2)) + ' is ' + words(fmt(FP, 0)) + '. So ' + words(fmt(FP, 0)) + ' dud pills cross the cutoff by pure luck.',
            set: { dudAlarm: 1, over: 1.2 },
            show: ['tray:dudsAlarm', 'eq:dudAlarm'],
            focus: ['tray:dudsAlarm', 'eq:dudAlarm'],
            pause: 'land'
          },
          {
            say: 'A dud that slips past the cutoff like this is called a false positive.',
            show: 'term:fp',
            focus: ['tray:dudsAlarm', 'term:fp'],
            pause: 'breath'
          }
        ]
      },
      {
        id: 'real-alarms',
        scene: 'tray',
        draw: stubTray,
        beats: [
          {
            say: 'Now test the ' + words(fmt(N_REAL, 0)) + ' pills that actually work. Because people vary naturally, not every working pill scores high.',
            show: 'tray:real',
            cam: { on: 'tray:real', z: 1.35 },
            focus: 'tray:real',
            pause: 'short'
          },
          {
            say: 'Suppose four in five clear the cutoff. ' + words(fmt(N_REAL, 0)) + ' times ' + words(fmt(HIT_RATE, 1)) + ' is ' + words(fmt(TP, 0)) + ' working pills.',
            set: { realAlarm: 1, over: 1.2 },
            show: ['tray:realAlarm', 'eq:realAlarm'],
            focus: ['tray:realAlarm', 'eq:realAlarm'],
            pause: 'land'
          }
        ]
      },
      {
        id: 'gather-alarms',
        scene: 'tray',
        draw: stubTray,
        beats: [
          {
            say: 'Gather only the pills that scored plus ' + words(fmt(TEST_SCORE, 0)) + ' or higher. Every one crossed the ' + words(fmt(P_VAL, 2)) + ' cutoff.',
            cam: 'wide',
            hide: ['eq:dudAlarm', 'eq:realAlarm', 'term:fp', 'term:base'],
            set: { gather: 1, over: 1.6 },
            show: 'alarms',
            focus: 'alarms',
            pause: 'short'
          },
          {
            say: words(fmt(FP, 0)) + ' duds plus ' + words(fmt(TP, 0)) + ' working pills makes ' + words(fmt(ALARMS, 0)) + ' alarms in total.',
            show: 'eq:twentySum',
            focus: ['alarms', 'eq:twentySum'],
            pause: 'short'
          },
          {
            say: words(fmt(FP, 0)) + ' divided by ' + words(fmt(ALARMS, 0)) + ' is ' + words(fmt(P_NULL_GIVEN_ALARM, 2)) + ', a ' + words(fmt(PCT_NULL_GIVEN_ALARM, 0)) + ' percent chance it is a dud.',
            show: 'eq:twentyDiv',
            focus: ['alarms', 'eq:twentyDiv'],
            pause: 'breath'
          }
        ]
      },
      {
        id: 'two-worlds',
        scene: 'compare',
        draw: stubCompare,
        beats: [
          {
            say: 'Compare the two questions side by side. A p-value starts inside the ' + words(fmt(N_DUDS, 0)) + ' duds.',
            show: 'left:box',
            focus: 'left:box',
            cam: { on: 'left:box', z: 1.35 },
            pause: 'short'
          },
          {
            say: 'Inside those ' + words(fmt(N_DUDS, 0)) + ' duds, ' + words(fmt(FP, 0)) + ' out of ' + words(fmt(N_DUDS, 0)) + ' is ' + words(fmt(FP_RATE, 2)) + '.',
            show: 'left:eq',
            focus: ['left:box', 'left:eq'],
            pause: 'land'
          },
          {
            say: 'Your real question starts inside the ' + words(fmt(ALARMS, 0)) + ' alarms.',
            show: 'right:box',
            focus: 'right:box',
            cam: { on: 'right:box', z: 1.35 },
            pause: 'short'
          },
          {
            say: 'Inside those ' + words(fmt(ALARMS, 0)) + ' alarms, ' + words(fmt(FP, 0)) + ' out of ' + words(fmt(ALARMS, 0)) + ' is ' + words(fmt(P_NULL_GIVEN_ALARM, 2)) + '.',
            show: 'right:eq',
            focus: ['right:box', 'right:eq'],
            pause: 'land'
          }
        ]
      },
      {
        id: 'flip-morph',
        scene: 'compare',
        draw: stubCompare,
        beats: [
          {
            say: 'Watch the top number stay fixed at ' + words(fmt(FP, 0)) + ' false positives. Only the bottom shrinks, from ' + words(fmt(N_DUDS, 0)) + ' to ' + words(fmt(ALARMS, 0)) + '.',
            cam: 'wide',
            show: 'bridge',
            set: { shrinkDenom: 1, over: 1.8 },
            focus: ['bridge', 'left:eq', 'right:eq'],
            pause: 'short'
          },
          {
            say: 'Probability of extreme given H zero is ' + words(fmt(P_VAL, 2)) + '.',
            show: 'sym:pval',
            focus: 'sym:pval',
            pause: 'short'
          },
          {
            say: 'Probability of H zero given extreme is ' + words(fmt(P_NULL_GIVEN_ALARM, 2)) + '.',
            show: 'sym:post',
            focus: 'sym:post',
            pause: 'breath'
          }
        ]
      },
      {
        id: 'all-duds',
        scene: 'breaks',
        draw: stubBreaks,
        beats: [
          {
            say: 'Now push the base rate to zero. Suppose every pill in the tray is a dud, with zero working pills.',
            show: 'tray100',
            focus: 'tray100',
            cam: 'wide',
            pause: 'short'
          },
          {
            say: words(fmt(N_SCREEN, 0)) + ' times ' + words(fmt(FP_RATE, 2)) + ' is ' + words(fmt(ALL_DUD_ALARMS, 0)) + '. Five duds still cross the ' + words(fmt(P_VAL, 2)) + ' cutoff.',
            set: { alarm5: 1, over: 1.4 },
            show: 'alarms5',
            cam: { on: 'alarms5', z: 1.4 },
            focus: 'alarms5',
            pause: 'short'
          },
          {
            say: words(fmt(ALL_DUD_ALARMS, 0)) + ' out of ' + words(fmt(ALL_DUD_ALARMS, 0)) + ' alarms are duds, a ' + words(fmt(PCT_NULL_ALL_DUDS, 0)) + ' percent chance H zero is true.',
            show: 'eq:hundred',
            focus: ['alarms5', 'eq:hundred'],
            pause: 'breath'
          }
        ]
      },
      {
        id: 'rule',
        scene: 'breaks',
        draw: stubBreaks,
        beats: [
          {
            say: 'A p-value never tells you the chance your pill is a dud.',
            cam: 'wide',
            hide: ['tray100', 'alarms5', 'eq:hundred'],
            show: 'rule:left',
            focus: 'rule:left',
            pause: 'short'
          },
          {
            say: 'It only measures how rare your score would be if the pill did nothing.',
            show: 'rule:right',
            focus: 'rule:right',
            pause: 'breath'
          }
        ]
      },
      {
        id: 'close',
        card: true,
        say: 'When you see a p-value of ' + words(fmt(P_VAL, 2)) + ', always ask what base rate sat behind the test.',
        pause: 'breath',
        draw: function (S) { F.look.card(S, ['Check the', 'base rate']); }
      }
    ]
  });
})();
