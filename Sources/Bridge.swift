import WebKit

@MainActor
final class Bridge: NSObject, WKScriptMessageHandlerWithReply {
    private let store = Workspace.live

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url?.isFileURL == true,
              let request = message.body as? [String:Any], let action = request["action"] as? String
        else { replyHandler(nil, "无效请求"); return }
        do {
            switch action {
            case "load": replyHandler(try store.load(), nil)
            case "save":
                guard let json = request["json"] as? String else { throw CocoaError(.fileWriteUnknown) }
                try store.save(json)
                replyHandler(true, nil)
            case "pool":
                perform(replyHandler) {
                    String(decoding: try JSONEncoder().encode(Vault.scan()), as: UTF8.self)
                }
            case "run":
                guard let input = request["input"] as? String, let dry = request["dry"] as? Bool
                else { replyHandler(nil, "缺少输入"); return }
                let directory = store.directory
                perform(replyHandler) { try Advance.run(input, dry: dry, directory: directory) }
            default: replyHandler(nil, "未知请求")
            }
        } catch { replyHandler(nil, error.localizedDescription) }
    }

    private func perform(_ reply: @escaping @MainActor @Sendable (Any?, String?) -> Void,
                         _ work: @escaping @Sendable () throws -> String) {
        Task {
            do { reply(try await Task.detached(priority: .userInitiated, operation: work).value, nil) }
            catch { reply(nil, error.localizedDescription) }
        }
    }
}
