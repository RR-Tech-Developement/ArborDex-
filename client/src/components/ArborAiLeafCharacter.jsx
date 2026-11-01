import faceCharacterAsset from '../assets/arborai-face-editable-export.svg';

export default function ArborAiLeafCharacter({
  size = 260,
  variant = 'garden',
  className = '',
}) {
  void variant;

  const height = Math.round(size * 1.38);

  return (
    <img
      src={faceCharacterAsset}
      alt="ArborAI face character"
      width={size}
      height={height}
      className={className}
      style={{ display: 'block', width: size, height, objectFit: 'contain', pointerEvents: 'none' }}
    />
  );
}
