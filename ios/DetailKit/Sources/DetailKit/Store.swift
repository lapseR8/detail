import Foundation

/// Everything the phone remembers, saved as one protected file.
public struct Saved: Codable, Equatable, Sendable {
    public var orgId: String?
    public var personId: String?
    public var schedules: [Schedule] = []
    public var requests: [Request] = []
    public var unavailable: [Int] = []
    public var isDemo = false
    public init() {}
}

@MainActor
public final class Store: ObservableObject {
    @Published public private(set) var saved: Saved
    @Published public var problem: String?
    @Published public private(set) var busy = false
    private let file: URL
    private let server: Server

    public init(file: URL, server: Server = NoServer()) {
        self.file = file; self.server = server
        if let data = try? Data(contentsOf: file) {
            if let s = try? JSONDecoder().decode(Saved.self, from: data) { saved = s }
            else {
                // Unsent requests may be in there: set it aside, don't overwrite it.
                saved = Saved()
                let aside = file.deletingPathExtension().appendingPathExtension("damaged-\(Int(Date().timeIntervalSince1970)).json")
                try? FileManager.default.moveItem(at: file, to: aside)
                problem = "Your saved schedule couldn’t be read, so the app started fresh. Open your schedule file again."
            }
        } else { saved = Saved() }
    }

    private func change(_ body: (inout Saved) -> Void) {
        body(&saved)
        do {
            try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
            var options: Data.WritingOptions = [.atomic]
            #if os(iOS)
            options.insert(.completeFileProtectionUnlessOpen)
            #endif
            try JSONEncoder().encode(saved).write(to: file, options: options)
        } catch { problem = "Couldn’t save to this phone: \(error.localizedDescription)" }
    }

    // MARK: Reading
    public var latest: Schedule? { saved.schedules.max { $0.week < $1.week } }
    /// The week containing `now`, else the next one, else the most recent.
    public func current(_ now: Date = Date()) -> Schedule? {
        let weeks = saved.schedules.sorted { $0.week < $1.week }
        return weeks.last { $0.week <= Day.string(now, in: $0.zone) && Self.lastDay($0) >= Day.string(now, in: $0.zone) }
            ?? weeks.first { $0.week > Day.string(now, in: $0.zone) } ?? weeks.last
    }
    static func lastDay(_ s: Schedule) -> String {
        let utc = TimeZone(identifier: "UTC")!
        return Day.string((WallClock.date(s.week + "T00:00", in: utc) ?? .distantPast).addingTimeInterval(6 * 86_400), in: utc)
    }
    public var needsPerson: Bool { !saved.schedules.isEmpty && saved.personId == nil }
    public func mine(_ s: Schedule) -> [Schedule.Shift] { s.shifts.filter { $0.personId == saved.personId }.sorted { $0.start < $1.start } }
    public func next(_ now: Date = Date()) -> (Schedule, Schedule.Shift)? {
        saved.schedules.flatMap { s in mine(s).map { (s, $0) } }.filter { $0.0.end($0.1) > now }.min { $0.0.start($0.1) < $1.0.start($1.1) }
    }
    public var waiting: [Request] { saved.requests.filter { $0.status == .waiting } }
    public var checkedInAt: Date? {
        let last = saved.requests.compactMap { r -> (Request.Punch, Date)? in if case let .clock(e, at, _) = r.kind { return (e, at) }; return nil }.max { $0.1 < $1.1 }
        return last?.0 == .in ? last?.1 : nil
    }
    public func swapPending(_ shift: Schedule.Shift) -> Bool {
        saved.requests.contains { r in if case let .swap(id, _, _) = r.kind { return id == shift.id && (r.status == .waiting || r.status == .sent) }; return false }
    }

    // MARK: Schedules
    public func open(_ data: Data, demo: Bool = false) throws {
        let s = try Schedule.read(data)
        if saved.isDemo && !demo { change { $0 = Saved() } }
        if let org = saved.orgId, org != s.org.id { throw DetailError.wrongOrg }
        if let old = saved.schedules.first(where: { $0.week == s.week }), old.version > s.version { throw DetailError.older }
        change {
            $0.orgId = s.org.id; $0.isDemo = demo
            $0.schedules.removeAll { $0.week == s.week }
            $0.schedules.append(s)
            $0.schedules = Array($0.schedules.sorted { $0.week < $1.week }.suffix(26))
            if let me = s.me { $0.personId = me }
        }
    }
    public func choose(_ person: Schedule.Person) { change { $0.personId = person.id } }
    public func leave() { change { $0 = Saved() }; server.signOut() }

    // MARK: Requests
    public func ask(_ kind: Request.Kind, note: String = "", now: Date = Date()) {
        change {
            if case let .availability(days) = kind {
                $0.unavailable = days
                // Only the newest unsent availability matters.
                $0.requests.removeAll { r in if case .availability = r.kind { return r.status == .waiting }; return false }
            }
            $0.requests.append(Request(kind, note: note, now: now))
        }
    }
    public func punch(_ now: Date = Date()) {
        let near = next(now).flatMap { s, x in s.start(x).timeIntervalSince(now) < 4 * 3600 ? x.id : nil }
        ask(.clock(event: checkedInAt == nil ? .in : .out, at: now, shiftId: near), now: now)
    }
    public func withdraw(_ r: Request) { change { $0.requests.removeAll { $0.id == r.id && $0.status == .waiting } } }
    /// Everything not yet decided. Resending is safe: the desktop ignores repeats.
    public func outbox() throws -> Data {
        guard let org = saved.orgId, let me = saved.personId else { throw DetailError.notConnected }
        let e = JSONEncoder(); e.outputFormatting = [.prettyPrinted, .sortedKeys]
        return try e.encode(Envelope(orgId: org, personId: me, requests: saved.requests.filter { $0.status == .waiting || $0.status == .sent }))
    }
    public func markSent(_ ids: Set<String>) { change { for i in $0.requests.indices where ids.contains($0.requests[i].id) && $0.requests[i].status == .waiting { $0.requests[i].status = .sent } } }

    // MARK: Server
    public var hasServer: Bool { server.isConnected }
    public func sync() async {
        guard server.isConnected, !busy else { return }
        busy = true; defer { busy = false }
        do {
            if !waiting.isEmpty {
                let ids = Set(waiting.map(\.id))
                try await server.send(try outbox()); markSent(ids)
            }
            let news = try await server.fetch(from: current()?.week ?? Day.string(Date(), in: .current))
            for w in news.weeks { do { try open(w) } catch DetailError.older {} }
            change { for d in news.decisions { if let i = $0.requests.firstIndex(where: { $0.id == d.id }), let st = Request.Status(rawValue: d.status) { $0.requests[i].status = st } } }
        } catch { problem = error.localizedDescription }
    }
    public func join(_ link: URL) async {
        do {
            let r = try await server.redeem(link)
            change { $0 = Saved(); $0.orgId = r.orgId; $0.personId = r.personId }
            await sync()
        } catch { problem = error.localizedDescription }
    }
}
