<p align="center">
  <img src="public/favicon.svg" width="72" height="72" alt="" />
</p>

<h1 align="center">PhiloTerra</h1>

<p align="center">
  <strong>Any place on Earth. Any moment in history.</strong><br />
  A free globe for exploring time: history, weather and climate, and the night sky for any place,
  from 4000 BCE to today.
</p>

<p align="center">
  <a href="https://mohymin-i.github.io/PhiloTerra/app/"><strong>Open the app</strong></a> ·
  <a href="https://mohymin-i.github.io/PhiloTerra/">Website</a> ·
  <a href="#run-it-on-your-computer">Run it yourself</a>
</p>

![PhiloTerra showing Europe in 1492, with historical borders and a panel for Rome](site/img/hero.jpg)

## What you can do

Pick a place on the globe and a moment on the time slider. The panel for that place, and the map
layers, follow the moment you choose. The slider runs from 4000 BCE to today and steps as finely as
the records go: by the day from 1700, the month from 1400, the year from 1 CE and the decade before
that. Switch it to Pre-history or Deep time to go further back.

- **History:** borders of countries and empires for the year (one country per place, with
  overlapping claims resolved), the notable people born or died nearby, and the events and
  foundings around that time.
- **Pre-history:** from 4 million years ago to 4000 BCE, where fossils of early humans and their
  relatives are known from (Neanderthals, Denisovans, _Homo erectus_ and more), with stone-tool
  cultures and radiocarbon-dated sites, and how farming spread across western Eurasia from 9600 BCE.
- **Deep time:** the Earth's continents, seas and mountains from 540 million to 4 million years
  ago, from maps drawn by geologists, with where a place's ground lay
  then and what it was: sea floor, shallow sea, lowland or mountains.
- **Coastlines of the time:** land bridges such as Doggerland and Beringia, ice sheets, shores that
  have risen since the ice age, the Netherlands before its polders and the Aral Sea before it dried
  up. The map says where a coast was far from today's, and where no map shows how.
- **Night sky:** sunrise and sunset, the Moon, planets and eclipses, a planetarium, how dark the
  sky is, space station passes and the aurora forecast.
- **Weather and climate:** the forecast, the recorded weather on any day since 1940 (rain and
  snowfall shown apart), climate projections, typical monthly climate and the sea state.
- **The planet:** earthquakes, volcanoes, wildlife, ocean depth, elevation and past and future sea
  level, Earth at night and the day–night line.
- **The place:** Wikipedia's article on the state or empire that held it in the year shown, followed
  by the one on its state or province today; the articles and photos nearby, and the country's
  languages, capital, currency and living standards.
- **Stories:** history told step by step on the globe, with changing borders, routes and battles.
  There are twenty-two: the spread of the Bantu-speaking peoples, the Polynesian migrations, the
  Bronze Age collapse, the rise of the Qin dynasty, Alexander's conquests, Sulla's civil wars,
  Caesar's civil war, the fall of the Han dynasty, the fall of the Roman Empire, the Black Death,
  the Atlantic slave trade, the end of the Sengoku period, the Mughal conquest of India, silver
  and the first global economy, the Industrial Revolution, the American Revolution, the Latin
  American wars of independence, the Haitian Revolution, the road to the American Civil War,
  votes for women, the civil rights movement and the Great Migration in the United States
- **Wandering:** search, curated highlights, a hundred random moments, Surprise me, saved views, a link for every view, and
  Undo and Redo (⌘Z, ⇧⌘Z) through the moments you have visited.
- **Settings** (the gear): a light or dark theme (or the device's) in a look borrowed from VS Code
  and Wikipedia, or [one you import](#themes); metric, SI or imperial units (or each quantity on
  its own); a 12- or 24-hour clock; clearing the data kept on the device; and the sources the app is
  built on.

It is free, needs no account or API keys, and works with touch on phones and tablets. It loads only
what's on screen, keeps what it has fetched on the device, and retries what a bad connection drops.

## Run it on your computer

You need [Node.js](https://nodejs.org) 20.19+ or 22.12+ (the current LTS works).

- **macOS / Linux:** `./launch.sh`
- **Windows:** double-click `launch.cmd`
- **Anywhere:** `npm start`

The first run installs dependencies; then the app opens in your browser. Press Ctrl+C in the
terminal to stop it.

Options (add after the command, e.g. `./launch.sh --prod`; with npm use `npm start -- --prod`):

| Option      | What it does                                                                    |
| ----------- | ------------------------------------------------------------------------------- |
| `--prod`    | Build the optimised version and serve that (what you'd deploy)                  |
| `--lan`     | The same, and also serve it on your local network, e.g. to try it on your phone |
| `--no-open` | Don't open a browser tab                                                        |

## Themes

Settings › Import a theme… reads a VS Code colour theme file (`.json`) and keeps it on your device.
To get one from VS Code, choose the theme there, run **Developer: Generate Color Theme From Current
Settings** and save the result. PhiloTerra takes the theme's backgrounds, text, links and errors,
fills in the rest to match, and adjusts any colour that would be too faint to read.

To set every colour yourself, write a file with PhiloTerra's own tokens, listed in
[`src/theme/themes.ts`](src/theme/themes.ts). It needs a `type` and a solid `background`; what it leaves
out comes from the built-in theme of that type. A theme whose text can't be read is refused. Importing a theme of the same name replaces it.

```json
{
  "name": "Sand",
  "type": "light",
  "colors": {
    "background": "#fdf6e3",
    "panel.background": "rgba(253, 246, 227, 0.95)",
    "foreground": "#4c5c62",
    "accent": "#765900",
    "textLink.foreground": "#765900"
  }
}
```

## Accounts

Accounts are in progress. They are optional, letting people keep saved articles and notes on every
device they sign in on: the bookmark beside an article in a place's panel saves it, and the Notepad
tab keeps notes, each with the place and moment it was begun at. Sign-in uses an email address and
password on Firebase Authentication, and what people keep is stored in Cloud Firestore, both on
Firebase's free Spark plan. Until they have been tried on a real Firebase project, the Account
button shows only in the development server (`ACCOUNTS_RELEASED` in `src/features.ts`).

To set them up:

1. Create a project in the [Firebase console](https://console.firebase.google.com), on the free
   Spark plan. It doesn't need Google Analytics.
2. In **Build › Authentication › Sign-in method**, turn on **Email/Password**, leaving "Email link"
   off.
3. In **Build › Firestore Database**, create a database in production mode, at a location near
   the people who will use it (it can't be moved later). Under its **Rules**, replace the rules with
   those in [`firestore.rules`](firestore.rules) and publish them: they let each person reach their
   own saved articles and notes and nothing else. Without them nothing can be saved, and the app
   says that its account database isn't set up.
4. In **Project settings › General › Your apps**, add a **Web** app. Copy its `firebaseConfig` into
   `FIREBASE_CONFIG` in [`src/account/config.ts`](src/account/config.ts). Its values are public:
   they only name the project.
5. Before letting other people in, turn on what keeps one of them from using up everyone's free
   quota or finding out who has an account:
   - **App Check**, which turns away scripts that aren't this app: register the web app with
     **reCAPTCHA v3**, put the site key in `APP_CHECK_SITE_KEY` in the same file, and once requests
     show as verified, press **Enforce** for Cloud Firestore, and for Authentication if your project
     offers it.
   - **Authentication › Settings › User actions**: keep **Email enumeration protection** on.
   - In the Google Cloud console, an alert on Firestore's daily reads and writes (**Monitoring ›
     Alerting**), and under **APIs & Services › Credentials**, the project's browser key limited to
     your site's address and `localhost`.
6. Optional: in **Authentication › Templates**, set the sender's name and the wording of the emails
   that confirm an address and reset a password.

Until then, the Account tab says that accounts aren't set up.

Each person's saved articles and notes are kept under `users/<their id>/` in Firestore, and deleting
an account deletes them first. The free plan allows 50,000 reads and 20,000 writes a day: a list is
read once per sign-in, and a note is stored when typing pauses, not on every key. When `firestore.rules`
changes, publish it again.

Nothing is kept for an email address until the link sent to it has been opened. The rules allow each
person 500 articles, 200 notes and 1,000 changes a day, counted in `users/<their id>`; those counts
(numbers only) are all that stays when an account is deleted, as deleting them would be a way round
the limits. Rules can't limit how often someone reads, nor stop Firebase itself from telling a script
that an address is taken, so App Check matters. To test the rules, with the Firebase CLI and Java:
`firebase emulators:exec --project demo-philoterra "npx vitest run src/account"`.

## How it's built

A static, browser-only React + TypeScript app with [MapLibre GL](https://maplibre.org) in globe
projection. There is no server: the browser calls free, open APIs directly, astronomy is computed
on the device, and slower or larger datasets (historical borders, people and events, climate normals,
stars, volcanoes, elevation) are prepared once by the scripts in `scripts/` and shipped in
`public/data/`.

| Command             | What it does                              |
| ------------------- | ----------------------------------------- |
| `npm run dev`       | Development server with live reload       |
| `npm test`          | Unit tests (Vitest)                       |
| `npm run lint`      | Lint (oxlint)                             |
| `npm run typecheck` | Type-check                                |
| `npm run build`     | Type-check and build the app into `dist/` |
| `npm run format`    | Format everything (Prettier)              |

[CLAUDE.md](CLAUDE.md) describes the architecture, conventions and the dataset build scripts in
detail.

### Repository layout

| Path                 | Contents                                                        |
| -------------------- | --------------------------------------------------------------- |
| `src/`               | The app: map, time slider, place panel and one folder per layer |
| `public/data/`       | Self-hosted datasets, rebuilt by `scripts/build-*.ts`           |
| `scripts/`           | Launcher and dataset build scripts                              |
| `site/`              | The landing page, published with the app                        |
| `.github/workflows/` | CI checks and the GitHub Pages deployment                       |

### Website

Every push to `main` runs the checks in `.github/workflows/ci.yml` and publishes the site with
`.github/workflows/pages.yml`: the landing page (`site/`) at the root and the app at `/app/`.

## Data and credits

PhiloTerra is built on the work of these projects; each panel in the app also names its source.

The [MIT license](LICENSE) covers PhiloTerra's own code. The data, maps, articles and photos
credited here stay under their providers' licenses and terms.

- **Map:** [OpenFreeMap](https://openfreemap.org), [OpenMapTiles](https://openmaptiles.org),
  © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors
- **Places:** [Photon](https://photon.komoot.io) by komoot
- **Articles and photos:** [Wikipedia](https://www.wikipedia.org),
  [Wikimedia Commons](https://commons.wikimedia.org), and [Wikidata](https://www.wikidata.org)
  to find the article on each state or province
- **People, events, countries:** [Wikidata](https://www.wikidata.org) (via
  [QLever](https://qlever.dev)), [World Bank](https://data.worldbank.org), and
  [Natural Earth](https://www.naturalearthdata.com)'s country outlines (public domain) where
  nothing nearby is mapped
- **Historical borders:**
  [Cliopatria](https://github.com/Seshat-Global-History-Databank/cliopatria), Seshat Global History
  Databank (CC BY 4.0), cleaned into one map per period by `scripts/build-borders-data.ts`, which
  tidies the coasts with [Natural Earth](https://www.naturalearthdata.com)'s land (public domain)
  and corrects dates and holders where history is well established
  (`scripts/lib/borderCorrections.ts`)
- **Stories:** numbers of enslaved people from the
  [SlaveVoyages](https://www.slavevoyages.org/assessment/estimates) estimates, and outlines of the
  US states from [Natural Earth](https://www.naturalearthdata.com) (public domain)
- **Weather:** [Open-Meteo](https://open-meteo.com) (CC BY 4.0)
- **Climate normals:** [TerraClimate](https://www.climatologylab.org/terraclimate.html),
  University of Idaho
- **Stars:** [HYG](https://github.com/astronexus/HYG-Database) (CC BY-SA 4.0),
  [d3-celestial](https://github.com/ofrohn/d3-celestial),
  [Astronomy Engine](https://github.com/cosinekitty/astronomy)
- **Night lights:** [NASA Black Marble via GIBS](https://earthdata.nasa.gov/gibs)
- **Space and aurora:** [CelesTrak](https://celestrak.org), [NOAA SWPC](https://www.swpc.noaa.gov)
- **Earthquakes and volcanoes:** [USGS](https://earthquake.usgs.gov),
  [Smithsonian Global Volcanism Program](https://volcano.si.edu)
- **Oceans and terrain:** [GEBCO](https://www.gebco.net),
  [NOAA ETOPO](https://www.ncei.noaa.gov/products/etopo-global-relief-model), Copernicus DEM
- **Mountains and landforms:** shaded relief from
  [Mapzen's Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) on AWS Open Data; the
  names of ranges, deserts, plains and peaks from
  [Natural Earth](https://www.naturalearthdata.com)'s physical labels (public domain), linked to
  Wikipedia through Wikidata by `scripts/build-landforms.ts`, and closer in, OpenStreetMap's peaks
- **Wildlife:** [iNaturalist](https://www.inaturalist.org)
- **Early humans:** the [ROCEEH Out of Africa Database](https://doi.org/10.1371/journal.pone.0289513)
  (ROAD; Kandel et al. 2023, CC BY-SA 4.0), read through its authors'
  [roadDB](https://github.com/sommergeo/roadDB) package; `public/data/prehistory/sites.json`, the
  selection made from it, is shared under the same license. Early sites of the Americas and
  Australia are from the papers listed in `scripts/lib/prehistorySites.ts`. Radiocarbon dates are
  from [p3k14c](https://doi.org/10.1038/s41597-022-01118-7) (Bird et al. 2022, CC0), calibrated
  with [IntCal20, SHCal20 and Marine20](https://intcal.org). The spread of farming is traced from
  the [map of western Eurasia](https://doi.org/10.5281/zenodo.25379054) by Gronenborn, Horejs,
  Hoffmann, Börner and Ober (LEIZA/ÖAI, version 2027.1, CC BY 4.0)
- **Coastlines of other times:** sea level against the ground for the last 26,000 years from
  [De Groeve et al. (2022)](https://doi.org/10.1111/geb.13573) (CC BY 4.0); ice sheets, and sea
  level to 80,000 years ago, from [PaleoMIST](https://doi.org/10.1594/PANGAEA.905800) (Gowan et al.
  2021, CC BY 4.0); global sea level before that from
  [Spratt & Lisiecki (2016)](https://doi.org/10.5194/cp-12-1079-2016) and
  [Miller et al. (2020)](https://doi.org/10.1126/sciadv.aaz1346); heights from
  [NOAA ETOPO 2022](https://doi.org/10.25921/fd45-gt74). The Netherlands since 5500 BCE is from the
  Rijksdienst voor het Cultureel Erfgoed's
  [palaeogeographic maps](https://services.rce.geovoorziening.nl/paleogeografischekaarten/wms?request=GetCapabilities&service=WMS)
  (CC BY 4.0), and ancient gulfs are from the
  [Ancient World Mapping Center](https://github.com/AWMC/geodata) (ODbL 1.0, which also covers
  those shapes in `public/data/coastlines/mapped.json`)
- **Deep time:** the PALEOMAP PaleoDEMs of Scotese & Wright (2018; CC BY 4.0, via
  [EarthByte](https://www.earthbyte.org)), on the PALEOMAP plate model (Scotese 2016, from the
  [GPlates plate model repository](https://github.com/GPlates/plate-model-repo)); maps between the
  known ones are carried along their plates by `scripts/build-deeptime-data.ts`'s rotations; the
  geologic periods and their colours from the
  [International Chronostratigraphic Chart](https://stratigraphy.org/chart) (ICS, v2024/12)

## Roadmap

See [about.md](about.md) for the original idea. Coming later:

- **Invented worlds:** make up a planet (its star, orbit, size and more) and watch plates,
  climate and rivers shape it, with links to the places on Earth that formed the same way (in
  progress)
- **Accounts:** optional sign-in with an email address, to keep saved articles and notes on
  every device (in progress)
- **More stories**, among them the Napoleonic Wars and the Silk Roads
- Native iOS and Android apps

PhiloTerra is a personal, non-commercial project.
