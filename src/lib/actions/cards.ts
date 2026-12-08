"use server";

import { revalidatePath } from "next/cache";
import { getData, setData } from "@/lib/actions/userData";
import type { CardBenefitData } from "@/lib/types/cards";

// Exact monthly DoorDash promos, per Chase's benefit terms (checked Nov 2026)
const DOORDASH_SUBTITLE: Record<string, string> = {
  "chase-sapphire-reserve": "$15 off 1 order + two $10 off non-restaurant orders every month · free DashPass",
  "chase-sapphire-reserve-business": "$5 off 1 restaurant order + two $10 off non-restaurant orders every month · free DashPass",
};

const DEFAULT_CARDS: CardBenefitData[] = [
  {
    id: "chase-sapphire-reserve",
    name: "Chase Sapphire Reserve®",
    annualFee: 795,
    tagline: "ANNUAL FEE ANALYSIS — 2026 | EXCLUDES 150,000 PT SIGN-UP BONUS",
    accentColor: "indigo",
    benefits: [
      {
        id: "travel-credit",
        benefit: "$300 Travel Credit",
        maxValue: 300,
        organic: { notes: "Flights & rental cars — booked anyway", value: 300 },
      },
      {
        id: "dining-credit",
        benefit: "$300 Dining Credit",
        subtitle: "OpenTable Exclusive Tables",
        maxValue: 300,
        organic: { notes: "Dine out regularly — $150 used Jan–Jun, $150 pending", value: 300 },
      },
      {
        id: "stubhub-credit",
        benefit: "$300 StubHub / Viagogo Credit",
        maxValue: 300,
        organic: { notes: "Buy event tickets regularly — $150 used, $150 pending", value: 300 },
      },
      {
        id: "global-entry",
        benefit: "Global Entry Renewal",
        maxValue: 120,
        organic: { notes: "Renewal was already due anyway", value: 120 },
      },
      {
        id: "hotel-credit",
        benefit: "$250 Select Hotel Credit (2026)",
        maxValue: 250,
        organic: { notes: "Redirecting an existing trip to qualifying hotel", value: 250 },
      },
      {
        id: "whoop",
        benefit: "WHOOP Life Membership",
        maxValue: 359,
        nonOrganic: { notes: "Bought because of the card — $359 fully covered", value: 359 },
      },
      {
        id: "priority-pass",
        benefit: "Priority Pass Lounge Access",
        maxValue: "Unlimited",
        nonOrganic: { notes: "4–5 visits planned with 1 guest each (~$40/person/visit)", value: "~$400" },
        footnote: "Calculation: 5 visits x 2 people x $40 day-pass value = $400",
      },
      {
        id: "doordash",
        benefit: "DoorDash / DashPass Credits",
        subtitle: DOORDASH_SUBTITLE["chase-sapphire-reserve"],
        maxValue: 420,
        nonOrganic: { notes: "Occasional non-restaurant promo use", value: "~$60", icon: "hourglass" },
      },
      {
        id: "lyft",
        benefit: "Lyft Credits ($10/mo)",
        maxValue: 120,
        nonOrganic: { notes: "Airport rides throughout the year", value: "~$60", icon: "hourglass" },
        footnote: "Calculation: ~6 rides/year x $10 credit = $60",
      },
      {
        id: "rental-car",
        benefit: "Rental Car Elite Status",
        subtitle: "Hertz / Avis / National",
        maxValue: "Soft",
        nonOrganic: { notes: "Active — line-skip & upgrades", value: "Soft" },
      },
      {
        id: "apple-tv",
        benefit: "Apple TV+ & Apple Music",
        maxValue: 288,
        organic: { notes: "Activated because of the card — now using it", value: 288 },
      },
      {
        id: "ihg",
        benefit: "IHG Platinum Elite Status",
        maxValue: "Soft",
        nonOrganic: { notes: "Activated, no stays yet", value: "TBD", icon: "hourglass" },
      },
      {
        id: "edit-hotel",
        benefit: "$500 The Edit Hotel Credit",
        maxValue: 500,
        organic: { notes: "Available all year — plan to use", value: "TBD", icon: "hourglass" },
      },
      {
        id: "trip-cancel",
        benefit: "Trip Cancellation Insurance",
        maxValue: "Soft",
        organic: { notes: "Passive — replaces ~$150/yr standalone policy", value: "Soft" },
      },
    ],
  },
  {
    id: "amex-platinum",
    name: "The Platinum Card® from American Express",
    annualFee: 895,
    tagline: "ANNUAL FEE ANALYSIS — 2026",
    accentColor: "amber",
    benefits: [
      {
        id: "hotel-credit",
        benefit: "$600 Hotel Credit",
        subtitle: "$300 Jan–Jun · $300 Jul–Dec",
        maxValue: 600,
        organic: { notes: "Prepaid Fine Hotels + Resorts or The Hotel Collection (2-night min) via Amex Travel", value: "TBD", icon: "hourglass" },
      },
      {
        id: "resy",
        benefit: "$400 Resy Dining Credit",
        subtitle: "$100 quarterly",
        maxValue: 400,
        organic: { notes: "Eligible U.S. Resy restaurants — enroll to activate", value: "TBD", icon: "hourglass" },
      },
      {
        id: "digital-entertainment",
        benefit: "$300 Digital Entertainment Credit",
        subtitle: "$25/mo",
        maxValue: 300,
        organic: { notes: "Disney+, Hulu, ESPN+, Peacock, Paramount+, YouTube Premium/TV, NYT, WSJ — enroll to activate", value: "TBD", icon: "hourglass" },
      },
      {
        id: "lululemon",
        benefit: "$300 lululemon Credit",
        subtitle: "$75 quarterly",
        maxValue: 300,
        organic: { notes: "U.S. lululemon stores and lululemon.com — enroll to activate", value: "TBD", icon: "hourglass" },
      },
      {
        id: "equinox",
        benefit: "$300 Equinox Credit",
        maxValue: 300,
        nonOrganic: { notes: "Equinox club memberships or Equinox+ app", value: "TBD", icon: "hourglass" },
      },
      {
        id: "uber-cash",
        benefit: "$200 Uber Cash",
        subtitle: "$15/mo + $20 bonus in December",
        maxValue: 200,
        organic: { notes: "U.S. Uber rides or Uber Eats — add card to Uber account", value: "TBD", icon: "hourglass" },
      },
      {
        id: "uber-one",
        benefit: "$120 Uber One Credit",
        maxValue: 120,
        nonOrganic: { notes: "Covers an auto-renewing Uber One membership", value: "TBD", icon: "hourglass" },
      },
      {
        id: "airline-fee",
        benefit: "$200 Airline Fee Credit",
        maxValue: 200,
        organic: { notes: "Select one airline — incidental fees (bags, seat upgrades, lounge day passes)", value: "TBD", icon: "hourglass" },
      },
      {
        id: "oura",
        benefit: "$200 Oura Ring Credit",
        maxValue: 200,
        nonOrganic: { notes: "Oura Ring hardware purchase at ouraring.com", value: "TBD", icon: "hourglass" },
      },
      {
        id: "clear",
        benefit: "$209 CLEAR Plus Credit",
        maxValue: 209,
        organic: { notes: "CLEAR already used at airports regularly", value: 209 },
      },
      {
        id: "walmart-plus",
        benefit: "$155 Walmart+ Credit",
        subtitle: "$12.95/mo + tax",
        maxValue: 155,
        nonOrganic: { notes: "Covers a monthly Walmart+ membership (includes Paramount+ or Peacock)", value: "TBD", icon: "hourglass" },
      },
      {
        id: "saks",
        benefit: "$100 Saks Credit",
        subtitle: "$50 Jan–Jun · $50 Jul–Dec",
        maxValue: 100,
        nonOrganic: { notes: "Saks Fifth Avenue stores or saks.com — enroll to activate", value: "TBD", icon: "hourglass" },
      },
      {
        id: "global-entry",
        benefit: "Global Entry / TSA PreCheck Credit",
        maxValue: 120,
        organic: { notes: "$120 Global Entry or $85 TSA PreCheck — every 4–4.5 years", value: 120 },
      },
      {
        id: "centurion",
        benefit: "Centurion Lounge Access",
        maxValue: "Unlimited",
        nonOrganic: { notes: "~6 visits/yr at key airports (~$50/visit value)", value: "~$300" },
        footnote: "Calculation: 6 visits x $50 estimated day-pass value = $300",
      },
      {
        id: "delta-skyclub",
        benefit: "10 Delta Sky Club Visits/yr",
        maxValue: "Soft",
        nonOrganic: { notes: "When flying Delta; unlimited visits after $75K annual spend", value: "Soft", icon: "hourglass" },
      },
      {
        id: "priority-pass",
        benefit: "Priority Pass Select",
        maxValue: "Unlimited",
        nonOrganic: { notes: "Backup to Centurion at non-Amex airports", value: "~$100", icon: "hourglass" },
      },
      {
        id: "hotel-status",
        benefit: "Hotel & Rental Status",
        subtitle: "Marriott Gold · Hilton Gold · Leaders Club Sterling · Avis+ · Hertz President's Circle · National Executive",
        maxValue: "Soft",
        nonOrganic: { notes: "Automatic mid-tier hotel status + top-tier car rental status — enroll to activate", value: "Soft" },
      },
      {
        id: "cell-insurance",
        benefit: "Cell Phone Protection",
        subtitle: "Up to $800/claim · 2 claims/yr",
        maxValue: "Soft",
        organic: { notes: "Pay monthly phone bill with the card to activate", value: "Soft" },
      },
      {
        id: "purchase-protection",
        benefit: "Purchase & Travel Protections",
        subtitle: "Purchase protection · Extended warranty · Trip delay/cancellation",
        maxValue: "Soft",
        organic: { notes: "Up to $10K/item purchase protection; $10K/trip cancellation; $500 trip delay (6+ hrs)", value: "Soft" },
      },
    ],
  },
  {
    id: "chase-ink-business",
    name: "Chase Ink Business Preferred®",
    annualFee: 95,
    tagline: "ANNUAL FEE ANALYSIS — 2026",
    accentColor: "blue",
    benefits: [
      {
        id: "cell-insurance",
        benefit: "Cell Phone Insurance",
        subtitle: "Up to $900/claim ($1,000 − $100 deductible) · 3 claims/12 months",
        maxValue: "Soft",
        organic: { notes: "Pay monthly phone bill with card to activate — replaces standalone insurance", value: "Soft" },
      },
      {
        id: "trip-cancel",
        benefit: "Trip Cancellation / Interruption Insurance",
        subtitle: "Up to $5,000/traveler · $10,000/trip",
        maxValue: "Soft",
        organic: { notes: "Covers non-refundable prepaid travel — book with card to activate", value: "Soft" },
      },
      {
        id: "trip-delay",
        benefit: "Trip Delay Reimbursement",
        subtitle: "Up to $500 · delays 12+ hours",
        maxValue: "Soft",
        organic: { notes: "Covers meals, lodging, and incidentals when flight delayed 12+ hours", value: "Soft" },
      },
      {
        id: "baggage-loss",
        benefit: "Baggage Loss / Damage Insurance",
        subtitle: "Up to $3,000 · $500 sub-limit for jewelry & electronics",
        maxValue: "Soft",
        organic: { notes: "Covers lost or damaged checked/carry-on baggage", value: "Soft" },
      },
      {
        id: "baggage-delay",
        benefit: "Baggage Delay Insurance",
        subtitle: "Up to $100/day · 5 days · delayed 6+ hours",
        maxValue: "Soft",
        organic: { notes: "Covers essential purchases when bag is delayed 6+ hours", value: "Soft" },
      },
      {
        id: "travel-accident",
        benefit: "Travel Accident Insurance",
        subtitle: "Up to $500,000 common carrier · $100,000 24-hr coverage",
        maxValue: "Soft",
        organic: { notes: "Automatic coverage when travel booked with card", value: "Soft" },
      },
      {
        id: "primary-rental",
        benefit: "Primary Rental Car Insurance",
        subtitle: "Business rentals — collision & theft, not liability",
        maxValue: "Soft",
        organic: { notes: "Primary coverage — decline dealer CDW and save ~$15–30/day", value: "Soft" },
      },
      {
        id: "purchase-protection",
        benefit: "Purchase Protection",
        subtitle: "120 days · up to $10,000/claim · $50,000/yr",
        maxValue: "Soft",
        organic: { notes: "Covers damage or theft on new purchases for 120 days", value: "Soft" },
      },
      {
        id: "extended-warranty",
        benefit: "Extended Warranty",
        subtitle: "+1 year on warranties of 3 years or less · $10,000/claim",
        maxValue: "Soft",
        organic: { notes: "Doubles manufacturer warranty up to 1 additional year", value: "Soft" },
      },
      {
        id: "dashpass",
        benefit: "DashPass — DoorDash & Caviar",
        subtitle: "Complimentary membership",
        maxValue: "Soft",
        nonOrganic: { notes: "$0 delivery fees + reduced service fees on eligible orders", value: "Soft" },
      },
      {
        id: "lyft",
        benefit: "5x Points on Lyft",
        subtitle: "Through September 30, 2027",
        maxValue: "Soft",
        organic: { notes: "5x instead of standard 3x travel rate — use Lyft for airport rides", value: "Soft" },
      },
      {
        id: "points-transfer",
        benefit: "Transfer to Travel Partners",
        subtitle: "10 airlines · 4 hotels (United, Hyatt, Southwest, British Airways + more)",
        maxValue: "Soft",
        organic: { notes: "1:1 transfer to 14 partners — Hyatt especially high value at ~2¢+/point", value: "Soft" },
      },
      {
        id: "no-foreign-fee",
        benefit: "No Foreign Transaction Fees",
        maxValue: "Soft",
        organic: { notes: "Use internationally with no added fees", value: "Soft" },
      },
      {
        id: "employee-cards",
        benefit: "Free Employee Cards",
        subtitle: "Set limits · track spend · earn points on employee purchases",
        maxValue: "Soft",
        organic: { notes: "Add employees at no extra cost — all spend earns points at same rates", value: "Soft" },
      },
    ],
  },
  {
    id: "amex-blue-everyday",
    name: "Amex Blue Cash Everyday®",
    annualFee: 0,
    tagline: "NO ANNUAL FEE — CASH BACK ANALYSIS 2026",
    accentColor: "indigo",
    benefits: [
      {
        id: "disney-bundle",
        benefit: "$84 Disney Bundle Credit",
        subtitle: "$7/mo — Disney+, Hulu, ESPN+",
        maxValue: 84,
        organic: { notes: "Monthly statement credit on Disney Bundle subscription", value: 84 },
      },
      {
        id: "home-chef",
        benefit: "$180 Home Chef Credit",
        subtitle: "$15/mo",
        maxValue: 180,
        organic: { notes: "Monthly statement credit on Home Chef meal kit orders", value: "TBD", icon: "hourglass" },
      },
      {
        id: "cash-back-grocery",
        benefit: "3% Cash Back — U.S. Supermarkets",
        subtitle: "Up to $6,000/yr then 1%",
        maxValue: "Soft",
        organic: { notes: "Automatic on grocery spend up to $6K/yr", value: "Soft" },
      },
      {
        id: "cash-back-online",
        benefit: "3% Cash Back — U.S. Online Retail",
        subtitle: "Up to $6,000/yr then 1%",
        maxValue: "Soft",
        organic: { notes: "Includes Amazon — automatic on online retail up to $6K/yr", value: "Soft" },
      },
      {
        id: "cash-back-gas",
        benefit: "3% Cash Back — U.S. Gas Stations",
        subtitle: "Up to $6,000/yr then 1%",
        maxValue: "Soft",
        organic: { notes: "Automatic on gas station purchases up to $6K/yr", value: "Soft" },
      },
      {
        id: "amex-offers",
        benefit: "Amex Offers",
        maxValue: "Soft",
        nonOrganic: { notes: "Extra cash back / credits at select brands — check app regularly", value: "Soft" },
      },
      {
        id: "purchase-protection",
        benefit: "Purchase Protection & Extended Warranty",
        maxValue: "Soft",
        organic: { notes: "Passive coverage on eligible purchases", value: "Soft" },
      },
    ],
  },
  {
    id: "spark-cash-plus",
    name: "Capital One Spark Cash Plus®",
    annualFee: 150,
    tagline: "ANNUAL FEE ANALYSIS — 2026",
    accentColor: "amber",
    benefits: [
      {
        id: "signup-bonus",
        benefit: "$1,000 Cash Bonus",
        subtitle: "After $10,000 spend in first 3 months",
        maxValue: 1000,
        nonOrganic: { notes: "One-time bonus for hitting the spend threshold", value: "TBD", icon: "hourglass" },
      },
      {
        id: "cash-back-unlimited",
        benefit: "2% Unlimited Cash Back",
        subtitle: "On every purchase — no caps or category restrictions",
        maxValue: "Soft",
        organic: { notes: "Automatic on all business spend", value: "Soft" },
      },
      {
        id: "travel-cash-back",
        benefit: "5% Cash Back — Capital One Business Travel",
        subtitle: "Hotels, vacation rentals & rental cars booked through the portal",
        maxValue: "Soft",
        nonOrganic: { notes: "Book travel through Capital One Business Travel to get the 5% rate", value: "Soft" },
      },
      {
        id: "fee-waiver",
        benefit: "Annual Fee Refunded at $150K Spend",
        maxValue: 150,
        organic: { notes: "Fee is refunded each year the $150,000 spend threshold is hit", value: "TBD", icon: "hourglass" },
      },
      {
        id: "employee-cards",
        benefit: "Free Employee Cards",
        subtitle: "Set custom spending limits per employee — all spend earns 2% back",
        maxValue: "Soft",
        organic: { notes: "Add employees at no extra cost", value: "Soft" },
      },
      {
        id: "no-foreign-fee",
        benefit: "No Foreign Transaction Fees",
        maxValue: "Soft",
        organic: { notes: "Use internationally with no added fees", value: "Soft" },
      },
      {
        id: "purchase-protection",
        benefit: "Purchase Protection & Extended Warranty",
        subtitle: "+1 year on warranties ≤3 years · up to $10,000/item, $50,000/yr",
        maxValue: "Soft",
        organic: { notes: "Passive coverage on eligible purchases", value: "Soft" },
      },
      {
        id: "travel-accident",
        benefit: "Travel Accident Insurance",
        subtitle: "AD&D coverage on licensed common carriers + 24/7 Travel Assistance Services",
        maxValue: "Soft",
        organic: { notes: "Automatic when travel is booked with the card", value: "Soft" },
      },
      {
        id: "pay-over-time",
        benefit: "Pay-Over-Time Option",
        subtitle: "Introduced May 2026 — carry a balance up to a set limit",
        maxValue: "Soft",
        nonOrganic: { notes: "Optional flexibility if needed — normally paid in full", value: "Soft" },
      },
      {
        id: "expense-mgmt",
        benefit: "Accounts Payable & Expense Management",
        subtitle: "Integrated tools within the Capital One Business account",
        maxValue: "Soft",
        organic: { notes: "Free tools for tracking and managing business spend", value: "Soft" },
      },
      {
        id: "fraud-protection",
        benefit: "Fraud Protection & Alerts",
        maxValue: "Soft",
        organic: { notes: "Real-time alerts and $0 liability on unauthorized charges", value: "Soft" },
      },
    ],
  },
  {
    id: "chase-sapphire-reserve-business",
    name: "Chase Sapphire Reserve® for Business",
    annualFee: 795,
    tagline: "ANNUAL FEE ANALYSIS — 2026",
    accentColor: "indigo",
    benefits: [
      {
        id: "travel-credit",
        benefit: "$300 Travel Credit",
        maxValue: 300,
        organic: { notes: "Automatic on travel purchases", value: "TBD", icon: "hourglass" },
      },
      {
        id: "edit-hotel",
        benefit: "$500 The Edit Hotel Credit",
        subtitle: "Up to $250 per prepaid booking",
        maxValue: 500,
        organic: { notes: "Prepaid 2-night+ stays booked through The Edit by Chase Travel", value: "TBD", icon: "hourglass" },
      },
      {
        id: "hotel-credit",
        benefit: "$250 Select Hotel Credit (2026)",
        maxValue: 250,
        organic: { notes: "Prepaid Chase Travel bookings at select hotel chains — through 12/31/26", value: "TBD", icon: "hourglass" },
      },
      {
        id: "ziprecruiter",
        benefit: "$400 ZipRecruiter Credit",
        subtitle: "$200 Jan–Jun · $200 Jul–Dec",
        maxValue: 400,
        organic: { notes: "Statement credits on ZipRecruiter hiring spend", value: "TBD", icon: "hourglass" },
      },
      {
        id: "google-workspace",
        benefit: "$200 Google Workspace Credit",
        maxValue: 200,
        organic: { notes: "Statement credits toward Google Workspace subscription", value: "TBD", icon: "hourglass" },
      },
      {
        id: "giftcards",
        benefit: "$100 Giftcards.com Credit",
        subtitle: "$50 Jan–Jun · $50 Jul–Dec",
        maxValue: 100,
        nonOrganic: { notes: "Statement credits on giftcards.com purchases", value: "TBD", icon: "hourglass" },
      },
      {
        id: "lyft",
        benefit: "Lyft Credits ($10/mo)",
        subtitle: "Through 9/30/27",
        maxValue: 120,
        nonOrganic: { notes: "Monthly in-app credit on Lyft rides", value: "TBD", icon: "hourglass" },
      },
      {
        id: "doordash",
        benefit: "DoorDash / DashPass Credits",
        subtitle: DOORDASH_SUBTITLE["chase-sapphire-reserve-business"],
        maxValue: 420,
        nonOrganic: { notes: "$120 DashPass value + $300 in monthly promos", value: "TBD", icon: "hourglass" },
      },
      {
        id: "global-entry",
        benefit: "Global Entry / TSA PreCheck / NEXUS Credit",
        maxValue: 120,
        organic: { notes: "$120 reimbursement every 4 years", value: "TBD", icon: "hourglass" },
      },
      {
        id: "priority-pass",
        benefit: "Priority Pass & Sapphire Lounge Access",
        subtitle: "1,300+ lounges · Sapphire Lounges by The Club with 2 guests",
        maxValue: "Unlimited",
        nonOrganic: { notes: "Not available to employee cardmembers", value: "TBD", icon: "hourglass" },
      },
      {
        id: "ihg",
        benefit: "IHG Platinum Elite Status",
        subtitle: "Through 12/31/27",
        maxValue: "Soft",
        nonOrganic: { notes: "Complimentary — enroll to activate", value: "Soft" },
      },
      {
        id: "spend-unlock",
        benefit: "$120K Spend Unlocks",
        subtitle: "Hyatt Explorist · IHG Diamond · Southwest A-List · $500 Shops at Chase · $500 Southwest credit",
        maxValue: "Soft",
        nonOrganic: { notes: "Unlocked after $120,000 in annual spend", value: "TBD", icon: "hourglass" },
      },
      {
        id: "rental-car",
        benefit: "Rental Car Benefits",
        subtitle: "Avis up to 30% off · Hertz · National Emerald Club Executive",
        maxValue: "Soft",
        nonOrganic: { notes: "Discounts and elite rental status", value: "Soft" },
      },
      {
        id: "cell-insurance",
        benefit: "Cell Phone Insurance",
        subtitle: "Up to $1,000/claim ($100 deductible) · 3 claims/12 months",
        maxValue: "Soft",
        organic: { notes: "Pay monthly phone bill with card to activate", value: "Soft" },
      },
      {
        id: "trip-cancel",
        benefit: "Trip Cancellation / Interruption Insurance",
        subtitle: "Up to $10,000/traveler · $20,000/trip",
        maxValue: "Soft",
        organic: { notes: "Passive — book travel with card to activate", value: "Soft" },
      },
      {
        id: "travel-protections",
        benefit: "Travel Protections",
        subtitle: "Trip delay $500 · Baggage delay $100/day · Rental car $75K · Evacuation $100K",
        maxValue: "Soft",
        organic: { notes: "Automatic coverage when travel booked with card", value: "Soft" },
      },
      {
        id: "purchase-protection",
        benefit: "Purchase, Return & Extended Warranty Protection",
        subtitle: "$10,000/item · 120 days · +1 yr warranty · $500 return protection",
        maxValue: "Soft",
        organic: { notes: "Passive coverage on eligible purchases", value: "Soft" },
      },
      {
        id: "employee-cards",
        benefit: "Free Employee Cards",
        subtitle: "Up to 99 cards at no cost",
        maxValue: "Soft",
        organic: { notes: "Employee spend earns points at same rates", value: "Soft" },
      },
      {
        id: "no-foreign-fee",
        benefit: "No Foreign Transaction Fees",
        maxValue: "Soft",
        organic: { notes: "Use internationally with no added fees", value: "Soft" },
      },
    ],
  },
];

export async function getCards(): Promise<CardBenefitData[]> {
  const stored = await getData<CardBenefitData[]>("cards_v1", DEFAULT_CARDS);
  const newAmexDefault = DEFAULT_CARDS.find((c) => c.id === "amex-platinum")!;
  // Migrate: switched from Amex Business Platinum to the personal Amex Platinum.
  // Swap it in place so the card keeps its position in the list.
  const cards = stored.some((c) => c.id === "amex-platinum")
    ? stored.filter((c) => c.id !== "amex-business-platinum")
    : stored.map((c) => (c.id === "amex-business-platinum" ? newAmexDefault : c));
  // Migrate: move Apple TV+ & Apple Music from nonOrganic → organic on CSR
  // Add new cards that don't exist in stored data yet
  const storedIds = new Set(cards.map((c) => c.id));
  const withNew = [
    ...cards,
    ...DEFAULT_CARDS.filter((c) => !storedIds.has(c.id)),
  ];

  const newInkDefault = DEFAULT_CARDS.find((c) => c.id === "chase-ink-business")!;
  const migrated = withNew.map((card) => {
    // Reset Chase Ink if it has old points rows OR is missing new benefits like trip-delay
    if (card.id === "chase-ink-business" && (
      card.benefits.some((b) => b.id === "travel-points" || b.id === "ads-points") ||
      !card.benefits.some((b) => b.id === "trip-delay")
    )) {
      return { ...newInkDefault, renewalDate: card.renewalDate };
    }
    if (card.id !== "chase-sapphire-reserve") return card;
    return {
      ...card,
      benefits: card.benefits.map((row) => {
        if (row.id !== "apple-tv") return row;
        if (row.organic) return row; // already correct
        return {
          ...row,
          organic: row.nonOrganic ?? { notes: "Activated because of the card — now using it", value: 288 },
          nonOrganic: undefined,
        };
      }),
    };
  });
  return migrated.map(withDoorDashSubtitle);
}

// Keep the DoorDash benefit description in sync with DOORDASH_SUBTITLE for stored cards
function withDoorDashSubtitle(card: CardBenefitData): CardBenefitData {
  const subtitle = DOORDASH_SUBTITLE[card.id];
  if (!subtitle) return card;
  return {
    ...card,
    benefits: card.benefits.map((row) => (row.id === "doordash" ? { ...row, subtitle } : row)),
  };
}

export async function saveCards(cards: CardBenefitData[]): Promise<void> {
  await setData("cards_v1", cards);
  revalidatePath("/cards");
}
