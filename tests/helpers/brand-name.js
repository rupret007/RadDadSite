// The logo home link's accessible name, shared by the browser checks that find
// it by role. tests/unit/brand-name.test.js fails when either page's label
// leaves this constant behind, so renaming the logo cannot leave a stale
// locator in a spec that the full browser run would only catch late.
const brandName = 'Rad Dad DFW cover band home';
const brandVisibleWords = 'Rad Dad DFW cover band';

module.exports = { brandName, brandVisibleWords };
