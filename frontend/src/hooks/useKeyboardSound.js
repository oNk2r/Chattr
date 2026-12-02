const KEYSTROKE_PATHS = [
  "/sounds/keystroke1.mp3",
  "/sounds/keystroke2.mp3",
  "/sounds/keystroke3.mp3",
  "/sounds/keystroke4.mp3",
];

let cachedSounds = null;

function getKeyStrokeSounds() {
  if (!cachedSounds) {
    cachedSounds = KEYSTROKE_PATHS.map((src) => {
      const audio = new Audio(src);
      audio.preload = "auto";
      return audio;
    });
  }
  return cachedSounds;
}

function useKeyboardSound() {
  const playRandomKeyStrokeSound = () => {
    const sounds = getKeyStrokeSounds();
    const randomSound = sounds[Math.floor(Math.random() * sounds.length)];

    randomSound.currentTime = 0;
    randomSound.play().catch(() => {});
  };

  return { playRandomKeyStrokeSound };
}

export default useKeyboardSound;
