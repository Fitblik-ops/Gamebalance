// Koppeling tv (host) en telefoon (controller) via PeerJS / WebRTC.
// PeerJS wordt lokaal geladen uit vendor/peerjs.min.js en zet window.Peer.
import { NET } from './config.js';

export function makeCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function PeerCtor() {
  if (typeof window.Peer !== 'function') throw new Error('Koppelbibliotheek niet geladen');
  return window.Peer;
}

// Het grote scherm: wacht op één telefoon (speler 1). Spelers 2 tot 4 kunnen er met dezelfde code bij
// komen voor 'Samen spelen'; die gaan via onExtra en hebben een eigen plek (2, 3 of 4).
// allExtra: telefoons onderling ('Alleen hier' + Tegelijk). Dit apparaat is zelf speler 1, dus elke
// telefoon die erbij komt krijgt meteen plek 2, 3 of 4.
export function host(code, { onStatus, onConnect, onData, onClose, onExtra, allExtra = false }) {
  const Peer = PeerCtor();
  const peer = new Peer(NET.peerPrefix + code);
  let conn = null;
  let closed = false;
  const extras = {}; // plek → verbinding

  const freeSlot = () => [2, 3, 4].find(n => !(extras[n] && extras[n].open && !extras[n].leaving));
  peer.on('open', () => onStatus?.('Wachten op telefoon… scan de QR-code of voer de code in.'));
  peer.on('error', e => onStatus?.('Koppelfout: ' + e.type + '. Controleer internet en probeer opnieuw.'));
  peer.on('connection', c => {
    if (allExtra || (conn && conn.open)) {
      const slot = onExtra ? freeSlot() : null;
      if (!slot) {
        // Vol: een vijfde telefoon weigeren we.
        c.on('open', () => { try { c.send({ type: 'busy' }); c.close(); } catch { /* */ } });
        return;
      }
      extras[slot] = c;
      c.on('open', () => onExtra({ type: 'join', slot }));
      c.on('data', d => { if (d && typeof d === 'object') onExtra({ type: 'data', slot, data: d }); });
      c.on('close', () => { if (extras[slot] === c) { delete extras[slot]; if (!closed) onExtra({ type: 'leave', slot }); } });
      return;
    }
    conn = c;
    c.on('open', () => onConnect?.());
    c.on('data', d => { if (d && typeof d === 'object') onData?.(d); });
    c.on('close', () => { if (conn === c) { conn = null; if (!closed) onClose?.(); } });
  });

  const sendOn = (c, msg) => { if (c && c.open) try { c.send(msg); } catch { /* */ } };
  return {
    get connected() { return !!(conn && conn.open); },
    send(msg) { sendOn(conn, msg); },
    sendTo(slot, msg) { sendOn(slot === 1 ? conn : extras[slot], msg); },
    get extraSlots() { return Object.keys(extras).map(Number).filter(n => extras[n]?.open); },
    dropExtra(slot) { const c = extras[slot]; if (!c) return; try { c.close(); } catch { /* */ } if (extras[slot] === c) { delete extras[slot]; onExtra?.({ type: 'leave', slot }); } },
    dropConnection() { try { conn?.close(); } catch { /* */ } },
    destroy() {
      closed = true;
      try { conn?.close(); } catch { /* */ }
      for (const c of Object.values(extras)) try { c.close(); } catch { /* */ }
      try { peer.destroy(); } catch { /* */ }
    },
  };
}

// De telefoon: verbindt met de tv.
export function join(code, { onStatus, onConnect, onData, onClose }) {
  const Peer = PeerCtor();
  const peer = new Peer();
  let conn = null;
  let closed = false;

  peer.on('error', e => onStatus?.('Koppelfout: ' + e.type + '. Controleer internet en scan opnieuw.'));
  peer.on('open', () => {
    conn = peer.connect(NET.peerPrefix + code, { reliable: true });
    conn.on('open', () => onConnect?.());
    conn.on('data', d => { if (d && typeof d === 'object') onData?.(d); });
    conn.on('error', e => onStatus?.('Verbindingsfout: ' + (e?.message || e)));
    conn.on('close', () => { if (!closed) onClose?.(); });
  });

  return {
    get connected() { return !!(conn && conn.open); },
    send(msg) { if (conn && conn.open) try { conn.send(msg); } catch { /* */ } },
    destroy() { closed = true; try { conn?.close(); } catch { /* */ } try { peer.destroy(); } catch { /* */ } },
  };
}
