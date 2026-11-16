const [major] = process.versions.node.split('.').map(Number);
const lifecycle = process.env.npm_lifecycle_event || 'start';
const command = lifecycle.replace(/^pre/, '');

if (major < 22 || major === 23) {
  console.error(
    `\nThis project needs Node 22 LTS or Node 24.\n` +
    `You are running Node ${process.versions.node}, which is not supported: ` +
    `better-sqlite3 can segfault on Node 23.x.\n\n` +
    `Switch first, then retry:\n` +
    `  nvm use\n` +
    `  npm run ${command}\n`
  );
  process.exit(1);
}
