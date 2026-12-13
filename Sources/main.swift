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

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate {
    private var window: NSWindow!
    private var vault: Vault?

    func applicationDidFinishLaunching(_ notification: Notification) {
        let menu = NSMenu()
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "退出 Trunk", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let item = NSMenuItem()
        item.submenu = appMenu
        menu.addItem(item)
        NSApp.mainMenu = menu

        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        let web = WKWebView(frame: .zero, configuration: config)
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1120, height: 740),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable],
                          backing: .buffered, defer: false)
        window.title = "Trunk"
        window.minSize = NSSize(width: 640, height: 420)
        window.contentView = web
        window.center()
        let page = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "Web")!
        web.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)

        DispatchQueue.global(qos: .userInitiated).async {
            let result = Result { try Vault.scan() }
            DispatchQueue.main.async {
                switch result {
                case .success(let index):
                    self.vault = index
                    self.window.subtitle = "手记池 · \(index.notes.count) 篇  /  \(index.themes.count) 个母题候选"
                case .failure(let error):
                    self.window.subtitle = "手记池读取失败 · \(error.localizedDescription)"
                }
            }
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
