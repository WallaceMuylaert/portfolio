#!/usr/bin/env node
// Gera um certificado autoassinado para o celular poder usar o microfone
// (o navegador só libera o microfone em https). Precisa do openssl instalado
// (no Windows, vem junto com o Git for Windows).
'use strict';
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const dir = path.join(__dirname, '..', 'certs');
fs.mkdirSync(dir, { recursive: true });
const ips = [];
for (const list of Object.values(os.networkInterfaces())) {
  for (const a of list || []) if (a.family === 'IPv4' && !a.internal) ips.push(a.address);
}
const san = ['DNS:localhost', 'IP:127.0.0.1', ...ips.map((ip) => 'IP:' + ip)].join(',');
try {
  execFileSync('openssl', [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-sha256', '-days', '825',
    '-keyout', path.join(dir, 'key.pem'), '-out', path.join(dir, 'cert.pem'),
    '-subj', '/CN=Tributo karaoke local', '-addext', 'subjectAltName=' + san
  ], { stdio: 'inherit' });
  console.log('\nCertificado criado em certs/ para: ' + san);
  console.log('Se o IP do computador mudar, rode de novo.');
} catch (e) {
  console.error('\nNão consegui rodar o openssl. Instale o OpenSSL (ou o Git for Windows) e tente de novo.');
  process.exit(1);
}
