// Minecraft 1.26.70 -> this relay -> dedicated server, both joined by address over Nethernet
const fs = require('fs')
const { generateKeyPairSync } = require('crypto')
const { Relay } = require('bedrock-protocol')

// Players are asked to approve this key once, so it is kept between runs
const KEY_FILE = 'relay-key.pem'
if (!fs.existsSync(KEY_FILE)) {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'secp384r1' })
  fs.writeFileSync(KEY_FILE, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 })
}

const relay = new Relay({
  host: '0.0.0.0',
  port: 19150,
  transport: 'nethernet',
  nethernet: { signalling: 'http', privateKey: fs.readFileSync(KEY_FILE) },
  destination: {
    host: '127.0.0.1',
    port: 19132,
    transport: 'nethernet',
    nethernet: {
      signalling: 'http',
      onServerKey: (fingerprint, url) => {
        console.log(`Trusting ${url}, key ${fingerprint}`)
        return true
      }
    }
  }
})

relay.on('connect', player => {
  player.on('clientbound', ({ name, params }) => {
    if (name === 'text') console.log(params)
  })
})
relay.listen()
