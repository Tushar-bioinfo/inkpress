# How Your Browser Finds a Website — script

Look riso, 20 shots, 39 beats, 162.6 s. Written by fable build.

| shot | beat | at s | say | show | focus | cam | on screen |
|---|---|---|---|---|---|---|---|
| 1 title | 1 | 0.0 | How does your browser find a website from just a name? |  |  |  | NAME TO · NUMBER |
| 2 type (need) | 1 | 4.2 | You type cafe dot org into your browser. | name | name | on name fit 0.55 | CAFE.ORG |
|  | 2 | 7.2 | Words are easy for people to remember. |  | name |  | CAFE.ORG |
| 3 num (need) | 1 | 10.7 | But the network only routes to a number. | arrow, addr | arrow, addr | wide | 45.12.8.19 |
|  | 2 | 13.3 | The books call that number an IP address. | ipterm | addr, ipterm | wide | 45.12.8.19 · IP ADDRESS |
| 4 guess (book) | 1 | 17.3 | You might guess your browser keeps one local phone book. | browser, grid | browser, grid | wide | BROWSER |
|  | 2 | 20.9 | Every website name paired with its number right on your device. |  −browser | grid | on grid fit 0.55 | — |
| 5 fail (book) | 1 | 25.7 | But sites multiply and move every single day. | browser | grid | wide | — |
|  | 2 | 29.3 | One local list swells fast and goes out of date. | cross | grid, cross |  | — |
| 6 ask_helper (helper) | 1 | 34.1 | Instead, your browser relies on one nearby helper. | browser, helper | helper | on helper fit 0.55 | HELPER |
|  | 2 | 37.9 | It hands over the name cafe dot org. | ask | browser, ask | wide | BROWSER · cafe.org? |
|  | 3 | 40.8 | The books call that helper a resolver. | res_term −ask | helper, res_term | on helper+res_term fit 0.55 | HELPER · RESOLVER |
| 7 root_hop (lookup) | 1 | 44.5 | The resolver starts at the very top of the tree. | resolver:box, root:chip | root:chip | on root:chip z 1.6 | . |
|  | 2 | 47.8 | The books call that top dot the root server. | root:term | root:chip, root:term | on root:chip+root:term z 1.7 | . · ROOT SERVER |
|  | 3 | 50.6 | Root points the resolver down to the dot org server. | root:link | root:chip, root:link | wide | . · ask .org |
| 8 tld_hop (lookup) | 1 | 54.7 | Next, it asks dot org where cafe dot org lives. | tld:chip, tld:link | tld:chip, tld:link |  | .ORG · ask cafe.org |
|  | 2 | 58.6 | That top-level domain, or TLD server, points to cafe dot org. | tld:term | tld:chip, tld:term | wide | .ORG · TLD SERVER |
| 9 auth_hop (lookup) | 1 | 64.4 | Third, it asks the server that owns cafe dot org. | auth:chip, auth:link | auth:chip, auth:link | wide | CAFE.ORG · 45.12.8.19 |
|  | 2 | 68.1 | The books call that the authoritative server. | auth:term | auth:chip, auth:term | wide | CAFE.ORG · AUTHORITATIVE |
| 10 answer (lookup) | 1 | 71.5 | It replies with the IP address, forty-five dot twelve dot eight dot nineteen. | resolver:ans | resolver:ans | wide | 45.12.8.19 |
| 11 reverse (formal) | 1 | 78.2 | Read any domain name right to left, and you see the order. | part, rtl | rtl | wide | RIGHT TO LEFT |
|  | 2 | 82.1 | The trailing dot stands for the root server. |  | part:dot | wide | . · ROOT SERVER |
|  | 3 | 84.9 | Dot org names the TLD server for org sites. |  | part:org | wide | .ORG · TLD SERVER |
|  | 4 | 88.8 | And cafe names the authoritative server with the number. |  | part:cafe | wide | CAFE · AUTHORITATIVE |
| 12 dns_name (formal) | 1 | 93.2 | Together, this ladder is the Domain Name System, or DNS. | dns_term | dns_term | [960, 535] z 1.31 | DNS |
| 13 cold_bar (cache) | 1 | 98.9 | That first lookup took three trips and eighty milliseconds. | cold | cold | on cold fit 0.72 | first visit · 80 ms |
| 14 save_note (cache) | 1 | 103.0 | So the resolver saves the pair on a short-term note. | note:box | note:box | on note:box fit 0.55 | CAFE.ORG   45.12.8.19 |
|  | 2 | 106.5 | The books call that saved memory a cache. | note:term | note:box, note:term | wide | CAFE.ORG   45.12.8.19 · CACHE |
|  | 3 | 109.3 | It sets a sixty second timer, called its TTL. | ttl:bar, ttl:term | ttl | wide | 60 s · TTL |
| 15 second_visit (cache) | 1 | 113.5 | Visit cafe dot org again, and the resolver checks its cache. |  | note:box | wide | CAFE.ORG   45.12.8.19 |
|  | 2 | 117.9 | One quick reply takes just two milliseconds, forty times faster. | warm | cold, warm |  | first visit · 80 ms · second visit · 2 ms |
| 16 move (breaks) | 1 | 123.7 | Now suppose cafe dot org moves to a new address ending in ninety-nine. | server, cache | server | on server fit 0.55 | cafe.org · 45.12.8.99 |
|  | 2 | 129.0 | Forty seconds still remain on your resolver timer. |  | cache | on cache fit 0.55 | CACHE · 45.12.8.19 · 40 s |
|  | 3 | 132.7 | If your browser asks right now, which number will it get? |  | cache |  | CACHE · 45.12.8.19 · 40 s |
| 17 stale (breaks) | 1 | 138.5 | The cache still hands out nineteen, so your page fails to load. | miss | cache, miss | wide | CACHE · 45.12.8.19 · 40 s · 45.12.8.19 |
| 18 expire (breaks) | 1 | 143.9 | Once the timer hits zero, the resolver asks again and gets the new address. | fix −miss | cache, fix |  | CACHE · 45.12.8.19 · 0 s · 45.12.8.99 |
| 19 recap (recap) | 1 | 150.3 | Your resolver climbs the domain tree right to left to find the number. | name, tree | name, tree | wide | CAFE.ORG · . -> .ORG -> CAFE |
|  | 2 | 155.2 | Then it caches that answer until its timer runs out. | addr −name | tree, addr | on tree+addr z 1.35 | . -> .ORG -> CAFE · 45.12.8.19 |
| 20 end | 1 | 160.1 | That is DNS. |  |  |  | DOMAIN NAME · SYSTEM |
