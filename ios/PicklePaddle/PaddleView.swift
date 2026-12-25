import SwiftUI

struct PaddleView: View {
    @ObservedObject var paddle: Paddle

    var body: some View {
        VStack(spacing: 16) {
            VStack(spacing: 6) {
                Text(paddle.connected ? "已連上電腦" : "在 Mac 的瀏覽器打開")
                    .font(.headline)
                    .foregroundColor(paddle.connected ? .green : .white)
                Text(paddle.address)
                    .font(.system(.title2, design: .monospaced).bold())
                    .minimumScaleFactor(0.5)
                    .lineLimit(1)
                    .textSelection(.enabled)
                if let problem = paddle.problem {
                    Text(problem).font(.footnote).foregroundColor(.orange).multilineTextAlignment(.center)
                }
            }

            HStack(spacing: 12) {
                small("校正", "scope") { paddle.button("cal") }
                small("站位", "figure.walk") { paddle.button("where") }
                small("暫停", "pause.fill") { paddle.button("pause") }
            }

            Button { paddle.button("toss") } label: {
                VStack(spacing: 8) {
                    Text("放球").font(.system(size: 52, weight: .heavy))
                    Text("也用來繼續或跳到下一球").font(.footnote).opacity(0.8)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Color.red)
                .foregroundColor(.white)
                .cornerRadius(28)
            }

            Text("校正：像握球拍一樣握住手機，螢幕朝向電腦，再按「校正」。\n揮拍前請綁好腕帶，確認周圍沒有人和物品。")
                .font(.footnote)
                .foregroundColor(.white.opacity(0.75))
                .multilineTextAlignment(.center)
        }
        .padding(20)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(red: 0.05, green: 0.07, blue: 0.1).ignoresSafeArea())
        .foregroundColor(.white)
    }

    private func small(_ title: String, _ icon: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(spacing: 4) {
                Image(systemName: icon)
                Text(title).font(.footnote.bold())
            }
            .frame(maxWidth: .infinity, minHeight: 58)
            .background(Color.white.opacity(0.14))
            .cornerRadius(14)
        }
    }
}
