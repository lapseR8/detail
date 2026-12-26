import Foundation

/// A schedule published by the desktop app. Contract: docs/BACKEND.md.
public struct Schedule: Codable, Equatable, Identifiable, Sendable {
    public struct Org: Codable, Equatable, Sendable { public let id: String; public let name: String }
    public struct Product: Codable, Equatable, Sendable { public let id: String; public let name: String; public let accent: String }
    public struct Vocab: Codable, Equatable, Sendable {
        public let person, people, shift, area, position: String
    }
    public struct Person: Codable, Equatable, Identifiable, Hashable, Sendable { public let id: String; public let name: String; public let color: String }
    public struct Named: Codable, Equatable, Identifiable, Sendable { public let id: String; public let name: String }
    public struct Detail: Codable, Equatable, Hashable, Sendable { public let label: String; public let value: String }
    public struct Shift: Codable, Equatable, Identifiable, Hashable, Sendable {
        public let id: String
        public let personId: String?
        /// Local wall-clock times in the schedule's time zone, "yyyy-MM-dd'T'HH:mm".
        public let start: String
        public let end: String
        public let positionId: String?
        public let areaId: String?
        public let details: [Detail]
    }

    public let format: String
    public let formatVersion: Int
    public let org: Org
    public let product: Product
    public let vocab: Vocab
    public let title: String
    public let week: String
    public let timeZone: String
    public let version: Int
    public let publishedAt: String
    public let me: String?
    public let people: [Person]
    public let areas: [Named]
    public let positions: [Named]
    public let shifts: [Shift]

    public var id: String { org.id + "/" + week }

    public static func read(_ data: Data) throws -> Schedule {
        guard data.count <= 5_000_000 else { throw DetailError.notASchedule }
        struct Header: Decodable { let format: String; let formatVersion: Int }
        guard let head = try? JSONDecoder().decode(Header.self, from: data), head.format == "detail.publish" else { throw DetailError.notASchedule }
        guard head.formatVersion == 1 else { throw DetailError.newerFormat }
        guard let s = try? JSONDecoder().decode(Schedule.self, from: data),
              !s.org.id.isEmpty, let zone = TimeZone(identifier: s.timeZone), Day.isValid(s.week),
              s.shifts.allSatisfy({ WallClock.date($0.start, in: zone) != nil && WallClock.date($0.end, in: zone) != nil })
        else { throw DetailError.damaged }
        return s
    }

    public var zone: TimeZone { TimeZone(identifier: timeZone) ?? .current }
    public func name(ofPerson id: String?) -> String { people.first { $0.id == id }?.name ?? "Open" }
    /// "Engineer · Studio A"
    public func place(_ s: Shift) -> String {
        [positions.first { $0.id == s.positionId }?.name, areas.first { $0.id == s.areaId }?.name].compactMap { $0 }.joined(separator: " · ")
    }
    public func start(_ s: Shift) -> Date { WallClock.date(s.start, in: zone) ?? .distantPast }
    public func end(_ s: Shift) -> Date { WallClock.date(s.end, in: zone) ?? .distantPast }
}

public enum DetailError: LocalizedError, Equatable {
    case notASchedule, newerFormat, damaged, wrongOrg, older, notConnected, server(Int), unreachable, badInvite
    public var errorDescription: String? {
        switch self {
        case .notASchedule: "This file isn’t a Detail schedule."
        case .newerFormat: "This schedule needs a newer version of the app."
        case .damaged: "This schedule file is damaged. Ask for a new one."
        case .wrongOrg: "This schedule is from a different workplace. Leave your current one first."
        case .older: "You already have a newer version of this week."
        case .notConnected: "This workplace isn’t connected to a server yet."
        case .server(let code): "The server refused the request (\(code))."
        case .unreachable: "The server couldn’t be reached. Try again later."
        case .badInvite: "That invite link isn’t valid."
        }
    }
}

public enum WallClock {
    private static func formatter(_ zone: TimeZone) -> DateFormatter {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX"); f.calendar = Calendar(identifier: .gregorian)
        f.timeZone = zone; f.dateFormat = "yyyy-MM-dd'T'HH:mm"
        // A time skipped by daylight saving (2:30am) still has to land somewhere.
        f.isLenient = true
        return f
    }
    public static func date(_ s: String, in zone: TimeZone) -> Date? {
        guard s.range(of: #"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$"#, options: .regularExpression) != nil else { return nil }
        return formatter(zone).date(from: s)
    }
}

/// Plain calendar dates, "yyyy-MM-dd".
public enum Day {
    public static func string(_ d: Date, in zone: TimeZone) -> String {
        var c = Calendar(identifier: .gregorian); c.timeZone = zone
        let p = c.dateComponents([.year, .month, .day], from: d)
        return String(format: "%04d-%02d-%02d", p.year!, p.month!, p.day!)
    }
    public static func isValid(_ s: String) -> Bool {
        let utc = TimeZone(identifier: "UTC")!
        guard let d = WallClock.date(s + "T00:00", in: utc) else { return false }
        return string(d, in: utc) == s
    }
}

/// Something an employee sends back. Encodes exactly as the desktop expects.
public struct Request: Codable, Equatable, Identifiable, Sendable {
    public enum Status: String, Codable, Sendable { case waiting, sent, approved, declined }
    public enum Kind: Equatable, Sendable {
        case timeOff(from: String, to: String)
        case swap(shiftId: String, week: String, toPersonId: String?)
        case availability(unavailable: [Int])
        case clock(event: Punch, at: Date, shiftId: String?)
    }
    public enum Punch: String, Codable, Sendable { case `in`, out }

    public let id: String
    public let createdAt: Date
    public let note: String
    public let kind: Kind
    public var status: Status

    public init(_ kind: Kind, note: String = "", now: Date = Date()) {
        id = UUID().uuidString.lowercased(); createdAt = now; self.kind = kind
        self.note = String(note.prefix(500)); status = .waiting
    }

    enum Key: String, CodingKey { case id, type, createdAt, note, status, from, to, shiftId, week, toPersonId, unavailable, event, at }
    public init(from d: Decoder) throws {
        let c = try d.container(keyedBy: Key.self)
        id = try c.decode(String.self, forKey: .id); createdAt = try Self.instant(c, .createdAt)
        note = try c.decodeIfPresent(String.self, forKey: .note) ?? ""
        status = try c.decodeIfPresent(Status.self, forKey: .status) ?? .waiting
        switch try c.decode(String.self, forKey: .type) {
        case "timeOff": kind = .timeOff(from: try c.decode(String.self, forKey: .from), to: try c.decode(String.self, forKey: .to))
        case "swap": kind = .swap(shiftId: try c.decode(String.self, forKey: .shiftId), week: try c.decode(String.self, forKey: .week), toPersonId: try c.decodeIfPresent(String.self, forKey: .toPersonId))
        case "availability": kind = .availability(unavailable: try c.decode([Int].self, forKey: .unavailable))
        case "clock": kind = .clock(event: try c.decode(Punch.self, forKey: .event), at: try Self.instant(c, .at), shiftId: try c.decodeIfPresent(String.self, forKey: .shiftId))
        default: throw DecodingError.dataCorruptedError(forKey: .type, in: c, debugDescription: "unknown request type")
        }
    }
    public func encode(to e: Encoder) throws {
        var c = e.container(keyedBy: Key.self)
        try c.encode(id, forKey: .id); try c.encode(Self.iso(createdAt), forKey: .createdAt)
        try c.encode(note, forKey: .note); try c.encode(status, forKey: .status)
        switch kind {
        case let .timeOff(from, to): try c.encode("timeOff", forKey: .type); try c.encode(from, forKey: .from); try c.encode(to, forKey: .to)
        case let .swap(shift, week, to): try c.encode("swap", forKey: .type); try c.encode(shift, forKey: .shiftId); try c.encode(week, forKey: .week); try c.encode(to, forKey: .toPersonId)
        case let .availability(days): try c.encode("availability", forKey: .type); try c.encode(days, forKey: .unavailable)
        case let .clock(event, at, shift): try c.encode("clock", forKey: .type); try c.encode(event, forKey: .event); try c.encode(Self.iso(at), forKey: .at); try c.encode(shift, forKey: .shiftId)
        }
    }
    static func iso(_ d: Date) -> String { ISO8601DateFormatter().string(from: d) }
    private static func instant(_ c: KeyedDecodingContainer<Key>, _ k: Key) throws -> Date {
        guard let d = ISO8601DateFormatter().date(from: try c.decode(String.self, forKey: k)) else { throw DecodingError.dataCorruptedError(forKey: k, in: c, debugDescription: "bad time") }
        return d
    }
}

public struct Envelope: Codable, Sendable {
    public var format = "detail.requests"
    public var formatVersion = 1
    public let orgId: String
    public let personId: String
    public let sentAt: String
    public let requests: [Request]
    public init(orgId: String, personId: String, requests: [Request], now: Date = Date()) {
        self.orgId = orgId; self.personId = personId; self.requests = requests; sentAt = Request.iso(now)
    }
}
