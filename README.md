# 匹克球揮拍 Pickle Swing

拿 iPhone 當球拍，在 Mac 的瀏覽器裡打 3D 匹克球。

![遊戲畫面](docs/screenshot.jpg)

輕揮放小球，用力抽球，往上刷是上旋，往下切是下旋。球員會自己跑到位，你負責時機和力道。單打規則包含兩跳規則、廚房區和對角發球，有三種對手強度。

**[線上試玩](https://mizu5555.github.io/pickle-swing/)**：不用安裝，用手指或滑鼠往上滑就能揮拍。

安裝 App 後，遊戲網頁由 iPhone 直接提供，Mac 不用另外安裝程式就能玩。

## 安裝

需要：Mac、Xcode、iOS 16 以上的 iPhone、Apple ID（免費的就可以）。

1. 下載專案，用 Xcode 打開 `ios/PicklePaddle.xcodeproj`。
2. 到 **Signing & Capabilities**，Team 選你自己的帳號，並把 Bundle Identifier 改成獨一無二的名稱，例如 `com.你的名字.picklepaddle`。
3. iPhone 接上 Mac，選為執行裝置，按執行。
4. 第一次安裝時，手機要做兩個設定：
   - 設定 > 隱私權與安全性 > 開發者模式：打開
   - 設定 > 一般 > VPN 與裝置管理：信任你的 Apple ID
5. iPhone 和 Mac 連同一個 Wi-Fi，打開 App，允許動作和區域網路權限。
6. 在 Mac 的瀏覽器打開 `http://pickle.local:8080`。打不開就用手機上顯示的數字網址。

用免費 Apple ID 安裝的 App 7 天後會失效，再按一次執行即可。

**揮拍前請綁好腕帶，並確認周圍沒有人和物品。**

<!-- 有贊助網址後，把下面的註解打開：
## 贊助

喜歡的話，可以[請我喝杯咖啡](https://你的贊助網址)。
-->

## 授權

[MIT](LICENSE)。內含 [three.js](https://threejs.org)（MIT）。
