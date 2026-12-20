export type CaptionSegment = {
  start: number;
  end: number;
  text: string;
};

export type CastMember = {
  name: string;
  role: string;
  skin: string;
  hair: string;
  shirt: string;
  pants: string;
  shoes: string;
};

export type ActionSegment = {
  start: number;
  end: number;
  action: 'idle' | 'walk' | 'run' | 'jump' | 'wave' | 'dance' | 'sit' | 'fall' | 'turn' | 'point' | 'look';
  text: string;
};

const actionRules: Array<[ActionSegment['action'], RegExp]> = [
  ['run', /\b(court|courent|s'enfuit|s’enfuit|fuit|poursuit)\b/iu],
  ['jump', /\b(saute|sautent|bondit|bondissent)\b/iu],
  ['wave', /\b(salue|saluent|fait signe|font signe|lève la main)\b/iu],
  ['dance', /\b(danse|dansent|danser)\b/iu],
  ['sit', /\b(s'assoit|s’assoit|s'assey|s’assey)\b/iu],
  ['fall', /\b(tombe|tombent|chute|s'effondre|s’effondre)\b/iu],
  ['turn', /\b(se retourne|se tournent|tourne sur lui-même|tourne sur elle-même)\b/iu],
  ['walk', /\b(marche|marchent|avance|avancent|s'approche|s’approche|recule)\b/iu],
  ['point', /\b(montre|point|désigne)\b/iu],
  ['look', /\b(regarde|regardent|observe|observent|aperçoit|aperçoivent)\b/iu],
];

const roleRules: Array<[string, RegExp]> = [
  ['ami', /\b(ami|amie|amis|amies|copain|copine)\b/iu],
  ['voisin', /\b(voisin|voisine)\b/iu],
  ['garde', /\b(garde|gardien|gardienne|policier|policière)\b/iu],
  ['passant', /\b(passant|passante|inconnu|inconnue|foule)\b/iu],
  ['famille', /\b(frère|sœur|soeur|mère|père|famille)\b/iu],
];
const generatedNames = ['Noa', 'Lina', 'Milo', 'Inès', 'Sacha', 'Yanis', 'Lou', 'Nora'];
const generatedLooks = [
  ['#d9a07a', '#8a4d2f', '#d64b62', '#30343d', '#17130f'],
  ['#b97955', '#17130f', '#5dbb73', '#2b2f3a', '#111318'],
  ['#eee1cf', '#c18b46', '#edb84a', '#39364a', '#25202a'],
  ['#7a4d38', '#9b9b9b', '#9b70d9', '#30343d', '#111318'],
  ['#f2c49b', '#3b2a1e', '#4b94bd', '#2b2f3a', '#17130f'],
];

function hashText(text: string): number {
  let hash = 2166136261;
  for (const char of text) {
    hash ^= char.codePointAt(0) || 0;
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function phrasesFromText(text: string): string[] {
  return text.split(/\n|(?<=[.!?])\s+/u).map((phrase) => phrase.trim()).filter(Boolean);
}

export function createScript(topic: string, mood: string): string {
  const idea = topic.trim() || 'une rue qui se réveille après la pluie';
  const opening = mood === 'mystere'
    ? `Personne ne parle de ce qui se passe quand ${idea}.`
    : mood === 'nostalgie'
      ? `Il y a des endroits qu'on n'oublie jamais : ${idea}.`
      : `Imagine : ${idea}.`;

  return [
    opening,
    'Au début, tout semble normal. Puis un détail change complètement l’histoire.',
    'Tu ralentis, tu regardes autour de toi… et tu comprends que tu n’es pas arrivé là par hasard.',
    'Et toi, tu ferais quoi à ma place ? Raconte la suite en commentaire.',
  ].join('\n');
}

export function createCaptionSegments(text: string, duration: number): CaptionSegment[] {
  const phrases = phrasesFromText(text).flatMap((phrase) => {
      const words = phrase.split(/\s+/u);
      const chunks: string[] = [];
      for (let i = 0; i < words.length; i += 7) chunks.push(words.slice(i, i + 7).join(' '));
      return chunks;
    });

  if (!phrases.length || !Number.isFinite(duration) || duration <= 0) return [];

  const weights = phrases.map((phrase) => Math.max(phrase.length, 1));
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  let start = 0;
  return phrases.map((phrase, index) => {
    const end = index === phrases.length - 1
      ? duration
      : start + duration * weights[index] / totalWeight;
    const segment = { start, end, text: phrase };
    start = end;
    return segment;
  });
}

export function createActionSegments(text: string, duration: number): ActionSegment[] {
  const phrases = phrasesFromText(text);
  const total = phrases.reduce((sum, phrase) => sum + phrase.length, 0) || 1;
  let start = 0;
  return phrases.map((phrase, index) => {
    const end = index === phrases.length - 1 ? duration : start + duration * phrase.length / total;
    const matched = actionRules.find(([, pattern]) => pattern.test(phrase));
    const segment: ActionSegment = { start, end, action: matched?.[0] ?? 'idle', text: phrase };
    start = end;
    return segment;
  });
}

export function createCastFromText(text: string, mainName: string): CastMember[] {
  let seed = hashText(text);
  const next = (max: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed % max;
  };
  const cast: CastMember[] = [{
    name: mainName.trim().slice(0, 32) || 'Alex',
    role: 'principal',
    skin: '#f2c49b',
    hair: '#3b2a1e',
    shirt: '#3d7bff',
    pants: '#2b2f3a',
    shoes: '#111318',
  }];
  const mainLower = cast[0].name.toLocaleLowerCase('fr-FR');
  const names = new Set<string>();
  for (const match of text.matchAll(/(?:^|\n)\s*([\p{Lu}][\p{L}'’-]{1,24})\s*:/gmu)) {
    if (match[1].toLocaleLowerCase('fr-FR') !== mainLower) names.add(match[1]);
  }
  const roles = roleRules.filter(([, pattern]) => pattern.test(text)).map(([role]) => role);
  const secondary: Array<{ name: string; role: string }> = [...names].slice(0, 2).map((name) => ({ name, role: 'personnage' }));
  for (const role of roles) {
    if (secondary.length >= 2) break;
    if (!secondary.some((character) => character.role === role)) {
      secondary.push({ name: generatedNames[next(generatedNames.length)], role });
    }
  }
  return [
    ...cast,
    ...secondary.map((character) => {
      const palette = generatedLooks[next(generatedLooks.length)];
      return {
        ...character,
        skin: palette[0],
        hair: palette[1],
        shirt: palette[2],
        pants: palette[3],
        shoes: palette[4],
      };
    }),
  ];
}

function timestamp(seconds: number): string {
  const safe = Math.max(0, seconds);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const wholeSeconds = Math.floor(safe % 60);
  const milliseconds = Math.floor((safe % 1) * 1000);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(wholeSeconds).padStart(2, '0')}.${String(milliseconds).padStart(3, '0')}`;
}

export function toWebVtt(segments: CaptionSegment[]): string {
  return `WEBVTT\n\n${segments.map((segment, index) =>
    `${index + 1}\n${timestamp(segment.start)} --> ${timestamp(segment.end)}\n${segment.text}`,
  ).join('\n\n')}\n`;
}

export function toSrt(segments: CaptionSegment[]): string {
  return `${segments.map((segment, index) =>
    `${index + 1}\n${timestamp(segment.start).replace('.', ',')} --> ${timestamp(segment.end).replace('.', ',')}\n${segment.text}`,
  ).join('\n\n')}\n`;
}
