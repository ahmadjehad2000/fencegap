import { test } from 'node:test'
import assert from 'node:assert/strict'
import { find, judge } from './results.mjs'

const row = (o) => ({ tool: 'pnpm', version: '1', group: 'g', exit: 0, outcome: 'IGNORED', ...o })
const claim = (want) => ({ expect: [{ tool: 'pnpm', version: '1', group: 'g', want }] })

test('a wrong outcome is reported, a right one is not', () => {
  assert.equal(judge([row()], claim('IGNORED')).length, 0)
  assert.equal(judge([row()], claim('OBEYED'))[0].got, 'IGNORED')
})
test('BLOCKED needs a failure that names the dependency', () => {
  assert.equal(judge([row({ exit: 1, outcome: 'FAILED_AFTER_FETCH', tail: 'fg-child@2.0.0 is too new' })], claim('BLOCKED')).length, 0)
  assert.equal(judge([row({ exit: 1, outcome: 'REFUSED', tail: 'network down' })], claim('BLOCKED')).length, 1)
  assert.equal(judge([row({ exit: 0, outcome: 'MANY', tail: 'fg-child' })], claim('BLOCKED')).length, 1)
})
test('a claim about a case that never ran is an error, not a pass', () => {
  assert.throws(() => find([], { tool: 'pnpm', want: 'OBEYED' }))
})
