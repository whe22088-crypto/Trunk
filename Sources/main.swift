import Foundation

if CommandLine.arguments.contains("--scan") {
    do {
        let vault = try Vault.scan()
        print("notes=\(vault.notes.count) themes=\(vault.themes.count)")
        for t in vault.themes {
            print("\(t.name)  notes=\(t.paths.count) days=\(t.days) signalDays=\(t.signals)  \(t.first)…\(t.latest)")
        }
    } catch {
        FileHandle.standardError.write(Data("Scan failed: \(error)\n".utf8))
        exit(1)
    }
    exit(0)
}

import AppKit
import WebKit

// Only the reserved top strip initiates a window drag. WebKit keeps canvas gestures.
private final class WindowDragStrip: NSView {
    override func mouseDown(with event: NSEvent) {
        window?.performDrag(with: event)
    }
}

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate {
    private var window: NSWindow!
    private weak var webView: WKWebView?

    @objc private func canvasHistory(_ sender: NSMenuItem) {
        webView?.evaluateJavaScript("window.trunkHistory?.(\(sender.tag == 1))", completionHandler: nil)
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let menu = NSMenu()
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "退出 Trunk", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let item = NSMenuItem()
        item.submenu = appMenu
        menu.addItem(item)
        let edit = NSMenu(title: "编辑")
        let editItem = NSMenuItem()
        editItem.submenu = edit
        menu.addItem(editItem)
        for (index, title) in ["撤销", "重做"].enumerated() {
            let command = edit.addItem(withTitle: title, action: #selector(canvasHistory(_:)), keyEquivalent: "z")
            command.keyEquivalentModifierMask = index == 0 ? [.command] : [.command, .shift]
            command.tag = index
            command.target = self
        }
        for (name, action, key) in [("剪切","cut:","x"), ("复制","copy:","c"),
                                     ("粘贴","paste:","v"), ("全选","selectAll:","a")] {
            edit.addItem(withTitle: name, action: NSSelectorFromString(action), keyEquivalent: key)
        }
        NSApp.mainMenu = menu

        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.addScriptMessageHandler(Bridge(), contentWorld: .page, name: "trunk")
        let web = WKWebView(frame: .zero, configuration: config)
        webView = web
        web.underPageBackgroundColor = .clear
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 810),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
                          backing: .buffered, defer: false)
        window.title = "Trunk"
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        window.titlebarSeparatorStyle = .none
        window.minSize = NSSize(width: 900, height: 560)

        let surface = NSVisualEffectView(frame: window.contentView?.bounds ?? .zero)
        surface.material = .sidebar
        surface.blendingMode = .behindWindow
        surface.state = .followsWindowActiveState
        window.contentView = surface
        web.frame = surface.bounds
        web.autoresizingMask = [.width, .height]
        surface.addSubview(web)

        let strip = WindowDragStrip(frame: .zero)
        strip.translatesAutoresizingMaskIntoConstraints = false
        surface.addSubview(strip)
        NSLayoutConstraint.activate([
            strip.topAnchor.constraint(equalTo: surface.topAnchor),
            strip.leftAnchor.constraint(equalTo: surface.leftAnchor, constant: 96),
            strip.rightAnchor.constraint(equalTo: surface.rightAnchor),
            strip.heightAnchor.constraint(equalToConstant: 38) // --title-safe in style.css
        ])
        window.center()
        let page = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "Web")!
        web.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
