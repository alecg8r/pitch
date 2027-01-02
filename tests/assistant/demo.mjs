// Made-up players, clubs and money. Used by the tests and by the preview. Every date is counted from today.
export function demo(now = new Date()) {
  const ymd = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const day = (n) => { const d = new Date(now); d.setDate(d.getDate() + n); return ymd(d); };
  const t = (n, type, note) => ({ date: day(n), type, note });
  const y = now.getFullYear();
  const pl = (id, name, pos, born, club, status, contract, extra = {}) => ({ id, name, pos, born: String(born), club, status, contract, nat: "Domestic", grp: "Forward", flags: "us", tm: "", link: "", film: "", notes: "", photo: "", updated: 1, ...extra });
  const cl = (id, name, league, contacts = [], needs = [], notes = "", country = "USA") => ({ id, name, league, country, notes, needs, contacts, updated: 1 });
  return {
    settings: { me: "Sam", agency: "Northline", logo: "", share: 70 },
    players: [
      pl("P1", "Ellery Boone", "LB/LWB", 2003, "Lakeside United", "Pro", `Jun ${y}`, { grp: "Defender", film: "https://example.com/film/ellery-boone", tm: "https://example.com/tm/ellery-boone", notes: "Left footed. Wants to be closer to family in Ohio." }),
      pl("P2", "Luca Marchetti", "CM/CDM", 2001, "Ironbridge FC", "Pro", `Nov ${y}`, { grp: "Midfielder", nat: "International", flags: "it", film: "https://example.com/film/luca-marchetti" }),
      pl("P3", "Luca Brandt", "RW/LW", 2005, "", "Free Agent", "", { flags: "us de", film: "https://example.com/film/luca-brandt", notes: "Ankle sprain in November, back running." }),
      pl("P4", "Danso Okoro", "ST", 2000, "Harbor City", "Pro", `Dec ${y}`, { nat: "International", flags: "gh", tm: "https://example.com/tm/danso-okoro", notes: "Earns 42k now, wants 55k." }),
      pl("P5", "Mateo Villar", "CB", 2002, "Eastvale College", "College", "", { grp: "Defender", nat: "International", flags: "co", notes: "Graduates in May." }),
      pl("P6", "Jonah Pike", "GK", 1999, "Hillcrest Rovers", "Pro", `Nov ${y + 1}`, { grp: "Goalkeeper" }),
    ],
    clubs: [
      cl("C1", "Port Haven FC", "USL League One", [{ id: "K1", name: "Jordan Vale", role: "Technical Director", phone: "+1 555 010 0101", email: "" }, { id: "K2", name: "Pete Lindqvist", role: "Team Manager", phone: "+1 555 010 0102", email: "" }], [{ id: "N1", pos: "LB", note: "Left footed, starts right away", date: day(-12), filled: false }]),
      cl("C2", "Riverside Athletic", "USL Championship", [{ id: "K3", name: "Marta Oduya", role: "Head of Recruitment", phone: "+1 555 010 0103", email: "marta@example.com" }], [{ id: "N2", pos: "ST", note: "Wants goals, under 28", date: day(-5), filled: false }, { id: "N3", pos: "CDM", note: "", date: day(-30), filled: false }]),
      cl("C3", "Hillcrest Rovers", "MLS Next Pro", [{ id: "K4", name: "Chris Amadi", role: "Head Coach", phone: "", email: "" }]),
      cl("C4", "Charlton Bay", "USL League One"),
      cl("C5", "Charlton Kings", "USL League Two", [{ id: "K5", name: "Rafa Montes", role: "Sporting Director", phone: "+1 555 010 0105", email: "" }], [], "Rafa writes in Spanish."),
      cl("C6", "Westmark Union", "Canadian Premier League", [{ id: "K6", name: "Dana Holt", role: "GM", phone: "+1 555 010 0106", email: "" }], [{ id: "N4", pos: "GK", note: "Backup, experienced", date: day(-3), filled: false }], "", "Canada"),
    ],
    pitches: [
      { id: "D1", player: "P1", club: "C1", stage: "interested", next: day(0), touches: [t(-5, "Call", "Jordan likes him, wants to see full games"), t(-14, "Text", "Sent his profile")], updated: 9 },
      { id: "D2", player: "P1", club: "C3", stage: "talking", next: day(4), touches: [t(-3, "Text", "Asked about his wage")], updated: 8 },
      { id: "D3", player: "P2", club: "C2", stage: "trial", next: day(-2), touches: [t(-6, "Call", "Trial offered for the third week of January"), t(-20, "Email", "Marta asked for passport details")], updated: 7 },
      { id: "D4", player: "P4", club: "C2", stage: "offer", next: day(2), touches: [t(-1, "Call", "Offered 48k a year for 2 years"), t(-9, "Meeting", "Met Marta, she wants him as the starter")], deal: {}, updated: 6 },
      { id: "D5", player: "P4", club: "C4", stage: "dead", next: "", touches: [t(-25, "Call", "No budget for a striker")], updated: 5 },
      { id: "D6", player: "P5", club: "C4", stage: "talking", next: "", touches: [t(-34, "Email", "Sent intro, no answer")], updated: 4 },
      { id: "D7", player: "P6", club: "C3", stage: "signed", next: "", touches: [t(-60, "Call", "Signed for two years")], deal: { payer: "parts", freq: "3", pays: [{ id: "Y1", amt: 750, due: day(-60), paid: day(-58) }, { id: "Y2", amt: 750, due: day(-4), paid: "" }, { id: "Y3", amt: 750, due: day(88), paid: "" }] }, updated: 3 },
    ],
    targets: [
      { id: "T1", name: "Kwame Asante", pos: "CDM", born: "2004", club: "Bellport College", agency: "", phone: "+1 555 010 0201", source: "Watched vs Akron", tm: "", film: "", notes: "", photo: "", flags: "gh", stage: "Talking", next: day(0), touches: [t(-7, "Call", "Spoke to his dad, they want to meet after the season")], updated: 3 },
      { id: "T2", name: "Theo Lindgren", pos: "ST", born: "2006", club: "Northgate Academy", agency: "Apex Sports", phone: "", source: "Coach intro", tm: "", film: "", notes: "", photo: "", flags: "se", stage: "Watching", next: day(9), touches: [], updated: 2 },
      { id: "T3", name: "Ruben Salgado", pos: "LW", born: "2003", club: "Costa Verde", agency: "", phone: "+1 555 010 0203", source: "", tm: "", film: "", notes: "", photo: "", flags: "us mx", stage: "Contacted", next: "", touches: [t(-23, "DM", "Sent him a message, he liked it")], updated: 1 },
    ],
    comms: [{ id: "M1", player: "P2", club: "", stage: "signed", touches: [], deal: { payer: "player", freq: "1", pays: [{ id: "Y4", amt: 2200, due: "", paid: "" }] }, updated: 1 }],
    costs: [{ id: "X1", what: "Flight to Riverside", amt: 318, date: day(-1), player: "P2", updated: 1 }],
  };
}
