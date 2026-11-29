# How your browser finds a website — script

Look riso, 27 shots, 62 beats, 241.0 s. Written by fable build.

| shot | beat | at s | say | show | focus | cam | on screen |
|---|---|---|---|---|---|---|---|
| 1 title | 1 | 0.0 | How does your browser find a website from just its name? |  |  |  | FINDING · A WEBSITE |
| 2 name (need) | 1 | 4.3 | You type a name, like shop dot example dot com. | name | name | wide | shop.example.com |
|  | 2 | 8.1 | But the internet finds machines by number, like this. | arrow, addr | addr |  | 203.0.113.7 |
| 3 number (need) | 1 | 12.3 | The books call it an IP address. | term | addr, term | on addr+term z 1.3 | 203.0.113.7 · IP ADDRESS |
|  | 2 | 15.1 | So who turns the name into the number? |  | name, addr | wide | shop.example.com · 203.0.113.7 |
| 4 guess (book) | 1 | 18.7 | A sensible guess: one giant list of every name. | list | list | wide | ONE BIG LIST |
|  | 2 | 22.4 | Every computer asks it whenever it needs an address. | asks | list, asks |  | ONE BIG LIST |
| 5 drown (book) | 1 | 26.6 | But that means billions of questions every second. |  | asks |  | — |
|  | 2 | 30.0 | One machine cannot carry the whole world, so it falls over. | fail | list, fail | on list+fail z 1.3 | ONE BIG LIST · OVERLOADED |
| 6 helper (trip) | 1 | 35.0 | Really, your computer first checks its own memory: nothing. | who:you | who:you | wide | YOU |
|  | 2 | 39.1 | So it asks a helper, usually run by your internet provider. | who:res | who:res |  | HELPER |
|  | 3 | 43.3 | The books call this helper a resolver. | tag:res | who:res, tag:res | on who+tag:res z 1.3 | HELPER · RESOLVER |
|  | 4 | 45.9 | The helper, the resolver, does not know either. |  −tag:res | who:res | wide | HELPER |
| 7 root (trip) | 1 | 49.7 | It asks a server at the very top. | srv:root | srv:root |  | ROOT |
|  | 2 | 52.2 | The books call these root servers. | tag:root | srv:root, tag:root |  | ROOT · ROOT SERVER |
|  | 3 | 54.6 | The root does not know the shop, only who handles com. |  −tag:root | srv:root |  | ROOT |
| 8 com (trip) | 1 | 58.9 | So the resolver asks a com server next. | srv:com | srv:com |  | .COM |
|  | 2 | 61.9 | It only knows who runs example. |  | srv:com |  | .COM |
| 9 auth (trip) | 1 | 65.0 | Last, it asks the example server, which holds the answer. | srv:ex | srv:ex |  | EXAMPLE.COM |
|  | 2 | 69.2 | The books call it the authoritative server. | tag:auth | srv:ex, tag:auth |  | EXAMPLE.COM · AUTHORITATIVE SERVER |
| 10 reply (trip) | 1 | 72.9 | It answers two zero three dot zero dot one one three dot seven. | addr −tag:auth | addr |  | 203.0.113.7 |
|  | 2 | 77.8 | The resolver hands that number back to you. |  | who:you, addr |  | YOU · 203.0.113.7 |
| 11 read (read) | 1 | 81.8 | Why that order? It is in the name. | lv:shop:lab, lv:ex:lab, lv:com:lab | lv:shop:lab, lv:ex:lab, lv:com:lab | wide | . · . · shop · example · com |
|  | 2 | 84.5 | Read it from the right, past a hidden dot at the end. | lv:root:dot | lv:root:dot |  | . · . · . |
| 12 levels (read) | 1 | 88.5 | That last dot is the top: the root server. | lv:root:pic, lv:root:tag | lv:root:dot, lv:root:pic, lv:root:tag |  | . · . · . · ROOT · ROOT SERVER |
|  | 2 | 91.8 | Next comes com, handled by the com servers. | lv:com:pic −lv:root:tag | lv:com:lab, lv:com:pic |  | . · . · com · .COM |
|  | 3 | 95.4 | Then example, whose own server knows the shop. | lv:ex:pic | lv:ex:lab, lv:ex:pic |  | . · . · example · EXAMPLE |
|  | 4 | 98.7 | The one that knows: the authoritative server. | lv:ex:tag | lv:ex:pic, lv:ex:tag |  | . · . · EXAMPLE · AUTHORITATIVE SERVER |
| 13 tree (read) | 1 | 102.4 | Each level only knows the level just below it. | lv:link −lv:ex:tag | lv:link, lv:root:pic, lv:com:pic, lv:ex:pic |  | . · . · ROOT · .COM · EXAMPLE |
|  | 2 | 105.7 | So no single machine needs the whole list. |  |  |  | . · . · ROOT · .COM · EXAMPLE |
|  | 3 | 108.7 | The books call this system the DNS, the Domain Name System. | dns | dns, lv:link |  | . · . · DNS |
| 14 measure (time) | 1 | 114.0 | Now measure how long that first trip took. | axis | axis | wide | 0 · 50 · 100 · ms · FIRST |
|  | 2 | 116.9 | Ten milliseconds to reach the resolver. | seg:0 | seg:0 |  | 10 |
|  | 3 | 119.9 | Thirty to the root, and thirty to com. | seg:1, seg:2 | seg:1, seg:2 |  | 30 · 30 |
|  | 4 | 122.5 | Forty more to the authoritative server. | seg:3 | seg:3 |  | 40 |
|  | 5 | 125.3 | One hundred and ten milliseconds, before the page even starts. | hero:a | seg, hero:a |  | 10 · 30 · 30 · 40 · 110 ms |
| 15 predict (time) | 1 | 131.0 | Now you visit the shop again. How long this time? |  | hero:a |  | 110 ms |
| 16 fast (time) | 1 | 138.0 | Only ten, because the resolver still remembers. | again, hero:b −hero:a | again, hero:b |  | AGAIN · 10 · 10 ms |
|  | 2 | 141.6 | That is eleven times faster. |  | seg, again |  | 10 · 30 · 30 · 40 · AGAIN · 10 |
| 17 notes (cache) | 1 | 145.1 | Here is why: look at that trip again. | who, srv:root, srv:com, srv:ex | who | wide | YOU · HELPER |
|  | 2 | 147.8 | On the way back, each stop writes the answer down. | note:you, note:res | note:you, note:res |  | 203.0.113.7 · 203.0.113.7 |
|  | 3 | 151.3 | The books call this memory a cache. | tag:cache | note:res, tag:cache |  | 203.0.113.7 · CACHE |
| 18 short (cache) | 1 | 154.6 | Next time, the question stops at the first note that knows. |  −tag:cache | who:res, note:res |  | HELPER · 203.0.113.7 |
|  | 2 | 158.6 | And one resolver serves thousands of people nearby. |  | who:res, note:res | on who+note z 1.3 | HELPER · 203.0.113.7 |
|  | 3 | 162.2 | So most questions never climb to the top, and nothing drowns. |  | who:res | wide | HELPER |
| 19 timer (cache) | 1 | 166.9 | But each note comes with a timer, set by the shop. | note:ttl | note:res, note:ttl |  | 203.0.113.7 · TTL 300 s |
|  | 2 | 170.4 | Its book name is time to live: here, three hundred seconds. |  | note:ttl |  | TTL 300 s |
| 20 mail (mail) | 1 | 175.7 | Test it on a new name: mail dot example dot com. | who, srv:root, srv:com, srv:ex | who:you | wide | YOU |
| 21 mailguess (mail) | 1 | 180.3 | Which servers will the resolver ask this time? |  | srv:root, srv:com, srv:ex |  | ROOT · .COM · EXAMPLE.COM |
| 22 mailans (mail) | 1 | 187.3 | Only one: it already noted where the example server is. |  | who:res, srv:ex |  | EXAMPLE.COM · HELPER |
|  | 2 | 191.4 | It skips the root and com entirely. |  | srv:root, srv:com |  | ROOT · .COM |
|  | 3 | 194.1 | Fifty milliseconds, instead of one hundred and ten. | ms | ms |  | 50 ms |
| 23 move (stale) | 1 | 198.8 | Now the shop moves to a new machine, with a new number. | who:res, srv:ex | srv:ex | wide | EXAMPLE.COM |
|  | 2 | 202.5 | Its own server now gives a number ending in nine. | srv:rec | srv:ex, srv:rec |  | EXAMPLE.COM · 203.0.113.9 |
|  | 3 | 206.2 | But the resolver still holds the old note. | note:res, note:ttl | note:res |  | 203.0.113.7 |
| 24 wrong (stale) | 1 | 209.6 | So people are sent to the old door, where nothing answers. | who:you | who:you, note:res |  | YOU · 203.0.113.7 |
| 25 expire (stale) | 1 | 214.3 | Only when the timer runs down to zero |  | note:ttl |  | TTL 0 s |
|  | 2 | 217.1 | Does the resolver ask again and get the new number. |  | note:res, srv:rec |  | 203.0.113.9 · 203.0.113.9 |
|  | 3 | 220.5 | Fast answers cost freshness: a long timer keeps a stale note longer. |  | note:res, note:ttl |  | 203.0.113.9 · TTL 0 s |
| 26 rule (rule) | 1 | 226.8 | So the rule is: ask the nearest memory first. | who | who | wide | YOU · HELPER |
|  | 2 | 230.3 | If no one remembers, read the name from the right and walk down. | srv:root, srv:com, srv:ex | srv:root, srv:com, srv:ex |  | ROOT · .COM · EXAMPLE.COM |
| 27 end | 1 | 236.1 | That is how your browser finds a website: the DNS lookup. |  |  |  | THE DNS · LOOKUP |
