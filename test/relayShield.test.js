/* eslint-env jest */
const assert = require('assert')
const { once } = require('events')
const { createClient } = require('../src/createClient')
const { Server } = require('../src/server')
const { Relay } = require('../src/relay')
const { CURRENT_VERSION } = require('../src/options')
const { getPort } = require('./util')

const SHIELD_ID = 380
const options = { host: '127.0.0.1', version: CURRENT_VERSION, offline: true }

const itemRegistry = {
  itemstates: [{ name: 'minecraft:shield', runtime_id: SHIELD_ID, component_based: false, version: 'legacy', nbt: { type: 'compound', name: '', value: {} } }]
}

const holdShield = (blockingTick) => ({
  runtime_entity_id: 1n,
  item: {
    network_id: SHIELD_ID,
    count: 1,
    metadata: 0,
    has_stack_id: false,
    block_runtime_id: 0,
    extra: { has_nbt: 'false', can_place_on: [], can_destroy: [], blocking_tick: blockingTick }
  },
  slot: 0,
  selected_slot: 0,
  window_id: 'inventory'
})

function assertShield (packet, blockingTick) {
  assert.strictEqual(packet.item.network_id, SHIELD_ID)
  assert.strictEqual(BigInt(packet.item.extra.blocking_tick), blockingTick)
}

describe('shields through two relays', function () {
  this.timeout(30 * 1000)
  let server, relays, client

  // client -> relay -> relay -> server
  async function connect (onRelayPlayer = () => {}) {
    let port = await getPort()
    server = new Server({ ...options, port })
    await server.listen()
    for (let i = 0; i < 2; i++) {
      const relay = new Relay({ ...options, port: await getPort(), destination: { host: '127.0.0.1', port } })
      relay.on('connect', onRelayPlayer)
      await relay.listen()
      relays.push(relay)
      port = relay.options.port
    }

    const connected = once(server, 'connect')
    client = createClient({ ...options, port, username: 'Shield', skipPing: true })
    const [player] = await connected
    await once(player, 'join')
    const received = once(client, 'item_registry')
    player.write('item_registry', itemRegistry)
    await received
    return player
  }

  beforeEach(() => { relays = [] })

  afterEach(async () => {
    client?.close()
    await Promise.all([...relays, server].map(e => e?.close()))
  })

  async function checkBothWays (player) {
    const toClient = once(client, 'mob_equipment')
    player.queue('mob_equipment', holdShield(5n))
    assertShield((await toClient)[0], 5n)

    const toServer = once(player, 'mob_equipment')
    client.queue('mob_equipment', holdShield(7n))
    assertShield((await toServer)[0], 7n)
  }

  it('relays them both ways', async () => {
    await checkBothWays(await connect())
  })

  it('relays them when a listener cancels the item registry and forwards it itself', async () => {
    await checkBothWays(await connect(player => {
      player.on('clientbound', ({ name }, des) => {
        if (name !== 'item_registry') return
        des.canceled = true
        player.sendBuffer(des.fullBuffer)
      })
    }))
  })
})
