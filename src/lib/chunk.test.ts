import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chunk } from './chunk'

test('splits a long list into parts, and keeps every item in order', () => {
  const items = Array.from({ length: 1201 }, (_, index) => index)
  const parts = chunk(items, 500)
  assert.deepEqual(
    parts.map((part) => part.length),
    [500, 500, 201],
  )
  assert.deepEqual(parts.flat(), items)
  assert.deepEqual(chunk([], 500), [])
})
