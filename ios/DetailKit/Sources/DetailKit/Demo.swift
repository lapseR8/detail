import Foundation

public enum Demo {
    /// Moves a sample schedule to the current week so it never looks stale.
    public static func shifted(_ data: Data, to now: Date = Date()) throws -> Data {
        let utc = TimeZone(identifier: "UTC")!
        guard var top = try JSONSerialization.jsonObject(with: data) as? [String: Any], let week = top["week"] as? String,
              let from = WallClock.date(week + "T00:00", in: utc),
              let today = WallClock.date(Day.string(now, in: .current) + "T00:00", in: utc) else { throw DetailError.damaged }
        let days = Int((today.timeIntervalSince(from) / 86_400).rounded(.down))
        let move = Double(Int((Double(days) / 7).rounded(.down)) * 7) * 86_400
        func later(_ s: String) -> String {
            guard let d = WallClock.date(String(s.prefix(10)) + "T00:00", in: utc) else { return s }
            return Day.string(d.addingTimeInterval(move), in: utc) + s.dropFirst(10)
        }
        top["week"] = later(week); top["timeZone"] = TimeZone.current.identifier
        top["shifts"] = (top["shifts"] as? [[String: Any]] ?? []).map { x in
            var x = x
            for k in ["start", "end"] { if let s = x[k] as? String { x[k] = later(s) } }
            return x
        }
        return try JSONSerialization.data(withJSONObject: top)
    }
}
