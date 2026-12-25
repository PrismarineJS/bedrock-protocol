/* eslint-env mocha */
const assert = require('assert')
const { once } = require('events')
const { generateKeyPairSync } = require('crypto')
const { Server } = require('../src/server')
const { Relay } = require('../src/relay')
const { createClient, ping } = require('../src/createClient')
const auth = require('../src/client/auth')
const { getPort } = require('./util')
const { CURRENT_VERSION } = require('../src/options')

const http = { signalling: 'http', onServerKey: () => true }
const local = { host: '127.0.0.1', offline: true, version: CURRENT_VERSION }

describe('Nethernet HTTP server', function () {
  this.timeout(20000)
  const open = []
  afterEach(async () => { for (const end of open.splice(0).reverse()) await end.close() })
  const opened = (end) => { open.push(end); return end }
  const join = (options) => {
    const client = opened(createClient({ ...local, username: 'HttpTest', conLog: null, skipPing: true, transport: 'nethernet', nethernet: http, ...options }))
    return once(client, 'join').then(() => client)
  }

  it('describes itself and is joined by address', async () => {
    const port = await getPort()
    const server = opened(new Server({ ...local, port, transport: 'nethernet', nethernet: { signalling: 'http' }, maxPlayers: 5, motd: { motd: 'By address', levelName: 'World' } }))
    await server.listen()
    const { motd, levelName, protocol, gameVersion, playersOnline, playersMax } = await ping({ host: '127.0.0.1', port, transport: 'nethernet', nethernet: http })
    assert.deepStrictEqual({ motd, levelName, protocol, gameVersion, playersOnline, playersMax }, {
      motd: 'By address', levelName: 'World', protocol: server.options.protocolVersion, gameVersion: CURRENT_VERSION, playersOnline: 0, playersMax: 5
    })
    const player = once(server, 'connect')
    await join({ port })
    assert.strictEqual((await player)[0].profile.name, 'HttpTest')
  })

  it('keeps its key between runs when given one', async () => {
    const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'secp384r1' })
    const seen = []
    for (let run = 0; run < 2; run++) {
      const port = await getPort()
      await opened(new Server({ ...local, port, transport: 'nethernet', nethernet: { signalling: 'http', privateKey } })).listen()
      await join({ port, nethernet: { signalling: 'http', onServerKey: key => seen.push(key) > 0 } })
    }
    assert.strictEqual(seen.length, 2)
    assert.strictEqual(seen[0], seen[1])
  })

  it('relays between HTTP signalling on both sides', async () => {
    const [port, relayPort] = [await getPort(), await getPort()]
    const server = opened(new Server({ ...local, port, transport: 'nethernet', nethernet: { signalling: 'http' } }))
    await server.listen()
    const relay = opened(new Relay({ ...local, port: relayPort, transport: 'nethernet', nethernet: { signalling: 'http' }, destination: { host: '127.0.0.1', port, offline: true, transport: 'nethernet', nethernet: http } }))
    await relay.listen()
    const upstream = once(relay, 'join')
    await join({ port: relayPort })
    await upstream
  })

  it('relays to a world', async () => {
    const [port, relayPort] = [await getPort(), await getPort()]
    const world = { pickSession: () => {} }
    await opened(new Server({ ...local, port, transport: 'nethernet', nethernet: { signalling: 'http' } })).listen()
    const relay = opened(new Relay({ ...local, port: relayPort, destination: { world, offline: true } }))
    await relay.listen()
    const { worldAuthenticate } = auth
    const upstream = once(relay, 'join')
    try {
      auth.worldAuthenticate = async (client, options) => {
        assert.strictEqual(options.world, world)
        Object.assign(options, { transport: 'nethernet', host: '127.0.0.1', port, nethernet: http })
      }
      await join({ port: relayPort, transport: 'raknet', nethernet: undefined })
      await upstream
    } finally {
      auth.worldAuthenticate = worldAuthenticate
    }
  })

  for (const [name, end] of [
    ['cannot be joined', () => { throw new Error('No such world') }],
    ['is found after the player has left', player => player.close()]
  ]) {
    it(`leaves the session of a world that ${name}`, async () => {
      const port = await getPort()
      const relay = opened(new Relay({ ...local, port, destination: { world: {}, offline: true } }))
      await relay.listen()
      const connected = once(relay, 'connect')
      const { worldAuthenticate } = auth
      try {
        const left = new Promise(resolve => {
          auth.worldAuthenticate = async client => {
            client.nethernet = { session: { close: resolve } }
            end((await connected)[0])
          }
        })
        const player = opened(createClient({ ...local, port, username: 'HttpTest', conLog: null, skipPing: true, transport: 'raknet' }))
        player.on('error', () => {})
        await left
        assert.strictEqual(relay.upstreams.size, 0)
      } finally {
        auth.worldAuthenticate = worldAuthenticate
      }
    })
  }
})
