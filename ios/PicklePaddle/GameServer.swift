import dnssd
import Foundation
import Network

/// Two small servers on the phone: one hands the game page to the browser, the other is the WebSocket for motion and hits.
/// Everything here runs on one queue.
final class GameServer {
    static let pagePort: UInt16 = 8080
    static let easyName = "pickle.local"
    static let socketPort: UInt16 = 8081      // the page expects this number, see data-phone in game.html

    var onConnected: ((Bool) -> Void)?
    var onProblem: ((String) -> Void)?
    var onHit: ((Double) -> Void)?
    var onMiss: (() -> Void)?
    var onName: ((String) -> Void)?       // the easy name works on this Wi-Fi

    private let queue = DispatchQueue(label: "paddle.server", qos: .userInteractive)
    private var pages: NWListener?
    private var sockets: NWListener?
    private var client: NWConnection?
    private var names: DNSServiceRef?
    private var waiting = 0                   // motion messages not handed to the network yet

    func start() {
        queue.async {
            self.close()
            do {
                let plain = NWParameters.tcp
                plain.allowLocalEndpointReuse = true
                self.pages = try self.listen(plain, GameServer.pagePort) { [weak self] in self?.servePage($0) }

                let tcp = NWProtocolTCP.Options()
                tcp.noDelay = true            // send each sample at once
                let live = NWParameters(tls: nil, tcp: tcp)
                live.allowLocalEndpointReuse = true
                let ws = NWProtocolWebSocket.Options()
                ws.autoReplyPing = true
                live.defaultProtocolStack.applicationProtocols.insert(ws, at: 0)
                self.sockets = try self.listen(live, GameServer.socketPort) { [weak self] in self?.accept($0) }
                self.claimName()
            } catch {
                self.onProblem?("伺服器無法啟動：\(error.localizedDescription)")
            }
        }
    }

    func stop() { queue.async { self.close() } }

    private func close() {
        pages?.cancel(); pages = nil
        sockets?.cancel(); sockets = nil
        client?.cancel(); client = nil
        if let names = names { DNSServiceRefDeallocate(names) }
        names = nil
        waiting = 0
    }

    private func listen(_ parameters: NWParameters, _ port: UInt16, _ handler: @escaping (NWConnection) -> Void) throws -> NWListener {
        let listener = try NWListener(using: parameters, on: NWEndpoint.Port(rawValue: port)!)
        listener.newConnectionHandler = handler
        listener.stateUpdateHandler = { [weak self] state in
            if case .failed(let error) = state {
                self?.onProblem?("連線服務中斷：\(error.localizedDescription)。請關掉 App 再打開。")
            }
        }
        listener.start(queue: queue)
        return listener
    }

    // MARK: the easy name

    /// Asks Bonjour to answer for pickle.local with the address of this phone. If that is refused or the name is taken, the number still works.
    private func claimName() {
        guard let ip = GameServer.wifiAddress() else { return }
        var address = in_addr()
        guard inet_pton(AF_INET, ip, &address) == 1 else { return }
        var connection: DNSServiceRef?
        guard DNSServiceCreateConnection(&connection) == kDNSServiceErr_NoError, let service = connection else { return }
        guard DNSServiceSetDispatchQueue(service, queue) == kDNSServiceErr_NoError else { DNSServiceRefDeallocate(service); return }
        names = service
        var record: DNSRecordRef?
        let me = Unmanaged.passUnretained(self).toOpaque()       // the server lives as long as the app
        let done: DNSServiceRegisterRecordReply = { _, _, _, error, context in
            guard error == kDNSServiceErr_NoError, let context = context else { return }
            Unmanaged<GameServer>.fromOpaque(context).takeUnretainedValue().onName?(GameServer.easyName)
        }
        _ = DNSServiceRegisterRecord(service, &record, DNSServiceFlags(kDNSServiceFlagsUnique), if_nametoindex("en0"),
                                     GameServer.easyName + ".", UInt16(kDNSServiceType_A), UInt16(kDNSServiceClass_IN),
                                     UInt16(MemoryLayout<in_addr>.size), &address, 120, done, me)
    }

    // MARK: the page

    private func servePage(_ c: NWConnection) {
        c.start(queue: queue)
        readRequest(c, Data())
    }

    private func readRequest(_ c: NWConnection, _ before: Data) {
        c.receive(minimumIncompleteLength: 1, maximumLength: 16_384) { [weak self] data, _, done, error in
            guard let self = self else { c.cancel(); return }
            var all = before
            if let data = data { all.append(data) }
            if all.range(of: Data("\r\n\r\n".utf8)) != nil {
                self.answer(c, all)
            } else if done || error != nil || all.count > 32_768 {
                c.cancel()
            } else {
                self.readRequest(c, all)
            }
        }
    }

    private func answer(_ c: NWConnection, _ request: Data) {
        let line = String(decoding: request.prefix(300), as: UTF8.self).split(separator: "\r\n").first ?? ""
        let parts = line.split(separator: " ")
        let path = parts.count > 1 ? parts[1].split(separator: "?").first.map(String.init) ?? "/" : "/"
        var status = "404 Not Found", type = "text/plain", body = Data("Not found".utf8)
        if path == "/", let url = Bundle.main.url(forResource: "game", withExtension: "html"), let page = try? Data(contentsOf: url) {
            status = "200 OK"; type = "text/html; charset=utf-8"; body = page
        }
        var out = Data("HTTP/1.1 \(status)\r\nContent-Type: \(type)\r\nContent-Length: \(body.count)\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n".utf8)
        out.append(body)
        c.send(content: out, contentContext: .finalMessage, isComplete: true, completion: .contentProcessed { _ in
            // leave the browser a moment to read the end before the connection goes away
            self.queue.asyncAfter(deadline: .now() + 2) { c.cancel() }
        })
    }

    // MARK: motion and hits

    private func accept(_ c: NWConnection) {
        c.stateUpdateHandler = { [weak self, weak c] state in
            guard let self = self, let c = c else { return }
            switch state {
            case .ready:
                let old = self.client
                self.client = c               // the newest page wins
                self.waiting = 0
                old?.cancel()
                self.onConnected?(true)
                self.listenTo(c)
            case .failed, .cancelled:
                if self.client === c { self.client = nil; self.onConnected?(false) }
            default:
                break
            }
        }
        c.start(queue: queue)
    }

    private func listenTo(_ c: NWConnection) {
        c.receiveMessage { [weak self, weak c] data, context, _, error in
            guard let self = self, let c = c else { return }
            let info = context?.protocolMetadata(definition: NWProtocolWebSocket.definition) as? NWProtocolWebSocket.Metadata
            if error != nil || info == nil || info?.opcode == .close { c.cancel(); return }
            if info?.opcode == .text, let data = data,
               let message = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
                switch message["t"] as? String {
                case "ping": self.sendText(["t": "pong", "n": message["n"] as? Double ?? 0])
                case "miss": self.onMiss?()
                case "hit": self.onHit?(message["s"] as? Double ?? 0.6)
                default: break
                }
            }
            self.listenTo(c)
        }
    }

    func sendMotion(_ data: Data) {
        queue.async {
            // Wi-Fi that stalls: skip samples instead of sending old ones late
            guard let c = self.client, self.waiting < 4 else { return }
            self.waiting += 1
            let context = NWConnection.ContentContext(identifier: "motion", metadata: [NWProtocolWebSocket.Metadata(opcode: .binary)])
            c.send(content: data, contentContext: context, isComplete: true, completion: .contentProcessed { [weak self, weak c] _ in
                guard let self = self, let c = c, self.client === c else { return }
                self.waiting = max(0, self.waiting - 1)
            })
        }
    }

    func sendButton(_ name: String) { queue.async { self.sendText(["t": "btn", "b": name]) } }

    private func sendText(_ object: [String: Any]) {
        guard let c = client, let data = try? JSONSerialization.data(withJSONObject: object) else { return }
        let context = NWConnection.ContentContext(identifier: "text", metadata: [NWProtocolWebSocket.Metadata(opcode: .text)])
        c.send(content: data, contentContext: context, isComplete: true, completion: .contentProcessed { _ in })
    }

    /// The address of the phone on Wi-Fi.
    static func wifiAddress() -> String? {
        var list: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&list) == 0 else { return nil }
        defer { freeifaddrs(list) }
        var next = list
        while let item = next {
            next = item.pointee.ifa_next
            guard let a = item.pointee.ifa_addr, a.pointee.sa_family == UInt8(AF_INET), String(cString: item.pointee.ifa_name) == "en0" else { continue }
            var host = [CChar](repeating: 0, count: Int(NI_MAXHOST))
            if getnameinfo(a, socklen_t(a.pointee.sa_len), &host, socklen_t(host.count), nil, 0, NI_NUMERICHOST) == 0 { return String(cString: host) }
        }
        return nil
    }
}
