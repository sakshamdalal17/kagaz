import type { Block, DocMeta, Section } from '../types';

const b = (type: Block['type'], text: string): Block => ({ type, text });

export function buildDemoDocs(now = Date.now()): DocMeta[] {
  const bookSections: Section[] = [
    {
      id: 'noticing-1',
      title: 'The Practice of Paying Attention',
      blocks: [
        b('kicker', 'Chapter One'),
        b('h1', 'The Practice of Paying Attention'),
        b(
          'p',
          'Most mornings begin the same way. A cup is set down on the table, a window is opened, and somewhere between the first sip and the first message, the day quietly decides what we will notice. The trouble is that we rarely get a vote. Our eyes are pulled toward whatever is loudest, brightest, or newest, and the rest of the world — the patient, prosaic world of ordinary things — waits for us to look back.',
        ),
        b(
          'p',
          'I used to think attention was a kind of talent, something certain people were born with. Then I spent a winter trying to prove otherwise. Every morning I sat by my window for ten minutes and wrote down what I could see. On the first day I managed three sentences. By the third week, the window had become inexhaustible: the grain in the wooden sill, the way steam from the kettle leaned toward the cold glass, the small drama of a sparrow claiming a ledge.',
        ),
        b(
          'p',
          'There is a particular pleasure in noticing what nobody expects you to notice. It feels like finding a hidden note in the margins of a printed page. The essayist Henry Ward Beecher once said that a newspaper is a lesson in reading between the lines — that the truly interesting story is often the one the writer did not intend to tell. The same is true of a street, a kitchen, a face you have known for years.',
        ),
        b('quote', 'Attention is the rarest and purest form of generosity.'),
        b(
          'p',
          'To notice something is to admit that it matters. This is why the practice can feel strangely tender. When you describe a person’s hands as they talk, or the particular slant of afternoon light on a wall, you are making a small argument against the idea that only grand events deserve our focus. The ordinary is not a rehearsal for life. It is the performance itself.',
        ),
        b(
          'p',
          'If this sounds overly solemn, consider how often our finest hours arrive by accident. A wrong turn reveals a bookshop. A delayed train introduces a stranger who becomes a friend. We call such moments serendipity and treat them as luck, but they require a certain posture: eyes up, ears open, schedule loose enough to be interrupted. The glass is not always half full, but it is usually more interesting than we assumed.',
        ),
        b(
          'p',
          'So begin small. Choose one ordinary corner of your day and give it your full and undivided curiosity. Write down five things you would otherwise have missed. You may find that nothing has changed, and that everything has. The world is not stingy with its wonders; it is only waiting for us to stop rushing past them.',
        ),
      ],
    },
    {
      id: 'noticing-2',
      title: 'A Brief History of Small Things',
      blocks: [
        b('kicker', 'Chapter Two'),
        b('h1', 'A Brief History of Small Things'),
        b(
          'p',
          'Every large idea eventually becomes a small object. A philosophy of memory turns into a notebook with a rubber band around it. A theory of light becomes a button, four holes, a bit of shell. The history of small things is the history of human attention made portable, and it is written all over the objects we no longer bother to see.',
        ),
        b(
          'p',
          'Take the paper clip. It was patented in 1899 by a Norwegian inventor with a genius for patient problem-solving, and it has scarcely changed since. It holds pages, repairs spectacles, becomes a makeshift bookmark, a tiny screwdriver, a toothpick, the quiet hero of a hundred office emergencies. It is a masterclass in doing one modest thing well, and it has outlasted any number of grander contraptions that once promised to change everything.',
        ),
        b(
          'p',
          'Then there is the pencil. A pencil is a small compromise with error. It invites you to write something you might later regret, and then hands you an eraser. Its graphite is a palimpsest in miniature: a sentence disappears, and beneath it the faint pressure of the old sentence remains, a ghost that the next reader can feel with their fingertips. We like to think of our lives as ink, but most of us are living in pencil.',
        ),
        b('quote', 'The ordinary object is a promise that the world can be understood, one small piece at a time.'),
        b(
          'p',
          'In my grandmother’s kitchen there was a tin box of recipe cards, each one annotated in a different hand. The cards were splattered and softened at the corners. The recipes themselves were unremarkable — a lentil soup, a rice pudding, a cake that sometimes failed. What made the box valuable was the accumulation of attention: the corrections, the dates, the note that says simply, “More salt than you think.”',
        ),
        b(
          'p',
          'We tend to believe that meaning lives in big events, but meaning is mostly stored in small things. A chipped mug is a biography. A worn step records everyone who ever climbed it. A postcard on the fridge is a small act of defiance against forgetting. If you want to know what a person truly values, do not ask them what they would save from a fire. Ask them what they keep on the table beside their bed.',
        ),
        b(
          'p',
          'The history of small things is not a lesser history. It is the history that holds still long enough to be seen. The next time your eye passes over a button, a key, a receipt used as a bookmark, slow down. You are looking at the residue of someone’s decisions — and at a clue to how the large world was assembled, stitch by stitch, from what was close at hand.',
        ),
      ],
    },
    {
      id: 'noticing-3',
      title: 'On Keeping a Notebook',
      blocks: [
        b('kicker', 'Chapter Three'),
        b('h1', 'On Keeping a Notebook'),
        b(
          'p',
          'I have kept notebooks since I was seventeen, which is to say I have kept dozens of them and finished almost none. They live in a drawer like a colony of shy animals: marbled covers, cloth covers, covers that have lost their corners. Each one begins with great resolve. Each one ends, forty or fifty pages in, with a half-written list and a sudden silence.',
        ),
        b(
          'p',
          'For a long time I thought this made me a failure. Then I read that the philosopher’s commonplace books were never meant to be finished either. A notebook is not a monument. It is a conversation with your future self, and conversations do not require a conclusion. You write down a line from a book, an overheard remark, the color of a bus at dusk. Years later the note finds you again, and you remember the afternoon that produced it.',
        ),
        b(
          'p',
          'The painter’s sketchbook works the same way. Nobody expects each page to be a masterpiece; the point is to keep the hand moving and the eye awake. My own rule is simple: date every entry, never write more than a page, and do not go back to tidy things up. Tidying is how a notebook dies. A crossed-out word is a small fossil, and fossils are what make a record honest.',
        ),
        b('quote', 'A notebook is a place to put the world down for a moment, so that you can look at it more closely.'),
        b(
          'p',
          'Some days the entry is only a single word. “Rain.” “Saffron.” “The way the dog waited by the gate.” I used to wonder whether such fragments counted. Now I think they are the best part. A single word can hold an entire afternoon the way a seed holds a tree, and reading it back years later releases the whole scene, unbidden and intact.',
        ),
        b(
          'p',
          'If you have never kept one, start with something smaller than a diary. A pocket notebook, a few lines a day, no audience. Remember that the purpose is not to record your life accurately — memory would object, and besides, the truth is mostly made up as we go along. The purpose is to notice that you were here, and that the light fell a certain way, and that for a moment you were paying attention.',
        ),
      ],
    },
    {
      id: 'noticing-4',
      title: 'The Quiet Art of Wandering',
      blocks: [
        b('kicker', 'Chapter Four'),
        b('h1', 'The Quiet Art of Wandering'),
        b(
          'p',
          'There is a kind of walking that has no destination. You leave the house without a plan, turn left because the street looks shadier, stop because a cat is sitting in a doorway with the patience of a small sphinx. An hour disappears. You come home with nothing to show for it and everything to show for it.',
        ),
        b(
          'p',
          'The French have a word for the person who does this: flâneur, a stroller, an idler with open eyes. The word has a whiff of the nineteenth century about it, but the practice is older than cities and cheaper than therapy. To wander is to let the world set the agenda for a while. It is a holiday from wanting things, from getting somewhere, from being someone in particular.',
        ),
        b(
          'p',
          'Wandering teaches a particular lesson about time. A familiar route walked at speed is short; the same route walked slowly becomes long, layered, almost novelistic. You notice that the tailor’s window has changed its display, that a new mural has appeared behind the bus shelter, that the bakery smells of cardamom on Thursdays. The map in your head grows richer, and with it your sense of belonging to a place.',
        ),
        b('quote', 'Not all those who wander are lost — and not all who are lost would rather be found.'),
        b(
          'p',
          'Of course, wandering is not only for cobbled streets and holidays. You can wander through a library, following one author’s footnote to another book entirely. You can wander through a conversation, letting an aside become the main road. You can wander through your own neighborhood with the deliberate ignorance of a tourist, asking questions you thought you had already answered.',
        ),
        b(
          'p',
          'The opposite of wandering is not arriving. The opposite of wandering is rushing past your own life with your eyes fixed on the next thing. So leave the map at home now and then. Let the afternoon surprise you. The longest way round, as the old saying goes, is often the shortest way home — and it is almost always the more interesting one.',
        ),
      ],
    },
  ];

  const demoBook: DocMeta = {
    id: 'demo-art-of-noticing',
    title: 'The Art of Noticing Small Things',
    author: 'Mira Sen',
    kind: 'book',
    format: 'text',
    createdAt: now - 1000 * 60 * 60 * 24 * 6,
    lastOpenedAt: now - 1000 * 60 * 60 * 3,
    paper: 'handmade',
    cover: 'forest',
    favorite: true,
    isDemo: true,
    description: 'Four gentle essays on attention, memory, and ordinary wonder.',
    sections: bookSections,
    progress: 0.2,
    anchor: { sectionIndex: 1, blockIndex: 0, charOffset: 0 },
  };

  const paperSections: Section[] = [
    {
      id: 'ledger-1',
      title: 'The Slow Return of the Neighborhood Library',
      blocks: [
        b('masthead', 'The Sunday Ledger'),
        b('kicker', 'WEEKEND EDITION  ·  VOL. XII  ·  NO. 34'),
        b('divider', ''),
        b('kicker', 'CITY & CULTURE'),
        b('h1', 'The Slow Return of the Neighborhood Library'),
        b('byline', 'By Ananya Rao  ·  Photographs by Dev Malhotra'),
        b(
          'lead',
          'On a rainy Tuesday morning, the reading room on Mint Street is nearly full. A retired schoolteacher corrects crossword puzzles by the window. Two teenagers share a table and a single pair of earphones. Somewhere upstairs, a toddler is being introduced to the concept of a quiet voice.',
        ),
        b(
          'p',
          'Five years ago, this building closed for repairs and most neighbors assumed it would never reopen. The roof leaked, the card catalogue was water-damaged, and the local council had other priorities. What brought it back was not a grand donation but a persistent group of residents who catalogued every book by hand and held their meetings on the library steps.',
        ),
        b(
          'p',
          '“People think a library is a building full of books,” says head librarian Farah Qureshi. “It is really a building full of people who are curious about something. The books are simply how we keep up with them.” Under her stewardship, membership has doubled. The most popular section is not fiction but a shelf of repair manuals donated by a retired mechanic.',
        ),
        b('quote', 'A library is a building full of people who are curious about something.'),
        b('h2', 'More Than a Reading Room'),
        b(
          'p',
          'Across the city, similar small revivals are underway. Community reading rooms are hosting language exchanges, sewing circles, and evening classes in everything from tax paperwork to Urdu poetry. Their budgets are modest, their opening hours are unpredictable, and their waiting lists keep growing — a reminder that in a nutshell, what people are looking for is not just information but a place to be together while they look for it.',
        ),
        b(
          'p',
          'The council has promised to fund a full restoration next year, but Qureshi is not waiting. Every Saturday, volunteers sort donated books and repair torn spines with archival tape. Anyone who stays past noon is invited to lunch, which is usually dal and rice cooked on a hot plate behind the counter. Nobody seems to mind the informality. In fact, it may be the whole point.',
        ),
      ],
    },
    {
      id: 'ledger-2',
      title: 'Why We Still Keep Paper Diaries',
      blocks: [
        b('kicker', 'THE HOME PAGE'),
        b('h1', 'Why We Still Keep Paper Diaries'),
        b('byline', 'By Meera Iyer'),
        b(
          'p',
          'In an age when every phone can record a thought in seconds, the paper diary should be obsolete. Yet stationery shops report a quiet boom, and the most dedicated diarists are often the same people who work in technology. Their reasons are practical, sentimental, and occasionally profound.',
        ),
        b(
          'p',
          'For Rohan, a software engineer, the appeal is that a notebook cannot notify him. “Everything on my screen is designed to pull me somewhere else,” he says. “When I write on paper, the only thing in front of me is the page. It is the one part of my day that does not try to sell me something.”',
        ),
        b(
          'p',
          'Researchers who study memory note that writing by hand slows us down. That slowness leaves a deeper trace. A diary is not merely a record of what happened; the act of composing it becomes part of what happened. The pressure of the pen, the strike-through, the coffee ring on a Tuesday entry — all of it testifies that a particular afternoon was lived, not merely logged.',
        ),
        b('quote', 'A diary is not a record of what happened. The writing becomes part of what happened.'),
        b('h2', 'The Rules Are Simple'),
        b(
          'p',
          'New diarists often ask how much they should write. The answer from veterans is unanimous: less than you think. Three lines are enough. A single sentence is enough. Missing a day is not a crisis, and buying a fancier notebook is not a strategy. The only real requirement is to keep the notebook somewhere you will see it — which is why so many diaries live on kitchen tables and bedside shelves, exactly where their authors need them most.',
        ),
      ],
    },
    {
      id: 'ledger-3',
      title: 'A Walk Through the Old Market',
      blocks: [
        b('kicker', 'NEIGHBORHOODS'),
        b('h1', 'A Walk Through the Old Market'),
        b('byline', 'By Kabir Mehta'),
        b(
          'p',
          'The old market wakes before the sun does. By five, the flower sellers have arranged marigolds in pyramids, the tea stalls have set out their steel glasses, and the first buses are exhaling into the blue morning. Walk through it slowly enough and the market begins to feel like a library in which every stall is a different book.',
        ),
        b(
          'p',
          'At the spice stall, pyramids of turmeric and red chilli rise beside jars of cardamom. The owner, who has stood here for thirty-one years, can tell a customer’s region by the way they ask for mustard seeds. At the stationer’s next door, the shelves are stacked with notebooks in every paper shade, their spines waiting for a first line.',
        ),
        b(
          'p',
          'The market has changed, of course. Delivery apps take a share of the trade, and rents are rising. But the rituals survive: the shared bench, the borrowed lighter, the argument about the best tea in the lane that nobody wants to win. To spend an hour here is to remember that a city is not its skyline. It is the sum of its small, repeated kindnesses.',
        ),
        b('caption', 'The flower lane at 5:40 a.m., before the first rush of customers.'),
      ],
    },
  ];

  const demoPaper: DocMeta = {
    id: 'demo-sunday-ledger',
    title: 'The Sunday Ledger',
    author: 'Weekend Desk',
    kind: 'newspaper',
    format: 'text',
    createdAt: now - 1000 * 60 * 60 * 24 * 2,
    lastOpenedAt: now - 1000 * 60 * 60 * 26,
    paper: 'newsprint',
    cover: 'ledger',
    isDemo: true,
    description: 'A weekend edition on libraries, paper diaries, and the old market.',
    sections: paperSections,
    progress: 0,
  };

  const notesSections: Section[] = [
    {
      id: 'balcony-1',
      title: 'Tuesday — The Neem Tree',
      blocks: [
        b('h2', 'Tuesday — The Neem Tree'),
        b(
          'p',
          'The neem tree outside the balcony has started dropping its small yellow-green fruit onto the awning. Each one lands with a soft tap, like someone knocking politely to be let in. The crows have noticed. They arrive at six, quarrel for ten minutes, and then sit in a row along the parapet as if posing for a portrait.',
        ),
        b(
          'p',
          'I have been reading on the balcony after dinner, one chapter at a time. Tonight the air smelled of wet dust and jasmine from the courtyard. It is easy to believe, sitting there, that nothing important is happening anywhere else in the world. Perhaps that is what makes a balcony so valuable: it is a small stage on which the day is allowed to become ordinary again.',
        ),
        b('caption', 'Things noticed: four crows, one squirrel, a scooter that would not start, the moon very thin above the water tank.'),
      ],
    },
    {
      id: 'balcony-2',
      title: 'Thursday — A Recipe for Lemon Rice',
      blocks: [
        b('h2', 'Thursday — A Recipe for Lemon Rice'),
        b(
          'p',
          'Cooked rice from yesterday, a spoon of oil, mustard seeds until they pop, curry leaves, peanuts, turmeric, and more lemon than feels reasonable. My mother measures nothing. When I asked her for the recipe she said, “Until it smells right.” I have decided this is not evasive but precise.',
        ),
        b(
          'p',
          'The trick, apparently, is to warm the lemon juice only at the very end and to turn off the flame before it gets bitter. This seems like a useful rule for other things too: add what sharpens the flavor last, and do not let it cook so long that it turns sour. I am writing it down here so that future me, standing hungry at a stove, remembers.',
        ),
      ],
    },
    {
      id: 'balcony-3',
      title: 'Saturday — Rain, Finally',
      blocks: [
        b('h2', 'Saturday — Rain, Finally'),
        b(
          'p',
          'It rained at four. I know because the crows went silent first, then the street filled with the smell of hot pavement drinking. Children ran out before the shower had properly begun, and their mothers shouted from doorways, and nobody went back inside.',
        ),
        b(
          'p',
          'I stood under the awning with my notebook held against my chest. A sentence I had been trying to write all week finally arrived, fully formed, the way a bus arrives when you have stopped checking the timetable. I did not run for a pen. Some sentences visit only to show that they exist.',
        ),
        b('p', 'Note to self: leave the notebook open on the table. Let the page wait. It is more patient than I am.'),
      ],
    },
    {
      id: 'balcony-4',
      title: 'Sunday — Small Inventory',
      blocks: [
        b('h2', 'Sunday — Small Inventory'),
        b(
          'p',
          'One blue mug with a chip on the rim. Two library books, one overdue. A postcard from a friend who still believes in sending postcards. Three pressed neem leaves. A key whose door I can no longer remember. A receipt used as a bookmark, which is to say a bookmark pretending to be a receipt.',
        ),
        b(
          'p',
          'This is the whole list. It does not look like much when written down, and yet these are the objects that make up a week. If you want to know a person, do not ask them about the important things. Ask them what is on the table beside their bed, and wait for the pause before they answer.',
        ),
      ],
    },
  ];

  const demoNotes: DocMeta = {
    id: 'demo-balcony-notes',
    title: 'Field Notes from a Balcony',
    author: 'Kabir Mehta',
    kind: 'note',
    format: 'text',
    createdAt: now - 1000 * 60 * 60 * 24 * 4,
    lastOpenedAt: now - 1000 * 60 * 60 * 24 * 3,
    paper: 'ruled',
    cover: 'mustard',
    isDemo: true,
    description: 'Four small entries on crows, lemon rice, rain, and an open notebook.',
    sections: notesSections,
    progress: 0,
  };

  return [demoBook, demoPaper, demoNotes];
}
