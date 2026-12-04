import { useState } from 'react';
import ArborAI from './arborai/ArborAI';

const animationOptions = {
  sprout: [
    'idle', 'celebrate', 'dance', 'laugh', 'listen',
    'nervousHeadShake', 'nod', 'peek', 'point', 'sad',
    'shake', 'sleep', 'surprised', 'talk', 'think',
    'walk', 'wave', 'working'
  ],
  sprig: [
    'idle', 'celebrate', 'laugh', 'listen', 'nod',
    'peek', 'point', 'ride', 'sad', 'shake',
    'sleep', 'talk', 'think', 'walk', 'wave', 'working'
  ]
};

export default function ArborAIPreview() {
  const [character, setCharacter] = useState('sprout');
  const [state, setState] = useState('idle');

  const selectCharacter = (nextCharacter) => {
    setCharacter(nextCharacter);
    setState('idle');
  };

  return (
    <main style={{
      minHeight: '100vh',
      padding: '32px 20px',
      background: '#f1f5ed',
      color: '#263b2b',
      fontFamily: 'Arial, sans-serif',
      textAlign: 'center'
    }}>
      <h1>ArborAI Character Preview</h1>
      <p>Local animation testing — this page does not change the live ArborTag experience.</p>

      <div style={{ margin: '24px 0' }}>
        <button onClick={() => selectCharacter('sprout')} style={buttonStyle(character === 'sprout')}>
          Sprout
        </button>
        <button onClick={() => selectCharacter('sprig')} style={buttonStyle(character === 'sprig')}>
          Sprig
        </button>
      </div>

      <section style={{
        margin: '0 auto',
        maxWidth: '420px',
        padding: '24px',
        background: '#fff',
        borderRadius: '18px',
        boxShadow: '0 4px 18px rgba(0,0,0,0.08)'
      }}>
        <h2>{character === 'sprout' ? 'Sprout' : 'Sprig'}</h2>
        <ArborAI
          key={character}
          character={character}
          state={state}
          size={280}
        />
        <h3>Animation: {state}</h3>
      </section>

      <section style={{
        maxWidth: '700px',
        margin: '28px auto',
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: '10px'
      }}>
        {animationOptions[character].map((option) => (
          <button
            key={option}
            onClick={() => setState(option)}
            style={buttonStyle(state === option)}
          >
            {option}
          </button>
        ))}
      </section>
    </main>
  );
}

function buttonStyle(active) {
  return {
    padding: '10px 15px',
    border: active ? '2px solid #365b3e' : '1px solid #b8c8b7',
    borderRadius: '8px',
    background: active ? '#dcebd8' : '#fff',
    color: '#263b2b',
    cursor: 'pointer',
    fontSize: '14px',
    margin: '4px'
  };
}
