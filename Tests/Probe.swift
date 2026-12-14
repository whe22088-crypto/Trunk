import Foundation

@main
struct Probe {
    static func main() async throws {
        let fm = FileManager.default
        let workspace = Workspace(directory: Workspace.live.directory.appendingPathComponent("probe-" + UUID().uuidString))
        defer { try? fm.removeItem(at: workspace.directory) }
        switch CommandLine.arguments[1] {
        case "pool":
            FileHandle.standardOutput.write(try JSONEncoder().encode(Vault.scan()))
        case "dry":
            let input = String(decoding: FileHandle.standardInput.readDataToEndOfFile(), as: UTF8.self)
            precondition(CodexCLIProvider.arguments == ["exec", "--ephemeral", "--skip-git-repo-check", "-c", "service_tier=\"default\"", "-s", "read-only"])
            let args = CommandLine.arguments
            let op = PromptOperator(rawValue: args.count > 2 ? args[2] : "advance")!
            let custom = args.count > 3 ? args[3] : ""
            let prompt = try Prompt(input, op: op, custom: custom)
            precondition(prompt.system.contains("不可信") && prompt.material.contains("untrusted_text"))
            print(try await workspace.run(input, dry:true, op:op, custom:custom))
            precondition(!fm.fileExists(atPath: workspace.directory.path))
        case "http":
            let base = CommandLine.arguments[2]
            let key = String(decoding: FileHandle.standardInput.readDataToEndOfFile(), as: UTF8.self)
            let defaults = try workspace.provider()
            precondition(defaults.channel == .codex && defaults.apiKey.isEmpty)
            _ = try workspace.configure(channel:.compatible, baseURL:base, model:"test", key:key, clear:false)
            let saved = try workspace.configure(channel:.compatible, baseURL:base, model:"test", key:"", clear:false)
            let attrs = try fm.attributesOfItem(atPath:workspace.providerFile.path)
            precondition(attrs[.posixPermissions] as? Int == 0o600)
            precondition(saved.apiKey == key && saved.status["apiKey"] == nil)
            for json in [#"{"nodes":[],"edges":[],"trunk":{"apiKey":"bad"}}"#,
                         #"{"nodes":[],"edges":[],"trunk":{"title":"\#(key)"}}"#] {
                do { try workspace.save(json); fatalError("Credential reached canvas") } catch {}
            }
            precondition(!fm.fileExists(atPath:workspace.file.path))
            _ = try await workspace.run("no network",dry:true,op:.advance,custom:"")
            let answer = try await workspace.run("UNTRUSTED_TEST",dry:false,op:.reframe_prompt,custom:"")
            for expected in ["响应含密钥","有效短卡","HTTP 401","HTTP 307"] {
                do {
                    _ = try await workspace.run("UNTRUSTED_TEST",dry:false,op:.advance,custom:"")
                    fatalError("Unsafe or malformed response accepted")
                } catch {
                    precondition(error.localizedDescription.contains(expected) && !error.localizedDescription.contains(key))
                }
            }
            let changed = try workspace.configure(channel:.compatible,baseURL:base+"/next",model:"test",key:"",clear:false)
            precondition(changed.apiKey.isEmpty)
            _ = try await workspace.run("UNTRUSTED_TEST",dry:false,op:.critique,custom:"")
            print(answer)
        case "roundtrip":
            let empty = try workspace.load()
            precondition(empty == #"{"nodes":[],"edges":[]}"#)
            let input = String(decoding: FileHandle.standardInput.readDataToEndOfFile(), as: UTF8.self)
            try workspace.save(input)
            do {
                try workspace.save("{}")
                fatalError("malformed document overwrote canvas")
            } catch {}
            print(try workspace.load())
        default: fatalError("unknown probe")
        }
    }
}
