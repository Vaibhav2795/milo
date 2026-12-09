/**
 * The names people know, for the names banks print. A bank SMS or UPI screen
 * usually shows the company's legal name, often squashed and cut short:
 * "BLINKMERCEPVTLTD" is Blink Commerce Private Limited, which is Blinkit.
 *
 * `keys` are matched in lowercase, as whole words in the spaced text, and
 * (when 6+ letters long) anywhere in the text with spaces removed, so
 * "BLINK COMMERCE", "BLINKCOMMERCE" and "BLINKMERCE" all match. The longest
 * matching key wins, so "Amazon Pay" beats "Amazon".
 */
export type Brand = { name: string; keys: string[] }

export const BRANDS: Brand[] = [
  // Groceries and quick commerce
  { name: "Blinkit", keys: ["blinkit", "binkit", "blink commerce", "blinkmerce", "grofers"] },
  { name: "Zepto", keys: ["zepto", "kiranakart", "kirana kart"] },
  { name: "Swiggy Instamart", keys: ["instamart", "swiggy instamart"] },
  { name: "BigBasket", keys: ["bigbasket", "big basket", "supermarket grocery supplies", "innovative retail concepts"] },
  { name: "DMart", keys: ["dmart", "d mart", "avenue supermarts", "avenue supermart"] },
  { name: "JioMart", keys: ["jiomart"] },
  { name: "Reliance Smart", keys: ["reliance smart", "smart bazaar"] },
  // Food
  { name: "Swiggy", keys: ["swiggy", "bundl technologies", "bundl tech"] },
  { name: "Zomato", keys: ["zomato", "eternal limited", "eternal ltd"] },
  { name: "Domino's", keys: ["dominos", "domino s", "jubilant foodworks", "jubilant food works"] },
  { name: "McDonald's", keys: ["mcdonalds", "mcdonald s", "hardcastle restaurants", "connaught plaza restaurants"] },
  { name: "Starbucks", keys: ["starbucks", "tata starbucks"] },
  { name: "Licious", keys: ["licious", "delightful gourmet"] },
  // Shopping
  { name: "Amazon Pay", keys: ["amazon pay", "amazonpay", "amazon pay india"] },
  { name: "Amazon", keys: ["amazon", "amazon seller services", "amazon india", "amzn"] },
  { name: "Flipkart", keys: ["flipkart", "flipkart internet", "flipkart payments"] },
  { name: "Myntra", keys: ["myntra", "myntra designs"] },
  { name: "Nykaa", keys: ["nykaa", "fsn e commerce", "fsn ecommerce"] },
  { name: "Meesho", keys: ["meesho", "fashnear technologies", "fashnear"] },
  { name: "Ajio", keys: ["ajio"] },
  { name: "Croma", keys: ["croma", "infiniti retail"] },
  { name: "Decathlon", keys: ["decathlon"] },
  { name: "Lenskart", keys: ["lenskart"] },
  // Travel and transport
  { name: "Uber", keys: ["uber", "uber india", "uber india systems", "uber rides"] },
  { name: "Ola", keys: ["ola cabs", "olacabs", "ani technologies"] },
  { name: "Rapido", keys: ["rapido", "roppen transportation", "roppen"] },
  { name: "IRCTC", keys: ["irctc", "indian railway catering"] },
  { name: "IndiGo", keys: ["indigo airlines", "interglobe aviation", "interglobe"] },
  { name: "MakeMyTrip", keys: ["makemytrip", "make my trip"] },
  { name: "redBus", keys: ["redbus"] },
  { name: "FASTag", keys: ["fastag"] },
  // Fuel
  { name: "Indian Oil", keys: ["indian oil", "indianoil", "iocl"] },
  { name: "Bharat Petroleum", keys: ["bharat petroleum", "bpcl"] },
  { name: "HP Petrol", keys: ["hindustan petroleum", "hpcl"] },
  // Bills, phone and subscriptions
  { name: "Jio", keys: ["reliance jio", "jio infocomm", "reliance jio infocomm"] },
  { name: "Airtel", keys: ["airtel", "bharti airtel", "bharti hexacom"] },
  { name: "Vi", keys: ["vodafone idea", "vodafone"] },
  { name: "Netflix", keys: ["netflix", "netflix entertainment"] },
  { name: "Spotify", keys: ["spotify"] },
  { name: "JioHotstar", keys: ["hotstar", "jiohotstar", "novi digital"] },
  { name: "YouTube", keys: ["youtube", "youtube premium"] },
  { name: "Google Play", keys: ["google play", "googleplay", "google india digital", "google digital"] },
  { name: "Apple", keys: ["apple services", "apple media services", "itunes", "apple com bill"] },
  { name: "BookMyShow", keys: ["bookmyshow", "book my show", "bigtree entertainment"] },
  // Services and health
  { name: "Urban Company", keys: ["urban company", "urbanclap", "urban clap"] },
  { name: "cult.fit", keys: ["cultfit", "cult fit", "curefit"] },
  { name: "PharmEasy", keys: ["pharmeasy"] },
  { name: "Tata 1mg", keys: ["1mg", "tata 1mg"] },
  { name: "Apollo Pharmacy", keys: ["apollo pharmacy"] },
  // Payments apps (when the app itself is the payee)
  { name: "Paytm", keys: ["paytm", "one97 communications", "one97"] },
  { name: "PhonePe", keys: ["phonepe"] },
  { name: "CRED", keys: ["cred club", "dreamplug"] },
]
