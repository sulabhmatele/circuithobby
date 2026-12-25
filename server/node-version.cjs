// Run before the site starts, is built or is tested: an older Node.js fails with an error that doesn't
// say what is wrong. Written so that an old one can run it.

const needed = require('../package.json').engines.node.replace(/[^\d.]/g, '');
const [major, minor] = needed.split('.').map(Number);
const [hasMajor, hasMinor] = process.versions.node.split('.').map(Number);

if (hasMajor < major || (hasMajor === major && hasMinor < minor)) {
  console.error(`
This needs Node.js ${needed} or newer. You have ${process.versions.node}.

1. Install the LTS version from https://nodejs.org
2. Close this terminal and open a new one
3. Run npm install, then this command again
`);
  process.exit(1);
}
