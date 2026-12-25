// Minecraft 1.26.70 -> this relay -> a friend's world
const { Relay } = require('bedrock-protocol')

const relay = new Relay({
  /* host and port for clients to listen to */
  host: '0.0.0.0',
  port: 19130,
  transport: 'nethernet',
  nethernet: { signalling: 'http' }, // add a privateKey to keep the same one between runs, see relay/nethernet.js
  /* Where to send upstream packets to */
  destination: {
    world: {
      pickSession: (sessions) => sessions.find(e => e.customProperties.hostName === 'Friend Name')
    }
  }
})
relay.conLog = console.debug
relay.listen()
relay.on('connect', player => {
  player.on('clientbound', ({ name, params }) => {
    if (name === 'text') console.log(params)
  })
})
