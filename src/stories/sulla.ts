/**
 * Sulla's civil wars: from his rivalry with Marius to the undoing of his laws.
 * After Plutarch's lives of Sulla and Marius and Appian's Civil Wars and
 * Mithridatic Wars, written two centuries later, both partly from Sulla's own
 * lost memoirs. Days are those of the Roman calendar, which ran weeks off the
 * seasons at times.
 */
import type { Story } from './types'

/** A point in a year BCE, as an astronomical year: how far through it, 0 to 1. */
const bc = (year: number, through = 0) => 1 - year + through

export const SULLA: Story = {
  id: 'sulla',
  title: 'Sulla’s civil wars',
  dates: '105 to 70 BCE',
  blurb:
    'How a Roman general turned his army on Rome, had his opponents killed by published list and rewrote the constitution.',
  key: {
    battle: 'Battle or siege',
    siege: 'Battle or siege',
    killing: 'Massacre or killings',
    city: 'City',
    event: 'Event',
  },
  routeNote:
    'The line joins places Sulla is known to have passed, and its arrows show the direction of travel. The path between those places is approximate.',
  explore: {
    name: 'Rome',
    lat: 41.89,
    lon: 12.49,
    zoom: 4,
    when: bc(70, 0.5),
    label: 'Explore Rome in 70 BCE',
  },
  places: {
    rome: {
      name: 'Rome',
      kind: 'city',
      lat: 41.89,
      lon: 12.49,
      note: 'The capital of the Republic, governed by yearly magistrates, the Senate and assemblies of citizens.',
      wiki: 'Roman Republic',
    },
    cirta: {
      name: 'Cirta',
      kind: 'city',
      lat: 36.37,
      lon: 6.61,
      note: 'A capital of the Numidian kings, now Constantine in Algeria. Jugurtha took it in 112 BCE and killed Italian traders there.',
      wiki: 'Cirta',
    },
    asculum: {
      name: 'Asculum',
      kind: 'killing',
      lat: 42.85,
      lon: 13.58,
      note: 'The revolt began here in 91 BCE, when townspeople killed a Roman praetor and every Roman in the town. Now Ascoli Piceno.',
      wiki: 'Siege of Asculum (90–89 BC)',
    },
    corfinium: {
      name: 'Corfinium',
      kind: 'city',
      lat: 42.12,
      lon: 13.84,
      note: 'The allies’ first capital, which they renamed Italica.',
      wiki: 'Corfinium',
    },
    pompeii: {
      name: 'Pompeii',
      kind: 'siege',
      lat: 40.75,
      lon: 14.49,
      note: 'Sulla besieged the town in 89 BCE and later settled his veterans there.',
      wiki: 'Pompeii',
    },
    nola: {
      name: 'Nola',
      kind: 'siege',
      lat: 40.93,
      lon: 14.53,
      note: 'Sulla defeated an Italian army outside the walls in 89 BCE. The town held out for years.',
      wiki: 'Nola',
    },
    sinope: {
      name: 'Sinope',
      kind: 'city',
      lat: 42.03,
      lon: 35.15,
      note: 'The capital of Mithridates’ kingdom of Pontus, now Sinop in Turkey.',
      wiki: 'Sinop, Turkey',
    },
    ephesus: {
      name: 'Ephesus',
      kind: 'killing',
      lat: 37.94,
      lon: 27.34,
      note: 'The order to kill the Romans and Italians of the province was sent from here, according to Appian. Those who had fled to the temple of Artemis were killed too.',
      wiki: 'Asiatic Vespers',
    },
    pergamon: {
      name: 'Pergamon',
      kind: 'killing',
      lat: 39.13,
      lon: 27.18,
      note: 'People sheltering in the temple of Asclepius were shot with arrows, according to Appian. Mithridates made the city his base.',
      wiki: 'Pergamon',
    },
    delos: {
      name: 'Delos',
      kind: 'killing',
      lat: 37.4,
      lon: 25.27,
      note: 'A trading island and a market for enslaved people. Mithridates’ forces killed thousands there, most of them Italians.',
      wiki: 'Delos',
    },
    romeMarched: {
      name: 'Rome',
      kind: 'battle',
      lat: 41.89,
      lon: 12.49,
      note: 'In 88 BCE Sulla became the first Roman general to take the city with a Roman army.',
      wiki: 'Publius Sulpicius Rufus',
    },
    minturnae: {
      name: 'Minturnae',
      kind: 'event',
      lat: 41.24,
      lon: 13.77,
      note: 'Marius was caught hiding in the marshes here in 88 BCE. The townspeople let him go, and he sailed to Africa.',
      wiki: 'Minturnae',
    },
    romePurged: {
      name: 'Rome',
      kind: 'killing',
      lat: 41.89,
      lon: 12.49,
      note: 'Cinna and Marius entered the city late in 87 BCE and had opponents killed, among them six former consuls.',
      wiki: 'Bellum Octavianum',
    },
    ostia: {
      name: 'Ostia',
      kind: 'siege',
      lat: 41.75,
      lon: 12.29,
      note: 'Rome’s port, which Marius took and plundered to cut off the city’s grain.',
      wiki: 'Ostia Antica',
    },
    athens: {
      name: 'Athens',
      kind: 'siege',
      lat: 37.97,
      lon: 23.73,
      note: 'Sulla’s army broke in on 1 March 86 BCE, after a siege of about five months.',
      wiki: 'Siege of Athens and Piraeus (87–86 BC)',
    },
    piraeus: {
      name: 'Piraeus',
      kind: 'siege',
      lat: 37.94,
      lon: 23.65,
      note: 'The port of Athens, held by Mithridates’ general Archelaus. Sulla burned it.',
      wiki: 'Piraeus',
    },
    chaeronea: {
      name: 'Chaeronea',
      kind: 'battle',
      lat: 38.49,
      lon: 22.84,
      note: 'Sulla defeated Archelaus here in 86 BCE. Plutarch, who wrote Sulla’s life, came from this town.',
      wiki: 'Battle of Chaeronea (86 BC)',
    },
    orchomenus: {
      name: 'Orchomenus',
      kind: 'battle',
      lat: 38.49,
      lon: 22.98,
      note: 'A second army sent by Mithridates was destroyed here, in the marshes by Lake Copais.',
      wiki: 'Battle of Orchomenus',
    },
    dardanus: {
      name: 'Dardanus',
      kind: 'event',
      lat: 40.08,
      lon: 26.37,
      note: 'Sulla and Mithridates met and made peace here in 85 BCE.',
      wiki: 'Treaty of Dardanos',
    },
    ancona: {
      name: 'Ancona',
      kind: 'event',
      lat: 43.62,
      lon: 13.52,
      note: 'Cinna was gathering troops to cross the Adriatic when his own soldiers killed him, early in 84 BCE.',
      wiki: 'Lucius Cornelius Cinna',
    },
    brundisium: {
      name: 'Brundisium',
      kind: 'city',
      lat: 40.64,
      lon: 17.95,
      note: 'The port for Greece, now Brindisi. It opened its gates to Sulla.',
      wiki: 'Brindisi',
    },
    tifata: {
      name: 'Mount Tifata',
      kind: 'battle',
      lat: 41.12,
      lon: 14.28,
      note: 'Sulla’s first victory of the war in Italy, over the consul Norbanus.',
      wiki: 'Battle of Mount Tifata',
    },
    sacriportus: {
      name: 'Sacriportus',
      kind: 'battle',
      lat: 41.75,
      lon: 13.0,
      note: 'Sulla defeated the younger Marius here in spring 82 BCE. The exact site isn’t known.',
      wiki: 'Battle of Sacriportus',
    },
    praeneste: {
      name: 'Praeneste',
      kind: 'siege',
      lat: 41.84,
      lon: 12.89,
      note: 'The younger Marius was besieged here for months, and killed himself when the town fell. Now Palestrina.',
      wiki: 'Palestrina, Lazio',
    },
    clusium: {
      name: 'Clusium',
      kind: 'battle',
      lat: 43.02,
      lon: 11.95,
      note: 'Sulla and the consul Carbo fought all day near here without a result. Now Chiusi.',
      wiki: 'Chiusi',
    },
    collineGate: {
      name: 'Colline Gate',
      kind: 'battle',
      lat: 41.92,
      lon: 12.5,
      note: 'The last great battle in Italy, outside Rome’s north-eastern wall on 1 November 82 BCE.',
      wiki: 'Battle of the Colline Gate (82 BC)',
    },
    romeProscribed: {
      name: 'Rome',
      kind: 'killing',
      lat: 41.89,
      lon: 12.49,
      note: 'The lists of those to be killed were posted in the Forum.',
      wiki: "Sulla's proscription",
    },
    praenesteKilled: {
      name: 'Praeneste',
      kind: 'killing',
      lat: 41.84,
      lon: 12.89,
      note: 'After the surrender Sulla had the men of the town killed, 12,000 according to Plutarch.',
      wiki: 'Palestrina, Lazio',
    },
    bovianum: {
      name: 'Samnium',
      kind: 'killing',
      lat: 41.49,
      lon: 14.47,
      note: 'The land of the Samnites. Strabo writes that Sulla’s wars left their towns as villages, or deserted.',
      wiki: 'Samnium',
    },
    faesulae: {
      name: 'Faesulae',
      kind: 'city',
      lat: 43.81,
      lon: 11.29,
      note: 'One of the towns whose land was taken for Sulla’s veterans. Its people rose against them in 78 BCE. Now Fiesole.',
      wiki: 'Fiesole',
    },
    puteoli: {
      name: 'Puteoli',
      kind: 'event',
      lat: 40.82,
      lon: 14.12,
      note: 'Sulla retired to a villa near here and died in 78 BCE. Now Pozzuoli.',
      wiki: 'Pozzuoli',
    },
    osca: {
      name: 'Osca',
      kind: 'event',
      lat: 42.14,
      lon: -0.41,
      note: 'The base of Sertorius, who held much of Spain against Sulla’s government until his own officers murdered him in the late 70s BCE. Now Huesca.',
      wiki: 'Sertorian War',
    },
  },
  steps: [
    {
      title: 'Two commanders, one prisoner',
      when: bc(105, 0.5),
      date: '107 to 100 BCE',
      bounds: [4, 33.5, 20, 45.5],
      long: [
        'Rome rules lands from Spain to western Asia Minor, and its politics are increasingly violent. In 133 and 121 BCE senators and their supporters killed the reforming tribunes Tiberius and Gaius Gracchus and hundreds of their followers.',
        'Gaius Marius, the first of his family to hold high office, takes over a slow war in Africa against Jugurtha, king of Numidia. In 105 BCE his junior officer, Lucius Cornelius Sulla, persuades the king of Mauretania to hand Jugurtha over. Marius celebrates the triumph, and Sulla has a seal ring made that shows him receiving the prisoner. Jugurtha dies in a Roman dungeon.',
        'Marius then defeats the Cimbri and Teutones, peoples who had destroyed Roman armies in Gaul. He is consul six times by 100 BCE, five of them in a row.',
      ],
      short:
        'Rome’s politics have been violent since the killing of the Gracchi, two reforming tribunes. In 105 BCE an officer named Lucius Cornelius Sulla arranges the capture of Jugurtha, king of Numidia. His commander, Gaius Marius, celebrates the triumph. Marius then defeats two peoples invading from the north, and by 100 BCE he has been consul six times.',
      uncertain:
        'Much of what is known of Sulla goes back to his own memoirs, which survive only through later writers. They served his reputation.',
      picture: {
        file: 'Faustus Cornelius Sulla, AR denarius, 56 BC, RRC 426-1.jpg',
        caption:
          'A coin of 56 BCE struck by Sulla’s son. On the right, Sulla sits above the kneeling kings Bocchus, who offers an olive branch, and Jugurtha, his hands bound.',
        alt: 'Two sides of a silver coin: a goddess’s head, and a seated man with a figure kneeling on either side of him.',
      },
      reading: ['Sulla', 'Gaius Marius', 'Jugurthine War', 'Gracchi brothers'],
      places: ['rome', 'cirta'],
    },
    {
      title: 'The revolt of the allies',
      when: bc(90, 0.7),
      date: '91 to 88 BCE',
      bounds: [10.5, 39.5, 18, 44.5],
      long: [
        'The peoples of Italy fight in Rome’s armies and share little of what those armies win. Most aren’t citizens, and have no vote or right of appeal against a Roman magistrate. In 91 BCE the tribune Livius Drusus proposes to make them citizens, and is murdered.',
        'The allies revolt. The Marsi, the Samnites and others form a state of their own, with a capital at Corfinium and coins that show the Italian bull goring the Roman wolf. Both sides have the same weapons and training, and two Roman consuls are killed in battle.',
        'From 90 BCE Rome offers citizenship to allies who have stayed loyal, and then to those who lay down their arms. This ends most of the fighting. Sulla makes his name in the south, and is elected consul for 88 BCE. Velleius Paterculus, writing over a century later, puts the dead at more than 300,000 young men.',
      ],
      short:
        'The peoples of Italy fight in Rome’s armies, but most aren’t citizens. In 91 BCE a tribune who proposes to change this is murdered, and many of the allies revolt. Rome ends most of the fighting by offering citizenship. Velleius Paterculus, writing later, puts the dead at over 300,000. Sulla makes his name in the south and is elected consul.',
      uncertain:
        'Historians disagree about what the allies fought for: citizenship, or independence from Rome. The figure of 300,000 dead can’t be checked. Citizenship spread in stages, and the new citizens’ votes were at first made to count for little.',
      picture: {
        file: 'C. Papius Mutilus, denarius, 90 BC, Campana 100.png',
        caption:
          'A coin struck by the allies in 90 BCE, in the name of the Samnite commander Papius Mutilus. The Italian bull attacks the Roman wolf.',
        alt: 'Two sides of a silver coin: a head crowned with ivy, and a bull lowering its horns at a wolf.',
      },
      reading: ['Social War (91–87 BC)', 'Marcus Livius Drusus (reformer)', 'Samnites'],
      places: ['rome', 'asculum', 'corfinium', 'nola', 'pompeii'],
    },
    {
      title: 'Mithridates in Asia',
      when: bc(88, 0.4),
      date: '89 to 88 BCE',
      bounds: [20, 34.5, 40.5, 44],
      long: [
        'Mithridates VI rules Pontus, on the Black Sea. Roman envoys encourage his neighbour, the king of Bithynia, to raid his land. In 89 BCE Mithridates goes to war, and within months he holds most of Asia Minor.',
        'Rome’s tax collectors and moneylenders are hated there, and many cities welcome him. In 88 BCE he sends secret orders to them to kill every Roman and Italian on the same day. Townspeople kill men, women, children and freed people, some of them in the temples where they have taken refuge. Ancient writers put the dead at 80,000 or 150,000.',
        'That autumn Athens joins Mithridates, and his army crosses to Greece. The Senate gives the command against him to the consul Sulla.',
      ],
      short:
        'In 89 BCE Mithridates VI of Pontus goes to war with Rome and soon holds most of Asia Minor. In 88 he orders its cities to kill every Roman and Italian on the same day, women and children included. Ancient writers give 80,000 or 150,000 dead. The Senate gives the command against him to the consul Sulla.',
      uncertain:
        'Modern historians think the ancient figures for the dead too high, but don’t doubt that the massacre took place. It is usually placed in the first half of 88 BCE.',
      picture: {
        file: 'Mithridates VI Louvre.jpg',
        caption:
          'Mithridates VI of Pontus wearing the lion skin of Heracles, in a Roman marble of the first century CE.',
        alt: 'Marble head of a beardless man wearing the skin of a lion’s head as a cap.',
      },
      reading: ['First Mithridatic War', 'Mithridates VI Eupator', 'Asiatic Vespers'],
      places: ['sinope', 'ephesus', 'pergamon', 'delos'],
    },
    {
      title: 'Sulla marches on Rome',
      when: bc(88, 0.6),
      date: '88 BCE',
      bounds: [10.5, 39.8, 16.5, 43.5],
      long: [
        'The command in the east promises glory and plunder, and Marius, now almost seventy, wants it. The tribune Sulpicius Rufus needs support for a law on the new citizens’ votes. After street fighting that drives the consuls from the Forum, he has the assembly transfer the command to Marius.',
        'Sulla goes to his army near Nola and tells the soldiers what has been done. They stone the officers sent to take over. All but one of his senior officers leave him, but the soldiers follow him to Rome.',
        'No Roman general has done this before. People throw roof tiles at the troops, who set fire to houses and take the city within hours. Sulla has twelve opponents declared enemies of the state. Sulpicius is killed. Marius escapes to Africa.',
      ],
      short:
        'Marius wants the command in the east, and a tribune has an assembly transfer it to him amid street fighting. Sulla goes to his army near Nola, and the soldiers follow him to Rome. No Roman general has attacked the city before. He takes it within hours and outlaws twelve opponents. Marius escapes to Africa.',
      picture: {
        file: 'Sulla Glyptothek Munich 309.jpg',
        caption:
          'A Roman portrait head traditionally called Sulla. Whether it shows him isn’t certain.',
        alt: 'Marble head of a frowning man with thick, wavy hair and a damaged nose.',
      },
      reading: ['Sulla', 'Publius Sulpicius Rufus'],
      places: ['nola', 'romeMarched', 'minturnae'],
      march: [
        [40.93, 14.53],
        [41.24, 13.77],
        [41.89, 12.49],
      ],
    },
    {
      title: 'Cinna and Marius take the city',
      when: bc(87, 0.95),
      date: '87 to 86 BCE',
      bounds: [9.5, 40.3, 16, 44],
      long: [
        'Sulla leaves for Greece early in 87 BCE. One of the new consuls, Lucius Cornelius Cinna, takes up the cause of the Italians’ votes. His colleague Octavius drives him out of Rome after a battle in the Forum.',
        'Cinna raises an army among the Italians, and Marius returns from Africa to join him with freed slaves and old soldiers. They cut off Rome’s grain, and disease spreads through the armies defending it. The Senate opens the gates.',
        'Octavius is killed, and so are former consuls and others, whose heads are shown in the Forum. Sulla is declared an enemy, his house is destroyed and his laws are cancelled. Marius becomes consul for the seventh time in January 86 BCE and dies within weeks. Cinna governs until 84 BCE.',
      ],
      short:
        'Once Sulla has left for Greece, the consul Cinna is driven out of Rome. He raises an army among the Italians, and Marius joins him. They starve the city into opening its gates in 87 BCE and kill leading opponents. Sulla is declared an enemy. Marius becomes consul for the seventh time and dies within weeks.',
      uncertain:
        'Accounts hostile to Marius describe a general massacre by his bodyguard. The victims known by name number fourteen, and how many others died isn’t known.',
      picture: {
        file: 'Exiled Gaius Marius sitting among the ruins of Carthage by Joseph Kremer.jpg',
        caption: 'Marius in exile among the ruins of Carthage, by Joseph Kremer.',
        alt: 'Painting of a man in a red cloak seated among broken columns, looking up at a soldier in a crested helmet.',
      },
      reading: ['Bellum Octavianum', 'Lucius Cornelius Cinna', 'Gaius Marius'],
      places: ['romePurged', 'ostia'],
    },
    {
      title: 'The siege of Athens',
      when: bc(86, 0.2),
      date: '87 to 86 BCE',
      bounds: [13.8, 36, 26, 43],
      long: [
        'Sulla lands in Epirus with five legions and reaches Athens, which the philosopher Aristion holds for Mithridates. He besieges the city and its port through the winter. For timber he fells the sacred groves, among them those of Plato’s Academy and Aristotle’s Lyceum, and to pay his men he takes the treasures of Delphi, Olympia and Epidaurus.',
        'The people of Athens run out of grain and eat plants, boiled leather and, by some accounts, the dead. On 1 March 86 BCE the Romans break in by night through an undermined wall.',
        'The soldiers kill people in the streets and houses, too many to be counted, Plutarch writes. Others take their own lives. Sulla stops the killing at the request of Greek friends and Roman senators in his camp.',
      ],
      short:
        'Sulla besieges Athens, which has sided with Mithridates, through the winter of 87 BCE. He fells sacred groves for timber and takes the treasures of Greek temples to pay his men. The people of the city starve. On 1 March 86 BCE the Romans break in by night and kill people in the streets and houses. Their number isn’t known.',
      picture: {
        file: 'The Pompeion in Kerameikos Cemetery on March 1, 2021.jpg',
        caption:
          'The remains of the Pompeion in Athens, where processions were prepared. It was destroyed in Sulla’s attack, which broke through the wall close by.',
        alt: 'Foundations and the stumps of columns in green grass, with trees and a church dome behind.',
      },
      reading: ['Siege of Athens and Piraeus (87–86 BC)', 'Aristion', 'History of Athens'],
      places: ['athens', 'piraeus'],
      march: [
        [40.93, 14.53],
        [40.64, 17.95],
        [41.32, 19.45],
        [39.64, 22.42],
        [38.49, 22.84],
        [37.97, 23.73],
      ],
    },
    {
      title: 'Chaeronea and Orchomenus',
      when: bc(86, 0.9),
      date: '86 BCE',
      bounds: [22.3, 37.75, 24.2, 38.9],
      long: [
        'Mithridates sends large armies through Macedonia. Sulla meets the first at Chaeronea, where Philip of Macedon had defeated the Greek cities two and a half centuries earlier. He covers his flanks with trenches, and the enemy’s chariots with scythed wheels have no room to gather speed.',
        'Meanwhile Cinna’s government has sent another Roman army, under Valerius Flaccus, to take over the war. Some of its men go over to Sulla, and it moves on towards Asia. There Flaccus is murdered in a mutiny led by his officer Fimbria.',
        'A second army from Pontus lands in Greece. Sulla destroys it at Orchomenus, where many men are driven into the marshes and drown. Plutarch writes that bows, helmets and swords were still being found in the mud almost two hundred years later.',
      ],
      short:
        'Mithridates sends two large armies to Greece. Sulla defeats the first at Chaeronea and destroys the second at Orchomenus, where many men are driven into the marshes and drown. Cinna’s government has sent another Roman army to replace him. Some of its men go over to Sulla, and its commander is murdered by mutineers in Asia.',
      uncertain:
        'Sulla claimed that 100,000 of the enemy and only twelve of his own men died at Chaeronea. Historians don’t accept either figure, and put the enemy army itself at about 60,000. Some date Orchomenus to 85 BCE.',
      picture: {
        file: 'Sulla Coin.jpg',
        caption:
          'A coin Sulla struck for his army in 84 or 83 BCE. The two trophies on the right stand for his victories in Greece.',
        alt: 'Two sides of a silver coin: the head of Venus facing a small Cupid, and a jug and a staff between two trophies of armour.',
      },
      reading: [
        'Battle of Chaeronea (86 BC)',
        'Battle of Orchomenus',
        'Archelaus (Pontic army officer)',
      ],
      places: ['athens', 'chaeronea', 'orchomenus'],
      march: [
        [38.49, 22.84],
        [38.49, 22.98],
      ],
    },
    {
      title: 'Peace with Mithridates',
      when: bc(85, 0.8),
      date: '85 to 84 BCE',
      bounds: [20.5, 35.5, 41, 43],
      long: [
        'Sulla wants to end the war and turn to his enemies in Rome. In 85 BCE he meets Mithridates at Dardanus, near Troy. The king gives up his conquests, pays 2,000 talents and hands over 70 ships. He keeps Pontus, and the title of friend of Rome. Sulla’s soldiers complain that the man who ordered the massacre of 88 BCE leaves with the spoils of the province.',
        'Fimbria’s army deserts to Sulla, and Fimbria kills himself.',
        'The cities of Asia pay more than the king does. Sulla demands 20,000 talents, and quarters his soldiers in people’s homes at their hosts’ expense. To find the money the cities borrow from Roman lenders. Plutarch writes that by 70 BCE the debt had grown to six times the original sum, and that families had been forced to sell their children.',
      ],
      short:
        'In 85 BCE Sulla makes peace with Mithridates, who gives up his conquests and keeps his kingdom. The cities of Asia must pay Sulla 20,000 talents and house his soldiers. They borrow the money from Roman lenders. Plutarch writes that the debt grew sixfold by 70 BCE, and that families had to sell their children.',
      picture: {
        file: 'Templo-Artemisa-Efeso-2017.jpg',
        caption:
          'The site of the temple of Artemis at Ephesus, the city where Sulla announced what Asia had to pay.',
        alt: 'A single tall column and a pile of column drums on marshy ground, with a castle on a hill behind.',
      },
      reading: ['Treaty of Dardanos', 'Gaius Flavius Fimbria (cavalry prefect)', 'Lucullus'],
      places: ['dardanus', 'ephesus', 'sinope'],
      march: [
        [38.49, 22.84],
        [39.64, 22.42],
        [40.64, 22.94],
        [40.95, 24.5],
        [40.9, 26.1],
        [40.45, 26.75],
        [40.08, 26.37],
        [39.13, 27.18],
        [37.94, 27.34],
      ],
    },
    {
      title: 'Sulla lands in Italy',
      when: bc(83, 0.4),
      date: '84 to 83 BCE',
      bounds: [10.5, 36.3, 28.5, 44.5],
      long: [
        'In Italy Cinna and his colleague Carbo prepare for Sulla’s return. Early in 84 BCE Cinna’s soldiers, who don’t want to fight other Romans, kill him at Ancona.',
        'Sulla lands at Brundisium in spring 83 BCE with about 40,000 experienced soldiers. He promises to respect the Italians’ citizenship. Young nobles bring him troops of their own: Marcus Crassus, whose father and brother died in the purge of 87 BCE, and the 23-year-old Gnaeus Pompey, who has raised three legions on his family’s land without any legal authority.',
        'Sulla defeats the consul Norbanus at Mount Tifata. The other consul, Scipio, agrees to talks. While they last, Sulla’s soldiers mix with Scipio’s and persuade the whole army to change sides.',
      ],
      short:
        'Cinna prepares for Sulla’s return, but his own soldiers kill him in 84 BCE. Sulla lands at Brundisium the next spring with about 40,000 experienced men. Marcus Crassus and the young Gnaeus Pompey bring him troops of their own. He defeats one consul, and persuades the other’s entire army to change sides.',
      picture: {
        file: '"Brundisium" (Heute Brindisi) wurde im Jahr 266 v. Chr. von den Römern erobert. 01.jpg',
        caption:
          'A Roman column above the harbour of Brindisi, ancient Brundisium, where the Appian Way ended. It was set up after Sulla’s time.',
        alt: 'A tall column at the top of a wide flight of steps, with people walking up.',
      },
      reading: ["Sulla's civil war", 'Pompey', 'Marcus Licinius Crassus'],
      places: ['ancona', 'brundisium', 'tifata', 'rome'],
      march: [
        [37.55, 24.2],
        [37.97, 23.73],
        [39.64, 22.42],
        [40.76, 22.52],
        [41.32, 19.45],
        [40.64, 17.95],
        [41.13, 14.78],
        [41.12, 14.28],
      ],
    },
    {
      title: 'The war reaches Rome',
      when: bc(82, 0.5),
      date: 'Spring and summer 82 BCE',
      bounds: [10.3, 40.5, 15.3, 44],
      long: [
        'The consuls for 82 BCE are Carbo and Gaius Marius, the son of the old general, who is about 27. The Samnites, whom Sulla fought in the Social War, support them.',
        'Sulla defeats the younger Marius at Sacriportus. Marius flees to the hill town of Praeneste. When its people close the gates, he is pulled up the wall by rope, and thousands of his men are left outside to be killed or captured. Sulla orders all the Samnites among the prisoners killed.',
        'Before leaving Rome to Sulla, Marius’ side kills leading men suspected of favouring him. Among them is Mucius Scaevola, the chief priest. Sulla enters the city without a fight and marches north against Carbo. Attempts to relieve Praeneste fail one after another, and Carbo abandons his army and flees to Africa.',
      ],
      short:
        'In 82 BCE Sulla defeats the consul Gaius Marius, son of the old general, and besieges him in Praeneste. Sulla orders the Samnites among his prisoners killed. Marius’ side has leading men in Rome murdered before leaving the city. Sulla enters it without a fight. The other consul, Carbo, abandons his army and flees to Africa.',
      picture: {
        file: 'L. Sulla & L. Manlius Torquatus, aureus, 82 BC, RRC 367-4.jpg',
        caption:
          'A gold coin struck for Sulla’s army during the war in Italy. On the right he rides in a triumphal chariot.',
        alt: 'Two sides of a gold coin: a helmeted head, and a man driving a chariot with four horses.',
      },
      reading: ['Battle of Sacriportus', 'Gaius Marius the Younger', 'Gnaeus Papirius Carbo'],
      places: ['rome', 'sacriportus', 'praeneste', 'clusium'],
      march: [
        [41.75, 13.0],
        [41.89, 12.49],
        [43.02, 11.95],
        [41.84, 12.89],
      ],
    },
    {
      title: 'The Colline Gate',
      when: bc(82, 0.84),
      date: 'November 82 BCE',
      bounds: [11.9, 41.5, 13.3, 42.3],
      long: [
        'An army of Samnites and Lucanians, unable to break through to Praeneste, marches by night on Rome, which is almost undefended. On 1 November it camps by the Colline Gate. Velleius writes that its commander, Pontius Telesinus, tells his men to destroy the forest that shelters the wolves who have robbed Italy of its freedom.',
        'Sulla arrives about noon and attacks in the afternoon. His own wing is driven back against the city wall, but Crassus wins on the other, and the fighting goes on into the night. Telesinus is killed. Appian counts 50,000 dead on both sides.',
        'Sulla has thousands of prisoners, most of them Samnites, taken to the Campus Martius and killed while he addresses the Senate nearby. Plutarch writes that the senators could hear the screams, and that Sulla told them to attend to his speech.',
      ],
      short:
        'An army of Samnites and Lucanians marches by night on Rome. On 1 November 82 BCE Sulla fights it outside the Colline Gate until after dark, and wins. Appian counts 50,000 dead on both sides. Sulla then has thousands of prisoners killed within hearing of the Senate while he addresses it.',
      uncertain:
        'Ancient writers give between 3,000 and 8,000 prisoners killed. Telesinus’ words were written down by Velleius over a century later.',
      picture: {
        file: 'The British Library - Rome - Porta Collina.jpg',
        caption:
          'A print showing ruined walls as the Colline Gate. The real gate stood nearer the centre, where the Finance Ministry now is.',
        alt: 'Print of a ruined brick wall with a square gateway, beside an empty road.',
      },
      reading: ['Battle of the Colline Gate (82 BC)', 'Samnites'],
      places: ['collineGate', 'praeneste'],
      march: [
        [41.86, 12.7],
        [41.92, 12.5],
      ],
    },
    {
      title: 'The proscriptions',
      marchOver: true,
      when: bc(82, 0.95),
      date: '82 to 81 BCE',
      bounds: [9.8, 40.3, 15.8, 44.5],
      long: [
        'Sulla posts lists in the Forum of men who may be killed by anyone. The killer receives 12,000 denarii, more than a soldier is paid in a lifetime. Whoever shelters a listed man is to die as well. The property of the dead is auctioned, and their sons and grandsons are barred from office.',
        'The lists name about 520 senators and wealthy men. Some are added for their estates. Plutarch tells of a man who takes no part in politics, finds his name posted, and says that his Alban farm is the cause. Sulla’s freedman Chrysogonus and supporters such as Crassus grow rich at the auctions.',
        'Most of the dead are on no list. At Praeneste the men of the town are killed. Across Samnium and Etruria, towns are destroyed or lose their land, which Sulla gives to his soldiers.',
      ],
      short:
        'Sulla posts lists in Rome of men whom anyone may kill for a reward of 12,000 denarii. About 520 are named, some for the sake of their estates, and their sons are barred from office. Many more die outside the lists. At Praeneste the men of the town are killed, and across Italy land is taken for Sulla’s soldiers.',
      uncertain:
        'One ancient writer, Valerius Maximus, gives 4,700 names. Historians now generally follow Appian and others, who point to some 520. The number killed outside the lists isn’t known.',
      picture: {
        file: 'Augustyn mirys-sulla proscription.jpg',
        caption:
          'A man finds his own name on the list. Print after Silvestre David Mirys, about 1799.',
        alt: 'Print of a man in a toga throwing up his hands before a list of names on a pillar, while others weep or run.',
      },
      reading: ["Sulla's proscription", 'Lucius Cornelius Chrysogonus', 'Samnium'],
      places: ['romeProscribed', 'praenesteKilled', 'bovianum', 'faesulae'],
    },
    {
      title: 'Dictator without a time limit',
      when: bc(81, 0.5),
      date: '82 to 79 BCE',
      bounds: [8.5, 37.5, 18.5, 45.8],
      long: [
        'A law makes Sulla dictator to write laws and restore the state. No one has been dictator for 120 years. The office used to last six months, and his has no time limit.',
        'He wants the Senate to control politics. He adds about 300 members, gives senators the juries in the courts, and fixes the ages and order in which offices can be held. The tribunes, who speak for the common people, may no longer propose laws freely, and a tribune may hold no other office afterwards. He ends the sale of cheap grain in Rome.',
        'Tens of thousands of his soldiers are settled on confiscated land, Pompeii’s among it. He also frees 10,000 people who had been enslaved by proscribed men, and they become citizens bound to him. Then he gives up the dictatorship, serves as consul in 80 BCE and retires to the Bay of Naples.',
      ],
      short:
        'Sulla becomes dictator with no time limit. He enlarges the Senate, gives it control of the courts and takes most powers from the tribunes, who speak for the common people. Tens of thousands of his soldiers are settled on confiscated land. He then gives up the office, serves as consul in 80 BCE and retires to the Bay of Naples.',
      uncertain:
        'Historians date the end of the dictatorship between late 81 and 79 BCE. Appian writes of 120,000 settled soldiers, and modern estimates are lower.',
      picture: {
        file: '09780 - Rome - Roman Forum (3505061312).jpg',
        caption:
          'The Tabularium, the long stone building with arches behind the columns of the Forum. It was begun in Sulla’s time and finished after his death. The upper floors are much later.',
        alt: 'Tall ancient columns in front of a massive building whose lower part is of dark stone with arched openings.',
      },
      reading: ['Constitutional reforms of Sulla', 'Roman dictator', 'Tribune of the plebs'],
      places: ['rome', 'pompeii', 'faesulae', 'puteoli'],
    },
    {
      title: 'What Sulla’s laws left',
      when: bc(78, 0.5),
      date: '78 to 70 BCE',
      bounds: [-9.5, 35.5, 19, 47],
      long: [
        'Sulla dies in 78 BCE and is given a vast funeral in Rome. His epitaph, by his own hand, says that no friend had outdone him in kindness and no enemy in harm.',
        'The same year the consul Lepidus takes up the cause of people who have lost their land and marches on Rome with an army, as Sulla had. He is defeated. In Spain, Sertorius, an officer of the other side, holds out with the support of local peoples until his own officers murder him.',
        'Pompey, who fights in both wars, holds one command after another without the offices Sulla’s law requires. In 70 BCE he and Crassus are consuls, and restore the tribunes’ powers. The sons of the proscribed wait until 49 BCE for theirs. By then Gaius Julius Caesar, whom Sulla had once ordered to divorce Cinna’s daughter, has marched on Rome too.',
      ],
      short:
        'Sulla dies in 78 BCE. That year the consul Lepidus marches on Rome with an army, as Sulla had, and is defeated. In Spain Sertorius, an opponent of Sulla, holds out for years. In 70 BCE Pompey and Crassus, who had fought for Sulla, restore the tribunes’ powers. In 49 BCE Julius Caesar marches on Rome as well.',
      picture: {
        file: '(Venice) Pompey the Great, Museo Archeologico Nazionale.jpg',
        caption: 'Pompey, in a Roman portrait now in Venice.',
        alt: 'Marble head of a broad-faced man with a lock of hair rising from his forehead.',
      },
      reading: [
        'Sulla',
        'Sertorian War',
        'Marcus Aemilius Lepidus (consul 78 BC)',
        'Julius Caesar',
      ],
      places: ['rome', 'puteoli', 'faesulae', 'osca'],
    },
  ],
}
