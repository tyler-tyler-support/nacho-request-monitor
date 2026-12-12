/**
 * Fails a release when the git tag doesn't match the extension's manifest version.
 *   node scripts/check-release-version.js v0.1.0
 */
const fs = require('fs');
const path = require('path');

/** @param {string} tag e.g. "v0.1.0"  @param {string} manifestVersion e.g. "0.1.0" */
function checkReleaseTag(tag, manifestVersion) {
  if (!/^v\d+\.\d+\.\d+$/.test(tag)) {
    return { ok: false, message: `Tag "${tag}" is not a release tag like v1.2.3.` };
  }
  if (tag !== `v${manifestVersion}`) {
    return { ok: false, message: `Tag ${tag} does not match the manifest version ${manifestVersion} (src/manifest.json). Bump the version first, or fix the tag.` };
  }
  return { ok: true, message: `Tag ${tag} matches manifest version ${manifestVersion}.` };
}

module.exports = { checkReleaseTag };

if (require.main === module) {
  const manifest = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../src/manifest.json'), 'utf8'));
  const result = checkReleaseTag(process.argv[2] || '', manifest.version);
  console.log(result.message);
  process.exit(result.ok ? 0 : 1);
}
