// Trade-specific tools and rules. The base build has none.
(function (root, factory) {
  const extras = factory();
  if (typeof module === 'object' && module.exports) module.exports = extras;
  else root.DETAIL_EXTRAS = extras;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  return { tools: [], rules: [] };
});
