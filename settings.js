// What the learner chose in the settings page. The browser remembers it.
const DEFAULTS = {
  language: 'he', // or 'en'
  english: true, // show the English word under the Hebrew one
  fingerColours: true,
  slow: false, // the demo
  autoNext: false, // go on by itself after a success
  developer: false, // show what the recognition saw, and keep the attempts
};

export const settings = { ...DEFAULTS, ...load() };

// How the character is drawn, for drawStill().
export const look = () => ({ colourFingertips: settings.fingerColours });

export function changeSetting(name, value) {
  settings[name] = value;
  try {
    localStorage.setItem('settings', JSON.stringify(settings));
  } catch {
    // Remembered until the page is closed.
  }
}

// The browser may block storage, or hold something damaged.
function load() {
  try {
    return JSON.parse(localStorage.getItem('settings'));
  } catch {
    return null;
  }
}
