// Herkent of er iemand op het board staat, op basis van de onrust van de sensor.
// Gebeurtenissen: 'off' (afgestapt) en 'on' (opgestapt).
import { PRESENCE } from './config.js';

export function createPresence() {
  let onBoard = false;
  let stillFor = 0;
  let activeFor = 0;
  let known = false;

  // act: standaarddeviatie in graden, of null als er (nog) geen sensordata is.
  function update(dt, act) {
    if (act == null) { stillFor = activeFor = 0; return null; }
    known = true;
    if (act < PRESENCE.stillThreshold) { stillFor += dt; activeFor = 0; }
    else if (act > PRESENCE.activeThreshold) { activeFor += dt; stillFor = 0; }
    else { stillFor = 0; activeFor = 0; }
    if (onBoard && stillFor >= PRESENCE.stillSeconds) { onBoard = false; return 'off'; }
    if (!onBoard && activeFor >= PRESENCE.activeSeconds) { onBoard = true; return 'on'; }
    return null;
  }

  return {
    update,
    get onBoard() { return onBoard; },
    get known() { return known; },
    get stillFor() { return stillFor; },
    reset(on = false) { onBoard = on; stillFor = activeFor = 0; },
  };
}
