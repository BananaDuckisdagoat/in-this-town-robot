// The instructions used to write a new episode (same as the website's).
import { SHOT_TYPES, PLACES, MOODS, EFFECTS } from './shots.js';
import { PROP_NAMES, SKY_NAMES } from './world.js';
import { CUE_NAMES } from './audio.js';

// The worlds the channel films in. All of them are original designs.
export const WORLDS = {
  town: { label: 'the Town', hook: 'In this town,', about: 'A sunny blocky town: streets, houses, a park, a school, homes, a hill.',
    places: ['street', 'park', 'school', 'home', 'hill', 'flood', 'night_street'], skies: ['day', 'sunset', 'dusk', 'night', 'storm', 'indoor'],
    props: ['dog', 'cat', 'cake', 'pizza', 'phone', 'trophy', 'crown', 'ball', 'ufo', 'robot', 'rocket', 'gift', 'tv'] },
  storm_island: { label: 'Storm Island', hook: 'On this island,', about: 'A tropical battle-royale style island: palm trees, huts, loot chests, a party blimp in the sky, and a glowing purple storm wall that closes in. Players drop in, loot, and try to be the last one standing. Keep it playful: tag-style "eliminations" only (players get zapped back to the lobby), no weapons or blood.',
    places: ['island', 'storm_edge'], skies: ['island', 'storm_purple', 'sunset', 'night'],
    props: ['chest', 'blimp', 'crown', 'trophy', 'gift', 'rocket', 'ufo'] },
  blocklands: { label: 'Blocklands', hook: 'In Blocklands,', about: 'A blocky survival world made of cubes: grassy voxel hills, square sun, cube trees, a mine full of crystals, a workbench, and green "gloomers" (silly block monsters) that wander out at night.',
    places: ['blockland', 'mine', 'block_night'], skies: ['blocky', 'sunset', 'night', 'cave'],
    props: ['gloomer', 'pickaxe', 'crystal', 'workbench', 'chest', 'crown', 'gift'] },
};

export const SCHEMA = `{
 "title": "<hook phrase> <rule as a hook>",
 "rule": "<the world's one strange rule, one sentence>",
 "keywords": ["<6-12 single UPPERCASE words from the lines to highlight in captions>"],
 "youtube": {"title": "<under 70 chars, ends with #shorts>", "description": "<2 sentences + hashtags>", "tags": ["animation", ...]},
 "extras": [{"id": "BAKER", "name": "Baker Bo", "look": "cap|flattop|bun|tophat|long|bald", "shirt": "#e67e22", "voice": "male|female", "personality": "<few words>"}],
 "beats": [{
   "shot": "${SHOT_TYPES.join('|')}",
   "place": "${PLACES.join('|')}",
   "sky": "${SKY_NAMES.filter(s => s !== 'black').join('|')}",
   "weather": "none|rain|snow|storm",
   "music": "${CUE_NAMES.join('|')}",
   "fx": ["circle"],
   "prop": {"name": "${PROP_NAMES.join('|')}", "size": 1},
   "cast": [{"id": "MILO", "size": 1, "sizeTo": 2, "mood": "${MOODS.join('|')}", "effect": "${EFFECTS.join('|')}", "color": "#3ef7ff"}],
   "lines": [{"who": "MILO", "text": "..."}]
 }]
}`;
export const GUIDE = `You write scripts for "In this town" YouTube Shorts: blocky 3D cartoon stories with one strange rule, told by Milo (the narrator: a crowned shiba dog in pixel sunglasses, a black hoodie with glowing trim and a gold chain; kind, clever, a little bit of a show-off) and his best friend Kai (a kid in a purple hoodie, glasses and headphones; funny, loud, a bit dramatic). Other characters: MAYOR, MOM, TOWN (a crowd speaking together; on the island it is the other players, in Blocklands the other villagers), plus up to 3 extras you invent.
Shape of every episode (35 to 55 seconds, 12 to 18 beats, 80 to 120 spoken words total):
1. Beat 1 is a "hook" where Milo states the rule, starting with the world's hook phrase. The rule must be visual using what the engine can show (characters' size, glow, colour, floating, vanishing, freezing, spinning, weather, sky, props).
2. Show 2 or 3 funny consequences of the rule (use "talk", "wide", "indoor", "prop", "crowd").
3. Include meme moments: Kai arrives with a "run_in" saying "Huss... huss... huss..." then his line; a "react" vine-boom close-up after a shocking line; a "zoom3" dramatic zoom before a big decision; "fx": ["circle"] on a "wide" where someone walks around and around a character.
4. A problem or disaster where the rule matters ("disaster", "crowd", "hero"), solved cleverly using the rule.
5. A warm moment ("sunset") then the last beat MUST be "twist". If the ending is "continued" the twist is a cliffhanger and the end card says TO BE CONTINUED; if the ending is "end" the twist is a punchline and the end card says THE END.
Writing rules: perfect grammar and punctuation; short punchy lines (3 to 12 words); kid-friendly and kind; never name real games, brands or real people (not even in tags or keywords). Each line's "who" must be MILO, KAI, MAYOR, MOM, TOWN or an extra's id. Lines spoken by someone not in "cast" are voice-over (fine for Milo narrating). Milo has paws, not hands.
Engine notes: "size" is a scale (1 = normal, 3 = giant, 0.4 = tiny). Use "sizeTo" with effect "grow" or "shrink" to animate. "cast[0]" is the focus of the shot. "place": "home" is indoors; "flood" is the street under water; "storm_edge" shows the purple storm wall closing in; "mine" is underground (its sky is always "cave"). Keep the same sizes for a character between beats unless an effect changes them. Use "music" to fit the mood: intro for the hook, town for normal life, storm/scary for trouble, hero for the rescue, warm for the sunset, twist for the end; magic when the rule triggers. The genre's own soundtrack and colour look are added automatically.
Reply with ONLY the JSON object, no other text. Format:
`;
// idea: a string (website, manual idea) or an object from the brain (title, rule, premise, twist, world, genre, ending, series).
export function buildPrompt(pastRules, idea, o = {}) {
  const w = WORLDS[o.world || idea?.world] || WORLDS.town;
  let p = GUIDE + SCHEMA + `\n\nWORLD: ${w.label}. ${w.about}\nThe title and Milo's first line start with "${w.hook}". Use ONLY these places: ${w.places.join(', ')}. Skies: ${w.skies.join(', ')}. Props that fit: ${w.props.join(', ')}.`;
  p += `\nRules already used (do NOT repeat these): ${JSON.stringify(pastRules.slice(-40))}.`;
  if (idea && typeof idea === 'object') {
    p += `\nWrite THIS idea: ${JSON.stringify({ title: idea.title, rule: idea.rule, premise: idea.premise, twist: idea.twist, visual: idea.visual })}.`;
    if (idea.genre) p += `\nGenre: ${idea.genre}.`;
    p += `\nEnding: "${idea.ending || 'continued'}".`;
    if (idea.series) p += idea.series.new ? `\nThis is Part 1 of a ${idea.series.of}-part series called "${idea.series.name || idea.seriesName}". Do not say "Part 1" in the lines.`
      : `\nThis is Part ${idea.series.part} of ${idea.series.of} of the series "${idea.series.name}". Story so far: ${idea.series.recap} Start with a one-line recap ("Last time, ...") right after the hook.`;
  } else p += idea ? `\nIdea for this episode: ${JSON.stringify(idea)}` : '\nInvent a fresh, surprising rule that kids would find funny.';
  const extras = Object.entries(o.castDb?.extras || {}).filter(([id]) => !(o.avoidExtras || []).includes(id)).slice(-8);
  if (extras.length) p += `\nRecurring guests you may reuse (same id, name and look): ${extras.map(([id, e]) => `${id}=${JSON.stringify({ name: e.name, look: e.look, shirt: e.shirt, voice: e.voice })}`).join('; ')}.`;
  if (o.fix?.length) p += `\nYOUR LAST DRAFT HAD THESE PROBLEMS, FIX THEM ALL: ${o.fix.join(' | ')}`;
  return p;
}
