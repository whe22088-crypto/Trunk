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
        for (name, action, key) in [("撤销","undo:","z"), ("重做","redo:","Z"),
                                     ("剪切","cut:","x"), ("复制","copy:","c"),
                                     ("粘贴","paste:","v"), ("全选","selectAll:","a")] {
            edit.addItem(withTitle: name, action: NSSelectorFromString(action), keyEquivalent: key)
        }
        NSApp.mainMenu = menu

        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.addScriptMessageHandler(Bridge(), contentWorld: .page, name: "trunk")
        let web = WKWebView(frame: .zero, configuration: config)
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 810),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable],
                          backing: .buffered, defer: false)
        window.title = "Trunk"
        window.minSize = NSSize(width: 900, height: 560)
        window.contentView = web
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
