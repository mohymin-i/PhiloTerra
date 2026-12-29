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
    text: 'Continental crust (about 39 km thick, 2.83 g/cm³) floats on the denser mantle, and thicker crust floats higher: each extra kilometre of crust lifts the surface about 140 m (Airy isostasy). Ocean crust is about 7 km thick. Continental crust covers about 41% of the surface, more than the land, since its edges lie under shallow seas: where a continent broke apart, its crust was stretched thin towards the new ocean, from about 30 km to under 10 km over the last hundred kilometres or so, and sank. So a world’s sea drowns the continents’ edges into shelves and slopes and leaves their interiors dry, and its mid-ocean ridges lie about 2.6 km deep, as Earth’s do.',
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
    text: 'Stars have the brightness, mass and size of typical dwarfs of their type. The habitable zone runs from the runaway greenhouse limit out to where even CO₂ can’t keep a planet warm. A planet close to its star is slowed by tides until one side always faces it. Planets smaller than about 0.6 Earths cool too fast to keep plates moving, like Mars.',
    sources: [
      'Pecaut & Mamajek 2013, Astrophys. J. Suppl.',
      'Kopparapu et al. 2014, Astrophys. J. Lett.',
      'Gladman et al. 1996, Icarus (tidal locking)',
    ],
  },
  {
    title: 'Climate',
    text: 'Each place gains sunlight for its latitude and season (set by the tilt) and loses heat to space, with Earth’s fitted values; ice reflects more light, so a world can freeze over. Snow lies on land while it is below freezing and reflects about 30% more of the sunlight than bare ground, so the land takes in less in spring and more in its snow-free summer, which carries the forests further towards the poles. At sea, ice forms once the water cools to freezing and thickens through the winter as the sea’s heat is conducted up through it, so its top gets far colder than the water below; in summer it melts at 0 °C. Air off the sea is carried inland by the prevailing winds and takes on the land’s temperature within a day or so (~400 km), so coasts the winds blow onto have mild seasons and those they blow off get the continent’s, bending the zones away from the circles of latitude. The air carries heat and the latent heat of its water vapour from warm places to cold, so the moist tropics stay evenly warm. Oceans store heat in a ~50 m mixed layer and land barely at all, so continents swing between seasons. Faster spin hinders heat flow towards the poles. Mountains are 6.5 °C colder per kilometre. Water evaporates from the sea at Earth’s rate (more where it is warm). The Hadley cell’s trade winds carry vapour to the equator, where it rains, leaving deserts near 30°, and storms carry it towards the poles. Inland, the winds bring it from the coasts, raining out on the way. Air forced up a range rains on the windward side and comes down the far side dry, leaving a rain shadow. Wind can climb only so far (about its speed divided by how stable the air is) before it goes round a mountain instead, so most of that rain comes with strong winds. The year’s rain falls mostly in the months when its latitude’s air rains most and holds the most vapour; the sea evaporates most in autumn and winter, as it gives up the heat it stored in summer. Zones follow the Köppen–Geiger rules, which go by each month’s temperature and rain. On Earth’s own map the model gets land temperatures by latitude within a few degrees, the main wet and dry belts in place, and the wettest month within two of the real one over about 60% of the land.',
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
    title: 'Ocean currents',
    text: 'The winds push on the sea: the trade winds west near the equator, the westerlies east in the middle latitudes, the polar easterlies weakly west, as hard as Earth’s winds push on its oceans. Because the planet spins, the push doesn’t drive the water straight downwind. Between the belts it is turned slowly towards the equator across the whole width of an ocean, and it comes back polewards in one fast, narrow current along the ocean’s western shore, like the Gulf Stream and the Kuroshio, so each ocean turns in great loops, gyres, clockwise in the north and anticlockwise in the south. How much water goes round each continent is worked out so the push of the wind round it balances, which gives currents that circle the globe where no land is in the way, like the one round Antarctica. The lines on the map follow the water, 5 million cubic metres a second apart, so they crowd together where it runs fastest; warm currents carry water from the tropics towards the poles, cold ones bring it back. On Earth’s map the model turns the North Atlantic’s gyre at about 20 million cubic metres a second (an estimate from the winds alone gives about 30), with the Gulf Stream along the American coast, and sends about 15 million out of the Pacific past Australia, as Earth does. A tidally locked world, whose winds blow straight in towards the point under its star, gets no currents.',
    sources: [
      'Sverdrup 1947, Proc. Natl. Acad. Sci. (the interior’s flow)',
      'Stommel 1948, Trans. Am. Geophys. Union (western boundary currents)',
      'Godfrey 1989, Geophys. Astrophys. Fluid Dyn. (the island rule)',
      'Risien & Chelton 2008, J. Phys. Oceanogr. (the winds’ push on the sea)',
      'Gordon et al. 2010, Dyn. Atmos. Oceans (the Indonesian Throughflow, for the check)',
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
    title: 'Life',
    text: 'With Life on, plants grow wherever the climate lets them, and the Surface map shows them. Switched off, the same world never had any. Its ground is bare: pale granite, dark basalt, and grey-buff sandstone and mud. None of it is rust red, as Earth’s rocks reddened only once life had filled its air with oxygen. Plants also move water: their roots draw it out of the soil and their leaves give it back to the air. Without them the land gives back less than a third as much, so most of the rain runs off and the rivers carry about twice the water. Its climate zones keep their Köppen letters but lose the names taken from plants. The shape of the land, the temperatures and the air you chose stay the same, so the two can be compared.',
    sources: [
      'Li et al. 2013, Water Resour. Res. (plants and Budyko’s curve)',
      'Kleidon, Fraedrich & Heimann 2000, Climatic Change (a green planet against a desert world, for the check)',
      'Catling 2014, Treatise on Geochemistry (oxygen and the first red beds)',
    ],
  },
  {
    title: 'Rock and weathering',
    text: 'Rock differs from place to place, and so does how readily it wears away: soft sandstone, shale and loose sediment go up to four times as fast as granite, with volcanic rock and limestone in between. So hard rock is left standing as uplands, 70 to 180 m above the soft rock beside it on average, while the soft rock wears down into lowlands. Crust that formed at about the same time shares its rock, as Earth’s geological provinces do, and carries it along as its plate drifts. Each kind covers about as much of the land as on Earth, though a world with few provinces can have much more of one. Tap a spot to see its rock.',
    sources: ['Syvitski & Milliman 2007, J. Geology (how rock sets what rivers carry)'],
  },
  {
    title: 'Coasts',
    text: 'Some coasts are smooth and some are ragged, for reasons. Along low, soft shores waves wear the headlands back and sand fills the bays, leaving long, gentle curves. Hard rock holds out as headlands, mountains by the sea drown into inlets, and near the poles ice carved fjords and scattered islands. How ragged a coast is can be measured by how much longer it gets when walked in shorter steps: its fractal dimension, 1.02 for South Africa’s smooth coast and 1.25 for the west of Britain. Measured the same way, worlds’ coasts run from smooth to ragged about as Earth’s do.',
    sources: [
      'Mandelbrot 1967, Science (how long is the coast of Britain?)',
      'NOAA ETOPO (Earth’s coasts, for the check)',
    ],
  },
  {
    title: 'Erosion',
    text: 'All through the history, rivers wear the land down. They cut faster the more water they carry and much faster the steeper they run, so a range’s steep edges wear away hundreds of times faster than flat lowlands, while a high plateau between them lasts, like Tibet. As rock is worn away the crust beneath rises back, so the land sinks by only about a seventh of what is removed. What rivers carry fills closed basins and builds out the continental shelves; the rest goes to the deep sea. How readily rock erodes on average is set so the land ends up as high as Earth’s (about a fifth of it above 1 km, a twentieth above 2 km); rivers then carry about 12 billion tonnes of rock to the sea a year, close to Earth’s before people (about 14).',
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
    text: 'The globe is cut into cells about 110 km across, so features smaller than that are averaged, and fine detail close up is added texture. Plate boundaries follow the cells, so they are ragged and longer than Earth’s, trenches about 1.3 times and ridges 1.5, and cover more of the map. Every hotspot erupts the same, an average one’s share of Hawaii’s output, and its volcanoes stop growing at the height of Earth’s highest (Hawaii at sea, Ethiopia’s plateau on land, both averaged over a cell); those at sea still stand about 1.4 times as high as Earth’s typical ones. Continents drift at about 2 cm a year, a little slower than Earth’s 3. Plates are rigid. Where one ocean ends and the next begins is a choice, as it is on Earth; worlds whose land is scattered get more, smaller oceans. The amount of continental crust is held steady, as Armstrong argued it has been on Earth since its early history, and how often plates break up or new trenches start is set so a world keeps about as many plates over 1% of the surface as it began with (smaller ones come on top). Plates break up about 40 times and weld about 45 times in 500 million years. How fast thick crust spreads sideways is tuned too. New trenches start only at continents’ old edges, one every 10 to 20 million years (tuned), though on Earth most have begun near an older trench, often within an ocean. Ocean floor trapped inside continents turns to continental crust first when crust is made good, standing in for an ocean’s last remains being squeezed and filled; no published model does this. Every rifted margin has the same profile, its widths set within Earth’s range so the margins hold the continental crust the sea must drown, and it doesn’t subside further as it cools. How wide a province of rock is, and how much hard rock, high ground and past ice each roughen a coast and waves smooth it, are tuned so worlds’ coasts spread as Earth’s do. The ice that carved the high coasts is Earth’s, by latitude, whatever the planet’s own climate. Coasts are shaped at the moment shown, not through the history, and valleys and headlands smaller than a cell are added texture. The climate has no clouds, and its rain belts are the same all the way round the planet, so there are no monsoons (India gets about a third of its real rain) and no subtropical highs over the continents: land at 30–60° comes out about one and a half times as wet as Earth’s (Central Asia four times) and deserts too few. The rain belts’ paths don’t move with the seasons when working out where the year’s rain falls, so on Earth’s map the Mediterranean’s dry summers are missing, and most dry winters. Without life, rain on land falls by only about a tenth, where a fuller model halves it: here the winds make up most of the loss with vapour from the sea. Temperatures don’t change without life either: bare ground reflects more sunlight but has less water to cool it by evaporating, and published models disagree on which wins. Nor does the land wear down faster, as real ground would with no roots to hold it. Rain up slopes treats the air as dry when working out how far it climbs: on Earth’s map steep slopes inland get 1.2 to 1.5 times their rain, and coasts in the westerlies, such as Norway’s, about half of theirs. The ocean currents don’t carry heat in the climate: tried on Earth’s map, they warmed the Gulf Stream’s coast and cooled Labrador’s, as on Earth, but the climate’s coarse cells spread that over neighbours with the opposite change, and winter temperatures matched Earth’s less well (across 40–70° N, a correlation of 0.33 with them instead of 0.43). So seas Earth’s keep open all winter (the Norwegian Sea) freeze over, so winters near the poles come out about 6 °C too cold, and the edge of the sea ice follows the climate’s coarse ~8° cells, so it is rounder than Earth’s. High ground is a few degrees too cold. Past the runaway greenhouse limit it no longer applies. Water flows from cell to cell. Through the history, rivers carry Earth’s runoff by latitude rather than the planet’s own rain, so rain shadows and the star don’t change how fast land wears down, and how readily rock erodes is set to give Earth’s spread of heights. A basin of continent sunk below sea level is drawn as sea (on Earth it would lie dry or hold a salt lake), though rivers fill it with sediment as the history runs. Sediment fills closed basins within a few million years, so lakes are rarer than on Earth, whose ice sheets and sinking rifts leave many, and most of what reaches the sea leaves the continents, where on Earth much of it builds their margins. The ocean currents are driven by the wind alone, over a flat sea floor, with the push of Earth’s winds whatever the planet’s air; Earth’s deep overturning, driven by cold, salty water sinking near the poles, is left out, as are eddies and the sea floor’s ridges, so the current round Antarctica comes out at about a third of Earth’s. They are worked out on cells about 220 km across, so boundary currents are a cell wide (Earth’s are about 100 km), straits narrower than about 440 km are closed and islands smaller than Madagascar don’t divide the flow.',
    sources: [
      'Armstrong 1981, Phil. Trans. R. Soc. Lond. A',
      'Bird 2003, Geochem. Geophys. Geosyst.',
    ],
  },
]
