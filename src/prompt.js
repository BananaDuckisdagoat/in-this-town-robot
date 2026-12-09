// The instructions used to write a new episode (same as the website's).
import { SHOT_TYPES, PLACES, MOODS, EFFECTS } from './shots.js';
import { PROP_NAMES, SKY_NAMES } from './world.js';
import { CUE_NAMES } from './audio.js';
export const SCHEMA = `{
 "title": "In this town, <rule as a hook>",
 "rule": "<the town's one strange rule, one sentence>",
 "keywords": ["<6-12 single UPPERCASE words from the lines to highlight in captions>"],
 "youtube": {"title": "<under 70 chars, ends with #shorts>", "description": "<2 sentences + hashtags>", "tags": ["in this town", "animation", ...]},
 "extras": [{"id": "BAKER", "name": "Baker Bo", "look": "cap|flattop|bun|tophat|long|bald", "shirt": "#e67e22", "voice": "male|female"}],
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
export const GUIDE = `You write scripts for "In this town" YouTube Shorts: a blocky 3D cartoon town with one strange rule, told by Milo (a kid narrator, blue jacket, orange hair, kind and clever) and his best friend Kai (purple hoodie, glasses, funny, a bit dramatic). Other characters: MAYOR, MOM, TOWN (a crowd of townspeople speaking together), plus up to 3 extras you invent.
Shape of every episode (40 to 55 seconds, 14 to 18 beats, 85 to 120 spoken words total):
1. Beat 1 is a "hook" where Milo states the rule: "In this town, ...". The rule must be visual using what the engine can show (characters' size, glow, colour, floating, vanishing, freezing, spinning, weather, sky, props).
2. Show 2 or 3 funny everyday consequences of the rule (use "talk", "wide", "indoor", "prop", "crowd").
3. Include meme moments: Kai arrives with a "run_in" saying "Huss... huss... huss..." then his line; a "react" vine-boom close-up after a shocking line; a "zoom3" dramatic zoom before a big decision; "fx": ["circle"] on a "wide" where someone walks around and around a character.
4. A problem or disaster where the rule matters ("disaster", "crowd", "hero"), solved cleverly using the rule.
5. A warm moment ("sunset") then the last beat MUST be "twist": a surprise that flips or extends the rule, a cliffhanger. The end card "TO BE CONTINUED..." is added automatically.
Writing rules: perfect grammar and punctuation; short punchy lines (3 to 12 words); kid-friendly and kind; no brands, real people or scary gore. Each line's "who" must be MILO, KAI, MAYOR, MOM, TOWN or an extra's id. Lines spoken by someone not in "cast" are voice-over (fine for Milo narrating).
Engine notes: "size" is a scale (1 = normal kid, 3 = giant, 0.4 = tiny). Use "sizeTo" with effect "grow" or "shrink" to animate. "cast[0]" is the focus of the shot. "place": "home" is indoors. "flood" shows the street under water. Keep the same sizes for a character between beats unless an effect changes them. Use "music" to fit the mood: intro for the hook, town for normal life, storm/scary for trouble, hero for the rescue, warm for the sunset, twist for the end; magic when the rule triggers.
Reply with ONLY the JSON object, no other text. Format:
`;
export function buildPrompt(pastRules, idea) {
  return GUIDE + SCHEMA + `\n\nRules already used (do NOT repeat these): ${JSON.stringify(pastRules.slice(-40))}.` + (idea ? `\nIdea for this episode: ${JSON.stringify(idea)}` : '\nInvent a fresh, surprising rule that kids would find funny.');
}
