# tour: zoom into a part, teach it, zoom back out
use: the topic has parts and one or more of them needs a closer look: an architecture, a pipeline, a cycle
json:
{ "id": "ae-tour", "tour": {
    "overview": "figs/autoencoder.json",
    "intro": "build",
    "stops": [ { "at": "encoder", "fig": "figs/encoder-calc.json" },
               { "at": "latent",  "fig": "figs/latent.json" } ] } }
fields:
- overview: blocks or flow spec file or recipe id (its look and palette are forced on every stop)
- intro: "still" (default, appears whole) or "build" (builds part by part before holding)
- stops: 1 to 4 entries { "at": <part name or 1-based index>, "fig": <spec file or recipe id> }
commands:
- ink init --tour --overview <spec|recipe> --stops <part>=<spec|recipe>,... [--intro still|build] --out figs/<id>.json
- ink build figs/<id>.json --format html|video|slide|page|still
