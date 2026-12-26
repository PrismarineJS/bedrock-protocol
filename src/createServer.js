const { Server } = require('./server')
const assert = require('assert')
const { generateKeyPairSync } = require('crypto')
const JWT = require('jsonwebtoken')

const { getRandomUint64 } = require('./datatypes/util')
const { serverAuthenticate } = require('./client/auth')

// 1.26.70 hosts sign their answer
function createIdentity () {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'secp384r1' })
  const cpk = publicKey.export({ format: 'der', type: 'spki' }).toString('base64')
  const token = JWT.sign({ cpk }, privateKey, { algorithm: 'ES384', expiresIn: 60, header: { x5u: cpk } })
  return { privateKey, token, domain: 'self' }
}

/** @param {{ port?: number, version?: string, nethernet?: { networkId?: string | bigint, signalling?: string }, transport?: string }} options */
function createServer (options) {
  assert(options)
  const server = new Server({ port: 19132, ...options, nethernet: { networkId: getRandomUint64(), ...options.nethernet } })

  async function start () {
    // Bind before publishing the session or accepting signalling offers.
    await server.listen()
    if (server._closed) return
    if (server.options.transport !== 'nethernet' || server.options.nethernet.signalling !== 'services') return

    const { NethernetSignal } = require('./nethernet/signalling')
    const { SignalType } = require('nethernet')
    await serverAuthenticate(server, server.options)
    if (server._closed) return

    const signalling = new NethernetSignal(server.options.nethernet.networkId, server.options.authflow, server.options.version, {
      timeout: server.options.nethernet.signallingConnectTimeout,
      protocol: server.nethernet.pmsgId && 'jsonrpc'
    })
    server.nethernet.signalling = signalling
    signalling.on('error', error => server.onConnectionError(error))
    signalling.on('signal', signal => {
      if (server._closed) return
      const transport = server.transport.nethernet
      try {
        let result
        switch (signal.type) {
          case SignalType.ConnectRequest:
            result = transport.handleOffer(signal, signalling.write.bind(signalling), signalling.credentials, server.nethernet.pmsgId && createIdentity())
            break
          case SignalType.CandidateAdd:
            result = transport.handleCandidate(signal)
            break
        }
        Promise.resolve(result).catch(error => server.onConnectionError(error))
      } catch (error) {
        server.onConnectionError(error)
      }
    })
    await signalling.connect()
  }

  start().catch(error => server.onConnectionError(error))
  return server
}

module.exports = { createServer }
