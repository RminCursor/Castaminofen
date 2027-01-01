const required = [
  'ACCEPTANCE_LISTENER_EMAIL',
  'ACCEPTANCE_LISTENER_PASSWORD',
];

const configured = required.map((name) => ({
  name,
  yes: typeof process.env[name] === 'string' && process.env[name].length > 0,
}));

const email = process.env.ACCEPTANCE_LISTENER_EMAIL ?? '';
const identityConfigured = email === 'listener.acceptance@example.test';

for (const item of configured) {
  console.log(`${item.name}: ${item.yes ? 'YES' : 'NO'}`);
}
console.log(`Credential identity configured: ${identityConfigured ? 'YES' : 'NO'}`);
console.log('Secret value printed: NO');

if (configured.some((item) => !item.yes) || !identityConfigured) {
  process.exitCode = 1;
}
