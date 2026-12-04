import { useEffect, useRef, useState } from 'react';
import lottie from 'lottie-web';
import { sprout, sprig, animationStates } from './arboraiAnimations';
import './ArborAI.css';

const VALID_CHARACTERS = ['sprout', 'sprig'];

export default function ArborAI({
  character = 'sprout',
  state = 'idle',
  size = 260,
  className = '',
  loop = true,
  autoplay = true,
  onAnimationComplete,
}) {
  const containerRef = useRef(null);
  const animationRef = useRef(null);
  const [useGif, setUseGif] = useState(false);

  const safeCharacter = VALID_CHARACTERS.includes(character)
    ? character
    : 'sprout';

  const registry = safeCharacter === 'sprig' ? sprig : sprout;
  const animationKey = animationStates[state] || state || 'idle';

  const jsonUrl = registry.json[animationKey] || registry.json.idle;
  const gifUrl = registry.gif[animationKey] || registry.gif.idle;

  useEffect(() => {
    if (!containerRef.current || useGif) return;

    let cancelled = false;
    let animation;

    fetch(jsonUrl)
      .then((response) => {
        if (!response.ok) throw new Error('Animation file unavailable');
        return response.json();
      })
      .then((animationData) => {
        if (cancelled || !containerRef.current) return;

        animation = lottie.loadAnimation({
          container: containerRef.current,
          renderer: 'svg',
          loop,
          autoplay,
          animationData,
        });

        animationRef.current = animation;

        if (onAnimationComplete) {
          animation.addEventListener('complete', onAnimationComplete);
        }
      })
      .catch(() => {
        if (!cancelled) setUseGif(true);
      });

    return () => {
      cancelled = true;

      if (animation) {
        animation.destroy();
      }

      animationRef.current = null;
    };
  }, [jsonUrl, loop, autoplay, useGif, onAnimationComplete]);

  return (
    <div
      className={`arborai-animated ${className}`.trim()}
      role="img"
      aria-label={`ArborAI ${safeCharacter} ${state} animation`}
      style={{ width: size, height: size }}
    >
      {useGif ? (
        <img
          src={gifUrl}
          alt=""
          className="arborai-animated__gif"
        />
      ) : (
        <div
          ref={containerRef}
          className="arborai-animated__lottie"
        />
      )}
    </div>
  );
}