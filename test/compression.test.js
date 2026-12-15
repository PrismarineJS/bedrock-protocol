/* eslint-env mocha */

const assert = require('assert')
const zlib = require('zlib')
const { Connection } = require('../src/connection')
const { Framer } = require('../src/transforms/framer')
const { createEncryptor, createDecryptor } = require('../src/transforms/encryption')
const Options = require('../src/options')

const limit = 64

function batch (packetSize) {
  return Buffer.concat([Buffer.from([packetSize]), Buffer.alloc(packetSize, 1)])
}

function decode (payload, compressorInHeader, compressionReady) {
  const client = {
    batchHeader: 0xfe,
    compressionAlgorithm: 'deflate',
    compressionReady,
    features: { compressorInHeader },
    options: { maxDecompressedBatchSize: limit }
  }
  const header = compressorInHeader && compressionReady ? [0xfe, 0] : [0xfe]
  return Framer.decode(client, Buffer.concat([Buffer.from(header), payload]))
}

function encrypted (payload, compressorInHeader) {
  const secretKeyBytes = Buffer.alloc(32, 7)
  const iv = Buffer.alloc(16, 9)
  const versionLessThan = () => !compressorInHeader
  let ciphertext
  const sender = {
    features: { compressorInHeader },
    compressionLevel: 7,
    secretKeyBytes,
    versionLessThan,
    onEncryptedPacket: value => { ciphertext = value }
  }
  createEncryptor(sender, iv)(payload)
  assert(ciphertext)

  const received = []
  const errors = []
  let closed
  const receiver = new Connection()
  receiver.features = { compressorInHeader }
  receiver.secretKeyBytes = secretKeyBytes
  receiver.versionLessThan = versionLessThan
  receiver.options = { maxDecompressedBatchSize: limit }
  receiver.readPacket = value => received.push(value)
  receiver.close = reason => { closed = reason }
  receiver.on('error', error => errors.push(error))
  createDecryptor(receiver, iv)(ciphertext)
  return { received, errors, closed }
}

describe('inbound batch decompression', () => {
  it('accepts a batch exactly at the configured limit', () => {
    const valid = batch(limit - 1)
    const compressed = zlib.deflateRawSync(valid)

    assert.deepStrictEqual(decode(compressed, false, false), [valid.subarray(1)])
    assert.deepStrictEqual(decode(compressed, true, true), [valid.subarray(1)])
    for (const compressorInHeader of [false, true]) {
      const { received, errors, closed } = encrypted(valid, compressorInHeader)
      assert.deepStrictEqual(received, [valid.subarray(1)])
      assert.deepStrictEqual(errors, [])
      assert.strictEqual(closed, undefined)
    }
  })

  it('rejects an oversized batch in every inbound DEFLATE path', () => {
    const oversized = batch(limit)
    const compressed = zlib.deflateRawSync(oversized)

    for (const [header, ready] of [[false, false], [true, true]]) {
      assert.throws(() => decode(compressed, header, ready), { code: 'ERR_BUFFER_TOO_LARGE' })
    }
    for (const compressorInHeader of [false, true]) {
      const { received, errors, closed } = encrypted(oversized, compressorInHeader)
      assert.deepStrictEqual(received, [])
      assert.strictEqual(errors.length, 1)
      assert.strictEqual(errors[0].code, 'ERR_BUFFER_TOO_LARGE')
      assert.strictEqual(closed, 'Invalid packet')
    }
  })

  it('closes only the peer that sends an oversized unencrypted batch', () => {
    function peer () {
      const connection = new Connection()
      connection.batchHeader = 0xfe
      connection.features = { compressorInHeader: true }
      connection.compressionReady = true
      connection.options = { maxDecompressedBatchSize: limit }
      connection.packets = []
      connection.readPacket = packet => connection.packets.push(packet)
      connection.close = reason => { connection.closed = reason }
      return connection
    }

    const oversized = peer()
    const healthy = peer()
    oversized.handle(Buffer.concat([Buffer.from([0xfe, 0]), zlib.deflateRawSync(batch(limit))]))
    healthy.handle(Buffer.concat([Buffer.from([0xfe, 0]), zlib.deflateRawSync(batch(limit - 1))]))

    assert.strictEqual(oversized.closed, 'Invalid packet')
    assert.deepStrictEqual(oversized.packets, [])
    assert.strictEqual(healthy.closed, undefined)
    assert.deepStrictEqual(healthy.packets, [batch(limit - 1).subarray(1)])
  })

  it('keeps the legacy uncompressed fallback for ordinary packets', () => {
    const valid = batch(limit - 1)
    assert.deepStrictEqual(decode(valid, false, false), [valid.subarray(1)])
  })

  it('requires a finite positive batch limit', () => {
    for (const value of [0, -1, 1.5, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1]) {
      assert.throws(() => Options.validateOptions({ ...Options.defaultOptions, maxDecompressedBatchSize: value }), /maxDecompressedBatchSize/)
    }
  })
})
