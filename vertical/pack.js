// The vertical pack: everything that makes one branded build different from
// another. Loaded by the page (window.DETAIL_PACK) and by main.js/tests
// (require). This base pack is plain Detail: no family features, both modes.
// See docs/FAMILY.md for every supported key.
(function (root, factory) {
  const pack = factory();
  if (typeof module === 'object' && module.exports) module.exports = pack;
  else root.DETAIL_PACK = pack;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  return {
    id: 'detail',
    product: { name: 'Detail', mark: 'D', tagline: 'Campaigner Studios' },
    family: false
  };
});
