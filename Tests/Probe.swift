import Foundation

@main
struct Probe {
    static func main() throws {
        let fm = FileManager.default
        let workspace = Workspace(directory: Workspace.live.directory.appendingPathComponent("probe-" + UUID().uuidString))
        defer { try? fm.removeItem(at: workspace.directory) }
        switch CommandLine.arguments[1] {
        case "pool":
            FileHandle.standardOutput.write(try JSONEncoder().encode(Vault.scan()))
        case "dry":
            let input = String(decoding: FileHandle.standardInput.readDataToEndOfFile(), as: UTF8.self)
            precondition(Advance.arguments == ["exec", "--ephemeral", "--skip-git-repo-check", "-c", "service_tier=\"default\"", "-s", "read-only"])
            print(try Advance.run(input, dry: true, directory: workspace.directory))
            precondition(!fm.fileExists(atPath: workspace.directory.path))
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
