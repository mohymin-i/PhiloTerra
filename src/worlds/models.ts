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
    text: 'Each plate turns about its own pole, as Earth’s do. Ocean floor sinking at a trench pulls its plate along (slab pull, the main driving force), harder the older and thicker the slab; colliding continents push back. Plates with no sinking edge come almost to rest, and speeds average about 4 cm a year.',
    sources: [
      'Forsyth & Uyeda 1975, Geophys. J. R. Astron. Soc.',
      'Conrad & Lithgow-Bertelloni 2002, Science',
      'DeMets, Gordon & Argus 2010, Geophys. J. Int. (MORVEL)',
    ],
  },
  {
    title: 'Crust and height',
    text: 'Continental crust (about 39 km thick, 2.83 g/cm³) floats on the denser mantle, and thicker crust floats higher: each extra kilometre of crust lifts the surface about 140 m (Airy isostasy). Ocean crust is about 7 km thick. Continental crust covers about 41% of the surface, more than the land, since its edges lie under shallow seas.',
    sources: [
      'Christensen & Mooney 1995, J. Geophys. Res.',
      'White, McKenzie & O’Nions 1992, J. Geophys. Res.',
      'Cogley 1984, Rev. Geophys.',
    ],
  },
  {
    title: 'Ocean floor',
    text: 'New ocean floor forms where plates part, at mid-ocean ridges about 2.6 km deep, then cools and sinks as it ages, levelling off near 5.7 km. It goes back into the mantle at trenches, and where it has grown old and dense along a quiet continental edge, that edge eventually breaks into a new trench (the Wilson cycle), so little floor gets much older than about 200 million years, as on Earth.',
    sources: [
      'Stein & Stein 1992, Nature (GDH1 depth–age model)',
      'Müller et al. 2008, Geochem. Geophys. Geosyst. (sea-floor ages)',
      'Wilson 1966, Nature; Stern 2004, Earth Planet. Sci. Lett.',
    ],
  },
  {
    title: 'Mountains, arcs and hotspots',
    text: 'Colliding continents stack their crust into mountains, up to about 75 km thick. Above a sinking slab, magma builds a volcanic arc (30–95 km³ per km of arc every million years). Mountains wear down as fast as their relief allows. Hotspots sit still in the mantle under a swell about 1 km high and build volcanoes on whatever plate passes over, leaving chains of islands; volcanoes grow taller where gravity is weaker (Olympus Mons on Mars against Mauna Loa).',
    sources: [
      'Reymer & Schubert 1984, Tectonics; Dimalanta et al. 2002, Tectonophysics',
      'Ahnert 1970, Am. J. Sci. (erosion and relief)',
      'Crough 1983, Annu. Rev. Earth Planet. Sci.; Sleep 1990, J. Geophys. Res.',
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
    text: 'Each place gains sunlight for its latitude and season (set by the tilt), loses heat to space, and shares heat with its neighbours, with Earth’s fitted values; ice reflects more light, so a world can freeze over. Oceans store heat in a ~50 m mixed layer and land barely at all, so continents swing between seasons. Faster spin hinders heat flow towards the poles. Mountains are 6.5 °C colder per kilometre. Vapour evaporates from the sea at Earth’s rate (more where it is warm), rides the wind belts and rains out where air rises and on windward slopes, leaving rain shadows and deserts under the sinking air near 30°. Zones follow the Köppen–Geiger rules.',
    sources: [
      'North, Cahalan & Coakley 1981, Rev. Geophys. (energy-balance model)',
      'Spiegel, Menou & Scharf 2008, Astrophys. J. (spin and heat transport)',
      'Trenberth et al. 2007, J. Hydrometeorol.; Held & Soden 2006, J. Climate (evaporation)',
      'Bolton 1980, Mon. Weather Rev. (water vapour)',
      'Peel, Finlayson & McMahon 2007, Hydrol. Earth Syst. Sci. (Köppen–Geiger)',
    ],
  },
  {
    title: 'What is simplified',
    text: 'The globe is cut into cells about 110 km across, so features smaller than that are averaged, and fine detail close up is texture, not simulation. Plates are rigid. The amount of continental crust is held steady, as Armstrong argued it has been on Earth since its early history, and how often plates break up or new trenches start is set so a world keeps about as many plates as it began with. The climate has no clouds or ocean currents, sorts zones without knowing which season the rain falls in, and carries too little moisture towards the poles, so high latitudes come out drier than Earth’s and continental (D) climates rarer. Past the runaway greenhouse limit it no longer applies. Rivers and erosion come in a later update.',
    sources: [
      'Armstrong 1981, Phil. Trans. R. Soc. Lond. A',
      'Bird 2003, Geochem. Geophys. Geosyst.',
    ],
  },
]
