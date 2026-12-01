// KHOEM-AI: series.json (from story-to-series) -> 3D Studio "All Scenes" JSON (one scene per story scene)
// usage: node scripts/story-to-scenes.mjs series.json [--out FILE] [--hero ID] [--people-url /people]
// Each scene gets a place (props), day/night light, a camera, and the speaking character (GLB with its own
// idle / walk / talk clip). The extra "shot" field (camera, seconds) is read by the 3D Studio Shot Player.
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';

const home = homedir();
const expand = (p) => (typeof p === 'string' && p.startsWith('~/') ? home + p.slice(1) : p);
const die = (m) => { console.error('STOP: ' + m); process.exit(1); };
const args = process.argv.slice(2);
const val = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : d; };
const file = args[0];
if (!file || file.startsWith('--')) die('usage: node scripts/story-to-scenes.mjs series.json [--out FILE] [--hero ID] [--people-url /people]');

let series;
try { series = JSON.parse(readFileSync(expand(file), 'utf8')); } catch (e) { die('cannot read ' + file + ': ' + e.message); }
if (!series || !Array.isArray(series.episodes) || !series.episodes.length) die('series.json needs a non-empty "episodes" array');

const PEOPLE_URL = val('--people-url', '/people').replace(/\/+$/, '');
// voice preset (IQ-AI) -> character file in MI-K public/people (null = no human: a creature or a machine voice)
const VOICE_TO_CHAR = { child: 'child_boy', female: 'woman', male: 'man', elder: 'elder_man', deep: 'tall_man', alien: null };
const NARRATOR_VOICES = new Set(['male', undefined, null, '']);

// shape, x, y, z, color, scale
const RULES = [
  { re: /ភូមិ|ផ្ទះ|village|house/i, add: [['house', -3, 0, -2, '#c9a26b', 1.2], ['tree', 3, 0, -3, '#2f7d3b', 1]] },
  { re: /វាល|ស្រែ|field|rice/i, add: [['grass', -1, 0, 1, '#5fae4b', 1], ['grass', 1.5, 0, 0.5, '#5fae4b', 1], ['hill', 0, 0, -6, '#4f8f3f', 2]] },
  { re: /ព្រៃ|ដើមឈើ|forest|tree/i, add: [['bigtree', -4, 0, -1, '#2f7d3b', 1], ['palmtree', 4, 0, -1, '#3a8f45', 1]] },
  { re: /ផ្កាយ|ព្រះច័ន្ទ|star|moon/i, add: [['star', -2, 4, -4, '#fff3a0', 0.6], ['moon', 3, 4.5, -5, '#e8e8ff', 0.8]] },
  { re: /ធ្លាក់|meteor/i, add: [['meteor', 2, 2.5, -2, '#ff9a3c', 0.8]] },
  { re: /ចម្លែក|ភ្ញៀវ|alien|glow/i, add: [['ufo', 2.5, 1.6, -1, '#9fe6ff', 0.8]] },
  { re: /ដំណើរ|ដើរ|journey|road|walk/i, add: [['palmtree', -3, 0, -3, '#3a8f45', 1], ['bench', 3, 0, -1, '#8b5a2b', 1]] },
];
const NIGHT = /យប់|ផ្កាយ|ព្រះច័ន្ទ|night|star|moon/i;
const MOVING = /ដំណើរ|ដើរ|រត់|journey|walk|run/i;
const CAMERAS = { front: { position: [0, 1.5, 10], target: [0, 1, 0] }, iso: { position: [4, 3, 7], target: [0, 0.5, 0] } };

// the hero = the first voiced character that has a human model (he also appears in narrator scenes)
const heroArg = val('--hero');
let hero = heroArg || null;
if (!hero) {
  for (const ep of series.episodes) for (const sc of ep.scenes || []) {
    const c = sc.voice ? VOICE_TO_CHAR[sc.voice] : null;
    if (c && !hero) hero = c;
  }
}

const scenes = [];
const now = Date.now();
const used = new Set();
series.episodes.forEach((ep, ei) => {
  (ep.scenes || []).forEach((sc, si) => {
    const text = String(sc.say || sc.text || '');
    const base = `ep${ei + 1}-s${si + 1}`;
    const objects = [];
    const mk = (shape, x, y, z, color, s, name) => objects.push({
      id: `${base}-${objects.length + 1}`, name: name || `${shape} ${objects.length + 1}`, shape, color,
      metalness: 0.1, roughness: 0.8, position: { x, y, z }, rotation: { x: 0, y: 0, z: 0 },
      scale: { x: s, y: s, z: s }, visible: true, locked: false, textureData: null,
    });
    mk('groundpatch', 0, 0, 0, '#3a7d44', 4, 'ground');
    for (const r of RULES) if (r.re.test(text)) r.add.forEach((a) => mk(...a));
    if (objects.length === 1) mk('tree', 3, 0, -2, '#2f7d3b', 1);

    // the character: the speaker if he has a model, a narrator scene shows the hero
    const voice = sc.voice || null;
    const speakerChar = voice && !NARRATOR_VOICES.has(voice) && Object.hasOwn(VOICE_TO_CHAR, voice) ? VOICE_TO_CHAR[voice] : null;
    let charId = null;
    let clip = 'idle';
    if (speakerChar) { charId = speakerChar; clip = 'talk'; }
    else if (hero) { charId = hero; clip = MOVING.test(text) ? 'walk' : 'idle'; } // narration, or a creature speaks: the hero listens
    if (charId) {
      used.add(charId);
      objects.push({
        id: `${base}-char`, name: charId, shape: 'box', color: '#ffffff', metalness: 0.1, roughness: 0.8,
        position: { x: speakerChar && speakerChar !== hero ? 1.2 : -0.6, y: 0, z: 3 }, rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 2, y: 2, z: 2 }, visible: true, locked: false, textureData: null,
        glbData: `${PEOPLE_URL}/${charId}.glb`, clip,
      });
    }
    const night = NIGHT.test(text);
    scenes.push({
      id: base,
      name: `Ep${ei + 1} S${si + 1} ${text.slice(0, 24)}`,
      objects,
      ambientIntensity: night ? 0.3 : 2.0,
      directionalIntensity: night ? 1.0 : 3.0,
      backgroundColor: night ? '#050a14' : '#87ceeb',
      thumbnail: null,
      createdAt: now,
      updatedAt: now,
      shot: { episode: ei + 1, scene: si + 1, seconds: sc.seconds || 4, lighting: night ? 'night' : 'day', voice, say: text, character: charId, clip, camera: charId ? CAMERAS.front : CAMERAS.iso },
    });
  });
});
if (!scenes.length) die('no scenes found');

const out = expand(val('--out', '~/scenes-story.json'));
writeFileSync(out, JSON.stringify({ version: 1, exportedAt: now, app: 'KHOEM-AI 3D Studio', type: 'all-scenes', scenes }, null, 2));
console.log(`OK ${out}`);
scenes.forEach((s) => console.log(`${s.id} | ${s.shot.lighting} | ${s.shot.character ? s.shot.character + ':' + s.shot.clip : 'no character'} | ${s.shot.seconds}s | ${s.objects.filter((o) => !o.glbData).map((o) => o.shape).join(',')}`));
console.log('characters needed in public' + PEOPLE_URL + ': ' + ([...used].map((c) => c + '.glb').join(', ') || '(none)') + ' | hero: ' + (hero || '(none)'));
