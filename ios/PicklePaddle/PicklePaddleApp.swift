import SwiftUI

@main
struct PicklePaddleApp: App {
    @StateObject private var paddle = Paddle()
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            PaddleView(paddle: paddle)
                .onChange(of: phase) { now in
                    // iOS closes the servers of an app that is not on screen, so start again on the way back
                    if now == .active { paddle.start() } else if now == .background { paddle.stop() }
                }
                .onAppear { paddle.start() }
        }
    }
}
