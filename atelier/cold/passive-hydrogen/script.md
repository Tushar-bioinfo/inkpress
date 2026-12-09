# How the passive voice hides the doer — script

Look riso, 15 shots, 40 beats, 159.5 s. Written by fable build.

| shot | beat | at s | say | show | focus | cam | on screen |
|---|---|---|---|---|---|---|---|
| 1 title | 1 | 0.0 | Why can a sentence hide who broke the vase? |  |  |  | WHO BROKE · THE VASE? |
| 2 case_build (crime) | 1 | 3.5 | Start with a clear sentence of three parts: first, the doer, Maya. | c:doer | c:doer | on c:doer fit 0.6 | MAYA |
|  | 2 | 8.1 | Next comes the action itself: broke. | c:act | c:act | on c:doer+c:act fit 0.78 | BROKE |
|  | 3 | 11.1 | Last sits the receiver that took the hit: the vase. | c:recv | c:recv | wide | THE VASE |
| 3 case_terms (crime) | 1 | 15.3 | The books call that front seat the subject. | ct:subj | c:doer, ct:subj | on c:doer+ct:subj fit 0.6 | MAYA · SUBJECT |
|  | 2 | 18.0 | And they call the doer who acted the agent. | ct:agent | c:doer, ct:agent | on c:doer+ct:agent fit 0.6 | MAYA · AGENT |
| 4 swap (flip) | 1 | 22.0 | Now trade who sits in that front seat. | f:doer, f:act, f:recv | f:doer, f:recv | wide | THE VASE · MAYA |
|  | 2 | 24.5 | Pull the vase to the front, and push Maya to the back. |  | f:recv, f:doer |  | THE VASE · BY MAYA |
|  | 3 | 28.1 | Now the vase sits in the subject seat. | ft:subj | f:recv, ft:subj | on f:recv+ft:subj fit 0.6 | THE VASE · SUBJECT |
| 5 split_verb (flip) | 1 | 31.3 | To make that flip work, the one-word verb stretches to two. | f:be, f:pp −f:act | f:be, f:pp | wide | WAS · BROKEN · 2 WORDS |
|  | 2 | 35.4 | First a helper word, was, then the done form, broken. |  | f:pp | wide | BROKEN · 2 WORDS |
|  | 3 | 39.5 | The books call that done form a past participle. | ft:pp | f:pp, ft:pp | wide | BROKEN · 2 WORDS · PAST PARTICIPLE |
| 6 drop_agent (flip) | 1 | 43.7 | Meanwhile the doer, the agent, hangs on the end with by. |  −ft:subj, ft:pp | f:doer | wide | BY MAYA |
|  | 2 | 47.8 | Drop that tail completely, and the sentence still holds together. |  −f:doer | f:recv, f:be, f:pp | on f:recv+f:be+f:pp fit 0.72 | WAS · BROKEN · 2 WORDS · THE VASE |
|  | 3 | 52.5 | The vase was broken, and Maya vanished without a trace. |  | f:recv, f:pp | on f:recv+f:be+f:pp fit 0.72 | BROKEN · 2 WORDS · THE VASE |
| 7 wrong_guess (wrong) | 1 | 57.5 | You might guess any sentence with was is passive. | w:subj, w:be, w:adj | w:be | wide | WAS |
|  | 2 | 60.7 | Try Maya was quick: here was just describes Maya. |  | w:subj, w:adj | on w:subj+w:adj fit 0.72 | MAYA · QUICK · STATE |
|  | 3 | 64.4 | Nobody acted on her, so adding by someone breaks it. | w:fail | w:fail | wide | BY SOMEONE |
| 8 pattern_build (pattern) | 1 | 69.5 | Here is the passive pattern in order: first the receiver as subject. | p:s | p:s | on p:s fit 0.6 | S · SUBJECT |
|  | 2 | 74.2 | Second, a form of be, such as is, was, or were. | p:be | p:be | on p:be fit 0.6 | BE · HELPER |
|  | 3 | 78.1 | Third, the done form, the past participle, like broken. | p:pp | p:pp | on p:pp fit 0.6 | P.P. · PARTICIPLE |
| 9 pattern_fuse (pattern) | 1 | 82.9 | Fourth, the agent stays optional behind the word by. | p:ag | p:ag | on p:ag fit 0.6 | BY A · AGENT |
|  | 2 | 86.7 | The subject sits in front, while the agent actually did the action. |  | p:s, p:ag | wide | S · SUBJECT · BY A · AGENT |
|  | 3 | 91.1 | Put be plus a past participle together, and you have the passive voice. | pt:passive | p:be, p:pp, pt:passive | wide | BE · HELPER · P.P. · PARTICIPLE · PASSIVE VOICE |
| 10 spot_test (spot) | 1 | 96.7 | Now test a famous headline with a two-step check: mistakes were made. | sp:subj, sp:verb | sp:subj, sp:verb | on sp:subj+sp:verb fit 0.75 | MISTAKES · WERE · MADE |
|  | 2 | 101.5 | Step one: spot the two-part verb, were plus made. | sp:bridge | sp:verb, sp:bridge | on sp:subj+sp:verb+sp:bridge fit 0.78 | WERE · MADE · BE + DONE |
|  | 3 | 105.0 | Step two: try adding by someone right at the end. | sp:test | sp:test | wide | BY SOMEONE |
| 11 spot_result (spot) | 1 | 108.9 | It fits smoothly, so this headline uses the passive voice. | sp:ok | sp:verb, sp:ok | wide | WERE · MADE · PASSIVE |
|  | 2 | 112.9 | And notice what it hides: who made the mistakes. | sp:hide | sp:test, sp:hide | wide | BY SOMEONE · HIDDEN AGENT |
| 12 break_setup (breaks) | 1 | 117.5 | Where does the passive flip stop working? | br:subj | br:subj | on br:subj fit 0.6 | THE VASE |
|  | 2 | 120.1 | Take the same vase: the vase fell. | br:act | br:subj, br:act | on br:subj+br:act fit 0.72 | THE VASE · FELL |
|  | 3 | 122.8 | There is no second thing taking the hit, only empty air. | br:empty | br:empty | wide | NO RECEIVER |
| 13 break_fail (breaks) | 1 | 127.1 | Try flipping it anyway, and you get was fallen. | br:bad −br:act, br:empty | br:bad | on br:subj+br:bad fit 0.75 | WAS FALLEN |
|  | 2 | 130.4 | With no receiver to move forward, the passive flip breaks. | br:x | br:bad, br:x | on br:subj+br:bad+br:x fit 0.75 | WAS FALLEN · CANNOT FLIP |
| 14 recap (recap) | 1 | 135.5 | First, put the active sentence along the top. | r:act | r:act | on r:act fit 0.75 | ACTIVE · MAYA · BROKE · VASE |
|  | 2 | 138.7 | Now stack the passive version right below it. | r:pas | r:pas | on r:pas fit 0.75 | PASSIVE · VASE · WAS BROKEN · BY MAYA |
|  | 3 | 141.8 | Active puts the agent first and names who acted. |  | r:act | on r:act fit 0.75 | ACTIVE · MAYA · BROKE · VASE |
|  | 4 | 145.5 | Passive puts the receiver first, using be plus a past participle. |  | r:pas | on r:pas fit 0.75 | PASSIVE · VASE · WAS BROKEN · BY MAYA |
|  | 5 | 150.1 | Drop the by-tail, and the agent disappears completely. |  | r:pas | wide | PASSIVE · VASE · WAS BROKEN |
| 15 end | 1 | 155.3 | Spot be plus the done form, and ask who is missing. |  |  |  | PASSIVE · VOICE |
