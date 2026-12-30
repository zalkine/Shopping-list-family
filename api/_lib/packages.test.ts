import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sortPackages, trackingUrl, type Pkg } from '../../src/lib/packages.js'

test('tracking links', () => {
  assert.equal(trackingUrl('rr 123456789 il'), 'https://israelpost.co.il/itemtrace?itemcode=RR123456789IL')
  assert.equal(trackingUrl('LP00123456789'), 'https://t.17track.net/en#nums=LP00123456789')
  assert.equal(trackingUrl('12'), null)
  assert.equal(trackingUrl('אין'), null)
  assert.equal(trackingUrl(null), null)
})

test('packages waiting for pickup come first', () => {
  const p = (title: string, status: Pkg['status'], expected_on: string | null = null): Pkg => ({
    id: title, family_id: 'F', title, status, expected_on, sender: null, carrier: null, tracking_number: null,
    pickup_location: null, pickup_code: null, who: [], notes: null,
  })
  const order = sortPackages([p('a', 'collected'), p('b', 'ordered'), p('c', 'shipped', '2027-01-09'), p('d', 'shipped', '2027-01-02'), p('e', 'arrived')])
  assert.deepEqual(order.map((x) => x.title), ['e', 'd', 'c', 'b', 'a'])
})
