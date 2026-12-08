import { GameCategory, GameId } from '../types';
import { haptics } from './haptics';

export type MusicTrackId =
  | 'home'
  | 'sports'
  | 'action'
  | 'adventure'
  | 'arcade'
  | 'puzzle'
  | 'reflex'
  | 'rhythm'
  | 'cyberdash';

interface TrackPreset {
  bpm: number;
  bassNotes: number[];
  leadNotes: number[];
  padChord: number[];
  padChords?: number[][];
  bassWave: OscillatorType;
  leadWave: OscillatorType;
  bassVol: number;
  leadVol: number;
  kickVol: number;
  hatVol: number;
  padEvery: number;
}

const TRACK_PLAYLISTS: Record<MusicTrackId, TrackPreset[]> = {
  // Multi-song lounge & chill rotation for Home screen
  home: [
    // 1. Midnight Arcade Lounge (C maj)
    {
      bpm: 96,
      bassNotes: [
        130.81, 0, 196.0, 0, 130.81, 0, 164.81, 0,
        110.0, 0, 164.81, 0, 110.0, 0, 146.83, 0,
        87.31, 0, 130.81, 0, 87.31, 0, 146.83, 0,
        98.0, 0, 146.83, 0, 196.0, 0, 146.83, 0,
      ],
      leadNotes: [
        523.25, 0, 659.25, 0, 783.99, 0, 659.25, 0,
        440.0, 0, 523.25, 0, 659.25, 0, 587.33, 0,
        349.23, 0, 440.0, 0, 523.25, 0, 659.25, 0,
        587.33, 0, 493.88, 0, 392.0, 0, 493.88, 0,
      ],
      padChord: [261.63, 329.63, 392.0],
      padChords: [
        [261.63, 329.63, 392.0, 493.88], // Cmaj7
        [220.0, 261.63, 329.63, 392.0],  // Am7
        [174.61, 220.0, 261.63, 329.63], // Fmaj7
        [196.0, 246.94, 293.66, 329.63], // G6
      ],
      bassWave: 'triangle',
      leadWave: 'sine',
      bassVol: 0.032,
      leadVol: 0.02,
      kickVol: 0.034,
      hatVol: 0.009,
      padEvery: 8,
    },
    // 2. Sunset Lo-Fi Breeze (D maj)
    {
      bpm: 92,
      bassNotes: [
        146.83, 0, 220.0, 0, 146.83, 0, 185.0, 0,
        123.47, 0, 185.0, 0, 123.47, 0, 164.81, 0,
        98.0, 0, 146.83, 0, 98.0, 0, 164.81, 0,
        110.0, 0, 164.81, 0, 220.0, 0, 164.81, 0,
      ],
      leadNotes: [
        587.33, 0, 739.99, 659.25, 587.33, 0, 440.0, 0,
        493.88, 0, 587.33, 739.99, 659.25, 0, 587.33, 0,
        392.0, 0, 493.88, 587.33, 659.25, 0, 739.99, 0,
        554.37, 0, 659.25, 0, 440.0, 0, 554.37, 0,
      ],
      padChord: [293.66, 369.99, 440.0],
      padChords: [
        [293.66, 369.99, 440.0, 554.37], // Dmaj7
        [246.94, 293.66, 369.99, 440.0], // Bm7
        [196.0, 246.94, 293.66, 369.99], // Gmaj7
        [220.0, 277.18, 329.63, 369.99], // A6
      ],
      bassWave: 'triangle',
      leadWave: 'triangle',
      bassVol: 0.03,
      leadVol: 0.019,
      kickVol: 0.03,
      hatVol: 0.008,
      padEvery: 8,
    },
    // 3. Starlight Chillwave (Eb maj)
    {
      bpm: 100,
      bassNotes: [
        155.56, 0, 233.08, 0, 155.56, 0, 196.0, 0,
        130.81, 0, 196.0, 0, 130.81, 0, 174.61, 0,
        103.83, 0, 155.56, 0, 103.83, 0, 174.61, 0,
        116.54, 0, 174.61, 0, 233.08, 0, 174.61, 0,
      ],
      leadNotes: [
        622.25, 783.99, 932.33, 0, 783.99, 622.25, 587.33, 0,
        523.25, 622.25, 783.99, 0, 698.46, 587.33, 523.25, 0,
        415.3, 523.25, 622.25, 0, 783.99, 698.46, 622.25, 0,
        466.16, 587.33, 698.46, 0, 932.33, 783.99, 698.46, 0,
      ],
      padChord: [311.13, 392.0, 466.16],
      padChords: [
        [311.13, 392.0, 466.16, 587.33], // Ebmaj7
        [261.63, 311.13, 392.0, 466.16], // Cm7
        [207.65, 261.63, 311.13, 392.0], // Abmaj7
        [233.08, 293.66, 349.23, 392.0], // Bb6
      ],
      bassWave: 'sine',
      leadWave: 'sine',
      bassVol: 0.032,
      leadVol: 0.02,
      kickVol: 0.036,
      hatVol: 0.01,
      padEvery: 8,
    },
    // 4. Velvet Neon Cafe (F maj)
    {
      bpm: 88,
      bassNotes: [
        174.61, 0, 130.81, 0, 174.61, 0, 220.0, 0,
        146.83, 0, 220.0, 0, 146.83, 0, 196.0, 0,
        116.54, 0, 174.61, 0, 116.54, 0, 146.83, 0,
        130.81, 0, 196.0, 0, 130.81, 0, 220.0, 0,
      ],
      leadNotes: [
        698.46, 0, 659.25, 0, 523.25, 0, 440.0, 0,
        587.33, 0, 523.25, 0, 440.0, 0, 392.0, 0,
        466.16, 0, 523.25, 0, 587.33, 0, 698.46, 0,
        659.25, 0, 587.33, 0, 523.25, 0, 440.0, 0,
      ],
      padChord: [349.23, 440.0, 523.25],
      padChords: [
        [174.61, 220.0, 261.63, 329.63], // Fmaj7
        [146.83, 174.61, 220.0, 261.63], // Dm7
        [233.08, 293.66, 349.23, 440.0], // Bbmaj7
        [261.63, 329.63, 392.0, 440.0],  // C6
      ],
      bassWave: 'triangle',
      leadWave: 'sine',
      bassVol: 0.032,
      leadVol: 0.02,
      kickVol: 0.03,
      hatVol: 0.008,
      padEvery: 8,
    },
  ],

  // Stadium energy anthems for Sports
  sports: [
    {
      bpm: 122,
      bassNotes: [146.83, 146.83, 0, 146.83, 174.61, 0, 196.0, 0, 220.0, 220.0, 0, 196.0, 174.61, 0, 196.0, 0],
      leadNotes: [587.33, 0, 659.25, 739.99, 880.0, 0, 739.99, 659.25, 587.33, 0, 587.33, 739.99, 880.0, 0, 987.77, 0],
      padChord: [293.66, 369.99, 440.0],
      bassWave: 'sawtooth',
      leadWave: 'triangle',
      bassVol: 0.028,
      leadVol: 0.026,
      kickVol: 0.055,
      hatVol: 0.02,
      padEvery: 8,
    },
    {
      bpm: 128,
      bassNotes: [164.81, 164.81, 329.63, 164.81, 130.81, 130.81, 261.63, 130.81, 196.0, 196.0, 392.0, 196.0, 146.83, 146.83, 293.66, 146.83],
      leadNotes: [659.25, 0, 783.99, 987.77, 783.99, 0, 659.25, 587.33, 523.25, 0, 659.25, 783.99, 880.0, 0, 739.99, 0],
      padChord: [329.63, 392.0, 493.88],
      padChords: [
        [329.63, 392.0, 493.88], // Em
        [261.63, 329.63, 392.0], // C
        [196.0, 246.94, 293.66], // G
        [293.66, 369.99, 440.0], // D
      ],
      bassWave: 'sawtooth',
      leadWave: 'triangle',
      bassVol: 0.026,
      leadVol: 0.024,
      kickVol: 0.058,
      hatVol: 0.02,
      padEvery: 8,
    },
    {
      bpm: 118,
      bassNotes: [174.61, 0, 174.61, 261.63, 146.83, 0, 146.83, 220.0, 116.54, 0, 174.61, 233.08, 130.81, 0, 196.0, 261.63],
      leadNotes: [698.46, 880.0, 1046.5, 0, 880.0, 698.46, 783.99, 0, 587.33, 698.46, 932.33, 0, 880.0, 783.99, 698.46, 0],
      padChord: [349.23, 440.0, 523.25],
      bassWave: 'triangle',
      leadWave: 'triangle',
      bassVol: 0.03,
      leadVol: 0.025,
      kickVol: 0.052,
      hatVol: 0.018,
      padEvery: 8,
    },
  ],

  // Driving pulse basslines for Action
  action: [
    {
      bpm: 134,
      bassNotes: [110.0, 110.0, 220.0, 110.0, 110.0, 220.0, 130.81, 146.83, 98.0, 98.0, 196.0, 98.0, 130.81, 0, 164.81, 146.83],
      leadNotes: [440.0, 0, 523.25, 0, 659.25, 587.33, 523.25, 0, 392.0, 0, 493.88, 0, 587.33, 659.25, 783.99, 0],
      padChord: [220.0, 261.63, 329.63],
      bassWave: 'sawtooth',
      leadWave: 'square',
      bassVol: 0.026,
      leadVol: 0.018,
      kickVol: 0.06,
      hatVol: 0.022,
      padEvery: 16,
    },
    {
      bpm: 138,
      bassNotes: [146.83, 146.83, 293.66, 146.83, 116.54, 116.54, 233.08, 116.54, 130.81, 130.81, 261.63, 130.81, 110.0, 0, 220.0, 164.81],
      leadNotes: [587.33, 698.46, 880.0, 0, 932.33, 880.0, 698.46, 587.33, 523.25, 659.25, 783.99, 0, 880.0, 783.99, 659.25, 587.33],
      padChord: [293.66, 349.23, 440.0],
      bassWave: 'sawtooth',
      leadWave: 'triangle',
      bassVol: 0.027,
      leadVol: 0.022,
      kickVol: 0.062,
      hatVol: 0.022,
      padEvery: 8,
    },
    {
      bpm: 140,
      bassNotes: [164.81, 0, 164.81, 329.63, 164.81, 196.0, 246.94, 0, 130.81, 0, 130.81, 261.63, 146.83, 196.0, 220.0, 246.94],
      leadNotes: [659.25, 0, 783.99, 659.25, 987.77, 0, 880.0, 783.99, 523.25, 659.25, 783.99, 0, 987.77, 880.0, 739.99, 659.25],
      padChord: [329.63, 392.0, 493.88],
      bassWave: 'sawtooth',
      leadWave: 'square',
      bassVol: 0.025,
      leadVol: 0.017,
      kickVol: 0.064,
      hatVol: 0.024,
      padEvery: 16,
    },
  ],

  // Heroic quest melodies for Adventure
  adventure: [
    {
      bpm: 114,
      bassNotes: [130.81, 0, 196.0, 0, 174.61, 0, 196.0, 0, 146.83, 0, 220.0, 0, 196.0, 0, 164.81, 0],
      leadNotes: [523.25, 587.33, 659.25, 0, 783.99, 0, 659.25, 587.33, 523.25, 659.25, 587.33, 493.88, 440.0, 0, 523.25, 0],
      padChord: [261.63, 329.63, 392.0],
      bassWave: 'triangle',
      leadWave: 'triangle',
      bassVol: 0.032,
      leadVol: 0.028,
      kickVol: 0.042,
      hatVol: 0.015,
      padEvery: 8,
    },
    {
      bpm: 108,
      bassNotes: [146.83, 0, 220.0, 0, 110.0, 0, 164.81, 0, 123.47, 0, 185.0, 0, 98.0, 0, 146.83, 0],
      leadNotes: [587.33, 659.25, 739.99, 880.0, 739.99, 0, 659.25, 587.33, 493.88, 587.33, 739.99, 659.25, 587.33, 440.0, 587.33, 0],
      padChord: [293.66, 369.99, 440.0],
      bassWave: 'triangle',
      leadWave: 'sine',
      bassVol: 0.03,
      leadVol: 0.025,
      kickVol: 0.04,
      hatVol: 0.014,
      padEvery: 8,
    },
    {
      bpm: 118,
      bassNotes: [110.0, 0, 164.81, 220.0, 174.61, 0, 220.0, 261.63, 130.81, 0, 196.0, 261.63, 196.0, 0, 146.83, 196.0],
      leadNotes: [440.0, 523.25, 659.25, 880.0, 783.99, 698.46, 659.25, 0, 523.25, 659.25, 783.99, 1046.5, 987.77, 783.99, 659.25, 587.33],
      padChord: [220.0, 261.63, 329.63],
      bassWave: 'triangle',
      leadWave: 'triangle',
      bassVol: 0.03,
      leadVol: 0.026,
      kickVol: 0.045,
      hatVol: 0.016,
      padEvery: 8,
    },
  ],

  // Retro bouncy synthwave playlists for Arcade
  arcade: [
    {
      bpm: 126,
      bassNotes: [130.81, 261.63, 130.81, 261.63, 164.81, 329.63, 196.0, 392.0, 174.61, 349.23, 174.61, 349.23, 196.0, 392.0, 146.83, 293.66],
      leadNotes: [523.25, 659.25, 783.99, 1046.5, 783.99, 659.25, 587.33, 0, 698.46, 880.0, 783.99, 659.25, 587.33, 659.25, 783.99, 0],
      padChord: [261.63, 392.0, 523.25],
      bassWave: 'triangle',
      leadWave: 'square',
      bassVol: 0.028,
      leadVol: 0.018,
      kickVol: 0.052,
      hatVol: 0.018,
      padEvery: 8,
    },
    {
      bpm: 130,
      bassNotes: [174.61, 349.23, 174.61, 349.23, 130.81, 261.63, 130.81, 261.63, 146.83, 293.66, 146.83, 293.66, 116.54, 233.08, 130.81, 261.63],
      leadNotes: [698.46, 880.0, 1046.5, 0, 783.99, 659.25, 523.25, 0, 587.33, 698.46, 880.0, 1174.66, 932.33, 880.0, 783.99, 659.25],
      padChord: [349.23, 440.0, 523.25],
      bassWave: 'triangle',
      leadWave: 'triangle',
      bassVol: 0.028,
      leadVol: 0.024,
      kickVol: 0.055,
      hatVol: 0.02,
      padEvery: 8,
    },
    {
      bpm: 122,
      bassNotes: [98.0, 196.0, 98.0, 196.0, 146.83, 293.66, 146.83, 293.66, 164.81, 329.63, 164.81, 329.63, 130.81, 261.63, 146.83, 293.66],
      leadNotes: [783.99, 987.77, 1174.66, 987.77, 880.0, 739.99, 587.33, 0, 659.25, 783.99, 987.77, 0, 1046.5, 987.77, 880.0, 783.99],
      padChord: [196.0, 293.66, 392.0],
      bassWave: 'sawtooth',
      leadWave: 'triangle',
      bassVol: 0.024,
      leadVol: 0.022,
      kickVol: 0.05,
      hatVol: 0.018,
      padEvery: 8,
    },
  ],

  // Calm melodic lo-fi plucks for Puzzle
  puzzle: [
    {
      bpm: 90,
      bassNotes: [174.61, 0, 0, 0, 164.81, 0, 0, 0, 146.83, 0, 0, 0, 130.81, 0, 196.0, 0],
      leadNotes: [523.25, 0, 659.25, 0, 587.33, 0, 440.0, 0, 523.25, 0, 783.99, 0, 659.25, 0, 587.33, 0],
      padChord: [261.63, 329.63, 440.0],
      bassWave: 'sine',
      leadWave: 'sine',
      bassVol: 0.03,
      leadVol: 0.025,
      kickVol: 0.025,
      hatVol: 0.008,
      padEvery: 8,
    },
    {
      bpm: 86,
      bassNotes: [164.81, 0, 246.94, 0, 130.81, 0, 196.0, 0, 110.0, 0, 164.81, 0, 123.47, 0, 185.0, 0],
      leadNotes: [659.25, 0, 587.33, 493.88, 523.25, 0, 659.25, 0, 440.0, 0, 523.25, 659.25, 587.33, 0, 493.88, 0],
      padChord: [329.63, 392.0, 493.88],
      bassWave: 'sine',
      leadWave: 'triangle',
      bassVol: 0.028,
      leadVol: 0.02,
      kickVol: 0.022,
      hatVol: 0.007,
      padEvery: 8,
    },
    {
      bpm: 94,
      bassNotes: [174.61, 0, 261.63, 0, 164.81, 0, 246.94, 0, 146.83, 0, 220.0, 0, 130.81, 0, 196.0, 0],
      leadNotes: [698.46, 0, 523.25, 0, 659.25, 0, 493.88, 0, 587.33, 0, 440.0, 0, 523.25, 659.25, 783.99, 0],
      padChord: [261.63, 329.63, 392.0],
      bassWave: 'triangle',
      leadWave: 'sine',
      bassVol: 0.026,
      leadVol: 0.022,
      kickVol: 0.024,
      hatVol: 0.009,
      padEvery: 8,
    },
  ],

  // High-tempo electro pulse tracks for Reflex
  reflex: [
    {
      bpm: 132,
      bassNotes: [146.83, 146.83, 293.66, 146.83, 174.61, 174.61, 349.23, 174.61, 196.0, 196.0, 392.0, 196.0, 164.81, 0, 196.0, 220.0],
      leadNotes: [587.33, 0, 739.99, 880.0, 0, 739.99, 659.25, 587.33, 698.46, 0, 880.0, 1046.5, 0, 880.0, 783.99, 659.25],
      padChord: [293.66, 349.23, 440.0],
      bassWave: 'sawtooth',
      leadWave: 'triangle',
      bassVol: 0.025,
      leadVol: 0.022,
      kickVol: 0.056,
      hatVol: 0.022,
      padEvery: 16,
    },
    {
      bpm: 136,
      bassNotes: [130.81, 130.81, 261.63, 130.81, 103.83, 103.83, 207.65, 103.83, 116.54, 116.54, 233.08, 116.54, 98.0, 196.0, 146.83, 196.0],
      leadNotes: [523.25, 622.25, 783.99, 0, 830.61, 783.99, 622.25, 523.25, 466.16, 587.33, 698.46, 932.33, 783.99, 698.46, 587.33, 0],
      padChord: [261.63, 311.13, 392.0],
      bassWave: 'sawtooth',
      leadWave: 'triangle',
      bassVol: 0.026,
      leadVol: 0.022,
      kickVol: 0.06,
      hatVol: 0.024,
      padEvery: 8,
    },
    {
      bpm: 140,
      bassNotes: [164.81, 329.63, 164.81, 329.63, 146.83, 293.66, 146.83, 293.66, 130.81, 261.63, 130.81, 261.63, 123.47, 246.94, 146.83, 293.66],
      leadNotes: [659.25, 987.77, 783.99, 659.25, 587.33, 880.0, 739.99, 587.33, 523.25, 783.99, 659.25, 523.25, 493.88, 659.25, 739.99, 987.77],
      padChord: [329.63, 392.0, 493.88],
      bassWave: 'triangle',
      leadWave: 'square',
      bassVol: 0.026,
      leadVol: 0.017,
      kickVol: 0.06,
      hatVol: 0.024,
      padEvery: 16,
    },
  ],

  // Crisp 128 BPM beat-locked synth tracks for RhythmPulse & BeatDrop
  rhythm: [
    {
      bpm: 128,
      bassNotes: [130.81, 0, 261.63, 130.81, 164.81, 0, 329.63, 164.81, 174.61, 0, 349.23, 174.61, 196.0, 0, 392.0, 196.0],
      leadNotes: [523.25, 0, 659.25, 0, 783.99, 0, 659.25, 0, 880.0, 0, 783.99, 0, 1046.5, 0, 783.99, 0],
      padChord: [261.63, 329.63, 392.0],
      bassWave: 'sawtooth',
      leadWave: 'triangle',
      bassVol: 0.032,
      leadVol: 0.028,
      kickVol: 0.072,
      hatVol: 0.025,
      padEvery: 4,
    },
    {
      bpm: 128,
      bassNotes: [110.0, 0, 220.0, 110.0, 174.61, 0, 349.23, 174.61, 130.81, 0, 261.63, 130.81, 196.0, 0, 392.0, 196.0],
      leadNotes: [440.0, 0, 659.25, 0, 880.0, 0, 698.46, 0, 783.99, 0, 1046.5, 0, 987.77, 0, 783.99, 0],
      padChord: [220.0, 261.63, 329.63],
      bassWave: 'sawtooth',
      leadWave: 'triangle',
      bassVol: 0.032,
      leadVol: 0.028,
      kickVol: 0.072,
      hatVol: 0.026,
      padEvery: 4,
    },
  ],

  // Progressive synthwave playlist synced to Cyber Dash 128 BPM jumps & sectors
  cyberdash: [
    {
      bpm: 128,
      bassNotes: [
        130.81, 0, 130.81, 261.63, 130.81, 196.0, 261.63, 0,
        155.56, 0, 155.56, 311.13, 155.56, 233.08, 311.13, 0,
        103.83, 0, 103.83, 207.65, 103.83, 155.56, 207.65, 0,
        116.54, 0, 116.54, 233.08, 146.83, 174.61, 196.0, 233.08,
        87.31, 174.61, 87.31, 174.61, 103.83, 207.65, 130.81, 0,
        98.0, 196.0, 98.0, 196.0, 116.54, 233.08, 146.83, 0,
        103.83, 207.65, 155.56, 207.65, 116.54, 233.08, 174.61, 233.08,
        123.47, 246.94, 146.83, 196.0, 246.94, 196.0, 146.83, 98.0,
        130.81, 261.63, 130.81, 261.63, 196.0, 130.81, 261.63, 196.0,
        103.83, 207.65, 103.83, 207.65, 155.56, 103.83, 207.65, 155.56,
        155.56, 311.13, 155.56, 311.13, 233.08, 155.56, 311.13, 233.08,
        98.0, 196.0, 123.47, 246.94, 146.83, 293.66, 196.0, 146.83,
        130.81, 130.81, 261.63, 196.0, 155.56, 155.56, 311.13, 233.08,
        174.61, 174.61, 349.23, 261.63, 155.56, 196.0, 233.08, 196.0,
        103.83, 207.65, 116.54, 233.08, 130.81, 261.63, 155.56, 311.13,
        196.0, 98.0, 146.83, 196.0, 246.94, 196.0, 146.83, 130.81,
      ],
      leadNotes: [
        523.25, 0, 622.25, 0, 783.99, 698.46, 622.25, 0,
        622.25, 0, 783.99, 0, 932.33, 783.99, 698.46, 0,
        415.3, 0, 523.25, 0, 622.25, 587.33, 523.25, 0,
        466.16, 587.33, 698.46, 0, 932.33, 783.99, 698.46, 587.33,
        698.46, 0, 830.61, 0, 1046.5, 932.33, 830.61, 698.46,
        783.99, 0, 932.33, 0, 1174.66, 1046.5, 932.33, 783.99,
        830.61, 932.33, 1046.5, 0, 1174.66, 1046.5, 932.33, 830.61,
        783.99, 0, 987.77, 1174.66, 1046.5, 987.77, 783.99, 0,
        1046.5, 783.99, 622.25, 1046.5, 932.33, 783.99, 622.25, 0,
        830.61, 622.25, 523.25, 830.61, 783.99, 622.25, 523.25, 0,
        1244.51, 932.33, 783.99, 1244.51, 1174.66, 932.33, 783.99, 0,
        1174.66, 987.77, 783.99, 587.33, 783.99, 987.77, 1174.66, 1479.98,
        1046.5, 1244.51, 1567.98, 1244.51, 1174.66, 1396.91, 1567.98, 0,
        1396.91, 1244.51, 1046.5, 932.33, 783.99, 932.33, 1046.5, 0,
        830.61, 1046.5, 932.33, 1174.66, 1046.5, 1244.51, 1567.98, 1396.91,
        1567.98, 1479.98, 1174.66, 987.77, 783.99, 698.46, 622.25, 587.33,
      ],
      padChord: [261.63, 311.13, 392.0],
      padChords: [
        [261.63, 311.13, 392.0],
        [207.65, 261.63, 311.13],
        [174.61, 207.65, 261.63],
        [233.08, 293.66, 349.23],
        [261.63, 311.13, 392.0],
        [207.65, 261.63, 311.13],
        [311.13, 392.0, 466.16],
        [196.0, 246.94, 349.23],
      ],
      bassWave: 'sawtooth',
      leadWave: 'triangle',
      bassVol: 0.029,
      leadVol: 0.025,
      kickVol: 0.068,
      hatVol: 0.024,
      padEvery: 4,
    },
    // Neon Velocity Overdrive (128 BPM Em -> C -> D -> Bm)
    {
      bpm: 128,
      bassNotes: [
        164.81, 0, 164.81, 329.63, 164.81, 246.94, 329.63, 0,
        130.81, 0, 130.81, 261.63, 130.81, 196.0, 261.63, 0,
        146.83, 0, 146.83, 293.66, 146.83, 220.0, 293.66, 0,
        123.47, 0, 123.47, 246.94, 146.83, 185.0, 246.94, 196.0,
      ],
      leadNotes: [
        659.25, 0, 783.99, 987.77, 880.0, 783.99, 659.25, 0,
        523.25, 0, 659.25, 783.99, 1046.5, 987.77, 783.99, 0,
        587.33, 739.99, 880.0, 0, 1174.66, 987.77, 880.0, 739.99,
        493.88, 659.25, 739.99, 987.77, 880.0, 739.99, 659.25, 587.33,
      ],
      padChord: [329.63, 392.0, 493.88],
      padChords: [
        [329.63, 392.0, 493.88],
        [261.63, 329.63, 392.0],
        [293.66, 369.99, 440.0],
        [246.94, 293.66, 369.99],
      ],
      bassWave: 'sawtooth',
      leadWave: 'triangle',
      bassVol: 0.029,
      leadVol: 0.025,
      kickVol: 0.068,
      hatVol: 0.024,
      padEvery: 4,
    },
  ],
};

export function getMusicTrackForGame(gameId: GameId, category: GameCategory): MusicTrackId {
  if (gameId === 'cyberdash') return 'cyberdash';
  if (gameId === 'rhythmpulse' || gameId === 'beatdrop') return 'rhythm';
  switch (category) {
    case 'Sports':
      return 'sports';
    case 'Action':
      return 'action';
    case 'Adventure':
      return 'adventure';
    case 'Arcade':
      return 'arcade';
    case 'Puzzle':
      return 'puzzle';
    case 'Reflex':
      return 'reflex';
    default:
      return 'arcade';
  }
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private musicBus: AudioNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private enabled = true;
  private unlocked = false;

  // Procedural background music scheduler state
  private activeTrack: MusicTrackId | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private loopCountOnVariant = 0;
  private variantIndexByTrack: Partial<Record<MusicTrackId, number>> = {};
  private nextStepTime = 0;
  private beatPeriodSec = 60 / 128;
  private lastBeatAnchorTime = 0;

  public setEnabled(val: boolean) {
    this.enabled = val;
    if (!val) {
      this.stopMusicLoopOnly();
    } else if (this.activeTrack && this.unlocked) {
      this.startMusic(this.activeTrack);
    }
  }

  public unlock() {
    if (this.unlocked && this.ctx?.state === 'running') {
      if (this.activeTrack && this.musicTimer === null && this.enabled) {
        this.startMusic(this.activeTrack);
      }
      return;
    }
    this.unlocked = true;
    const ctx = this.getContext();
    if (ctx && this.activeTrack && this.musicTimer === null && this.enabled) {
      this.startMusic(this.activeTrack);
    }
  }

  public isMusicPlaying(track?: MusicTrackId): boolean {
    if (this.musicTimer === null) return false;
    return track ? this.activeTrack === track : Boolean(this.activeTrack);
  }

  public getRhythmBeatPeriod(): number {
    return this.beatPeriodSec;
  }

  /** Returns 0..1 progress within the current musical beat (0 = exact beat hit) */
  public getRhythmBeatProgress(): number {
    const ctx = this.ctx;
    if (!ctx || this.beatPeriodSec <= 0) {
      return ((performance.now() / 1000) % 0.46875) / 0.46875;
    }
    const raw = (ctx.currentTime - this.lastBeatAnchorTime) % this.beatPeriodSec;
    return ((raw + this.beatPeriodSec) % this.beatPeriodSec) / this.beatPeriodSec;
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getMusicBus(ctx: AudioContext): AudioNode {
    if (this.musicBus) return this.musicBus;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-16, ctx.currentTime);
    comp.knee.setValueAtTime(18, ctx.currentTime);
    comp.ratio.setValueAtTime(3.5, ctx.currentTime);
    comp.attack.setValueAtTime(0.01, ctx.currentTime);
    comp.release.setValueAtTime(0.18, ctx.currentTime);

    const warmth = ctx.createBiquadFilter();
    warmth.type = 'lowpass';
    warmth.frequency.setValueAtTime(6400, ctx.currentTime);

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.92, ctx.currentTime);

    warmth.connect(comp);
    comp.connect(master);
    master.connect(ctx.destination);
    this.musicBus = warmth;
    return warmth;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 1.6);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private scheduleSynthNote(
    ctx: AudioContext,
    when: number,
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    slideTo?: number
  ) {
    if (freq <= 0 || volume <= 0) return;
    const safeWhen = Math.max(when, ctx.currentTime + 0.005);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, safeWhen);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), safeWhen + duration);
    }
    gain.gain.setValueAtTime(0.0001, safeWhen);
    gain.gain.linearRampToValueAtTime(volume, safeWhen + Math.min(0.018, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.001, safeWhen + duration * 0.9);
    gain.gain.linearRampToValueAtTime(0.00001, safeWhen + duration);
    osc.connect(gain);
    gain.connect(this.getMusicBus(ctx));
    osc.start(safeWhen);
    osc.stop(safeWhen + duration + 0.025);
  }

  private scheduleMusicHat(ctx: AudioContext, when: number, volume: number) {
    if (volume <= 0) return;
    const safeWhen = Math.max(when, ctx.currentTime + 0.005);
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(5600, safeWhen);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, safeWhen);
    gain.gain.linearRampToValueAtTime(volume, safeWhen + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0002, safeWhen + 0.048);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.getMusicBus(ctx));
    src.start(safeWhen);
    src.stop(safeWhen + 0.06);
  }

  private stopMusicLoopOnly() {
    if (this.musicTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public startMusic(track: MusicTrackId) {
    const prevTrack = this.activeTrack;
    this.activeTrack = track;
    if (!this.enabled || !this.unlocked || typeof window === 'undefined') return;
    if (prevTrack === track && this.musicTimer !== null) return;

    this.stopMusicLoopOnly();
    const ctx = this.getContext();
    if (!ctx) return;

    const variants = TRACK_PLAYLISTS[track];
    if (prevTrack && prevTrack !== track) {
      const nextIdx = ((this.variantIndexByTrack[track] ?? 0) + 1) % variants.length;
      this.variantIndexByTrack[track] = nextIdx;
    }

    const activeVariant = variants[(this.variantIndexByTrack[track] ?? 0) % variants.length];
    this.beatPeriodSec = 60 / activeVariant.bpm;
    this.musicStep = 0;
    this.loopCountOnVariant = 0;
    this.nextStepTime = ctx.currentTime + 0.06;
    this.lastBeatAnchorTime = this.nextStepTime;

    const tickScheduler = () => {
      if (!this.enabled || !this.activeTrack) return;
      const c = this.getContext();
      if (!c || c.state !== 'running') return;
      const trackVariants = TRACK_PLAYLISTS[this.activeTrack];
      let variantIdx = (this.variantIndexByTrack[this.activeTrack] ?? 0) % trackVariants.length;
      let p = trackVariants[variantIdx];

      // Prevent stale-timestamp burst catch-up after browser resume or tab switch
      if (this.nextStepTime < c.currentTime + 0.015) {
        this.nextStepTime = c.currentTime + 0.045;
      }

      const horizon = c.currentTime + 0.24;
      let guard = 0;
      while (this.nextStepTime < horizon && guard < 8) {
        guard += 1;
        const seqLen = Math.max(16, p.bassNotes.length);
        const currentStepSec = 60 / p.bpm / 2;
        this.beatPeriodSec = 60 / p.bpm;
        const idx = this.musicStep % seqLen;
        const when = this.nextStepTime;

        if (idx % 2 === 0) {
          this.lastBeatAnchorTime = when;
        }

        // Kick on downbeats
        const kickPattern =
          this.activeTrack === 'rhythm' ||
          this.activeTrack === 'action' ||
          this.activeTrack === 'reflex' ||
          this.activeTrack === 'cyberdash'
            ? idx % 2 === 0
            : idx % 4 === 0;
        if (kickPattern) {
          this.scheduleSynthNote(c, when, 124, 0.12, 'sine', p.kickVol, 44);
        }

        // Smooth offbeat hi-hat
        if (idx % 2 === 1) {
          this.scheduleMusicHat(c, when, p.hatVol);
        }

        // Bassline
        const bassFreq = p.bassNotes[idx % p.bassNotes.length] ?? 0;
        if (bassFreq > 0) {
          this.scheduleSynthNote(c, when, bassFreq, currentStepSec * 0.88, p.bassWave, p.bassVol);
        }

        // Melody / Arpeggio
        const leadFreq = p.leadNotes[idx % p.leadNotes.length] ?? 0;
        if (leadFreq > 0) {
          this.scheduleSynthNote(c, when, leadFreq, currentStepSec * 0.92, p.leadWave, p.leadVol);
        }

        // Soft sustained chord pad
        if (idx % p.padEvery === 0) {
          const chord =
            p.padChords && p.padChords.length > 0
              ? p.padChords[Math.floor(idx / p.padEvery) % p.padChords.length]
              : p.padChord;
          for (const pf of chord) {
            this.scheduleSynthNote(c, when, pf, currentStepSec * (p.padEvery - 0.35), 'sine', 0.0085);
          }
        }

        this.nextStepTime += currentStepSec;
        this.musicStep += 1;

        // Smoothly rotate to next track in playlist after completing pattern loops
        if (this.musicStep >= seqLen) {
          this.musicStep = 0;
          this.loopCountOnVariant += 1;
          const loopsPerSong = seqLen >= 64 ? 1 : seqLen >= 32 ? 2 : 3;
          if (this.loopCountOnVariant >= loopsPerSong && trackVariants.length > 1) {
            this.loopCountOnVariant = 0;
            variantIdx = (variantIdx + 1) % trackVariants.length;
            this.variantIndexByTrack[this.activeTrack] = variantIdx;
            p = trackVariants[variantIdx];
          }
        }
      }
    };

    tickScheduler();
    this.musicTimer = window.setInterval(tickScheduler, 32);
  }

  public stopMusic(clearTrack = false) {
    if (clearTrack) {
      this.activeTrack = null;
    }
    this.stopMusicLoopOnly();
  }

  /** Clean melodic cue for PatternPulse WATCH sequence */
  public playPatternCue(padId: number) {
    this.unlock();
    const freqs = [329.63, 392.0, 493.88, 587.33];
    const f = freqs[Math.abs(padId) % freqs.length];
    this.tone(f, 0.2, 'triangle', 0.09);
    this.tone(f * 0.5, 0.14, 'sine', 0.045);
  }

  /** Interactive switchable beat groove triggered whenever a PatternPulse pad is pressed */
  public playPatternBeat(padId: number, beatStep = 0) {
    this.unlock();
    const id = Math.abs(padId) % 4;
    const grooveNotes: number[][] = [
      [261.63, 329.63, 392.0, 523.25], // Kit 0 (Blue): 808 House Groove
      [293.66, 369.99, 440.0, 587.33], // Kit 1 (Emerald): Funk Synth Groove
      [329.63, 415.3, 493.88, 659.25], // Kit 2 (Amber): Electric Rhodes Groove
      [349.23, 440.0, 523.25, 698.46], // Kit 3 (Rose): Electro Drop Groove
    ];
    const chord = grooveNotes[id];
    const accent = chord[beatStep % chord.length];

    if (id === 0) {
      // Deep 808 kick + crisp off-hat + warm sub chord
      this.tone(135, 0.14, 'sine', 0.12, 0, 44);
      this.noise(0.05, 'highpass', 5800, 0.035, 0.09, 1.0);
      this.tone(accent, 0.22, 'triangle', 0.085, 0);
      this.tone(chord[2], 0.16, 'sine', 0.04, 0.08);
    } else if (id === 1) {
      // Punchy snare snap + funk bass stab
      this.noise(0.11, 'bandpass', 1800, 0.07, 0, 1.3);
      this.tone(185, 0.09, 'triangle', 0.08, 0, 95);
      this.tone(accent, 0.18, 'sawtooth', 0.045, 0);
      this.tone(chord[1], 0.14, 'triangle', 0.055, 0.09);
    } else if (id === 2) {
      // Tom bounce + electric shimmer chord
      this.tone(210, 0.12, 'sine', 0.09, 0, 115);
      this.noise(0.045, 'highpass', 6400, 0.03, 0.06, 1.2);
      this.tone(accent, 0.24, 'sine', 0.09, 0);
      this.tone(chord[3], 0.16, 'triangle', 0.045, 0.07);
    } else {
      // Electro drop kick + bright arp double-hit
      this.tone(155, 0.12, 'sine', 0.11, 0, 48);
      this.noise(0.07, 'highpass', 4800, 0.04, 0, 1.1);
      this.tone(accent, 0.15, 'triangle', 0.085, 0);
      this.tone(accent * 1.25, 0.15, 'triangle', 0.065, 0.085);
    }
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.08,
    delay = 0,
    slideTo?: number
  ) {
    const ctx = this.getContext();
    if (!ctx) return;

    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + duration);
    }

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  private noise(
    duration: number,
    filterType: BiquadFilterType,
    freq: number,
    volume = 0.07,
    delay = 0,
    q = 1.2,
    slideFreqTo?: number,
    attack = 0.015
  ) {
    const ctx = this.getContext();
    if (!ctx) return;

    const start = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, start);
    filter.Q.setValueAtTime(q, start);
    if (slideFreqTo) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, slideFreqTo), start + duration);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0008, start);
    gain.gain.linearRampToValueAtTime(volume, start + Math.min(attack, duration * 0.45));
    gain.gain.exponentialRampToValueAtTime(0.0008, start + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    src.start(start);
    src.stop(start + duration + 0.03);
  }

  playTap() {
    this.unlock();
    haptics.tap();
    this.tone(520, 0.055, 'triangle', 0.06);
  }

  playMove() {
    this.unlock();
    haptics.move();
    this.tone(240, 0.04, 'sine', 0.04);
  }

  playRotate() {
    this.unlock();
    haptics.tick();
    this.tone(420, 0.06, 'triangle', 0.05, 0, 560);
  }

  playScore() {
    this.unlock();
    haptics.score();
    this.tone(587.33, 0.08, 'triangle', 0.07);
    this.tone(880, 0.12, 'triangle', 0.07, 0.06);
  }

  playLineClear(lines = 1) {
    this.unlock();
    haptics.powerUp();
    const base = lines >= 4 ? 660 : 520;
    this.tone(base, 0.09, 'square', 0.05);
    this.tone(base * 1.25, 0.09, 'square', 0.05, 0.06);
    this.tone(base * 1.5, 0.16, 'triangle', 0.07, 0.12);
  }

  playHit() {
    this.unlock();
    haptics.impact();
    this.tone(360, 0.06, 'triangle', 0.07, 0, 260);
  }

  playBreak() {
    this.unlock();
    haptics.impact();
    this.tone(620, 0.07, 'square', 0.045, 0, 820);
  }

  playMatch() {
    this.unlock();
    haptics.score();
    this.tone(523.25, 0.08, 'sine', 0.07);
    this.tone(659.25, 0.09, 'sine', 0.07, 0.07);
    this.tone(783.99, 0.14, 'sine', 0.07, 0.14);
  }

  playError() {
    this.unlock();
    haptics.error();
    this.tone(190, 0.14, 'sawtooth', 0.05, 0, 130);
  }

  playWin() {
    this.unlock();
    haptics.win();
    this.tone(523.25, 0.1, 'triangle', 0.08, 0);
    this.tone(659.25, 0.1, 'triangle', 0.08, 0.09);
    this.tone(783.99, 0.1, 'triangle', 0.08, 0.18);
    this.tone(1046.5, 0.24, 'triangle', 0.09, 0.27);
  }

  playGameOver() {
    this.unlock();
    haptics.error();
    this.tone(340, 0.14, 'sawtooth', 0.05, 0);
    this.tone(260, 0.14, 'sawtooth', 0.05, 0.12);
    this.tone(180, 0.28, 'sawtooth', 0.05, 0.24);
  }

  playPowerUp() {
    this.unlock();
    haptics.powerUp();
    this.tone(440, 0.07, 'triangle', 0.07, 0);
    this.tone(660, 0.07, 'triangle', 0.07, 0.05);
    this.tone(880, 0.12, 'triangle', 0.08, 0.1);
  }

  playLaser() {
    this.unlock();
    haptics.tap();
    this.tone(920, 0.07, 'square', 0.035, 0, 320);
  }

  playShoot() {
    this.unlock();
    haptics.tap();
    this.tone(760, 0.07, 'square', 0.04, 0, 260);
  }

  playJump() {
    this.unlock();
    haptics.move();
    this.tone(320, 0.09, 'triangle', 0.06, 0, 680);
  }

  /** Plays a C-minor pentatonic synth pulse synced to dash jumps */
  playBeatJump(step: number, isDouble = false) {
    this.unlock();
    haptics.move();
    const scale = [523.25, 622.25, 698.46, 783.99, 932.33, 1046.5];
    const base = scale[Math.abs(step) % scale.length];
    this.tone(isDouble ? base * 1.25 : base, 0.11, 'triangle', 0.075, 0, (isDouble ? base * 1.5 : base * 1.18));
    this.tone(base * 0.5, 0.09, 'sine', 0.055, 0);
  }

  playBounce() {
    this.unlock();
    haptics.impact();
    this.tone(480, 0.065, 'sine', 0.065, 0, 720);
  }

  playLevelUp() {
    this.unlock();
    haptics.powerUp();
    this.tone(523.25, 0.08, 'triangle', 0.07, 0);
    this.tone(659.25, 0.08, 'triangle', 0.07, 0.07);
    this.tone(783.99, 0.08, 'triangle', 0.07, 0.14);
    this.tone(1046.5, 0.18, 'triangle', 0.08, 0.21);
  }

  playAchievement() {
    this.unlock();
    haptics.achievement();
    this.tone(587.33, 0.09, 'triangle', 0.08, 0);
    this.tone(783.99, 0.09, 'triangle', 0.08, 0.08);
    this.tone(1174.66, 0.22, 'triangle', 0.09, 0.16);
  }

  playCrowdCheer(intensity: 'goal' | 'win' = 'goal') {
    this.unlock();
    haptics.win();
    const swellDur = intensity === 'win' ? 1.55 : 1.05;
    this.noise(swellDur, 'bandpass', 720, intensity === 'win' ? 0.12 : 0.095, 0.02, 0.85, 1180, 0.18);
    this.noise(swellDur * 0.9, 'bandpass', 1550, 0.065, 0.06, 0.7, 2100, 0.2);
    this.noise(swellDur * 0.75, 'highpass', 2400, 0.032, 0.12, 0.6, undefined, 0.22);

    this.tone(523.25, 0.13, 'triangle', 0.065, 0);
    this.tone(659.25, 0.13, 'triangle', 0.065, 0.07);
    this.tone(783.99, 0.16, 'triangle', 0.07, 0.14);
    if (intensity === 'win') {
      this.tone(1046.5, 0.28, 'triangle', 0.08, 0.22);
    }
  }

  playWhistle() {
    this.unlock();
    haptics.tap();
    const ctx = this.getContext();
    if (!ctx) return;

    const start = ctx.currentTime;
    const dur = 0.26;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(2740, start);
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(34, start);
    lfoGain.gain.setValueAtTime(110, start);

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.055, start + 0.02);
    gain.gain.setValueAtTime(0.05, start + dur - 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    lfo.start(start);
    osc.stop(start + dur + 0.02);
    lfo.stop(start + dur + 0.02);
  }

  playKick() {
    this.unlock();
    haptics.impact();
    this.tone(155, 0.11, 'sine', 0.11, 0, 44);
    this.noise(0.07, 'lowpass', 480, 0.075, 0, 0.9, 180, 0.005);
  }

  playSwish() {
    this.unlock();
    haptics.score();
    this.noise(0.14, 'bandpass', 2400, 0.065, 0, 1.7, 780, 0.015);
    this.tone(880, 0.08, 'sine', 0.045, 0.03, 1180);
  }

  playStrike() {
    this.unlock();
    haptics.win();
    this.noise(0.14, 'bandpass', 1100, 0.085, 0, 1.1, 460, 0.006);
    this.tone(420, 0.06, 'triangle', 0.065, 0, 260);
    this.tone(540, 0.06, 'triangle', 0.055, 0.05, 320);
    this.tone(680, 0.07, 'triangle', 0.045, 0.1, 390);
  }

  playExplosion() {
    this.unlock();
    haptics.impact();
    this.tone(115, 0.24, 'sawtooth', 0.075, 0, 32);
    this.noise(0.28, 'lowpass', 680, 0.11, 0, 0.85, 110, 0.008);
  }

  playSplash() {
    this.unlock();
    haptics.error();
    this.noise(0.22, 'bandpass', 1450, 0.08, 0, 1.4, 480, 0.01);
    this.tone(330, 0.1, 'sine', 0.05, 0.02, 540);
  }

  playRim() {
    this.unlock();
    haptics.impact();
    this.tone(910, 0.12, 'triangle', 0.055, 0, 620);
    this.tone(1360, 0.1, 'sine', 0.04, 0.005, 980);
  }
}

export const sound = new SoundEngine();
