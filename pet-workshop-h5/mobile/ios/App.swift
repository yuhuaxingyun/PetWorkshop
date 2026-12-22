import UIKit
import WebKit

final class GameController: UIViewController, WKNavigationDelegate {
    private var webView: WKWebView!
    private var remoteEntryURL: URL?
    private var entryURL: URL?
    private var fallbackFileURL: URL?
    private var usingFallback = false
    private var retryCount = 0

    override var preferredStatusBarStyle: UIStatusBarStyle {
        .darkContent
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 245.0 / 255.0, green: 243.0 / 255.0, blue: 232.0 / 255.0, alpha: 1.0)

        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true

        let game = WKWebView(frame: view.bounds, configuration: config)
        game.navigationDelegate = self
        game.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        game.isOpaque = false
        game.backgroundColor = .clear
        game.scrollView.backgroundColor = .clear
        game.scrollView.contentInsetAdjustmentBehavior = .never
        game.scrollView.bounces = false
        view.addSubview(game)
        webView = game

        let bundle = Bundle.main
        fallbackFileURL = bundle.url(forResource: "index", withExtension: "html")

        var origin = ""
        if let originFile = bundle.url(forResource: "origin", withExtension: "txt"),
           let raw = try? String(contentsOf: originFile, encoding: .utf8) {
            origin = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        }

        if !origin.isEmpty, let remoteURL = URL(string: origin + "/") {
            remoteEntryURL = remoteURL
            loadRemote(remoteURL)
        } else {
            loadOfflineFallback()
        }

        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleWillEnterForeground),
            name: UIApplication.willEnterForegroundNotification,
            object: nil
        )
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
    }

    private func loadRemote(_ url: URL) {
        entryURL = url
        usingFallback = false
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 8.0)
        request.timeoutInterval = 8.0
        webView.load(request)
    }

    private func loadOfflineFallback() {
        guard let fileURL = fallbackFileURL else { return }
        usingFallback = true
        entryURL = fileURL
        webView.loadFileURL(fileURL, allowingReadAccessTo: fileURL)
    }

    @objc private func handleWillEnterForeground() {
        guard usingFallback, let remoteURL = remoteEntryURL else { return }
        probeAndSwitchToRemote(remoteURL)
    }

    private func probeAndSwitchToRemote(_ remoteURL: URL) {
        guard let healthURL = URL(string: "healthz", relativeTo: remoteURL) else { return }
        var req = URLRequest(url: healthURL, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 2.5)
        req.httpMethod = "GET"
        URLSession.shared.dataTask(with: req) { [weak self] _, response, error in
            guard let self = self,
                  error == nil,
                  let http = response as? HTTPURLResponse,
                  http.statusCode == 200
            else {
                return
            }
            DispatchQueue.main.async {
                self.retryCount = 0
                self.loadRemote(remoteURL)
            }
        }.resume()
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        guard let target = navigationAction.request.url?.absoluteString,
              let entry = entryURL?.absoluteString
        else {
            decisionHandler(.cancel)
            return
        }
        let allowed = (target == entry) || target.hasPrefix(entry + "#")
        decisionHandler(allowed ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if !usingFallback {
            retryCount = 0
        }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        handleRemoteLoadFailure()
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        handleRemoteLoadFailure()
    }

    private func handleRemoteLoadFailure() {
        guard !usingFallback else { return }
        if retryCount < 1, let remoteURL = remoteEntryURL {
            retryCount += 1
            DispatchQueue.main.asyncAfter(deadline: .now() + 2.0) { [weak self] in
                guard let self = self, !self.usingFallback else { return }
                self.loadRemote(remoteURL)
            }
            return
        }
        loadOfflineFallback()
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload()
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(
        _ scene: UIScene,
        willConnectTo session: UISceneSession,
        options connectionOptions: UIScene.ConnectionOptions
    ) {
        guard let windowScene = scene as? UIWindowScene else { return }
        let win = UIWindow(windowScene: windowScene)
        win.rootViewController = GameController()
        win.makeKeyAndVisible()
        window = win
    }
}

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(
        _ application: UIApplication,
        configurationForConnecting connectingSceneSession: UISceneSession,
        options: UIScene.ConnectionOptions
    ) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: "Game", sessionRole: connectingSceneSession.role)
        config.delegateClass = SceneDelegate.self
        return config
    }
}
