/* eslint-env mocha */

const assert = require('assert')
const debug = require('debug')
const { Client } = require('../src/client')
const { Player } = require('../src/serverPlayer')

describe('authentication packet logging', () => {
  const token = 'dummy-multiplayer-token'

  it('omits caller options from offline debug output', () => {
    const marker = 'dummy-password-marker'
    const client = new Client({ delayedInit: true, offline: true, username: 'OfflineUser', password: marker })
    client.connection = {}
    client._connect = () => {}
    client.startQueue = () => {}

    const logs = []
    const previousNamespaces = debug.disable()
    const previousLog = debug.log
    debug.log = (...args) => logs.push(args)
    debug.enable('minecraft-protocol')
    try {
      client.connect()
    } finally {
      debug.log = previousLog
      debug.disable()
      debug.enable(previousNamespaces)
    }

    assert(JSON.stringify(logs).includes('offline mode, not authenticating'))
    assert(!JSON.stringify(logs).includes(marker))
  })

  it('omits outbound login credentials without changing the packet', () => {
    const logs = []
    const packets = []
    const client = new Client({ delayedInit: true, protocolVersion: 0, offline: false })
    client.features = { newLoginIdentityFields: true }
    client.createClientChain = () => {}
    client.clientIdentityChain = 'dummy-client-identity'
    client.clientUserChain = 'dummy-client-data'
    client.accessToken = ['dummy-legacy-token']
    client.multiplayerToken = token
    client.compressionThreshold = Infinity
    client.serializer = {
      createPacketBuffer: packet => {
        packets.push(packet)
        return Buffer.from([0])
      }
    }
    client.sendDecryptedBatch = () => {}
    client.outLog = (...args) => logs.push(args)

    Client.prototype.sendLogin.call(client)
    client.queue('login', packets[0].params)

    assert(JSON.stringify(packets).includes(token))
    assert(JSON.stringify(packets).includes('dummy-legacy-token'))
    assert(!JSON.stringify(logs).includes(token))
    assert(!JSON.stringify(logs).includes('dummy-legacy-token'))
    assert.deepStrictEqual(logs.map(args => args[0]), ['login', 'Q <- '])

    client.write('play_status', { status: 'login_success' })
    assert.deepStrictEqual(logs[2], ['play_status', { status: 'login_success' }])
  })

  it('omits incoming login credentials before logging the parsed packet', () => {
    const logs = []
    const packet = { data: { name: 'login', params: { tokens: { identity: token } } } }
    let received
    const player = {
      loginState: { is: () => false },
      server: { deserializer: { parsePacketBuffer: () => packet } },
      inLog: (...args) => logs.push(args),
      onLogin: value => { received = value; return Promise.resolve() },
      _sentNetworkSettings: true
    }

    Player.prototype.readPacket.call(player, Buffer.alloc(0))

    assert.strictEqual(received, packet)
    assert.deepStrictEqual(logs, [['login', '[credentials omitted]']])
  })
})
