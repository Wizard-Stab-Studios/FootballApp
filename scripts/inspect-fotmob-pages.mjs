// Temporary: report how FotMob's public web pages embed their data now
// (plain page loads only, the same HTML a browser receives).
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const pages = [
  '/leagues/47/overview/premier-league',
  '/leagues/47/fixtures/premier-league',
  '/teams/9825/squad/arsenal',
];
for (const p of pages) {
  const r = await fetch('https://www.fotmob.com' + p, { headers: { 'User-Agent': UA, Accept: 'text/html' } });
  const html = await r.text();
  const nd = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
  let keys = 'none';
  if (nd) {
    try {
      const pp = JSON.parse(nd[1]).props?.pageProps || {};
      keys = Object.keys(pp).join(',') + ' | fallback=' + Object.keys(pp.fallback || {}).slice(0, 8).join(',');
    } catch (e) { keys = 'parse error ' + e.message; }
  }
  console.log(`PAGE ${p}\n  status=${r.status} finalUrl=${r.url} bytes=${html.length}`);
  console.log(`  __NEXT_DATA__=${!!nd} keys=${keys}`);
  console.log(`  appRouter(self.__next_f)=${html.includes('self.__next_f')} json-ld=${html.includes('application/ld+json')}`);
  console.log(`  mentions: allMatches=${html.includes('allMatches')} squad=${html.includes('"squad"')} table=${html.includes('"table"')}`);
}
