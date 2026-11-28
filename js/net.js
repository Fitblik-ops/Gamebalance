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

// Het grote scherm: wacht op één telefoon.
export function host(code, { onStatus, onConnect, onData, onClose }) {
  const Peer = PeerCtor();
  const peer = new Peer(NET.peerPrefix + code);
  let conn = null;
  let closed = false;

  peer.on('open', () => onStatus?.('Wachten op telefoon… scan de QR-code of voer de code in.'));
  peer.on('error', e => onStatus?.('Koppelfout: ' + e.type + '. Controleer internet en probeer opnieuw.'));
  peer.on('connection', c => {
    if (conn && conn.open) {
      // Er is al een telefoon gekoppeld: een tweede verbinding weigeren we.
      c.on('open', () => { try { c.send({ type: 'busy' }); c.close(); } catch { /* */ } });
      return;
    }
    conn = c;
    c.on('open', () => onConnect?.());
    c.on('data', d => { if (d && typeof d === 'object') onData?.(d); });
    c.on('close', () => { if (conn === c) { conn = null; if (!closed) onClose?.(); } });
  });

  return {
    get connected() { return !!(conn && conn.open); },
    send(msg) { if (conn && conn.open) try { conn.send(msg); } catch { /* */ } },
    dropConnection() { try { conn?.close(); } catch { /* */ } },
    destroy() { closed = true; try { conn?.close(); } catch { /* */ } try { peer.destroy(); } catch { /* */ } },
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
