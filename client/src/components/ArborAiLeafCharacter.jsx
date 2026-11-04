import leafSvgMarkup from '../assets/arborai-leaf-character-final.svg?raw';
import './ArborAiLeafCharacter.css';

// The things ArborAI can be doing. Anything else falls back to 'idle'.
//   idle       resting: sway, breathe, blink, wave
//   listening  the person is typing: leans in, eyes widen, arms settle
//   thinking   waiting on an answer: eyes glance up, one brow lifts
//   talking    speaking: mouth moves (real lip-sync when lipSync is on)
//   happy      celebrating: little hops, big smile
//   cautious   "careful with this one": worried brows, eyes scanning, tight mouth
//   alarmed    "this is dangerous": cowering, huge eyes, gritted-teeth grimace, trembling
const VALID_STATES = ['idle', 'listening', 'thinking', 'talking', 'happy', 'cautious', 'alarmed'];

export default function ArborAiLeafCharacter({
  size = 260,
  state = 'idle',
  lipSync = false,
  variant = 'garden',
  className = '',
}) {
  void variant;

  const safeState = VALID_STATES.includes(state) ? state : 'idle';
  const height = Math.round(size * 1.38);

  // The drawing lives in its own .svg file and is dropped in here. It is our own
  // file bundled at build time, so injecting it is safe, and it means you can keep
  // editing the art in a drawing tool without rewriting it as React code.
  return (
    <div
      role="img"
      aria-label="ArborAI leaf character"
      className={`arborai-leaf ${className}`.trim()}
      data-state={safeState}
      data-lipsync={lipSync ? 'on' : 'off'}
      style={{ width: size, height }}
      dangerouslySetInnerHTML={{ __html: leafSvgMarkup }}
    />
  );
}
