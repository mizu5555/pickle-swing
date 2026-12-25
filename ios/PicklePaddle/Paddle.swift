import Combine
import CoreMotion
import Foundation
import UIKit

/// Reads the motion of the phone 100 times a second and hands it to the game in the browser.
final class Paddle: ObservableObject {
    @Published var connected = false
    @Published var address = "…"
    /// The plain number, shown below the easy name.
    @Published var otherAddress: String?
    @Published var problem: String?

    private let motion = CMMotionManager()
    private let motionQueue = OperationQueue()
    private let server = GameServer()
    @MainActor private lazy var tap = UIImpactFeedbackGenerator(style: .rigid)
    @MainActor private lazy var alarm = UINotificationFeedbackGenerator()
    private var running = false

    init() {
        server.onName = { [weak self] name in
            DispatchQueue.main.async {
                guard let self = self, self.running, self.otherAddress == nil, self.address.hasPrefix("http") else { return }
                self.otherAddress = self.address
                self.address = "http://\(name):\(GameServer.pagePort)"
            }
        }
        server.onMiss = { [weak self] in
            DispatchQueue.main.async { self?.alarm.notificationOccurred(.error) }
        }
        motionQueue.maxConcurrentOperationCount = 1
        motionQueue.qualityOfService = .userInteractive
        server.onConnected = { [weak self] on in
            DispatchQueue.main.async { self?.connected = on }
        }
        server.onProblem = { [weak self] text in
            DispatchQueue.main.async { self?.problem = text }
        }
        server.onHit = { [weak self] strength in
            DispatchQueue.main.async {
                self?.tap.impactOccurred(intensity: CGFloat(max(0.35, min(1, strength))))
                self?.tap.prepare()
            }
        }
    }

    @MainActor func start() {
        guard !running else { return }
        running = true
        problem = nil
        otherAddress = nil
        UIApplication.shared.isIdleTimerDisabled = true
        if let ip = GameServer.wifiAddress() {
            address = "http://\(ip):\(GameServer.pagePort)"
        } else {
            address = "沒有連上 Wi-Fi"
            problem = "請讓 iPhone 和 Mac 連同一個 Wi-Fi，再重新打開 App。"
        }
        server.start()
        tap.prepare()

        guard motion.isDeviceMotionAvailable else {
            problem = "這台裝置沒有動作感測器（模擬器不能用）。"
            return
        }
        readMotion()
    }

    /// Not on the main thread: the samples go straight to the network.
    private func readMotion() {
        motion.deviceMotionUpdateInterval = 1.0 / 100.0
        let server = self.server
        motion.startDeviceMotionUpdates(using: .xArbitraryZVertical, to: motionQueue) { m, _ in
            guard let m = m else { return }
            let q = m.attitude.quaternion, w = m.rotationRate, g = m.gravity, a = m.userAcceleration
            let values: [Double] = [m.timestamp.truncatingRemainder(dividingBy: 10_000),
                                    q.x, q.y, q.z, q.w, w.x, w.y, w.z, g.x, g.y, g.z, a.x, a.y, a.z]
            // every iPhone is little endian, which is what the page reads
            let data = values.map { Float32($0) }.withUnsafeBufferPointer { Data(buffer: $0) }
            server.sendMotion(data)
        }
    }

    @MainActor func stop() {
        guard running else { return }
        running = false
        motion.stopDeviceMotionUpdates()
        server.stop()
        connected = false
        UIApplication.shared.isIdleTimerDisabled = false
    }

    @MainActor func button(_ name: String) {
        tap.impactOccurred(intensity: 0.5)
        server.sendButton(name)
    }
}
