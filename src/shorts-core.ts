export type CaptionSegment = {
  start: number;
  end: number;
  text: string;
};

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
  const phrases = text
    .split(/\n|(?<=[.!?])\s+/u)
    .map((phrase) => phrase.trim())
    .filter(Boolean)
    .flatMap((phrase) => {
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
