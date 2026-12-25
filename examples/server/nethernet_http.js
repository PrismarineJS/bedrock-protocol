// A server that Minecraft 1.26.70 can join by address
const { createServer } = require('bedrock-protocol')

const server = createServer({
  host: '0.0.0.0',
  port: 19132,
  transport: 'nethernet',
  nethernet: { signalling: 'http' }, // add a privateKey to keep the same one between runs, see ../relay/nethernet.js
  motd: {
    motd: 'Funtime Server',
    levelName: 'Wonderland'
  }
})

server.on('connect', client => {
  client.on('join', () => { // The client has joined the server.
    client.disconnect(`Good to see you, ${client.profile.name}!`)
  })
})
