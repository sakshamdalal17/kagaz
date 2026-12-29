import type { Sense, VocabSource, VocabType } from '../types';
import { countWords, normalizeTerm, stripHtml } from './utils';

export interface LookupResult {
  term: string;
  normalized: string;
  type: VocabType;
  phonetic?: string;
  senses: Sense[];
  meaning: string;
  source: VocabSource;
  sourceUrl?: string;
  found: boolean;
}

const LOCAL_IDIOMS: Record<string, string> = {
  'break the ice': 'To say or do something that eases tension and gets a conversation started.',
  'piece of cake': 'Something very easy to do.',
  'once in a blue moon': 'Very rarely; almost never.',
  'spill the beans': 'To reveal a secret, often by accident.',
  'under the weather': 'Feeling slightly ill or not at your best.',
  'hit the nail on the head': 'To describe or identify something exactly right.',
  'bite the bullet': 'To accept something difficult or unpleasant because it cannot be avoided.',
  'let the cat out of the bag': 'To reveal a secret that was meant to be kept.',
  'burn the midnight oil': 'To work or study late into the night.',
  'a blessing in disguise': 'Something that seems bad at first but turns out to be beneficial.',
  'the ball is in your court': 'It is now your turn to act or make a decision.',
  'better late than never': 'It is better to do something late than not at all.',
  'cost an arm and a leg': 'To be extremely expensive.',
  'cut corners': 'To do something in the cheapest or easiest way, often lowering quality.',
  'hit the sack': 'To go to bed.',
  'miss the boat': 'To lose an opportunity by acting too late.',
  'on cloud nine': 'Extremely happy and excited.',
  'pull someone’s leg': 'To tease or joke with someone.',
  "pull someone's leg": 'To tease or joke with someone.',
  'sit on the fence': 'To avoid choosing a side in an argument or decision.',
  'through thick and thin': 'Through both good times and difficult times, without giving up.',
  'time flies': 'Time seems to pass very quickly.',
  'wrap your head around': 'To manage to understand something complicated or surprising.',
  'read between the lines': 'To understand a hidden or implied meaning that is not stated directly.',
  'turn over a new leaf': 'To make a fresh start and change your behavior for the better.',
  'in a nutshell': 'In a few words; briefly and simply.',
  'beat around the bush': 'To avoid coming to the main point; to speak indirectly.',
  'call it a day': 'To stop working or doing something for the day because you have done enough.',
  'get out of hand': 'To become difficult or impossible to control.',
  'go the extra mile': 'To make a special effort beyond what is expected.',
  'hang in there': 'To remain patient and keep going through a difficult time.',
  'jump on the bandwagon': 'To join an activity or trend that has recently become popular.',
  'keep your chin up': 'To stay cheerful and hopeful during a difficult time.',
  'make a long story short': 'To skip the details and come straight to the point.',
  'no pain, no gain': 'Nothing worthwhile can be achieved without effort or difficulty.',
  'out of the blue': 'Suddenly and unexpectedly.',
  'see eye to eye': 'To agree fully with someone.',
  'the last straw': 'The final small problem that makes a difficult situation unbearable.',
  'think outside the box': 'To think creatively and consider unusual ideas.',
  'up in the air': 'Uncertain and not yet decided.',
  'when it rains, it pours': 'When one bad thing happens, many bad things tend to happen at once.',
  "you can't judge a book by its cover": 'You should not form an opinion about someone or something based only on outward appearance.',
  'the longest way round is the shortest way home': 'Sometimes a slower, more indirect route is actually easier or wiser than the direct one.',
  'every cloud has a silver lining': 'Every difficult situation has some hopeful or positive aspect.',
  'practice makes perfect': 'Doing something repeatedly is the way to become good at it.',
  'actions speak louder than words': 'What people do is more revealing than what they say.',
  'the calm before the storm': 'A quiet period that comes just before a time of trouble or busy activity.',
  'a picture is worth a thousand words': 'An image can convey an idea more powerfully than a long description.',
  'add fuel to the fire': 'To make a bad situation or argument even worse.',
  'back to square one': 'Back to the starting point after a failure or setback.',
  'beat the clock': 'To finish something before a deadline.',
  'by the book': 'Strictly following the rules.',
  'every now and then': 'Occasionally; from time to time.',
  'face the music': 'To accept the unpleasant consequences of your actions.',
  'give someone the benefit of the doubt': 'To trust someone or believe them when you are not certain.',
  'in the same boat': 'In the same difficult situation as other people.',
  'it takes two to tango': 'Both people involved in a situation share responsibility for it.',
  'leave no stone unturned': 'To try every possible way of finding or achieving something.',
  'off the beaten track': 'Away from the usual or popular routes; unusual.',
  'on the same page': 'In agreement about what is happening or what should be done.',
  'play it by ear': 'To decide what to do as a situation develops rather than planning ahead.',
  'raise the bar': 'To set a higher standard than before.',
  'the tip of the iceberg': 'A small visible part of a much larger problem or situation.',
  'throw in the towel': 'To admit defeat and stop trying.',
  'turn a blind eye': 'To deliberately ignore something wrong or unpleasant.',
  'walk on eggshells': 'To act very carefully to avoid upsetting someone.',
  'weather the storm': 'To survive a difficult period and come through it.',
  'words fail me': 'Used to say that you are unable to express how you feel.',
  'a stitch in time saves nine': 'Dealing with a small problem early prevents it from becoming much bigger.',
  'the early bird catches the worm': 'People who act early have the best chance of success.',
  'curiosity killed the cat': 'Being too inquisitive can lead to trouble.',
  'necessity is the mother of invention': 'Difficult situations force people to find creative solutions.',
  'where there is a will, there is a way': 'Determination makes it possible to achieve difficult things.',
  'rome was not built in a day': 'Important things take a long time to complete.',
  'the pen is mightier than the sword': 'Writing and ideas can influence people more than violence.',
};

const LOCAL_WORDS: Record<string, string> = {
  serendipity: 'The luck of finding something valuable or delightful when you were not looking for it.',
  prosaic: 'Ordinary, dull, or lacking imagination; concerned with everyday things.',
  palimpsest: 'Something reused or altered but still bearing visible traces of its earlier form.',
  flâneur: 'A person who strolls through a city with no fixed purpose, observing its life with curiosity.',
  mundane: 'Ordinary, everyday, and therefore often overlooked.',
  ephemeral: 'Lasting for only a very short time.',
  lucid: 'Clear, easy to understand; thinking clearly.',
  respite: 'A short period of rest or relief from something difficult.',
  nostalgia: 'A sentimental longing for a time or place in the past.',
  solitude: 'The state of being alone, often calmly and by choice.',
  meander: 'To follow a winding course; to wander without a fixed destination.',
  reverie: 'A state of pleasant, dreamy thought; being lost in one’s own mind.',
  taciturn: 'Habitually quiet; saying very little.',
  luminous: 'Giving off light; bright, clear, or inspiring.',
  wistful: 'Having a gentle, slightly sad longing for something lost or out of reach.',
  meticulous: 'Very careful and precise about small details.',
  candid: 'Honest and direct, even when the truth is uncomfortable.',
  ponder: 'To think about something carefully, especially before deciding.',
  linger: 'To stay somewhere longer than expected, reluctant to leave.',
  unravel: 'To undo something woven; to solve or explain a mystery.',
  solace: 'Comfort in a time of sadness or disappointment.',
  fleeting: 'Passing quickly; lasting only a moment.',
  palpable: 'So strong that it seems almost able to be touched; clearly noticeable.',
  eloquent: 'Fluent, vivid, and persuasive in speaking or writing.',
  humble: 'Modest about one’s own importance; simple and unpretentious.',
  inexhaustible: 'So plentiful or deep that it seems impossible to use up.',
  commonplace: 'Ordinary and unremarkable; happening often.',
  accumulation: 'The steady gathering of things over time.',
  residue: 'The small amount that remains after something is gone.',
  momentary: 'Lasting only a very short time.',
  unhurried: 'Relaxed and calm; not rushed.',
};

async function fetchJson(url: string, timeoutMs = 6000): Promise<unknown | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    return (await res.json()) as unknown;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function prettyPos(pos?: string): string | undefined {
  if (!pos) return undefined;
  return pos.replace(/_/g, ' ').trim().toLowerCase();
}

function trimDefinition(s: string, max = 320): string {
  const clean = stripHtml(s).replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

function dedupeSenses(senses: Sense[], limit = 3): Sense[] {
  const seen = new Set<string>();
  const out: Sense[] = [];
  for (const s of senses) {
    const definition = trimDefinition(s.definition);
    if (!definition) continue;
    const key = `${s.pos || ''}|${definition.toLowerCase().slice(0, 80)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ pos: prettyPos(s.pos), definition, example: s.example ? trimDefinition(s.example, 200) : undefined });
    if (out.length >= limit) break;
  }
  return out;
}

interface DictApiEntry {
  word?: string;
  phonetic?: string;
  phonetics?: Array<{ text?: string }>;
  meanings?: Array<{
    partOfSpeech?: string;
    definitions?: Array<{ definition?: string; example?: string }>;
  }>;
}

async function lookupDictionaryApi(term: string): Promise<Omit<LookupResult, 'context'> | null> {
  const data = await fetchJson(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(term)}`);
  if (!Array.isArray(data) || data.length === 0) return null;
  const entries = data as DictApiEntry[];
  // Homographs like "windows" come back with an obscure meaning first
  // ("chaff from grain") ahead of the everyday one. Lead with the richest
  // meaning group (and richest entry) so the most familiar sense is shown first.
  const defCount = (meanings: DictApiEntry['meanings']) =>
    (meanings || []).reduce((sum, m) => sum + (m.definitions?.length || 0), 0);
  entries.sort((a, b) => defCount(b.meanings) - defCount(a.meanings));
  const senses: Sense[] = [];
  let phonetic: string | undefined;
  for (const entry of entries) {
    if (!phonetic) phonetic = entry.phonetic || entry.phonetics?.find((p) => p.text)?.text;
    const meanings = [...(entry.meanings || [])].sort(
      (a, b) => (b.definitions?.length || 0) - (a.definitions?.length || 0),
    );
    for (const meaning of meanings) {
      for (const def of meaning.definitions || []) {
        if (def.definition) {
          senses.push({ pos: meaning.partOfSpeech, definition: def.definition, example: def.example });
        }
        if (senses.length >= 12) break;
      }
      if (senses.length >= 12) break;
    }
    if (senses.length >= 12) break;
  }
  const cleaned = dedupeSenses(senses, 3);
  if (!cleaned.length) return null;
  const posText = (cleaned[0].pos || '').toLowerCase();
  const multi = countWords(term) > 1;
  const type: VocabType = posText.includes('idiom') ? 'idiom' : multi ? 'phrase' : 'word';
  return {
    term,
    normalized: normalizeTerm(term),
    type,
    phonetic,
    senses: cleaned,
    meaning: cleaned[0].definition,
    source: 'dictionaryapi',
    sourceUrl: `https://www.dictionaryapi.dev/`,
    found: true,
  };
}

interface WiktionaryDef {
  definition?: string;
  parsedExamples?: Array<{ example?: string }>;
  examples?: string[];
}
interface WiktionaryGroup {
  partOfSpeech?: string;
  language?: string;
  definitions?: WiktionaryDef[];
}

async function lookupWiktionary(term: string): Promise<Omit<LookupResult, 'context'> | null> {
  const data = await fetchJson(
    `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(term)}?redirect=true`,
  );
  if (!data || typeof data !== 'object') return null;
  const en = (data as { en?: WiktionaryGroup[] }).en;
  if (!Array.isArray(en) || !en.length) return null;
  const senses: Sense[] = [];
  let isIdiom = false;
  for (const group of en) {
    const pos = (group.partOfSpeech || '').toLowerCase();
    if (pos.includes('idiom')) isIdiom = true;
    for (const def of group.definitions || []) {
      if (!def.definition) continue;
      const example = def.parsedExamples?.[0]?.example || def.examples?.[0];
      senses.push({ pos: group.partOfSpeech, definition: def.definition, example });
      if (senses.length >= 14) break;
    }
  }
  const cleaned = dedupeSenses(senses, 3);
  if (!cleaned.length) return null;
  const multi = countWords(term) > 1;
  const type: VocabType = isIdiom ? 'idiom' : multi ? 'phrase' : 'word';
  return {
    term,
    normalized: normalizeTerm(term),
    type,
    senses: cleaned,
    meaning: cleaned[0].definition,
    source: 'wiktionary',
    sourceUrl: `https://en.wiktionary.org/wiki/${encodeURIComponent(term.replace(/ /g, '_'))}`,
    found: true,
  };
}

function localLookup(term: string, normalized: string): Omit<LookupResult, 'context'> | null {
  if (LOCAL_IDIOMS[normalized]) {
    return {
      term,
      normalized,
      type: 'idiom',
      senses: [{ pos: 'idiom', definition: LOCAL_IDIOMS[normalized] }],
      meaning: LOCAL_IDIOMS[normalized],
      source: 'local',
      found: true,
    };
  }
  const unaccented = normalized.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const wordDef = LOCAL_WORDS[normalized] || LOCAL_WORDS[unaccented];
  if (wordDef) {
    return {
      term,
      normalized,
      type: 'word',
      senses: [{ pos: 'definition', definition: wordDef }],
      meaning: wordDef,
      source: 'local',
      found: true,
    };
  }
  return null;
}

/**
 * Fully automatic meaning lookup:
 * 1. curated idioms and offline words
 * 2. Free Dictionary API (rich senses + phonetics)
 * 3. Wiktionary (great coverage for phrases and idioms)
 * 4. honest contextual fallback — the entry is still saved with the reader's sentence.
 */
export async function lookupTerm(rawTerm: string): Promise<LookupResult> {
  const term = rawTerm.replace(/\s+/g, ' ').trim();
  const normalized = normalizeTerm(term);
  if (!normalized) {
    return {
      term,
      normalized: '',
      type: 'phrase',
      senses: [],
      meaning: 'Nothing readable was selected.',
      source: 'context',
      found: false,
    };
  }
  const wordCount = countWords(normalized);
  const multi = wordCount > 1;

  // Long selections are almost always a whole sentence or paragraph, not a word to
  // define. Skip the dictionary requests and keep the selection as a contextual note.
  if (wordCount > 14 || normalized.length > 110) {
    return {
      term,
      normalized,
      type: 'phrase',
      senses: [],
      meaning:
        'This selection is a longer passage, so it is saved as a note with the words around it rather than as a dictionary entry.',
      source: 'context',
      found: false,
    };
  }

  const local = localLookup(term, normalized);

  // Curated idioms are authoritative and instant.
  if (local && local.type === 'idiom') return { ...local, term, normalized };

  const variants = [normalized];
  if (multi && /^to\s+/.test(normalized)) variants.push(normalized.replace(/^to\s+/, ''));
  if (normalized.includes('-')) variants.push(normalized.replace(/-/g, ' '));

  // For single words, try the dictionary API first, then Wiktionary.
  let best: Omit<LookupResult, 'context'> | null = null;
  for (const variant of variants) {
    const dict = await lookupDictionaryApi(variant);
    if (dict) {
      best = { ...dict, term, normalized };
      break;
    }
  }
  if (!best) {
    for (const variant of variants) {
      const wiki = await lookupWiktionary(variant);
      if (wiki) {
        best = { ...wiki, term, normalized };
        break;
      }
    }
  }
  if (best) {
    // Prefer a local word gloss if the APIs returned something oddly technical? No — APIs are richer.
    return best;
  }
  if (local) return { ...local, term, normalized };

  const fallbackMeaning = multi
    ? 'No dictionary entry was found for this phrase. It is saved here with the sentence where you highlighted it.'
    : 'No dictionary entry was found for this word. It is saved here with the sentence where you highlighted it.';
  return {
    term,
    normalized,
    type: multi ? 'phrase' : 'word',
    senses: [],
    meaning: fallbackMeaning,
    source: 'context',
    found: false,
  };
}

export const LOCAL_IDIOM_COUNT = Object.keys(LOCAL_IDIOMS).length;
