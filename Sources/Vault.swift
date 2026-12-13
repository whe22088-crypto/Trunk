import Foundation
import NaturalLanguage

struct Note: Encodable {
    let raw: String
    let path: String
    let day: String
    let body: String
    let status: String
    let tags: [String]
    let title: String
}

struct Theme: Encodable {
    let name: String
    let days: Int
    let first: String
    let latest: String
    let paths: [String]
    let signals: Int
}

struct Vault: Encodable {
    static let root = FileManager.default.homeDirectoryForCurrentUser
        .appendingPathComponent("Library/Mobile Documents/iCloud~md~obsidian/Documents/手记")
    let notes: [Note]
    let themes: [Theme]

    static func scan() throws -> Vault {
        let fm = FileManager.default
        let date = DateFormatter()
        date.locale = Locale(identifier: "en_US_POSIX")
        date.dateFormat = "yyyy-MM-dd"
        var notes: [Note] = []
        func visit(_ dir: URL, prefix: String) throws {
            let keys: Set<URLResourceKey> = [.isDirectoryKey, .isSymbolicLinkKey, .isRegularFileKey, .contentModificationDateKey]
            let files = try fm.contentsOfDirectory(at: dir, includingPropertiesForKeys: Array(keys), options: .skipsHiddenFiles)
            for file in files {
                let info = try file.resourceValues(forKeys: keys)
                guard info.isSymbolicLink != true else { continue }
                let path = prefix + file.lastPathComponent
                if info.isDirectory == true {
                    try visit(file, prefix: path + "/")
                    continue
                }
                guard info.isRegularFile == true, file.pathExtension.lowercased() == "md" else { continue }
                let raw = try String(contentsOf: file, encoding: .utf8).replacingOccurrences(of: "\r\n", with: "\n")
                var fields: [String:String] = [:], tags: [String] = []
                let trim = CharacterSet(charactersIn: " \t\"'[]")
                var body = raw
                if raw.hasPrefix("---\n"), let end = raw.dropFirst(4).range(of: "\n---\n") {
                    var inTags = false
                    for line in raw[..<end.lowerBound].split(separator: "\n").dropFirst() {
                        let text = line.trimmingCharacters(in: .whitespaces)
                        if inTags && text.hasPrefix("- ") {
                            tags.append(text.dropFirst(2).trimmingCharacters(in: trim))
                            continue
                        }
                        let pair = text.split(separator: ":", maxSplits: 1, omittingEmptySubsequences: false)
                        inTags = pair.first == "tags"
                        guard pair.count == 2 else { continue }
                        let value = pair[1].trimmingCharacters(in: trim)
                        fields[String(pair[0])] = value
                        if inTags { tags += value.split(separator: ",").map { $0.trimmingCharacters(in: trim) } }
                    }
                    body = String(raw[end.upperBound...])
                }
                let stem = file.deletingPathExtension().lastPathComponent
                let day = [fields["date"], fields["created"], stem].compactMap { $0 }.map { String($0.prefix(10)) }
                    .first { date.date(from: $0) != nil } ?? info.contentModificationDate.map { date.string(from: $0) } ?? ""
                notes.append(Note(raw: raw, path: path, day: day, body: body, status: fields["status"] ?? "",
                                  tags: tags, title: fields["summary"] ?? fields["title"] ?? stem))
            }
        }
        try visit(root, prefix: "")
        notes.sort { ($0.day, $0.path) < ($1.day, $1.path) }
        return Vault(notes: notes, themes: rank(notes))
    }

    private static func rank(_ notes: [Note]) -> [Theme] {
        let excluded: Set<String> = ["archived","frozen","resolved","done","closed","已解决","归档","已归档","冻结"]
        let noise = Set("主题 标题 想法 经历 过程 经验 am pm 结论 语境 能力 结果 建议 方面 信息 地方 价值 关系 原文 图意 摘录 附件 图片 截屏 记录 文字 链接 视频 抖音 作品 语境不足 链接未展开 问题 东西 事情 时候 时间 方法 方面 情况 内容 方式 人 人们 自己 现在 这个 那个 什么 为什么 一个 怎么 可以 需要 进行 使用 感觉 可能 知道 其实 这样 里面 以后 还有 就是 ai http https www com the and for to of in is on it you with or as an be are".split(separator: " ").map(String.init))
        let tagger = NLTagger(tagSchemes: [.lexicalClass])
        let cleanup = try! NSRegularExpression(pattern: #"https?://\S+|!\[\[.*?\]\]|\d{4}-\d\d-\d\d|\x60{3}[\s\S]*?\x60{3}"#)
        let intent = try! NSRegularExpression(pattern: #"待办|待定|待验证|待解决|下一步|如何|怎么|能否|能不能|为什么|有没有|[？?]|- \[ \]"#)
        struct Group {
            var name: String
            var hits: [Note] = []
            var signalDays = Set<String>()
            var tags = 0
            var titles = 0
        }
        var groups: [String:Group] = [:]
        for note in notes where !excluded.contains(note.status.lowercased()) && !note.day.isEmpty {
            let raw = note.title + "\n" + (note.body.components(separatedBy: "\n## 闭环结论").first ?? "")
            let text = cleanup.stringByReplacingMatches(in: raw, range: NSRange(raw.startIndex..., in: raw), withTemplate: " ")
            var terms: [String:String] = [:]
            func add(_ term: String) {
                let key = term.lowercased()
                guard (2...24).contains(key.count), !noise.contains(key), key.contains(where: { $0.isLetter }) else { return }
                terms[key] = term
            }
            tagger.string = text
            tagger.enumerateTags(in: text.startIndex..<text.endIndex, unit: .word, scheme: .lexicalClass,
                                 options: [.omitWhitespace,.omitPunctuation,.omitOther]) { tag, range in
                let word = String(text[range])
                if tag == .noun || word.first?.isUppercase == true || (word.count >= 3 && word.allSatisfy { $0.isASCII && $0.isLetter }) { add(word) }
                return true
            }
            note.tags.forEach(add)
            var open = Set<String>()
            if ["action-required","needs-context","open","todo"].contains(note.status) {
                open = Set(terms.keys)
            } else {
                for sentence in text.components(separatedBy: CharacterSet(charactersIn: "。！，,\n")) {
                    guard intent.firstMatch(in: sentence, range: NSRange(sentence.startIndex..., in: sentence)) != nil else { continue }
                    let lower = sentence.lowercased()
                    open.formUnion(terms.keys.filter { lower.contains($0) })
                }
            }
            for (key, name) in terms {
                groups[key, default: Group(name: name)].hits.append(note)
                if open.contains(key) { groups[key]?.signalDays.insert(note.day) }
                if note.title.localizedCaseInsensitiveContains(name) { groups[key]?.titles += 1 }
                if note.tags.contains(name) { groups[key]?.tags += 1 }
            }
        }
        var ranked: [(Double,Theme)] = []
        for group in groups.values where group.signalDays.count >= 2 {
            let days = Set(group.hits.map(\.day)).count
            guard days >= 2, let first = group.hits.first, let last = group.hits.last else { continue }
            let score = log(1 + Double(days)) * (1 + log(1 + Double(group.signalDays.count))) + log(1 + Double(group.tags))
            ranked.append((score + 1.5 * log(1 + Double(group.titles)), Theme(name: group.name, days: days, first: first.day, latest: last.day,
                                         paths: group.hits.reversed().map(\.path), signals: group.signalDays.count)))
        }
        ranked.sort { $0.0 == $1.0 ? $0.1.name < $1.1.name : $0.0 > $1.0 }
        // Prefer distinct evidence when multiple terms recur in the same notes.
        var selected: [Theme] = []
        var covered = Set<String>()
        while selected.count < 5 && !ranked.isEmpty {
            func adjusted(_ item: (Double, Theme)) -> Double {
                let overlap = covered.intersection(item.1.paths).count
                return item.0 * (1 - 0.85 * Double(overlap) / Double(item.1.paths.count))
            }
            guard let index = ranked.indices.max(by: { adjusted(ranked[$0]) < adjusted(ranked[$1]) }) else { break }
            let theme = ranked.remove(at: index).1
            selected.append(theme)
            covered.formUnion(theme.paths)
        }
        return selected
    }
}
