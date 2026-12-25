import EventEmitter from 'events'
import { KeyObject } from 'crypto'
import { Realm } from 'prismarine-realms'
import { Authflow, ServerDeviceCodeResponse } from 'prismarine-auth'

declare module 'bedrock-protocol' {
  type Version = string

  export interface NethernetOptions {
    // Pure JS by default; auto prefers @roamhq/wrtc if installed and loadable.
    webrtcBackend?: 'werift' | 'wrtc' | 'auto'
    // Remote ID for clients; local ID for servers (generated when omitted by createServer).
    networkId?: string | bigint
    // createClient discovers LAN/HTTP signalling; low-level clients default to LAN.
    signalling?: 'lan' | 'services' | 'http'
    // HTTP(S) signalling origin; defaults to http://host:port (client only).
    url?: string
    // SHA-256 fingerprint of the server identity's DER SPKI, formatted sha256:<hex>.
    serverKey?: string
    // Approve an unknown plain-HTTP key. Called only after verifying its signatures.
    // A configured serverKey mismatch is always rejected, without calling this hook.
    onServerKey?: (fingerprint: string, url: string) => boolean | Promise<boolean>
    // Maximum wait for HTTP signalling or services signalling credentials in milliseconds (default: 15000).
    signallingConnectTimeout?: number
  }

  export interface Options {
    // The string version to start the client or server as
    version?: Version
    // For the client, the host of the server to connect to (default: 127.0.0.1)
    // For the server, the host to bind to (default: 0.0.0.0)
    host?: string
    // The port to connect or bind to, default: 19132
    port?: number
    // For the client, if we should login with Microsoft/Xbox Live.
    // For the server, if we should verify client's authentication with Xbox Live.
    offline?: boolean

    // createClient discovers the transport; low-level Client, servers and relays default to RakNet.
    transport?: 'raknet' | 'nethernet'
    nethernet?: NethernetOptions
    // An existing prismarine-auth flow can be shared with signalling and Realms.
    authflow?: Authflow

    // Which raknet backend to use
    raknetBackend?: 'jsp-raknet' | 'raknet-native' | 'raknet-node'
    // If using JS implementation of RakNet, should we use workers? (This only affects the client)
    useRaknetWorkers?: boolean
    // Compression level for zlib, default to 7
    compressionLevel?: number
    // How frequently the packet queue should be flushed in milliseconds, defaults to 20ms
    batchingInterval?: number
  }

  export interface ClientOptions extends Options {
    // The username to connect to the server as
    username?: string
    // The view distance in chunks
    viewDistance?: number
    // Specifies which game edition to sign in as. Optional, but some servers verify this.
    authTitle?: string
    // Bedrock DeviceOS enum value. Derived from known authTitle values; required for custom titles.
    deviceOS?: number
    // Transport establishment after authentication/signalling, in milliseconds (default: 9000).
    connectTimeout?: number
    // LAN/server advertisement lookup, in milliseconds (default: automatic/RakNet 1000, explicit Nethernet 10000).
    pingTimeout?: number
    // whether to skip initial ping and immediately connect
    skipPing?: boolean
    // Update the options' port parameter to match the port broadcast on the server's ping data (default to true if `realms` not specified)
    followPort?: boolean
    // where to log connection information to (default to console.log)
    conLog?: any
    // used to join a Realm instead of supplying a host/port
    realms?: RealmsOptions
    world?: WorldOptions
    // the path to store authentication caches, defaults to .minecraft
    profilesFolder?: string | false
    // Called when microsoft authorization is needed when not provided it will the information log to the console instead
    onMsaCode?: (data: ServerDeviceCodeResponse) => void
  }

  export interface ServerOptions extends Options {
    nethernet?: Omit<NethernetOptions, 'url' | 'serverKey' | 'onServerKey'> & {
      // EC P-384 key that HTTP clients remember the server by (default: a new one at every start).
      privateKey?: KeyObject | string | Buffer
    }
    // Account configuration for hosting a world through Xbox signalling.
    username?: string
    profilesFolder?: string | false
    authTitle?: string
    deviceOS?: number
    deviceType?: string
    flow?: string
    onMsaCode?: (data: ServerDeviceCodeResponse) => void
    // The maximum number of players allowed on the server at any time.
    maxPlayers?: number
    motd?: {
      // The header for the MOTD shown in the server list.
      motd: string
      // The sub-header for the MOTD shown in the server list.
      levelName?: string
    }
    advertisementFn?: () => ServerAdvertisement | NethernetServerAdvertisement
  }

  enum ClientStatus {
    Disconnected,
    Authenticating,
    Initializing,
    Initialized
  }

  export class Connection extends EventEmitter {
    readonly status: ClientStatus

    // Check if the passed version is less than or greater than the current connected client version.
    versionLessThan(version: string | number): boolean
    versionGreaterThan(version: string | number): boolean
    versionGreaterThanOrEqualTo(version: string | number): boolean

    // Writes a Minecraft bedrock packet and sends it without queue batching
    write(name: string, params: object): void
    // Adds a Minecraft bedrock packet to be sent in the next outgoing batch
    queue(name: string, params: object): void
    // Writes a MCPE buffer to the connection and skips Protodef serialization. `immediate` if skip queue.
    sendBuffer(buffer: Buffer, immediate?: boolean): void
  }

  type PlayStatus =
    | 'login_success'
    // # Displays "Could not connect: Outdated client!"
    | 'failed_client'
    // # Displays "Could not connect: Outdated server!"
    | 'failed_spawn'
    // # Sent after world data to spawn the player
    | 'player_spawn'
    // # Displays "Unable to connect to world. Your school does not have access to this server."
    | 'failed_invalid_tenant'
    // # Displays "The server is not running Minecraft: Education Edition. Failed to connect."
    | 'failed_vanilla_edu'
    // # Displays "The server is running an incompatible edition of Minecraft. Failed to connect."
    | 'failed_edu_vanilla'
    // # Displays "Wow this server is popular! Check back later to see if space opens up. Server Full"
    | 'failed_server_full'

  export class Client extends Connection {
    constructor(options: Options)
    // The client's EntityID returned by the server
    readonly entityId: BigInt

    /**
     * Close the connection, leave the server.
     */
    close(reason?: string): void

    /**
     * Send a disconnect packet and close the connection
     */
    disconnect(): void
  }

  /**
   * `Player` represents a player connected to the server.
   */
  export class Player extends Connection {
    profile?: {
      xuid: string
      uuid: string
      name: string
    }
    version: string
    authentication?: AuthenticationResult

    getUserData(): object

    /**
     * Disconnects a client before it has logged in via a PlayStatus packet.
     * @param {string} playStatus
     */
    sendDisconnectStatus(playStatus: PlayStatus): void

    /**
     * Disconnects a client
     * @param reason The message to be shown to the user on disconnect
     * @param hide Don't show the client the reason for the disconnect
     */
    disconnect(reason: string, hide?: boolean): void

    /**
     * Close the connection. Already called by disconnect. Call this to manually close RakNet connection.
     */
    close(): void

    on(event: 'login', cb: (result: { user: object, authentication: AuthenticationResult }) => void): any
    on(event: 'join', cb: () => void): any
    on(event: 'close', cb: (reason: string) => void): any
    on(event: 'packet', cb: (packet: object) => void): any
    on(event: 'spawn', cb: (reason: string) => void): any
  }

  export interface AuthenticationResult {
    authenticated: boolean
    method: 'oidc' | 'legacy' | 'offline'
    issuer: string | null
  }

  export class Server extends EventEmitter {
    clients: Map<string, Player>
    conLog: Function

    constructor(options: Options)

    listen(): Promise<void>
    close(disconnectReason?: string): Promise<void>

    on(event: 'connect', cb: (client: Player) => void): any
  }

  type RelayOptions = Options & {
    nethernet?: ServerOptions['nethernet']
    // Toggle packet logging.
    logging?: boolean
    // Skip authentication for connecting clients?
    offline?: boolean
    // Specifies which game edition to sign in as to the destination server. Optional, but some servers verify this.
    authTitle?: string
    // Where to proxy requests to.
    destination: {
      realms?: RealmsOptions
      // Join a friend's world
      world?: WorldOptions
      host?: string
      port?: number
      transport?: 'raknet' | 'nethernet'
      nethernet?: NethernetOptions
      // Skip authentication connecting to the remote server?
      offline?: boolean
    }
    // Whether to enable chunk caching (default: false)
    enableChunkCaching?: boolean

    // Only allow one client to connect at a time (default: false)
    forceSingle?: boolean

    // Do not disconnect clients on server packet parsing errors and drop the packet instead (default: false)
    omitParseErrors?: boolean

    // Dispatched when a new client has logged in, and we need authentication
    // tokens to join the backend server. Cached after the first login.
    // If this is not specified, the client will be disconnected with a login prompt.
    onMsaCode?(data: ServerDeviceCodeResponse, client: Client): any
    // prismarine-auth configuration
    flow?: string,
    deviceType?: string
  }

  export class Relay extends Server {
    constructor(options: RelayOptions)
  }

  export class ServerAdvertisement {
    // Original semicolon-separated advertisement, populated by discovery.
    raw?: string
    motd: string
    name: string
    protocol: number
    version: string
    playersOnline: number
    playersMax: number
    serverId: string
    levelName: string
    gamemodeId: number
    portV4: number
    portV6: number

    constructor(obj: object, port: number, version: string)
  }

  export class NethernetServerAdvertisement {
    // Populated by discovery; raw is the hexadecimal advertisement.
    networkId?: bigint
    raw?: string
    // Discovery layout version (4 or 7), distinct from gameVersion.
    version: number
    gameVersion: string
    protocol: number
    motd: string
    levelName: string
    gamemodeId: number
    playerCount: number
    playersOnline: number
    playersMax: number
    isEditorWorld: boolean
    hardcore: boolean
    acceptsOnlineAuth: boolean
    acceptsSelfSignedAuth: boolean
    nonce: string
    connectionType: number
    unknown1: number
    unknown2: number

    constructor(obj?: string | Partial<NethernetServerAdvertisement>, gameVersion?: string)
    static fromBuffer(buffer: Buffer): NethernetServerAdvertisement
    toBuffer(): Buffer
  }

  export interface WorldSession {
    sessionRef: { name: string, scid?: string, templateName?: string }
    customProperties: { hostName?: string, worldName?: string, version?: string, [key: string]: unknown }
    [key: string]: unknown
  }

  export interface WorldOptions {
    pickSession: (sessions: WorldSession[]) => WorldSession | Promise<WorldSession>
  }

  export interface RealmsOptions {
    realmId?: string
    realmInvite?: string
    pickRealm?: (realms: Realm[]) => Realm | Promise<Realm>
  }

  export function createClient(options: ClientOptions): Client
  export function createServer(options: ServerOptions): Server

  export interface NethernetHttpAdvertisement {
    transport: 'nethernet'
    signalling: 'http'
    motd?: string
    protocol?: number
    gameVersion?: string
    levelName?: string
    playersOnline?: number
    playersMax?: number
    gamemodeId?: number
    networkId?: never
    raw: string
  }

  export interface PingOptions {
    transport?: 'raknet' | 'nethernet'
    nethernet?: Pick<NethernetOptions, 'networkId' | 'signalling' | 'url' | 'webrtcBackend'>
    host?: string
    port?: number
    timeout?: number
    signal?: AbortSignal
  }

  export type NethernetLanAdvertisement = NethernetServerAdvertisement & { transport: 'nethernet', signalling: 'lan' }
  export type PingResponse = (ServerAdvertisement & { transport: 'raknet' }) | NethernetLanAdvertisement | NethernetHttpAdvertisement
  export function ping(options: PingOptions & { transport: 'raknet' }): Promise<ServerAdvertisement & { transport: 'raknet' }>
  export function ping(options: PingOptions & { transport?: 'nethernet', nethernet: { signalling: 'http' } }): Promise<NethernetHttpAdvertisement>
  export function ping(options: PingOptions & { transport?: 'nethernet', nethernet: { signalling?: 'lan', networkId: string | bigint } | { signalling: 'lan' } }): Promise<NethernetLanAdvertisement>
  export function ping(options: PingOptions & { transport: 'nethernet' }): Promise<NethernetLanAdvertisement | NethernetHttpAdvertisement>
  export function ping(options: PingOptions): Promise<PingResponse>
}
