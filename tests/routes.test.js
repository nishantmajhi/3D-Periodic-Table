// The addresses the app answers to. They used to be three Next.js pages
// (app/page.jsx, app/element/[symbol]/page.jsx and
// app/element/[symbol]/isotope/[mass]/page.jsx); now one page reads the
// path itself, and it must hand the scene the same initialTarget those
// pages did.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRoute, overviewPath, elementPath, isotopePath } from '../src/routes.js';

test('the root opens the overview', () => {
  assert.equal(parseRoute('/'), null);
  assert.equal(parseRoute(''), null);
});

test('/element/<symbol> opens that element, symbol passed as written', () => {
  assert.deepEqual(parseRoute('/element/Fe'), { symbol: 'Fe' });
  assert.deepEqual(parseRoute('/element/fe'), { symbol: 'fe' });
});

test('/element/<symbol>/isotope/<mass> opens that isotope', () => {
  assert.deepEqual(parseRoute('/element/Fe/isotope/56'), { symbol: 'Fe', mass: 56 });
});

test('a mass is read the way the isotope page read it, with parseInt', () => {
  assert.deepEqual(parseRoute('/element/U/isotope/238abc'), { symbol: 'U', mass: 238 });
  assert.deepEqual(parseRoute('/element/U/isotope/abc'), { symbol: 'U', mass: null });
});

test('a trailing slash is the same address', () => {
  assert.deepEqual(parseRoute('/element/Fe/'), { symbol: 'Fe' });
  assert.deepEqual(parseRoute('/element/Fe/isotope/56/'), { symbol: 'Fe', mass: 56 });
});

test('segments arrive percent-decoded, as Next passed params', () => {
  assert.deepEqual(parseRoute('/element/F%65'), { symbol: 'Fe' });
  assert.equal(parseRoute('/element/%E0%A4'), null);
});

test('any other address opens the overview', () => {
  for (const p of ['/element', '/element/', '/elements/Fe', '/element/Fe/isotope', '/element/Fe/isotope/56/x', '/element/Fe/mass/56', '/x']) {
    assert.equal(parseRoute(p), null, p);
  }
});

test('the addresses the app writes are the ones it reads', () => {
  assert.equal(overviewPath(), '/');
  assert.equal(elementPath('Fe'), '/element/Fe');
  assert.equal(isotopePath('Fe', 56), '/element/Fe/isotope/56');
  assert.equal(parseRoute(overviewPath()), null);
  assert.deepEqual(parseRoute(elementPath('Og')), { symbol: 'Og' });
  assert.deepEqual(parseRoute(isotopePath('H', 1)), { symbol: 'H', mass: 1 });
});
