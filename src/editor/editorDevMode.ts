// Developer stats overlay. Toggle it from Settings -> Experimental, or from the console:
//
//   dr3Editor.dev()       toggle, returns the new state
//   dr3Editor.dev(true)   enable
//   dr3Editor.dev(false)  disable
//   dr3Editor.devMode     current state
//
// One piece of state, two front doors, so flipping it either way keeps them in sync: the console
// API and the Settings toggle both read/write through setDevMode below. Off by default, and the
// choice is remembered so a reload does not drop you out of it mid-investigation.

const DEV_MODE_STORAGE_KEY = 'dancerail3-editor:devMode';

let isDevModeEnabled = false;
const listeners = new Set<(enabled: boolean) => void>();

const readStoredDevMode = () => {
  try {
    return window.localStorage.getItem(DEV_MODE_STORAGE_KEY) === 'true';
  } catch {
    // Private browsing and blocked site data both throw here rather than returning null.
    return false;
  }
};

const writeStoredDevMode = (enabled: boolean) => {
  try {
    window.localStorage.setItem(DEV_MODE_STORAGE_KEY, String(enabled));
  } catch {
    // Not being able to remember the choice is not a reason to refuse to apply it.
  }
};

export const setDevMode = (enabled: boolean) => {
  if (isDevModeEnabled === enabled) {
    return isDevModeEnabled;
  }

  isDevModeEnabled = enabled;
  writeStoredDevMode(enabled);
  listeners.forEach(listener => listener(enabled));
  return isDevModeEnabled;
};

export const getDevMode = () => isDevModeEnabled;

export const subscribeToDevMode = (listener: (enabled: boolean) => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

let isInstalled = false;

export const installDevModeConsoleApi = () => {
  if (isInstalled || typeof window === 'undefined') {
    return;
  }

  isInstalled = true;
  isDevModeEnabled = readStoredDevMode();

  Object.defineProperty(window, 'dr3Editor', {
    configurable: true,
    value: Object.defineProperty(
      {
        dev: (enabled?: boolean) => setDevMode(enabled === undefined ? !isDevModeEnabled : enabled),
      },
      'devMode',
      { enumerable: true, get: getDevMode },
    ),
  });
};
