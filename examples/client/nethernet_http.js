// Joins a Nethernet server by address, such as a 1.26.70 dedicated server
const { createClient } = require('bedrock-protocol')

const client = createClient({
  host: '127.0.0.1',
  port: 19132,
  transport: 'nethernet',
  nethernet: {
    signalling: 'http',
    // Called with the key of a server that is not known yet. Use `serverKey` to accept only one key.
    onServerKey: (fingerprint, url) => {
      console.log(`Trusting ${url}, key ${fingerprint}`)
      return true
    }
  }
})
client.on('error', console.error)
client.on('spawn', () => console.log('Spawned'))
