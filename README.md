# GB Grid Zones

A postcode checker for Great Britain's electricity flexibility zones. Enter a postcode and it shows:

- the **NESO DFS zone** (1 to 12) used for Demand Flexibility Service bids, and
- the **DNO region** (10 to 23, also lettered A to P) that some energy apps use when they dispatch an event.

Live at **https://gbgridzones.vercel.app**

This is an unofficial community tool. It is not affiliated with NESO, any network operator or any energy supplier.

## How it works

The whole site is one self-contained file, `index.html`. There is no server and nothing is stored.

1. The visitor's browser asks [postcodes.io](https://postcodes.io) for the position of the postcode.
2. The page tests that position against both sets of boundaries, which are embedded in the file.
3. It shows the zone and region, and highlights them on a zoomable map.

A postcode within 500 m of a boundary gets a "close call" warning, because postcode positions are approximate. Postcodes in Northern Ireland, the Channel Islands and the Isle of Man are reported as outside the zones, which cover Great Britain only.

## Building

Requires Node.js 18 or later. There are no dependencies to install.

```bash
node build.js
```

This reads the two boundary files in `data/`, simplifies them (to about 20 to 30 metres), embeds them in `template.html` and writes `index.html`. It then checks the embedded boundaries against the full-resolution files on 200,000 random points and prints how many disagree.

| File | Purpose |
|---|---|
| `template.html` | The page: layout, styles and lookup code |
| `build.js` | Builds `index.html` and runs the accuracy check |
| `geo.js` | Coordinate conversion, simplification and point-in-polygon helpers |
| `data/` | Source boundary files from NESO |
| `index.html` | The built page, ready to host anywhere |

## Deploying

Any static host works: upload `index.html`. For Vercel:

```bash
./deploy.sh gbgridzones
```

This rebuilds the page and publishes it as `https://gbgridzones.vercel.app`.

## Data sources

- **DFS zones:** NESO 12-zone DFS boundary file (February 2026).
- **DNO regions:** NESO "GB DNO Licence Areas" (May 2024). The source uses British National Grid coordinates, which `geo.js` converts to latitude and longitude.
- **Postcode positions:** postcodes.io, which contains OS, Royal Mail and ONS data © Crown copyright and database right.

Supported by National Energy SO Open Data.
