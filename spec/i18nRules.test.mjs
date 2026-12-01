import { test } from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Ticket A04 (Ref 1.0 WP-BASE-02E): the string files' rules. Every English key has an Arabic string (key parity), and the
// writing rules (no em dash, no en dash, no exclamation mark; CAFM, never CMMS) never get worse. Existing strings are not
// rewritten here: the Arabic is under client review, and a string change reaches every project at once (no UI switch),
// so the counts below are a ratchet: lower them as strings are fixed, never raise them.

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../static/dashboard/js/i18n')
const w = {}
for (const lang of ['en', 'ar']) vm.runInNewContext(fs.readFileSync(path.join(dir, lang + '.js'), 'utf8'), { window: w })
const { en, ar } = w.EKO_I18N
const strings = o => Object.entries(o).filter(([, v]) => typeof v === 'string')

// waiting for a translator: hmPpl is not used by the code; rpMiss.noHistory is a full report sentence
const PENDING_AR = ['hmPpl', 'rpMiss.noHistory']
const BANNED = { en: 51, ar: 56 }   // strings with an em dash, an en dash or "!" on 2 Dec 2026
const CMMS = 43                      // English strings that say CMMS instead of CAFM on 2 Dec 2026

test('key parity: every English key has an Arabic string', () => {
  const missing = Object.keys(en).filter(k => !(k in ar) && !PENDING_AR.includes(k))
  assert.deepEqual(missing, [], 'add these keys to ar.js (and log new Arabic for review)')
})

test('no new em dash, en dash or exclamation mark in either language', () => {
  for (const [lang, o] of [['en', en], ['ar', ar]]) {
    const bad = strings(o).filter(([, v]) => /[–—!]/.test(v))
    assert.ok(bad.length <= BANNED[lang], `${lang}: ${bad.length} strings break the writing rule, the limit is ${BANNED[lang]}`)
  }
})

test('no new CMMS in the English strings (the word is CAFM)', () => {
  const n = strings(en).filter(([, v]) => /CMMS/.test(v)).length
  assert.ok(n <= CMMS, `${n} English strings say CMMS, the limit is ${CMMS}`)
})
