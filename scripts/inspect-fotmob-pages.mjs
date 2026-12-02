// Temporary: find where FotMob's public pages embed their data now
// (plain page loads only, the same HTML a browser receives).
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
for (const p of ['/leagues/47/overview/premier-league', '/teams/9825/squad/arsenal']) {
  const html = await (await fetch('https://www.fotmob.com' + p, { headers: { 'User-Agent': UA, Accept: 'text/html' } })).text();
  console.log('PAGE', p);
  const scripts = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
  for (const [, attrs, body] of scripts) {
    if (body.length < 2000) continue;
    console.log(`  SCRIPT attrs=${JSON.stringify(attrs.trim()).slice(0, 120)} len=${body.length} start=${JSON.stringify(body.slice(0, 140))}`);
  }
  for (const needle of ['"allMatches"', '"squad"']) {
    const i = html.indexOf(needle);
    if (i >= 0) console.log(`  CONTEXT ${needle}: ${JSON.stringify(html.slice(Math.max(0, i - 300), i + 120))}`);
  }
}
