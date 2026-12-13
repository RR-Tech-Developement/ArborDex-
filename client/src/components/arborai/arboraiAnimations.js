
// ArborAI animation registry
// Sprout = default character (no flower)
// Sprig = flower-holding character
// Lottie JSON is preferred. GIF is the fallback.

const animationFiles = import.meta.glob(
  '../../assets/animations/**/*.{json,gif}',
  {
    eager: true,
    query: '?url',
    import: 'default'
  }
);

const sproutStates = [
  'celebrate', 'dance', 'idle', 'laugh', 'listen',
  'nervous-head-shake', 'nod', 'peek', 'point', 'sad',
  'shake', 'sleep', 'surprised', 'talk', 'think',
  'walk', 'wave', 'working'
];

const sprigStates = [
  'celebrate', 'idle', 'laugh', 'listen', 'nod',
  'peek', 'point', 'ride', 'sad', 'shake',
  'sleep', 'talk', 'think', 'walk', 'wave', 'working'
];

function buildRegistry(states, character) {
  const isSprout = character === 'sprout';

  const jsonFolder = isSprout ? 'sprout-json' : 'sprig/json';
  const gifFolder = isSprout ? 'sprout-gif' : 'sprig/gif';

  const prefix = isSprout ? 'sprout-sprite-' : 'sprig-';

  const json = {};
  const gif = {};

  states.forEach((state) => {
    const key = state === 'nervous-head-shake'
      ? 'nervousHeadShake'
      : state;

    const jsonPath = `../../assets/animations/${jsonFolder}/${prefix}${state}.json`;
    const gifPath = character === 'sprig' && state === 'ride'
  ? '../../assets/animations/sprig/gif/sprig-ride (1).gif'
  : `../../assets/animations/${gifFolder}/${prefix}${state}.gif`;
  
    json[key] = animationFiles[jsonPath];
    gif[key] = animationFiles[gifPath];
  });

  return { json, gif };
}

export const sprout = buildRegistry(sproutStates, 'sprout');
export const sprig = buildRegistry(sprigStates, 'sprig');

export const animationStates = {
  idle: 'idle',
  greeting: 'wave',
  listening: 'listen',
  thinking: 'think',
  working: 'working',
  talking: 'talk',
  confirming: 'nod',
  celebrating: 'celebrate',
  laughing: 'laugh',
  sad: 'sad',
  dangerous: 'nervousHeadShake',
  surprised: 'surprised',
  dancing: 'dance',
  peeking: 'peek',
  pointing: 'point',
  shaking: 'shake',
  sleeping: 'sleep',
  walking: 'walk',
  riding: 'ride'
};

export default sprout;