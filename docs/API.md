# Documentation

## be.createClient(options) : Client

Returns a `Client` instance and connects to the server.

`options` is an object containing the properties :

| Parameter   | Optionality | Description |
| ----------- | ----------- |-|
| host        | Conditional | Not required if `realms` is set. host to connect to, for example `127.0.0.1`. |
| port        | *optional* |  port to connect to, default to **19132**     |
| version     | *optional* |  Explicit version override. Otherwise match the pong’s protocol number to minecraft-data, regardless of its displayed version; reject unsupported protocols. Fall back to `CURRENT_VERSION` in `src/options.js` only if discovery fails, is skipped, or provides no protocol. |
| offline     | *optional* |  default to **false**. Set this to true to disable Microsoft/Xbox auth.   |
| username    | Required | The profile name to connect to the server as. If `offline` set to true, the username that will appear on join, that would normally be the Xbox Gamer Tag. |
| connectTimeout | *optional* | Transport establishment deadline after authentication, default **9000ms**; includes HTTP signalling when used. Does not bound login or spawning. |
| pingTimeout | *optional* | Deadline per discovery stage (UDP, then HTTP fallback): **1000ms** for automatic/RakNet discovery, **10000ms** for explicit Nethernet. Used by `createClient` and `client.ping()`. |
| onMsaCode   | *optional* |  Callback called when signing in with a microsoft account with device code auth, `data` is an object documented [here](https://docs.microsoft.com/en-us/azure/active-directory/develop/v2-oauth2-device-code#device-authorization-response) |
| profilesFolder | *optional* | Where to store cached authentication tokens. Defaults to .minecraft, or the node_modules folder if not found. |
| skipPing | *optional* | Skip transport/version discovery; without a transport override this retains RakNet. Nethernet `'services'` mode always skips this LAN probe; specify `version` or use the fallback in `src/options.js`. |
| followPort | *optional* | Update the options' port parameter to match the port broadcast on the server's ping data (default to true if `realms` not specified) |
| autoInitPlayer | *optional* |  default to true, If we should send SetPlayerInitialized to the server after getting play_status spawn.    |
| conLog | *optional* | Where to log connection information (server join, kick messages to). Defaults to console.log, set to `null` to not log anywhere. |
| useRaknetWorkers | *optional* | Use workers with the `jsp-raknet` client backend (default **true**). |
| raknetBackend | *optional* | Specifies the raknet implementation to use. Possible options are 'raknet-native' (default, original C++ implementation), 'jsp-raknet' (JS port), and 'raknet-node' (Rust port). Please note when using the non-JS implementation you may the need approporate build tools on your system (for example a C++ or Rust compiler). |
| compressionLevel | *optional* | What zlib compression level to use, default to **7** |
| batchingInterval | *optional* | How frequently, in milliseconds to flush and write the packet queue (default: 20ms) |
| realms | *optional* | An object which should contain one of the following properties: `realmId`, `realmInvite`, `pickRealm`. When defined will attempt to join a Realm without needing to specify host/port. **The authenticated account must either own the Realm or have been invited to it** |
| realms.realmId | *optional* | The id of the Realm to join. |
| realms.realmInvite | *optional* | The invite link/code of the Realm to join. |
| realms.pickRealm | *optional* | A function which will have an array of the user Realms (joined/owned) passed to it. The function should return a Realm. |

*`useNativeRaknet` is deprecated. Setting to true will use 'raknet-native' for `raknetBackend` and setting it to false will use a JavaScript implemenation (jsp-raknet)*

The following special events are emitted by the client on top of protocol packets:
* 'status' - When the client's login sequence status has changed
* 'join' - When the client has joined the server after authenticating
* 'spawn' - When the client has spawned into the game world, as it is getting chunks
* 'kick' - The server has kicked the client
* 'close' - The server has closed the connection
* 'error' - An recoverable exception has happened. Not catching will throw an exception
* 'connect_allowed' - Emitted after the client has pinged the server and gets version information.
* 'heartbeat' - Emitted after two successful tick_sync (keepalive) packets have been sent bidirectionally
* 'packet' - Emitted for all packets received by client
* 'session' - When the client has finished authenticating and connecting

## be.createServer(options) : Server

Returns a `Server` instance and starts listening for clients. All clients will be
authenticated unless offline is set to true.

`options` is an object containing the properties :

| Parameter   | Optionality | Description |
| ----------- | ----------- |-|
| host        | **Required** | The host to bind to. use `0.0.0.0` to bind all IPv4 addresses. |
| port        | *optional* |  the port to bind to, default **19132**     |
| version     | *optional* |  Version to run server as. Clients below this version will be kicked, clients above will still be permitted. |
| offline     | *optional* |  default to **false**. Set this to true to disable Microsoft/Xbox auth enforcement.   |
| maxPlayers | *optional* | default to **3**. Set this to change the maximum number of players connected.   |
| kickTimeout | *[Future][1]* | How long to wait before kicking a unresponsive client. |
| motd        | *optional* | The "message of the day" for the server, the message shown to players in the server list. See usage below. |
| advertisementFn | *optional* | optional. Custom function to call that should return a ServerAdvertisement, used for setting the RakNet server PONG data. Overrides `motd`. |
| conLog | *optional* | Where to log connection information (server join, kick messages to). Default to log only in DEBUG mode. |
| raknetBackend | *optional* | Specifies the raknet implementation to use. Possible options are 'raknet-native' (default, original C++ implementation), 'jsp-raknet' (JS port), and 'raknet-node' (Rust port). Please note when using the non-JS implementation you may the need approporate build tools on your system (for example a C++ or Rust compiler). |

*`useNativeRaknet` is deprecated. Setting to true will use 'raknet-native' for `raknetBackend` and setting it to false will use a JavaScript implemenation (jsp-raknet)*

## be.ping({ host, port, transport, timeout, signal }) : Promise<PingResponse>

Probe both transports concurrently and return the first readable advertisement, with `transport: 'raknet'` or `'nethernet'`. Explicit `transport` or `nethernet` options restrict discovery. Empty replies are ignored; losing probes are cancelled. `timeout` bounds discovery (automatic default: 1000ms), and `signal` cancels it. If both probes fail, the `AggregateError.errors` array contains their failures.

## Server usage

You can create a server as such:
```js
const bedrock = require('bedrock-protocol')
const server = bedrock.createServer({
  host: '0.0.0.0',   // the host to bind to, use '0.0.0.0' to bind all hosts
  port: 19132,       // optional, port to bind to, default 19132
  offline: false,    // default false. verify connections with XBL
  motd: {
    motd: 'Funtime Server', // Top level message shown in server list
    levelName: 'Wonderland' // Sub-level header
  }
})
```

Then you can listen for clients and their events:
```js
// The 'connect' event is emitted after a new client has started a connection with the server and is handshaking.
// Its one paramater is the ServerPlayer class instance which handles this players' session from here on out.
server.on('connect', (client) => {
  // 'join' is emitted after the client has authenticated & connection is now encrypted.
  client.on('join', () => {
    // Then we can continue with the server spawning sequence. See examples/serverTest.js for an example  spawn sequence.
    // ...
    // Here's an example of sending a "text" packet, https://prismarinejs.github.io/minecraft-data/?v=bedrock_1.19.60&d=protocol#packet_text
    client.queue('text', { type: 'system', message: client.profile.name + ' just joined the server!' })
  })
})

```

Server event emissions:
* 'connect' - emitted by `Server` after a client first joins the server. Second paramater is a `ServerPlayer` instance.

'error' event is emitted when a catchable exception happens with a client (for example receiving a bad encrypted packet).

A ServerPlayer instance also emits the following special events:
* 'join' - the client is ready to receive game packets after successful server-client handshake/encryption
* 'close' - emitted when client quit the server
* 'login' - emitted after identity and client-data verification. The event value is `{ user, authentication }`, where `authentication` contains `authenticated`, `method` (`oidc`, `legacy`, or `offline`), and the verified issuer. Check `authenticated` rather than inferring trust from an XUID.
* 'spawn' - emitted after the client lets the server know that it has successfully spawned
* 'packet' - Emitted for all packets received by client

Offline identities are explicitly marked `authenticated: false`, and their self-asserted XUID is normalized to `0`.

## Client usage

You can create a client like below:
```js
const bedrock = require('bedrock-protocol')
const client = bedrock.createClient({
  host: '127.0.0.1',  // the host to bind to, use '0.0.0.0' to bind all hosts
  port: 19132,        // optional, port to bind to, default 19132
  username: 'Notch'   // Any profile name, only used internally for account caching when in online mode. In offline mode, the username to connect with.
})
```

```js
// The 'join' event is emitted after the player has authenticated
// and is ready to receive chunks and start game packets
client.on('join', client => console.log('Player has joined!'))

// The 'spawn' event is emitted. The chunks have been sent and all is well.
client.on('spawn', client => console.log('Player has spawned!'))

// We can listen for text packets. See proto.yml for documentation.
client.on('text', (packet) => {
  console.log('Client got text packet', packet)
})

// For example, we can listen to https://prismarinejs.github.io/minecraft-data/?v=bedrock_1.19.60&d=protocol#packet_add_player
// and send them a chat message when a player joins saying hello. Note the lack of the `packet` prefix, and that the packet
// names and as explained in the "Protocol doc" section below, fields are all case sensitive!
client.on('add_player', (packet) => {
  client.queue('text', {
    type: 'chat', needs_translation: false, source_name: client.username, xuid: '', platform_chat_id: '', filtered_message: '',
    message: `Hey, ${packet.username} just joined!`
  })
})
```

Order of client event emissions:
* 'connect' - emitted after a client first joins the server
* 'login' - emitted after the client has been authenticated by the server
* 'join' - the client is ready to receive game packets after successful server-client handshake
* 'spawn' - emitted after the client has permission from the server to spawn

## Methods

[See the type defintions for this library for more information on methods.](../index.d.ts)

Both Client and ServerPlayer classes have `write(name, params)` and `queue(name, params)` methods. The former sends a packet immediately, and the latter queues them to be sent in the next packet batch. Prefer the latter for better performance and less blocking.

You can use `.close()` to terminate a connection, and `.disconnect(reason)` to gracefully kick a connected client.

### Running commands

Send a `command_request` and correlate the server's `command_output` back to it with `origin.uuid`, which the server echoes:

```js
const { randomUUID } = require('crypto')

const uuid = randomUUID()
client.on('command_output', (packet) => {
  if (packet.origin.uuid === uuid) console.log(packet.output)
})

client.queue('command_request', {
  command: '/list',
  origin: {
    type: 'player',
    uuid,
    request_id: '',
    player_entity_id: 0n // 1.26.x and above only, see below
  },
  internal: false,
  version: 'latest' // see below
})
```

Two fields are version dependent, and getting either wrong on 1.26.x produces a **terminating** `packet_violation_warning` whose reason reads `Command exceeds maximum size of 512 characters.` regardless of the actual cause — it is boilerplate, so don't read it as being about the command length:

* `version` is a varint on 1.21.x and below, and a string from 1.21.130 onwards. On 1.26.x pass the string `'latest'`; numeric-looking values such as `'52'` are rejected.
* `origin.player_entity_id` is behind a switch on 1.21.x and below (so a `player` origin omits it), but is an unconditional `li64` from 1.21.130 onwards. Omitting it there throws while serializing, before anything is sent.

Note that `command_output.output_type` is a string from 1.21.130 onwards rather than the older enum, and on 1.26.x the complete-output value is spelled `'alloutput'` where the old enum called it `'all'`. Some commands, such as `/say`, produce no `command_output` for the sender at all, so don't await one.

### Protocol docs

For documentation on the protocol, and packets/fields see the [the protocol doc](https://prismarinejs.github.io/minecraft-data/?v=bedrock_1.18.0&d=protocol) (the emitted event names are the Packet types in lower case without the "packet_" prefix). More information on syntax can be found in CONTRIBUTING.md. When sending a packet, you must fill out all of the required fields.

### Realm docs

To make joining a Realm easier we've added an optional `realm` property to the client. It accepts the following options `realmId`, `realmInvite`, and `pickRealm`, supplying one of these will fetch host/port information for the specified Realm and then attempt to connect the bot.
 - `realmId` - The id of the Realm to join.
 - `realmInvite` - The invite code/link of the Realm to join.
 - `pickRealm` - A function that will be called with a list of Realms to pick from. The function should return the Realm to join.

```js
const bedrock = require('bedrock-protocol')
const client = bedrock.createClient({
  realms: {
    pickRealm: (realms) => realms[0] // Function which receives an array of joined/owned Realms and must return a single Realm. Can be async
  }
})
```


### Proxy docs

You can create a proxy ("Relay") to create a machine-in-the-middle (MITM) connection to a server. You can observe and intercept packets as they go through. The Relay is a server+client combo with some special packet handling and forwarding that takes care of the authentication and encryption on the server side. Clients will be asked to login if `offline` is not specified on connection.

```js
const { Relay } = require('bedrock-protocol')
const relay = new Relay({
  version: '1.16.220', // The version
  /* host and port to listen for clients on */
  host: '0.0.0.0',
  port: 19132,
  /* Where to send upstream packets to */
  destination: {
    host: '127.0.0.1',
    port: 19131
  }
})
relay.listen() // Tell the server to start listening.

relay.on('connect', player => {
  console.log('New connection', player.connection.address)

  // Server is sending a message to the client.
  player.on('clientbound', ({ name, params }, des) => {
    if (name === 'disconnect') { // Intercept kick
      params.message = 'Intercepted' // Change kick message to "Intercepted"
    }
  })
  // Client is sending a message to the server
  player.on('serverbound', ({ name, params }, des) => {
    if (name === 'text') { // Intercept chat message to server and append time.
      params.message += `, on ${new Date().toLocaleString()}`
    }
    
    if (name === 'command_request') { // Intercept command request to server and cancel if its "/test"
      if (params.command == "/test") {
        des.canceled = true
      }
    }
  })
})
```

'Relay' emits 'clientbound' and 'serverbound' events, along with the data for the outgoing packet that can be modified. You can send a packet to the client with `player.queue()` or to the backend server with `player.upstream.queue()`.

### Nethernet transport

`createClient` discovers both transports when unspecified; explicit options and Realm/world lookup take precedence. Failed discovery retains the selected transport (RakNet when omitted) and version fallback. Low-level clients, servers and relays still default to RakNet. Nethernet carries packets over encrypted WebRTC; Minecraft authentication follows `offline`.

| Option | Description |
| --- | --- |
| `nethernet.networkId` | Remote network ID for a client, or local ID for a server. Use a `bigint` or string to preserve 64-bit IDs. `createClient` discovers an omitted remote ID; `createServer` generates an omitted local ID. |
| `host` | For a Nethernet client, the address for LAN discovery (default `255.255.255.255`); for a server, the local bind address. |
| `nethernet.signalling` | `'lan'`, `'http'` (joins by address, over the TCP port), or `'services'` for authenticated Minecraft services signalling. Automatic discovery selects LAN or HTTP; low-level clients default to LAN. Services mode skips the initial LAN advertisement lookup. Hosting with `'services'` publishes an Xbox world session. |
| `nethernet.url` | Optional HTTP(S) origin for HTTP signalling, e.g. `https://server.example.com:19132`. Defaults to `http://host:port`; redirects are not followed. |
| `nethernet.serverKey` | Expected operator public-key fingerprint: `sha256:` followed by the lowercase hexadecimal SHA-256 of DER SPKI. A mismatch always fails. |
| `nethernet.onServerKey` | Optional `(fingerprint, origin) => boolean \| Promise<boolean>` approval callback for an unknown plain-HTTP operator key. Only an explicit `true` approves it; never overrides a configured pin. |
| `nethernet.privateKey` | Server or relay with `'http'` only: the EC P-384 key (KeyObject or PEM) that players approve. Defaults to a new one at every start. |
| `nethernet.webrtcBackend` | `'werift'` (default, pure JavaScript), `'wrtc'` (requires a separately installed `@roamhq/wrtc`), or `'auto'` (native when loadable, otherwise Werift). |
| `nethernet.signallingConnectTimeout` | Services credentials deadline (including authentication), or HTTP exchange deadline (including ICE gathering and key approval), in milliseconds. Defaults to 15000; also applies to services reconnects. |
| `authflow` | Optional existing `prismarine-auth` `Authflow`, shared by Minecraft authentication, Realms, and signalling. |

`pingTimeout` bounds each discovery stage: UDP probes run together, followed by HTTP
only if UDP fails. Explicit RakNet, LAN, services or network-ID selections do not fall back
to HTTP. Standalone `ping({ ..., timeout })` uses the same per-stage deadline.
`nethernet.signallingConnectTimeout` bounds services setup (and reconnects), or the HTTP
exchange. `connectTimeout` bounds transport establishment; for HTTP it also runs during
the exchange. These deadlines do not bound Minecraft login or spawning.

### Direct servers using HTTP signalling

```js
const client = bedrock.createClient({
  host: 'server.example.com',
  port: 19132,
  nethernet: {
    signalling: 'http', // skip LAN discovery
    serverKey: process.env.BDS_SERVER_KEY // obtain from a trusted source
  },
  username: 'Player'
})
client.on('error', console.error)
```

HTTP signalling does not require a remote network ID. `skipPing: true` skips the metadata
GET but still performs the signalling POST. Without an explicit signalling choice,
`createClient` also tries HTTP after UDP discovery fails. HTTP discovery selects the
Minecraft version by the reported protocol number. BDS may return HTTP 200 with an
empty body when LAN visibility is disabled; then an explicit `version` or the library's
fallback version is used.

Following [Mojang's HTTP signalling protocol](https://mojang.github.io/bedrock-protocol-docs/guides/nether-net-onboarding-guide/),
the client verifies the server identity token and its signed DTLS fingerprints before
applying the answer. The `nethernet` dependency owns this exchange and identity verification;
Bedrock supplies player credentials and interprets discovery metadata. HTTPS uses normal TLS certificate validation to establish trust;
plain HTTP additionally requires `serverKey` or approval through `onServerKey`. A pin,
when configured, is enforced for HTTPS too. The callback runs only after signature
verification and receives the operator-key fingerprint and signalling origin. Applications
can use it to prompt for first-use approval and persist the approved key; the library
never stores or silently accepts unknown keys. Offline Minecraft authentication does
not bypass these checks. A changed operator key requires renewed trust.

Servers and relays can be joined by address in the same way, which is how Minecraft
1.26.70, and current 1.26.60 clients, join a server that is entered by hand:

```js
const server = bedrock.createServer({
  transport: 'nethernet',
  port: 19132, // TCP
  nethernet: { signalling: 'http', privateKey } // EC P-384 KeyObject or PEM
})
```

Minecraft asks the player to approve the key once and remembers it, so keep `privateKey`
between runs; without it a new key is made at every start. This mode replaces LAN discovery
and does not use UDP port 7551. Signalling is TCP and RakNet is UDP, so a second server or
relay with `transport: 'raknet'` can take the same port for clients that join over RakNet.
For a relay, `nethernet` is how players join it and `destination.nethernet` how it joins the
server. See `examples/relay/nethernet.js`. To relay to a friend's world, or to a Realm with `realms`:

```js
const relay = new Relay({
  port: 19132,
  transport: 'nethernet',
  nethernet: { signalling: 'http', privateKey },
  destination: { world: { pickSession: sessions => sessions[0] } }
})
```

Xbox session hosting advertises `ConnectionType: 7` with `NetherNetId`, matching the
retail 1.26.51 capture. Receiving clients select the ID by field presence. From 1.26.70 it also
advertises a `PmsgId` and gives every player who joins the session a nonce. An account has one such
signalling connection at a time: joining a world with the account that hosts one closes the hosted one.

LAN example:

```js
const client = bedrock.createClient({
  transport: 'nethernet',
  host: '192.168.1.10',
  nethernet: { networkId: 123456789n, signalling: 'lan' },
  version: '1.26.45',
  username: 'Player',
  offline: true // only when the target server permits offline authentication
})
client.on('error', console.error)
```

Version 7 LAN advertisements select a game version by protocol number, unless `version`
is explicitly supplied. Version 4 advertisements have no game version; connections without
an explicit version use the library default. Use `ping({ nethernet: { networkId }, host, timeout, signal })`
for LAN discovery (`timeout` in milliseconds and `signal` as an optional AbortSignal); it returns a `NethernetServerAdvertisement`. Its `version` is the discovery
layout number (4 or 7), and `gameVersion` is the Minecraft version. The exported class supports
`fromBuffer(buffer)` and `toBuffer()` for binary advertisements. Only layouts 4 and 7 are
supported. Unknown trailing bytes are ignored. Direct `fromBuffer` calls can throw for an
unknown layout or an unreadable required field; LAN discovery ignores those replies and
continues waiting until a valid reply arrives, the timeout expires, or it is cancelled.
Encoding and field validation use ProtoDef's built-in types. Version 4
MOTD and world names must each fit in 255 UTF-8 bytes. Server advertisements reflect whether
self-signed logins are permitted by the `offline` option. See
[advertisement layouts](nethernet-advertisements.md) for field order and version differences.

For Realms, use the existing `realms` options. The join response automatically selects the
transport and nested Nethernet settings, including the network ID and regional signalling endpoint:

```js
const client = bedrock.createClient({ realms: { realmId: '123456' } })
client.on('error', console.error)
```

To select a friend's Xbox world, provide `world: { pickSession }`. The callback receives the
available sessions and returns one, synchronously or asynchronously. This selects Nethernet
and authenticated signalling automatically. See `examples/client/nethernet.js`.

Relay destinations accept the same `nethernet` object as `createClient`, alongside `transport`,
`host`, `realms` and `world`. An omitted transport retains RakNet behavior. For a Nethernet server published to friends, see `examples/server/nethernet.js`;
account configuration includes `username`, `profilesFolder`, `authflow`, and `onMsaCode`.

Connection and signalling failures emit `error` on the owning client/server and close its
resources. Closing a client or server also closes its signalling connection and leaves its Xbox
session, including when closed during startup. If an Xbox session can no longer be maintained,
the owner emits an error and closes; it does not silently create or join a different session.

### Discovering Nethernet without a network ID

`await ping({ transport: 'nethernet', nethernet: { signalling: 'lan' }, host: '127.0.0.1', timeout: 5000 })`
returns the first readable LAN advertisement from that host. The result includes
`networkId` (a bigint) and `raw` (the hexadecimal advertisement). Supply
`nethernet: { networkId }` to filter discovery to a known server. Discovery opens
no WebRTC connection and does not require support for the advertised game version.
LAN discovery uses UDP 7551 and requires LAN visibility. If multiple servers are
discoverable, specify a network ID. Without an explicit LAN choice or network ID,
failed UDP discovery falls back to HTTP on `host:port`.

`ping({ host, port, nethernet: { signalling: 'http' } })` skips UDP and returns a plain
object with `transport: 'nethernet'`, `signalling: 'http'`, and `raw` containing the
response body. Metadata fields such as `protocol` and `gameVersion` may be absent;
HTTP discovery never supplies a `networkId`. The metadata GET does not authenticate
the operator key; identity verification occurs during connection setup.

RakNet `ping({ transport: 'raknet', host, port })` also returns `raw`, containing the original
semicolon-separated advertisement.
