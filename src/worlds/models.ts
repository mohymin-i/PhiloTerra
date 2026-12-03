/**
 * How an invented world works, for the "How this works" panel: each model in
 * a sentence or two, and the published work its numbers come from. Keep it
 * in step with the code (the sources are cited there too).
 */

export interface Model {
  title: string
  text: string
  sources: string[]
}

export const MODELS: Model[] = [
  {
    title: 'Plates and what moves them',
    text: 'Each plate turns about its own pole, as Earth’s do. Ocean floor sinking at a trench pulls its plate along (slab pull, the main driving force), harder the older and thicker the slab; colliding continents push back. Plates with no sinking edge slow down, and speeds average about 4 cm a year, with continents slower than ocean floor, as on Earth. Each plate is one piece: a part cut off from it becomes a plate of its own, or joins a neighbour if it is small.',
    sources: [
      'Forsyth & Uyeda 1975, Geophys. J. R. Astron. Soc.',
      'Conrad & Lithgow-Bertelloni 2002, Science',
      'DeMets, Gordon & Argus 2010, Geophys. J. Int. (MORVEL)',
      'Zahirovic et al. 2015, Earth Planet. Sci. Lett. (continents’ speeds, for the check)',
    ],
  },
  {
    title: 'Crust and height',
    text: 'Continental crust (about 39 km thick, 2.83 g/cm³) floats on the denser mantle, and thicker crust floats higher: each extra kilometre of crust lifts the surface about 140 m (Airy isostasy). Ocean crust is about 7 km thick. Continental crust covers about 41% of the surface, more than the land, since its edges lie under shallow seas: where a continent broke apart, its crust was stretched thin towards the new ocean, from about 30 km to under 10 km over the last hundred kilometres or so, and sank. So a world’s sea drowns the continents’ edges into shelves and slopes, not their interiors into inland seas, and its mid-ocean ridges lie about 2.6 km deep, as Earth’s do.',
    sources: [
      'Christensen & Mooney 1995, J. Geophys. Res.',
      'McKenzie 1978, Earth Planet. Sci. Lett. (stretching)',
      'Sapin, Ringenbach & Clerc 2021, Sci. Rep. (rifted margins)',
      'White, McKenzie & O’Nions 1992, J. Geophys. Res.',
      'Cogley 1984, Rev. Geophys.',
    ],
  },
  {
    title: 'Ocean floor',
    text: 'New ocean floor forms where plates part, at mid-ocean ridges about 2.6 km deep, then cools and sinks as it ages, levelling off near 5.7 km. It goes back into the mantle at trenches, and where it has grown old and dense along a quiet continental edge, a stretch of that edge eventually breaks into a new trench (the Wilson cycle), 2,800 to 5,900 km of it at a time, as long as the Izu–Bonin–Mariana arc or the Peru–Chile trench. The floor still comes out older than Earth’s: about 95 million years on average against 64, with an eighth of it over 200 million years, where Earth has almost none. Nearly all of it reaches out from continents’ quiet edges, which last too long: the floor beside them averages about 165 million years, against 104 for Earth’s edges today.',
    sources: [
      'Stein & Stein 1992, Nature (GDH1 depth–age model)',
      'Müller et al. 2008, Geochem. Geophys. Geosyst. (sea-floor ages)',
      'Seton et al. 2020, Geochem. Geophys. Geosyst. (the ocean floor’s mean age)',
      'Bradley 2008, Earth-Sci. Rev. (how long continents’ quiet edges last)',
      'Wilson 1966, Nature; Stern 2004, Earth Planet. Sci. Lett.',
      'Crameri et al. 2020, Nat. Commun. (how often new trenches start)',
    ],
  },
  {
    title: 'Mountains, arcs and hotspots',
    text: 'Colliding continents stack their crust into mountains, up to about 75 km thick. Above a sinking slab, magma builds a volcanic arc (30–95 km³ per km of arc every million years). Hotspots sit still in the mantle under a swell about 1 km high and build volcanoes on whatever plate passes over, leaving chains of them. A volcano’s weight bends its plate down, as an elastic sheet about 25 km thick, so only about a third of what erupts ends up above the old sea floor. Volcanoes grow taller where gravity is weaker (Olympus Mons on Mars against Mauna Loa).',
    sources: [
      'Reymer & Schubert 1984, Tectonics; Dimalanta et al. 2002, Tectonophysics',
      'Crough 1983, Annu. Rev. Earth Planet. Sci.; Sleep 1990, J. Geophys. Res.',
      'Watts 1978, J. Geophys. Res. (how plates bend under volcanoes)',
      'Courtillot et al. 2003, Earth Planet. Sci. Lett. (deep-mantle plumes)',
    ],
  },
  {
    title: 'The planet and its star',
    text: 'Stars have the brightness, mass and size of typical dwarfs of their type. The habitable zone is where a planet is neither in a runaway greenhouse nor beyond what CO₂ can keep warm. A planet close to its star is slowed by tides until one side always faces it. Planets smaller than about 0.6 Earths cool too fast to keep plates moving, like Mars.',
    sources: [
      'Pecaut & Mamajek 2013, Astrophys. J. Suppl.',
      'Kopparapu et al. 2014, Astrophys. J. Lett.',
      'Gladman et al. 1996, Icarus (tidal locking)',
    ],
  },
  {
    title: 'Climate',
    text: 'Each place gains sunlight for its latitude and season (set by the tilt) and loses heat to space, with Earth’s fitted values; ice reflects more light, so a world can freeze over. Snow lies on land while it is below freezing and reflects about 30% more of the sunlight than bare ground, so the land takes in less in spring and more in its snow-free summer, which carries the forests further towards the poles. At sea, ice forms once the water cools to freezing and thickens through the winter as the sea’s heat is conducted up through it, so its top gets far colder than the water below; in summer it melts at 0 °C. Air off the sea is carried inland by the prevailing winds and takes on the land’s temperature within a day or so (~400 km), so coasts the winds blow onto have mild seasons and those they blow off get the continent’s, bending the zones away from the circles of latitude. The air carries heat and the latent heat of its water vapour from warm places to cold, so the moist tropics stay evenly warm. Oceans store heat in a ~50 m mixed layer and land barely at all, so continents swing between seasons. Faster spin hinders heat flow towards the poles. Mountains are 6.5 °C colder per kilometre. Water evaporates from the sea at Earth’s rate (more where it is warm). The Hadley cell’s trade winds carry vapour to the equator, where it rains, leaving deserts near 30°, and storms carry it towards the poles. Inland, the winds bring it from the coasts, raining out on the way. Air forced up a range rains on the windward side and comes down the far side dry, leaving a rain shadow. Wind can climb only so far (about its speed divided by how stable the air is) before it goes round a mountain instead, so most of that rain comes with strong winds. Zones follow the Köppen–Geiger rules. On Earth’s own map the model gets land temperatures by latitude within a few degrees and the main wet and dry belts in place.',
    sources: [
      'North, Cahalan & Coakley 1981, Rev. Geophys. (energy-balance model)',
      'Oerlemans & van den Dool 1978, J. Atmos. Sci.; Bowman 1982, J. Geophys. Res. (snow’s albedo)',
      'Maykut & Untersteiner 1971, J. Geophys. Res.; Wagner & Eisenman 2015, J. Climate (sea ice)',
      'Seager et al. 2002, Q. J. R. Meteorol. Soc. (sea air carried inland)',
      'Hwang & Frierson 2010, Geophys. Res. Lett. (moist heat transport)',
      'Siler, Roe & Armour 2018, J. Climate (rain from the moist energy-balance model)',
      'Snyder et al. 1985, J. Fluid Mech.; Fu, Rotunno & Xue 2019, J. Atmos. Sci. (how far wind climbs)',
      'Corotis 1980, DOE/ET/20283-2 (the spread of wind speeds)',
      'Spiegel, Menou & Scharf 2008, Astrophys. J. (spin and heat transport)',
      'Trenberth et al. 2007, J. Hydrometeorol.; Held & Soden 2006, J. Climate (evaporation)',
      'Priestley & Taylor 1972, Mon. Weather Rev. (where water evaporates)',
      'Bolton 1980, Mon. Weather Rev. (water vapour)',
      'Peel, Finlayson & McMahon 2007, Hydrol. Earth Syst. Sci. (Köppen–Geiger)',
      'Abatzoglou et al. 2018, Sci. Data (TerraClimate, for the check against Earth)',
    ],
  },
  {
    title: 'Rivers and lakes',
    text: 'Of the rain that falls on land, some evaporates again and the rest runs off. How much evaporates depends on how wet a place is against how much water its sunshine could evaporate (Budyko’s curve): given Earth’s own rain, it sends about 36% to the sea, as Earth does. The water runs downhill to the sea, gathering into rivers. A hollow in its way fills until its lake evaporates all that flows in, or it overflows and the river runs on; in a dry basin the lake stays small with no outlet, so it turns salty, like the Dead Sea. On Earth’s map this finds the Amazon as the biggest river, at its real mouth, and lakes where the Great Lakes are.',
    sources: [
      'Fu 1981, Sci. Atmos. Sin.; Zhang et al. 2004, Water Resour. Res. (Budyko’s curve)',
      'Barnes, Lehman & Mulla 2014, Comput. Geosci. (priority flood)',
      'Mason, Guzkowska & Rapley 1994, Climatic Change (lakes’ water balance)',
      'Trenberth et al. 2007, J. Hydrometeorol. (Earth’s runoff, for the check)',
    ],
  },
  {
    title: 'Erosion',
    text: 'All through the history, rivers wear the land down. They cut faster the more water they carry and much faster the steeper they run, so a range’s steep edges wear away hundreds of times faster than flat lowlands, while a high plateau between them lasts, like Tibet. As rock is worn away the crust beneath rises back, so the land sinks by only about a seventh of what is removed. What rivers carry fills closed basins and builds out the continental shelves; the rest goes to the deep sea. How readily rock erodes is set so the land ends up as high as Earth’s (about a fifth of it above 1 km, a twentieth above 2 km); rivers then carry about 12 billion tonnes of rock to the sea a year, close to Earth’s before people (about 14).',
    sources: [
      'Whipple & Tucker 1999, J. Geophys. Res. (the stream-power law)',
      'Harel, Mudd & Attal 2016, Geomorphology; Portenga & Bierman 2011, GSA Today',
      'Braun & Willett 2013, Geomorphology (solving it)',
      'Hargreaves & Samani 1985, Appl. Eng. Agric.; Dai & Trenberth 2002, J. Hydrometeorol.',
      'Syvitski et al. 2005, Science (Earth’s sediment, for the check)',
    ],
  },
  {
    title: 'Reading the landforms',
    text: 'Each spot is named for the plate setting that made it, the way geologists sort Earth’s landforms: ranges where continents collide or where ocean floor sinks under a continent, island arcs and trenches, ridges of young ocean floor, rift valleys, faults where plates slide past each other, hotspot volcanoes and the quiet ones carried away from them, worn-down ranges whose crust is still thick, ancient continental cores over a billion years old, and crust a continent has gained at its edges. Each comes with places on Earth that formed the same way, to fly to.',
    sources: [
      'Dewey & Bird 1970, J. Geophys. Res. (mountain belts and plate tectonics)',
      'Christensen & Mooney 1995, J. Geophys. Res. (crust under old ranges)',
      'Condie 2016, Earth as an Evolving Planetary System (cratons)',
    ],
  },
  {
    title: 'Names on the map',
    text: 'Every continent, big island, ocean, sea and mountain range has a name, and keeps it as it drifts, grows, joins another or splits: each place takes the name of the one in the moment before that it overlaps most, once that one has been carried on with its plate, the way forecasters follow a storm from one weather map to the next. Land is a continent from 1% of the surface (Australia is 1.5% of Earth’s, Greenland 0.4%). The sea is split into basins where it narrows between coasts, an ocean from 1.5%: read the same way, Earth’s map splits into the Pacific, the North and South Atlantic, the Indian and the Arctic Oceans, with the Mediterranean and Hudson Bay as seas.',
    sources: [
      'Beucher & Lantuéjoul 1979 (splitting shapes where they narrow: the watershed)',
      'Danielsson 1980, Comput. Graph. Image Process. (distance to the nearest edge)',
    ],
  },
  {
    title: 'What is simplified',
    text: 'The globe is cut into cells about 110 km across, so features smaller than that are averaged, and fine detail close up is texture, not simulation. Plate boundaries follow the cells, so they are ragged and longer than Earth’s, trenches about 1.3 times and ridges 1.5, and cover more of the map. Every hotspot erupts the same, an average one’s share of Hawaii’s output, and its volcanoes stop growing at the height of Earth’s highest (Hawaii at sea, Ethiopia’s plateau on land, both averaged over a cell); those at sea still stand about 1.4 times as high as Earth’s typical ones. Continents drift at about 2 cm a year, a little slower than Earth’s 3. Plates are rigid. Where one ocean ends and the next begins is a choice, as it is on Earth; worlds whose land is scattered get more, smaller oceans. The amount of continental crust is held steady, as Armstrong argued it has been on Earth since its early history, and how often plates break up or new trenches start is set so a world keeps about as many plates over 1% of the surface as it began with (smaller ones come on top). Plates break up about 40 times and weld about 45 times in 500 million years. How fast thick crust spreads sideways is tuned too. New trenches start only at continents’ old edges, one every 10 to 20 million years (tuned), though on Earth most have begun near an older trench, often within an ocean. Ocean floor trapped inside continents turns to continental crust first when crust is made good, standing in for an ocean’s last remains being squeezed and filled; it is a simplification, not a published model. Every rifted margin has the same profile, its widths set within Earth’s range so the margins hold the continental crust the sea must drown, and it doesn’t subside further as it cools. The climate has no clouds or ocean currents, and its rain belts are the same all the way round the planet, so there are no monsoons (India gets about a third of its real rain) and no subtropical highs over the continents: interiors and plateaus at 30–50° come out about twice as wet as Earth’s and deserts too few. Rain up slopes treats the air as dry when working out how far it climbs: on Earth’s map steep slopes inland come out about one and a half times too wet, and coasts in the westerlies, such as Norway’s, at about half to three fifths of their rain. Without currents, seas Earth’s keep open all winter (the Norwegian Sea) freeze over, so winters near the poles come out about 6 °C too cold, and the edge of the sea ice follows the climate’s coarse ~8° cells, so it is rounder than Earth’s. High ground is a few degrees too cold, and zones are sorted without knowing which season the rain falls in. Past the runaway greenhouse limit it no longer applies. Water flows from cell to cell. Through the history, rivers carry Earth’s runoff by latitude rather than the planet’s own rain, so rain shadows and the star don’t change how fast land wears down, and how readily rock erodes is set to give Earth’s spread of heights. A basin of continent sunk below sea level is drawn as sea (on Earth it would lie dry or hold a salt lake), though rivers fill it with sediment as the history runs. Sediment fills closed basins within a few million years, so lakes are rarer than on Earth, whose ice sheets and sinking rifts leave many, and most of what reaches the sea leaves the continents, where on Earth much of it builds their margins.',
    sources: [
      'Armstrong 1981, Phil. Trans. R. Soc. Lond. A',
      'Bird 2003, Geochem. Geophys. Geosyst.',
    ],
  },
]
