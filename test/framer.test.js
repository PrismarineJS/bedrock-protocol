/* eslint-env mocha */

const assert = require('assert')
const { Connection } = require('../src/connection')
const { Framer } = require('../src/transforms/framer')
const { Server } = require('../src/server')
const { defaultOptions } = require('../src/options')

function peer () {
  const connection = new Connection()
  connection.batchHeader = 0xfe
  connection.features = { compressorInHeader: true }
  connection.compressionReady = true
  connection.options = defaultOptions
  connection.packets = []
  connection.readPacket = packet => connection.packets.push(packet)
  connection.close = reason => { connection.closed = reason }
  return connection
}

describe('batch framing', () => {
  it('decodes complete packets as independent buffers', () => {
    const batch = Buffer.from([2, 1, 2, 1, 3])
    const packets = Framer.getPackets(batch)
    batch.fill(0)
    assert.deepStrictEqual(packets, [Buffer.from([1, 2]), Buffer.from([3])])
  })

  it('rejects missing, zero and overflowing packet lengths', () => {
    for (const batch of [
      Buffer.from([2, 1]),
      Buffer.from([0]),
      Buffer.from([0xff, 0xff, 0xff, 0xff, 0x0f])
    ]) {
      assert.throws(() => Framer.getPackets(batch), RangeError)
    }
    assert.throws(() => Framer.getPackets(Buffer.from([0x80])))
  })

  it('closes only the malformed peer, including across the server receive callback', async () => {
    const server = new Server({ host: '127.0.0.1', port: 19132, offline: true, raknetBackend: 'jsp-raknet' })
    const malformed = peer()
    const healthy = peer()
    server.clients = { malformed, healthy }

    server.onEncapsulated(Buffer.from([0xfe, 0xff, 2, 1]), 'malformed')
    server.onEncapsulated(Buffer.from([0xfe, 0xff, 1, 3]), 'healthy')
    await new Promise(resolve => setImmediate(resolve))

    assert.strictEqual(malformed.closed, 'Invalid packet')
    assert.deepStrictEqual(healthy.packets, [Buffer.from([3])])
    assert.strictEqual(healthy.closed, undefined)
    assert.strictEqual(server._closed, false)
  })

  it('reports protocol errors when handled and lets application errors propagate', () => {
    const malformed = peer()
    const errors = []
    malformed.on('error', error => errors.push(error))
    malformed.handle(Buffer.from([0]))
    assert.strictEqual(errors.length, 1)
    assert.strictEqual(malformed.closed, 'Invalid packet')

    const healthy = peer()
    const applicationError = new Error('application callback')
    healthy.readPacket = () => { throw applicationError }
    assert.throws(() => healthy.handle(Buffer.from([0xfe, 0xff, 1, 3])), error => error === applicationError)
    assert.strictEqual(healthy.closed, undefined)
  })

  it('rejects malformed decrypted framing without an error listener', () => {
    const connection = peer()
    connection.onDecryptedPacket(Buffer.from([2, 1]))
    assert.strictEqual(connection.closed, 'Invalid packet')
  })
})
