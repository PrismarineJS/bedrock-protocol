/* eslint-env mocha */

const assert = require('assert')
const { Relay } = require('../src/relay')
const { Framer } = require('../src/transforms/framer')

const servers = []

function relay () {
  const server = new Relay({
    host: '127.0.0.1',
    port: 19132,
    offline: true,
    raknetBackend: 'jsp-raknet',
    destination: { host: '127.0.0.1', port: 19133 }
  })
  servers.push(server)
  return server
}

function addPeer (server, address) {
  const transport = { address, close () { this.closed = true } }
  server.onOpenConnection(transport)
  const player = server.clients[address]
  player.compressionReady = true
  return { player, transport }
}

describe('relay packet parsing', () => {
  afterEach(() => {
    for (const server of servers.splice(0)) {
      for (const player of Object.values(server.clients)) player.close()
    }
  })

  it('closes malformed downstream peers without stopping another peer', async () => {
    const server = relay()
    const pending = addPeer(server, 'pending')
    const connected = addPeer(server, 'connected')
    const healthy = addPeer(server, 'healthy')
    const forwarded = []
    for (const peer of [pending, connected, healthy]) {
      peer.player.startRelaying = true
    }
    connected.player.upstream = { close () {}, queue () {} }
    healthy.player.upstream = { close () {}, queue: (...args) => forwarded.push(args) }

    const malformed = Buffer.from([0xfe, 0xff, 1, 0x80])
    const valid = new Framer(healthy.player)
    valid.addEncodedPacket(server.serializer.createPacketBuffer({ name: 'client_cache_status', params: { enabled: false } }))
    server.onEncapsulated(malformed, 'pending')
    server.onEncapsulated(malformed, 'connected')
    server.onEncapsulated(valid.encode(), 'healthy')
    await new Promise(resolve => setImmediate(resolve))

    assert.strictEqual(pending.transport.closed, true)
    assert.strictEqual(connected.transport.closed, true)
    assert.strictEqual(healthy.transport.closed, undefined)
    assert.strictEqual(forwarded.length, 1)
    assert.strictEqual(forwarded[0][0], 'client_cache_status')
    assert.strictEqual(server._closed, false)
  })

  it('contains parse errors in both queued directions', async () => {
    const server = relay()
    const downstream = addPeer(server, 'downstream')
    downstream.player.downQ.push(Buffer.from([0x80]))
    server.openUpstreamConnection = () => { throw new Error('closed peer opened upstream') }
    downstream.player.emit('join')
    assert.strictEqual(downstream.transport.closed, true)

    const upstream = addPeer(server, 'upstream')
    let upstreamClosed = false
    let outboundDisconnect = false
    upstream.player.write = () => { outboundDisconnect = true }
    upstream.player.upstream = {
      close () {
        upstreamClosed = true
        upstream.player.disconnect('Backend closed')
      }
    }
    upstream.player.upQ.push(Buffer.from([0x80]))
    upstream.player.flushUpQueue()
    assert.strictEqual(upstream.transport.closed, true)
    assert.strictEqual(upstreamClosed, true)
    assert.strictEqual(outboundDisconnect, false)

    const queued = addPeer(server, 'queued')
    let forwarded = false
    queued.player.startRelaying = true
    queued.player.upstream = { close () {}, queue () { forwarded = true } }
    queued.player.upQ.push(Buffer.from([0x80]))
    const valid = new Framer(queued.player)
    valid.addEncodedPacket(server.serializer.createPacketBuffer({ name: 'client_cache_status', params: { enabled: false } }))
    server.onEncapsulated(valid.encode(), 'queued')
    await new Promise(resolve => setImmediate(resolve))
    assert.strictEqual(queued.transport.closed, true)
    assert.strictEqual(forwarded, false)
    assert.strictEqual(server._closed, false)
  })

  it('honors omitParseErrors for malformed backend packets', () => {
    const server = relay()
    const { player, transport } = addPeer(server, 'backend')
    player.startRelaying = true
    player.options.omitParseErrors = true
    player.readUpstream(Buffer.from([0x80]))
    assert.strictEqual(transport.closed, undefined)
  })
})
