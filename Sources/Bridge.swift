import AppKit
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
            case "provider": replyHandler(try store.provider().status,nil)
            case "configure":
                guard let raw = request["channel"] as? String, let channel = Channel(rawValue: raw),
                      let effort = AgyEffort(rawValue: request["effort"] as? String ?? "medium"),
                      let base = request["baseURL"] as? String, let model = request["model"] as? String,
                      let key = request["apiKey"] as? String, let clear = request["clear"] as? Bool
                else { replyHandler(nil, "通道设置不完整"); return }
                let config = try store.configure(channel: channel, baseURL: base, model: model, key: key, clear: clear, effort: effort)
                replyHandler(config.status,nil)
            case "copy":
                guard let text = request["text"] as? String else { replyHandler(nil,"缺少正文"); return }
                NSPasteboard.general.clearContents()
                replyHandler(NSPasteboard.general.setString(text, forType: .string),nil)
            case "save":
                guard let json = request["json"] as? String else { throw CocoaError(.fileWriteUnknown) }
                try store.save(json)
                replyHandler(true, nil)
            case "pool":
                perform(replyHandler) {
                    String(decoding: try JSONEncoder().encode(Vault.scan()), as: UTF8.self)
                }
            case "run":
                guard let input = request["input"] as? String, let dry = request["dry"] as? Bool,
                      let route = NodeChannel(rawValue: request["nodeChannel"] as? String ?? "default"),
                      let op = PromptOperator(rawValue: request["operator"] as? String ?? "advance")
                else { replyHandler(nil, "请检查上游输入、算子及节点通道"); return }
                let custom = request["custom"] as? String ?? ""
                perform(replyHandler) { [store] in
                    try await store.run(input, dry: dry, op: op, custom: custom, nodeChannel: route)
                }
            default: replyHandler(nil, "未知请求")
            }
        } catch { replyHandler(nil, error.localizedDescription) }
    }

    private func perform(_ reply: @escaping @MainActor @Sendable (Any?, String?) -> Void,
                         _ work: @escaping @Sendable () async throws -> String) {
        Task {
            do { reply(try await Task.detached(priority: .userInitiated, operation: work).value, nil) }
            catch { reply(nil, error.localizedDescription) }
        }
    }
}
