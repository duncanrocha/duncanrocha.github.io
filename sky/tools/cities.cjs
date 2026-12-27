// Usage: node cities.cjs <node_modules> <out>. City names from GeoNames (CC BY 4.0), time zones from tz-lookup.
const [,, nm, out] = process.argv, c = require(nm + '/all-the-cities'), tz = require(nm + '/tz-lookup'), fs = require('fs');
const z = [], zi = t => { let i = z.indexOf(t); if (i < 0) i = z.push(t) - 1; return i; }, big = {};
const rows = c.filter(x => x.population >= (x.country === 'US' ? 1000 : 50000) && x.featureCode !== 'PPLX').sort((a, b) => b.population - a.population).map(x => {
  const [lo, la] = x.loc.coordinates, t = zi(tz(la, lo));
  big[z[t]] ??= [x.name, +la.toFixed(2), +lo.toFixed(2)];
  return [x.name, x.country === 'US' ? x.adminCode : x.country, +la.toFixed(2), +lo.toFixed(2), t];
});
fs.writeFileSync(out + '/cities.json', JSON.stringify({ z, c: rows })); fs.writeFileSync(out + '/zones.json', JSON.stringify(big));
console.log(rows.length, z.length, big['America/Chicago']);
