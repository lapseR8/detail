import Foundation
import DetailKit

// Runs the app's logic against schedules exported by the real desktop builds.
var failures = 0
func check(_ ok: Bool, _ what: String) { if !ok { failures += 1; print("FAIL " + what) } }
func fails(_ e: DetailError, _ what: String, _ body: () throws -> Void) { do { try body(); check(false, what) } catch let x { check(x as? DetailError == e, what + " got \(x)") } }

struct MemoryVault: TokenVault { func read() -> String? { nil }; func write(_ t: String?) throws {} }

@MainActor func run() throws {
    let dir = URL(fileURLWithPath: CommandLine.arguments.dropFirst().first ?? ".")
    let files = try FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil).filter { $0.lastPathComponent.hasSuffix("-publish.json") }.sorted { $0.path < $1.path }
    check(!files.isEmpty, "found schedules to read")
    let tmp = FileManager.default.temporaryDirectory.appending(path: "kitchecks-\(UUID().uuidString)")
    defer { try? FileManager.default.removeItem(at: tmp) }

    for f in files {
        let data = try Data(contentsOf: f), s = try Schedule.read(data)
        check(!s.shifts.isEmpty && s.shifts.allSatisfy { s.end($0) > s.start($0) }, f.lastPathComponent + " shifts have length")
        let store = Store(file: tmp.appending(path: f.lastPathComponent))
        try store.open(data); check(store.needsPerson, "asks who you are")
        store.choose(s.people[0]); let mine = store.mine(s)
        check(!mine.isEmpty, "first person has shifts")
        let before = s.start(mine[0]).addingTimeInterval(-3600)
        check(store.next(before)?.1.id == mine[0].id, "next shift"); check(store.current(before)?.week == s.week, "current week")
        store.ask(.timeOff(from: "2027-01-04", to: "2027-01-05"), note: "Family trip")
        store.ask(.swap(shiftId: mine[0].id, week: s.week, toPersonId: nil)); check(store.swapPending(mine[0]), "swap pending")
        store.ask(.availability(unavailable: [0])); store.ask(.availability(unavailable: [0, 6])); check(store.waiting.count == 3, "one availability kept")
        store.punch(before); check(store.checkedInAt == before, "checked in"); store.punch(before.addingTimeInterval(60)); check(store.checkedInAt == nil, "checked out")
        try store.outbox().write(to: dir.appending(path: f.lastPathComponent.replacingOccurrences(of: "-publish", with: "-requests")))
        let again = Store(file: tmp.appending(path: f.lastPathComponent)); 
        check(again.saved.requests.map(\.id) == store.saved.requests.map(\.id) && again.saved.personId == store.saved.personId, "survives relaunch")
        store.markSent(Set(store.waiting.map(\.id))); check(store.waiting.isEmpty, "marked sent")
    }
    let a = try Data(contentsOf: files[0]), b = try Data(contentsOf: files[1]), store = Store(file: tmp.appending(path: "x.json"))
    try store.open(a); fails(.wrongOrg, "second workplace") { try store.open(b) }
    try store.open(a); check(store.saved.schedules.count == 1, "reopening replaces")
    var old = try JSONSerialization.jsonObject(with: a) as! [String: Any]; old["version"] = 0
    fails(.older, "older version") { try store.open(JSONSerialization.data(withJSONObject: old)) }
    old["formatVersion"] = 2; fails(.newerFormat, "newer format") { _ = try Schedule.read(JSONSerialization.data(withJSONObject: old)) }
    old["formatVersion"] = 1; old["timeZone"] = "Nowhere/Land"; fails(.damaged, "bad zone") { _ = try Schedule.read(JSONSerialization.data(withJSONObject: old)) }
    fails(.notASchedule, "junk") { _ = try Schedule.read(Data("{}".utf8)) }
    let demo = Store(file: tmp.appending(path: "d.json")); try demo.open(a, demo: true); try demo.open(b); check(!demo.saved.isDemo && demo.saved.schedules.count == 1, "real schedule replaces demo")
    let bad = tmp.appending(path: "bad.json"); try Data("nope".utf8).write(to: bad); check(Store(file: bad).problem != nil, "damaged save is reported")
    check(try FileManager.default.contentsOfDirectory(atPath: tmp.path).contains { $0.hasPrefix("bad.damaged") }, "damaged save kept")
    let ny = TimeZone(identifier: "America/New_York")!
    check(WallClock.date("2026-03-08T02:30", in: ny) != nil, "daylight saving gap"); check(!Day.isValid("2026-02-30"), "invalid day")
    check(HTTPServer.code(in: URL(string: "detailteam://join?code=abcDEF_123")!) == "abcDEF_123", "invite code")
    check(HTTPServer.code(in: URL(string: "https://join?code=abcDEF_123")!) == nil, "foreign link")
    check(HTTPServer(base: URL(string: "http://example.com")!, vault: MemoryVault()) == nil, "refuses plain http")
    let moved = Store(file: tmp.appending(path: "m.json")); try moved.open(try Demo.shifted(a), demo: true)
    let wk = moved.saved.schedules[0]; check(wk.week <= Day.string(Date(), in: .current) && moved.current()?.id == wk.id, "demo lands on this week")
    check(wk.shifts.allSatisfy { $0.start >= wk.week }, "demo shifts move with it")
    print(failures == 0 ? "PASS \(files.count) schedules" : "\(failures) failed")
}
try await MainActor.run { try run() }
exit(failures == 0 ? 0 : 1)
