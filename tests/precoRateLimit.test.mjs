import assert from 'node:assert';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { parseRateLimit, esperaRateLimit, ESPACAMENTO_MS } = require('../electron/preco.js');

// Headers reais observados ao vivo na API trade2 em 2026-12-24.
const busca = parseRateLimit('5:10:60,15:60:300,30:300:1800,600:21600:3600');
assert.deepEqual(busca[0], { hits: 5, periodo: 10, restricao: 60 });
assert.equal(busca.length, 4);
assert.deepEqual(parseRateLimit(''), []);
assert.deepEqual(parseRateLimit(null), []);

// Espacamento minimo da busca: 2s, o que a janela 5/10s permite
// (antes era cooldown fixo de 5s).
assert.equal(ESPACAMENTO_MS['trade-search-request-limit'], 2000);
const t0 = 1_000_000;
assert.equal(esperaRateLimit(busca, [], t0, 2000), 0);
assert.equal(esperaRateLimit(busca, [t0], t0 + 500, 2000), 1500);
assert.equal(esperaRateLimit(busca, [t0], t0 + 2000, 2000), 0);

// Janela cheia: 5 buscas em 10s, a sexta espera a mais antiga sair.
const cinco = [0, 2000, 4000, 6000, 8000].map((d) => t0 + d);
assert.equal(esperaRateLimit(busca, cinco, t0 + 9000, 2000), 1100);
assert.equal(esperaRateLimit(busca, cinco, t0 + 10100, 2000), 0);

// Janela longa manda no uso continuo: 15 em 60s.
const quinze = Array.from({ length: 15 }, (_, i) => t0 + i * 4000);
assert.ok(esperaRateLimit(busca, quinze, t0 + 58000, 2000) > 0);
assert.equal(esperaRateLimit(busca, quinze, t0 + 60100, 2000), 0);

// Fetch: 12/4s, espacamento curto.
const fetchRegras = parseRateLimit('12:4:10,16:12:300,50:300:300,1000:21600:1800');
assert.equal(ESPACAMENTO_MS['trade-fetch-request-limit'], 400);
assert.equal(esperaRateLimit(fetchRegras, [t0], t0 + 400, 400), 0);

console.log('precoRateLimit: ok');
