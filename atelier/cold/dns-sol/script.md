# How your browser finds a website — script

Look riso, 17 shots, 38 beats, 133.9 s. Written by fable build.

| shot | beat | at s | say | show | focus | cam | on screen |
|---|---|---|---|---|---|---|---|
| 1 title | 1 | 0.0 | How does your browser find a website? |  |  |  | FINDING A · WEBSITE |
| 2 type (opening) | 1 | 3.2 | You type a name you can remember. |  | name |  | WWW.EXAMPLE.COM |
|  | 2 | 5.6 | Maybe the browser just sends it to the website. |  | attempt, blank |  | ? |
| 3 stuck (opening) | 1 | 9.2 | But where would it send the message? |  | blank |  | ? |
|  | 2 | 12.2 | It needs a number to use as the destination. |  −name, attempt, blank | number |  | 192.0.2.42 |
|  | 3 | 15.3 | That destination number is called an IP address. |  | number, ip |  | 192.0.2.42 · IP ADDRESS |
| 4 local (route) | 1 | 19.6 | First, your device looks for an answer it already knows. | desks | local |  | SAVED ANSWERS |
|  | 2 | 23.3 | On this first visit, it has no saved answer. |  −local | miss |  | NO ANSWER |
| 5 helper (route) | 1 | 27.3 | So it sends the name to a lookup helper. |  −miss | askHelper |  | WWW.EXAMPLE.COM |
|  | 2 | 29.9 | That helper is called a recursive resolver. |  −askHelper | resolver |  | RECURSIVE RESOLVER |
| 6 root (route) | 1 | 33.6 | Suppose the helper has nothing saved either. |  | resolver |  | RECURSIVE RESOLVER |
|  | 2 | 36.7 | It starts by asking a root server. |  −resolver | askRoot |  | WWW.EXAMPLE.COM |
|  | 3 | 39.3 | The root points it to the dot com servers. |  −askRoot | fromRoot |  | .COM SERVERS |
| 7 suffix (route) | 1 | 42.8 | The helper asks a dot com server next. |  −fromRoot | askCom |  | WWW.EXAMPLE.COM |
|  | 2 | 45.8 | That server points it to the servers for the domain. |  −askCom | fromCom |  | SITE’S DNS SERVERS |
| 8 source (route) | 1 | 49.6 | The helper takes the same question to that source. |  −fromCom | askSite |  | WWW.EXAMPLE.COM |
|  | 2 | 52.9 | That source is called an authoritative server. |  −askSite | authority |  | AUTHORITATIVE SERVER |
| 9 answer (route) | 1 | 56.5 | It sends the number back to the helper. |  −authority | fromSite |  | 192.0.2.42 |
|  | 2 | 59.0 | The helper hands the answer back to you. |  −fromSite | toBrowser |  | 192.0.2.42 |
|  | 3 | 61.7 | Now your browser has an address it can connect to. |  −toBrowser | connected |  | 192.0.2.42 |
| 10 rule (formal) | 1 | 66.4 | Each referral tells the helper where to ask next. |  | referrals |  | ROOT · .COM · SITE’S DNS · Referrals |
|  | 2 | 69.7 | The source for the domain supplies the actual answer. |  −referrals | answer |  | ROOT · .COM · SITE’S DNS · 192.0.2.42 |
| 11 dns (formal) | 1 | 73.9 | This name lookup system is called DNS. |  −answer | dns |  | ROOT · .COM · SITE’S DNS · DNS |
|  | 2 | 77.2 | The lookup helper, or resolver, does the asking. |  −dns | resolver |  | ROOT · .COM · SITE’S DNS · RESOLVER |
|  | 3 | 80.6 | The address comes from the authoritative server, the source. |  −resolver | authority |  | ROOT · .COM · SITE’S DNS · AUTHORITATIVE SERVER |
| 12 save (warm) | 1 | 84.9 | The helper keeps a temporary copy of the answer. |  | save |  | DEVICE · RESOLVER · 192.0.2.42 |
|  | 2 | 88.2 | That temporary store is called a cache. |  −save | cache |  | DEVICE · RESOLVER · CACHE |
| 13 predict (warm) | 1 | 91.5 | Another device asks for the same name. Where should the helper look? |  −cache | predict |  | DEVICE · RESOLVER · WWW.EXAMPLE.COM |
| 14 reuse (warm) | 1 | 98.5 | The answer is still fresh in its cache. |  −predict | fresh |  | DEVICE · RESOLVER · 192.0.2.42 |
|  | 2 | 101.1 | So it answers straight from that saved copy. |  −fresh | reuse |  | DEVICE · RESOLVER · 192.0.2.42 |
|  | 3 | 104.0 | A repeat visit on your device can stay local, too. |  −reuse | local |  | DEVICE · RESOLVER · 192.0.2.42 |
| 15 count (compare) | 1 | 108.3 | Our helper asked three servers for the first lookup. |  | cold |  | First lookup · 3 |
|  | 2 | 111.6 | With a fresh saved answer, that drops to zero. |  | warm |  | Saved answer · 0 |
|  | 3 | 115.0 | Skipping those round trips is what saves time. |  | warm |  | Saved answer · 0 |
| 16 expires (expired) | 1 | 119.4 | Now let that same saved answer expire. |  | timer |  | 192.0.2.42 · Freshness |
|  | 2 | 122.3 | The helper needs a fresh answer from the network. |  −timer | refresh |  | RESOLVER · SITE’S DNS · WWW.EXAMPLE.COM |
|  | 3 | 125.5 | Any referrals it still has can shorten the trip. |  −refresh | reuseReferral |  | RESOLVER · SITE’S DNS · Saved referral |
| 17 end | 1 | 129.1 | Look up the name, follow referrals, and reuse a fresh answer. |  |  |  | NAMES INTO · ADDRESSES |
