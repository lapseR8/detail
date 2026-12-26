# The Detail family

One scheduling engine, one branch per trade. All shared work happens on
`family/core`; each trade branch adds only its own `vertical/` folder and app
identity.

| Branch | Working name | For |
|---|---|---|
| `family/small-business` | ShiftDetail | Shops, offices, services |
| `family/cafe` | CafeDetail | Coffee shops and quick service |
| `family/childcare` | CareDetail | Childcare centers |
| `family/fire-ems` | FireDetail | Fire and EMS stations |
| `family/camp` | CampDetail | Day and overnight camps |
| `family/studio` | RecDetail | Recording and rehearsal studios |
| `family/shop-floor` | ShopDetail | Machine and fab shops (staffing, not job routing) |

## Fixing something in every app

Commit the fix on `family/core`, then on each trade branch run
`git merge family/core`. Trade branches should never edit `core/`,
`index.html`, `main.js` or `ios/`; if one needs to, the change belongs in core
behind a pack setting.

## Layout

- `core/rules.js`: pure scheduling rules (coverage, ratios, certifications, rest, overtime, minors, rooms)
- `core/publish.js`: the published schedule and the requests inbox
- `core/sync.js`: server connector, off until configured
- `core/family.js`, `core/family.css`: shared UI, does nothing in plain Detail
- `vertical/pack.js`: words, colors, positions, certifications, areas, rule defaults, sample week
- `vertical/extras.js`: tools only that trade needs
- `ios/`: the employee app, one app for every brand
- `docs/BACKEND.md`: what a server has to do

## Checks

`npm test` runs the rule tests. `npm run smoke` opens the real window against a
temporary data folder and clicks through it; your own schedules are not touched.

Each brand has its own app id and data folder, so they can be installed side by
side with Detail.
