#!/usr/bin/env node
'use strict';
// Verwaltung per Kommandozeile: init [--force] | status | reset | revoke-sessions | unlock
const readline = require('node:readline/promises');
const crypto = require('node:crypto');
const L = require('./lib');

const dir = process.env.DATA_DIR || '/data';
const store = new L.Store(dir);
const st = store.state;
const [cmd, ...args] = process.argv.slice(2);
const user = process.env.AUTH_ACCOUNT || 'christian';

async function init() {
  if (st.secret && !args.includes('--force')) {
    console.error('2FA ist bereits eingerichtet. Zum Überschreiben: init --force (alle Sitzungen werden ungültig).');
    process.exit(1);
  }
  const secret = L.base32Encode(crypto.randomBytes(20)); // 160 Bit
  const uri = `otpauth://totp/Nexpt:${encodeURIComponent(user)}?secret=${secret}&issuer=Nexpt&period=30&digits=6&algorithm=SHA1`;
  console.log('\nFüge dieses Konto in deiner Authenticator-App hinzu:\n');
  console.log(uri + '\n');
  console.log(`Manuell: ${secret.match(/.{1,4}/g).join(' ')}\n`);
  try { require('qrcode-terminal').generate(uri, { small: true }); } catch { console.log('(QR-Anzeige nicht verfügbar, nutze die URI oder den Schlüssel oben.)'); }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const code = (await rl.question('\nGib den aktuellen 6-stelligen Code zur Bestätigung ein: ')).trim();
  rl.close();
  const step = L.verifyTotp(L.base32Decode(secret), code, Date.now(), -1);
  if (step === null) { console.error('Code falsch. Es wurde nichts gespeichert.'); process.exit(1); }
  const set = L.makeRecoverySet(10);
  Object.assign(st, { secret, enrolledAt: new Date().toISOString(), lastStep: step, generation: (st.generation || 0) + 1, recovery: set.hashed });
  store.save();
  console.log('\n2FA ist aktiv. Wiederherstellungscodes (werden nur jetzt angezeigt, sicher aufbewahren):\n');
  set.codes.forEach((c) => console.log('  ' + c));
  console.log('');
}

function main() {
  switch (cmd) {
    case 'init': return init();
    case 'status':
      console.log(JSON.stringify({ enrolled: !!st.secret, enrolledAt: st.enrolledAt, recoveryCodesLeft: st.recovery.length, generation: st.generation, lastLogin: st.lastLogin, failuresLastHour: (st.limits.global || []).filter((t) => Date.now() - t < 3600e3).length }, null, 2));
      return;
    case 'reset':
      Object.assign(st, { secret: null, enrolledAt: null, lastStep: -1, recovery: [], generation: (st.generation || 0) + 1 });
      store.save(); console.log('Secret gelöscht, alle Sitzungen ungültig. Neu einrichten mit: init'); return;
    case 'revoke-sessions':
      st.generation = (st.generation || 0) + 1; store.save(); console.log('Alle Sitzungen widerrufen.'); return;
    case 'unlock':
      st.limits = { ips: {}, global: [] }; st.limitsEpoch = (st.limitsEpoch || 0) + 1; store.save(); console.log('Sperren aufgehoben.'); return;
    default:
      console.error('Verwendung: node cli.js init [--force] | status | reset | revoke-sessions | unlock'); process.exit(2);
  }
}
Promise.resolve(main()).catch((e) => { console.error(e.message); process.exit(1); });
