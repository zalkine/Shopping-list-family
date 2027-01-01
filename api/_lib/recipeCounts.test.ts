import { test } from 'node:test'
import assert from 'node:assert/strict'
import { recipeCounts } from '../../src/lib/recipeCounts.js'

test('recipe counts per tag', () => {
  const c = recipeCounts([{ tags: ['קינוח', 'מהיר'] }, { tags: ['קינוח'] }, { tags: [] }, { tags: ['מהיר', 'מהיר'] }])
  assert.equal(c.total, 4)
  assert.deepEqual(c.tags, [['מהיר', 2], ['קינוח', 2]])
  assert.equal(c.untagged, 1)
  assert.deepEqual(recipeCounts([]), { total: 0, tags: [], untagged: 0 })
})
