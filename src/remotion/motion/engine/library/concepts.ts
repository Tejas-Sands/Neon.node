// motion/engine/library/concepts.ts — story words -> the objects that depict
// them. Hand-written data; `match.ts` reads it and `scripts/make-objects.ts`
// copies exactly these object ids out of Tabler Icons into `objects.ts`.
//
// Rules (checked by scripts/check-motion.ts, section "library"):
// - Order is meaning. A beat takes its object from the FIRST concept its words
//   match, so specific concepts come before generic ones ("robot vacuum"
//   before "robot", "data breach" before "data") and catch-alls sit at the end.
// - Every pattern is word-bounded and uses unambiguous or multi-word forms.
//   These bare words never trigger on their own: watch, train, model, apple,
//   windows, charge, fire, drive, plant, tablet, python, spring, crash.
// - 2-6 objects per concept, drawn as a picture of the thing (no letters, no
//   numerals, no verdict marks). The 16 legacy icon names (lock, coin, rocket,
//   ...) may appear; they draw their legacy paths.

export interface Concept {
  id: string;
  re: RegExp;
  objects: readonly string[];
}

const c = (id: string, re: RegExp, ...objects: string[]): Concept => ({ id, re, objects });

export const CONCEPTS: readonly Concept[] = [
  // --- specific, multi-word subjects first --------------------------------
  c("robot-vacuum", /\b(robot(ic)? vacuums?|robovacs?|roombas?|vacuum cleaners?|vacuums|mopping robots?|robot mops?)\b/i, "vacuum-cleaner", "robot", "home-bolt", "smart-home"),
  c("delivery-drone", /\b(delivery drones?|drone deliver(y|ies))\b/i, "drone", "package", "box", "truck-delivery"),
  c("humanoid", /\b(humanoids?|humanoid robots?|robot butlers?|household robots?|androids)\b/i, "robot", "robot-face", "ai-agent", "hand-grab"),
  c("brain-implant", /\b(brain (implants?|chips?|interfaces?)|brain-computer interfaces?|bcis?|neural implants?|neuralink|mind-reading)\b/i, "brain", "brain-circuit", "cpu", "wave-sine"),
  c("self-driving", /\b(self-driving|driverless|autonomous (cars?|vehicles?|driving|trucks?)|robo-?taxis?|autopilot|full self-driving|waymo)\b/i, "car", "steering-wheel", "radar", "car-suv", "gps"),
  c("ev-charging", /\b(ev chargers?|ev charging|charging (stations?|networks?|points?|infrastructure)|superchargers?|charging piles?)\b/i, "charging-pile", "plug-connected", "battery-charging-2", "bolt"),
  c("ev", /\b(electric (cars?|vehicles?|trucks?|suvs?|motorcycles?|buses)|evs?|ev (sales|makers?|batteries|market)|plug-in hybrids?|hybrids?)\b/i, "car", "charging-pile", "battery-automotive", "plug-connected", "car-suv"),
  c("car-crash", /\b(car crash(es)?|crashed into|collisions?|collided|accidents?|pile-?ups?|fender[- ]benders?)\b/i, "car-crash", "traffic-cone", "ambulance", "alert-triangle"),
  c("lab-meat", /\b(lab-grown meat|cultivated meat|cultured meat|cell-based meat|plant-based (meat|burgers?)|meat (alternatives?|substitutes?))\b/i, "meat", "flask", "test-pipe", "burger"),
  c("food-delivery", /\b(food delivery|meal delivery|delivery apps?|doordash|uber ?eats|grubhub|deliveroo|instacart|grocery delivery)\b/i, "moped", "bowl-spoon", "pizza", "truck-delivery"),
  c("video-call", /\b(video (calls?|chats?|conferenc\w*|meetings?)|zoom (calls?|meetings?)|facetime|google meet|microsoft teams)\b/i, "device-computer-camera", "video", "users-group", "device-laptop"),
  c("satellite-internet", /\b(starlink|satellite (internet|broadband|phones?|dishes?)|kuiper)\b/i, "satellite", "antenna", "world", "broadcast"),

  // --- AI --------------------------------------------------------------------
  c("ai-chatbot", /\b(chatbots?|chat ?gpt|ai (assistants?|companions?|chat)|virtual assistants?|chat assistants?)\b/i, "message-chatbot", "robot-face", "message-2-sparkle", "message-dots", "bubble-text"),
  c("ai-agent", /\b(ai agents?|agentic|autonomous agents?|computer[- ]use agents?)\b/i, "ai-agent", "ai-agents", "settings-automation", "robot"),
  c("ai-image", /\b(ai[- ](generated )?(images?|art|pictures?|photos?)|image generat\w*|text[- ]to[- ]image|deepfakes?|midjourney|dall-?e|stable diffusion)\b/i, "wand", "sparkles", "palette", "brush", "photo"),
  c("ai-video", /\b(ai[- ]generated videos?|ai videos?|text[- ]to[- ]video|video generat\w*)\b/i, "movie", "video", "wand", "sparkles-2", "player-play"),
  c("ai-voice", /\b(voice (assistants?|clon\w*|ai|mode)|ai voices?|text[- ]to[- ]speech|speech recognition|voice recognition|siri|alexa)\b/i, "microphone-2", "voice", "voice-2", "device-speaker", "headset"),
  c("ai-coding", /\b(ai coding|coding (assistants?|agents?|tools?)|code generat\w*|copilot|vibe[- ]cod\w*|ai[- ]written code)\b/i, "terminal-2", "file-code-2", "code", "sparkles", "brackets-angle"),
  c("llm", /\b(llms?|large language models?|language models?|foundation models?|frontier models?|ai models?|reasoning models?|open[- ]weights?)\b/i, "message-sparkle", "message-chatbot", "sparkles", "brain-circuit", "cpu"),
  c("ai-training", /\b(training (data|runs?|sets?)|datasets?|fine[- ]tun\w*|benchmarks?)\b/i, "database", "chart-dots-3", "server", "brain-circuit"),
  c("neural-network", /\b(neural (nets?|networks?)|deep learning|machine learning|transformer models?)\b/i, "affiliate", "topology-star-3", "brain-circuit", "hierarchy-3", "chart-dots-3"),
  c("computer-vision", /\b(computer vision|image recognition|object detection|visual ai|lidar|sensors?)\b/i, "scan-eye", "eye", "radar", "focus-centered", "object-scan"),
  c("quantum", /\b(quantum|qubits?)\b/i, "atom", "atom-2", "orbit", "cpu-2"),

  // --- markets (multi-word moves before generic money) ------------------------
  c("market-crash", /\b((stock )?market (crash(es|ed)?|sell-?offs?|slumps?|meltdown|turmoil|rout)|stocks? (plunge|plunged|fall|fell|drop(ped)?|tumble(d)?|slide|slid|sink|sank)|shares (plunge|plunged|fell|fall|drop(ped)?|tumble(d)?|slid|sank)|bear market|recession|downturn)\b/i, "trending-down", "trending-down-2", "chart-candle", "chart-histogram"),
  c("market-rally", /\b((stock )?market (rall(y|ies|ied)|boom|surge)|stocks? (soar(ed)?|surge(d)?|jump(ed)?|rall(y|ied)|climb(ed)?)|shares (soar(ed)?|surge(d)?|jump(ed)?|rose|climb(ed)?)|record highs?|all-time highs?|bull market)\b/i, "trending-up", "trending-up-2", "chart-line", "rocket", "chart-arrows-vertical", "chart-area-line"),

  // --- security and privacy --------------------------------------------------
  c("phishing", /\b(phishing|phished|spoofed emails?|fake emails?|smishing|scam (texts|emails|calls))\b/i, "fish-hook", "mail", "mask", "spy"),
  c("ransomware", /\b(ransomware|malware|spyware|trojans?|computer virus(es)?|botnets?|keyloggers?|infostealers?)\b/i, "bug", "virus", "skull", "biohazard"),
  c("breach", /\b(data breach(es)?|breach(es|ed)?|data leaks?|leaked (data|passwords?|records|emails|files|documents)|exposed (data|records|passwords)|stolen data)\b/i, "database-leak", "lock-open", "lock-open-2", "file-alert"),
  c("browser-cookies", /\b((browser|third[- ]party|tracking|web) cookies|cookie (banners?|consent|pop-?ups?)|ad tracking|cross-site tracking)\b/i, "cookie", "browser", "eye"),
  c("hacker", /\b(hackers?|hacked|hacking|cyber ?attacks?|cybercriminals?|cyber ?crime|cyber ?security|threat actors?|state-sponsored)\b/i, "spy", "mask", "terminal-2", "skull"),
  c("vulnerability", /\b(vulnerabilit(y|ies)|exploits?|zero[- ]days?|security (holes?|flaws?|bugs?))\b/i, "bug", "lock-open", "alert-triangle", "virus-search"),
  c("biometrics", /\b(facial recognition|face (id|scans?|unlock|recognition)|biometrics?|fingerprints?|iris scans?|retina scans?|palm scans?)\b/i, "face-id", "fingerprint", "fingerprint-scan", "scan-eye", "body-scan"),
  c("surveillance", /\b(surveillance|spying|spied on|cctv|security cameras?|being watched|stalkerware|mass monitoring)\b/i, "device-cctv", "eye", "binoculars", "scan-eye", "spy"),
  c("password", /\b(passwords?|passkeys?|passcodes?|logins?|log-?ins|sign-?ins|two[- ]factor|2fa|mfa|authenticat\w*|credentials?)\b/i, "password", "lock-password", "key", "password-fingerprint", "password-user", "password-mobile-phone"),
  c("encryption", /\b(encrypt\w*|end-to-end|cryptograph\w*|e2ee|decrypt\w*|secure messaging)\b/i, "lock", "key", "lock-password", "shield-lock"),
  c("vpn-firewall", /\b(vpns?|firewalls?|antivirus|anti-virus|ad ?blockers?|tor browser|proxy servers?)\b/i, "shield", "shield-half", "user-shield", "network"),
  c("privacy", /\b(privacy|private data|personal (data|information|info)|data protection|gdpr|anonymi[sz]\w*|incognito)\b/i, "user-shield", "lock", "spy", "shield-half", "eye-closed"),
  c("scam", /\b(scams?|scammers?|fraud(sters?|ulent)?|con artists?|ponzi|pig[- ]butchering|fake (stores|apps|ads)|impersonat\w*)\b/i, "mask", "masks-theater", "alert-triangle", "spy"),

  // --- nuclear ---------------------------------------------------------------
  c("nuclear-weapon", /\b(nuclear (weapons?|arms|warheads?|bombs?|tests?|threats?|war)|nukes?|warheads?|atomic bombs?|icbms?|ballistic missiles?|missiles?)\b/i, "bomb", "rocket", "radioactive", "target"),
  c("nuclear-power", /\b(nuclear (power|plants?|reactors?|energy|fusion|fission)|reactors?|fusion (power|energy|reactors?)|small modular reactors?|uranium|tokamaks?)\b/i, "radioactive", "atom", "atom-2", "building-factory-2"),
  c("radiation", /\b(radiation|radioactiv\w*|nuclear waste|fallout|plutonium|geiger|chernobyl|fukushima)\b/i, "radioactive", "biohazard", "atom", "alert-triangle"),

  // --- computing, devices ----------------------------------------------------
  c("chips", /\b(chips?|chipmakers?|semiconductors?|processors?|cpus?|gpus?|tpus?|npus?|transistors?|wafers?|tsmc|nvidia)\b/i, "cpu", "cpu-2", "chip"),
  c("data-center", /\b(data ?cent(er|re)s?|server farms?|servers?|server racks?|hyperscalers?|supercomputers?|compute clusters?)\b/i, "server", "server-2", "cloud-computing", "cpu-2", "building-warehouse"),
  c("ai", /\b(ai|a\.i\.|artificial intelligence|genai|generative ai|openai|anthropic|deepmind|gemini|claude)\b/i, "sparkles", "brain-circuit", "robot-face", "wand", "sparkles-2"),
  c("robot", /\b(robots?|robotic\w*|robot arms?|automation|automated)\b/i, "robot", "robot-face", "settings-automation", "automation", "hand-grab"),
  c("drone", /\b(drones?|quadcopters?|uavs?|unmanned aerial)\b/i, "drone", "propeller", "radar"),
  c("computer", /\b(computers?|pcs?|laptops?|desktops?|macbooks?|chromebooks?|workstations?|imacs?)\b/i, "device-laptop", "device-desktop", "device-imac", "devices-pc", "device-workstation", "keyboard"),
  c("smartphone", /\b(smartphones?|iphones?|android phones?|phones?|mobile phones?|cell ?phones?|handsets?|foldables?)\b/i, "device-mobile", "device-mobile-vibration", "device-mobile-message", "device-mobile-rotated", "phone", "device-camera-phone"),
  c("smartwatch", /\b(smart ?watch(es)?|apple watch|wearables?|fitness trackers?|smart rings?|wristbands?)\b/i, "device-watch", "heart-rate-monitor", "activity-heartbeat"),
  c("headphones", /\b(headphones|earbuds|airpods|earphones|headsets?|noise[- ]cancel\w*)\b/i, "headphones", "headset", "device-airpods", "device-airpods-case"),
  c("vr", /\b(virtual reality|augmented reality|mixed reality|vr|ar glasses|smart glasses|vision pro|metaverse)\b/i, "device-vision-pro", "cardboards", "augmented-reality", "stereo-glasses", "eyeglass-2"),
  c("tv", /\b(tvs?|televisions?|smart tvs?|tv sets?|oled tvs?)\b/i, "device-tv", "device-tv-old", "device-remote", "sofa"),
  c("smart-speaker", /\b(smart speakers?|bluetooth speakers?|loudspeakers?|soundbars?|homepods?)\b/i, "device-speaker", "volume", "volume-2", "radio"),
  c("keyboard-mouse", /\b(keyboards?|computer mouse|gaming mouse|mice and keyboards|trackpads?|touchpads?)\b/i, "keyboard", "mouse", "mouse-2", "click", "pointer"),
  c("printing", /\b(3d[- ]print\w*|printers?|printing press)\b/i, "printer", "cube"),
  c("camera-device", /\b(cameras?|webcams?|dashcams?|gopros?|dslrs?|mirrorless|camera (phones?|systems?|sensors?|lens(es)?))\b/i, "camera", "aperture", "device-computer-camera", "camera-selfie", "focus-centered"),

  // --- networking, data, software -------------------------------------------
  c("wifi", /\b(wi-?fi|wireless|routers?|hotspots?|mesh networks?)\b/i, "wifi", "router", "access-point", "wifi-2"),
  c("cellular", /\b(5g|6g|4g|lte|cellular|cell towers?|mobile networks?|telecoms?|telcos?)\b/i, "antenna", "antenna-bars-5", "building-broadcast-tower", "cell-signal-5", "device-sim"),
  c("bluetooth", /\b(bluetooth|airtags?|item trackers?|nfc)\b/i, "bluetooth", "device-airtag", "bluetooth-connected"),
  c("cables", /\b(usb[- ]?c?|cables?|chargers?|charging (ports?|cables?|speeds?)|fast[- ]charg\w*|wireless charg\w*|power banks?|lightning ports?|plugs?)\b/i, "plug", "usb", "plug-connected", "outlet", "device-usb", "battery-charging"),
  c("search", /\b(search engines?|web search|searches|search results|google search|searching|search bar|ai search)\b/i, "search", "binoculars", "browser"),
  c("cloud", /\b(cloud (computing|storage|services?|platforms?|providers?|giants?|gaming|outages?|regions?|backups?)|the cloud|cloud-based|in the cloud|aws|azure|google cloud)\b/i, "cloud-computing", "cloud", "cloud-upload", "cloud-download", "cloud-data-connection", "server"),
  c("storage", /\b(storage|hard drives?|ssds?|hdds?|flash drives?|usb (drives?|sticks?)|memory cards?|sd cards?|terabytes?|petabytes?|gigabytes?|backups?)\b/i, "device-floppy", "device-sd-card", "database", "server-2", "archive", "device-usb"),
  c("download", /\b(downloads?|downloaded|uploads?|uploaded|file sharing|torrents?|bandwidth|data transfers?)\b/i, "cloud-download", "cloud-upload", "world-download", "world-upload"),
  c("files", /\b(folders?|documents?|pdfs?|attachments?|paperwork|file (sharing|storage|transfers?)|computer files)\b/i, "folder", "folders", "file", "files", "file-text", "archive"),
  c("open-source", /\b(open[- ]source|github|gitlab|git|repos?|repositories|pull requests?|linux|kernel)\b/i, "git-branch", "git-merge", "git-pull-request", "git-fork", "git-commit", "terminal-2"),
  c("software-bug", /\b(bugs?|glitch(es)?|bug fix(es)?|patch(es|ed)?|hotfix(es)?)\b/i, "bug", "spider", "bandage", "tool", "alert-triangle"),
  c("code", /\b(code|coding|coders?|programm(ers?|ing)|developers?|devs|software engineers?|source code|codebases?|javascript|typescript|rust|compilers?)\b/i, "code", "file-code-2", "terminal-2", "file-code", "brackets-angle"),
  c("terminal", /\b(command[- ]line|clis?|bash|powershell|terminal (app|commands?))\b/i, "terminal", "terminal-2", "prompt", "code"),
  c("api", /\b(apis?|webhooks?|integrations?|sdks?|plugins?|plug-ins?)\b/i, "webhook", "plug-connected", "puzzle-2", "affiliate"),
  c("apps", /\b(apps?|app stores?|mobile apps?|play store|app updates?|software updates?|firmware|ios|ipados|android|operating systems?|macos)\b/i, "app-window", "apps", "category", "device-mobile"),
  c("browser", /\b(browsers?|chrome|firefox|safari|browser tabs|extensions?|add-?ons?)\b/i, "browser", "puzzle", "app-window", "tabs"),

  // --- money -----------------------------------------------------------------
  c("crypto", /\b(bitcoin|btc|crypto(currenc(y|ies)|s)?|blockchains?|ethereum|stablecoins?|dogecoin|altcoins?|nfts?|web3|defi|crypto (exchanges?|wallets?))\b/i, "coins", "wallet", "currency-ethereum", "blocks", "coin"),
  c("stock-market", /\b(stocks|stock (markets?|prices?|exchanges?|split|buybacks?)|share prices?|wall street|nasdaq|dow jones|s&p 500|investors?|ipos?|going public|market caps?|market value|valuations?|shareholders?|hedge funds?|trading)\b/i, "chart-candle", "trending-up", "building-bank", "report-money", "chart-line", "presentation-analytics"),
  c("bank", /\b(banks?|banking|bankers?|central banks?|federal reserve|the fed|interest rates?|rate (cuts?|hikes?)|loans?|lenders?|lending|mortgage rates?|credit scores?|bankrupt\w*)\b/i, "building-bank", "pig-money", "vault", "cash-banknote", "coins"),
  c("inflation", /\b(inflation|cost of living|price (hikes?|increases?|rises?)|prices? (rise|rose|rising|soar(ed|ing)?|jump(ed)?|surge(d)?|climb(ed)?)|more expensive|pricier|affordability)\b/i, "trending-up", "shopping-cart", "receipt", "cash", "basket"),
  c("payments", /\b(payments?|paid|credit cards?|debit cards?|card payments?|contactless|tap to pay|apple pay|google pay|paypal|venmo|checkout|transactions?|digital wallets?)\b/i, "credit-card", "credit-card-pay", "wallet", "cash-register", "receipt"),
  c("savings", /\b(savings|save money|retirement|pensions?|401\(?k|nest eggs?|piggy banks?|emergency funds?)\b/i, "pig-money", "coins", "moneybag", "vault"),
  c("taxes", /\b(tax(es|ed|ing)?|irs|tax (cuts?|credits?|breaks?|returns?|rates?|refunds?)|vat|levy|levies)\b/i, "receipt-tax", "report-money", "calculator", "coins"),
  c("tariffs", /\b(tariffs?|trade (wars?|deals?|deficits?|barriers?)|imports|exports|customs duties|sanctions?|embargo(es)?)\b/i, "ship", "package", "building-warehouse", "receipt-tax", "world"),
  c("wealth", /\b(billionaires?|millionaires?|richest|wealthiest|wealth(y)?|fortunes?|luxur(y|ious)|net worth|super-?rich|tycoons?)\b/i, "diamond", "crown", "moneybag", "diamonds"),
  c("revenue", /\b(revenues?|profits?|profitable|earnings|quarterly (results|earnings|report)|sales figures|annual sales|income|margins?|net loss)\b/i, "chart-bar", "report-money", "presentation-analytics", "chart-area-line", "cash-banknote"),
  c("fine-penalty", /\b(fined|fines|penalt(y|ies)|settlements?|damages|compensation)\b/i, "gavel", "receipt", "cash-banknote", "report-money", "scale"),
  c("acquisition", /\b(acquisitions?|acquir(e|es|ed|ing)|mergers?|buyouts?|takeovers?|deal to buy)\b/i, "heart-handshake", "contract", "briefcase", "rubber-stamp"),
  c("startup", /\b(start-?ups?|founders?|co-?founders?|entrepreneurs?|venture capital|vcs?|seed rounds?|series [a-f] (round|funding)|funding rounds?|unicorns?|y combinator|incubators?)\b/i, "bulb", "rocket", "presentation-analytics", "briefcase-2"),
  c("subscription", /\b(subscriptions?|subscribers?|subscribe|monthly (fees?|plans?)|annual plans?|memberships?|premium (tiers?|plans?)|paywalls?|free trials?)\b/i, "calendar-repeat", "credit-card", "receipt-2", "ticket"),
  c("discount", /\b(coupons?|discounts?|promo codes?|on sale|bargains?|price cuts?|markdowns?|clearance|cashback|loyalty (points|programs?))\b/i, "discount", "tag", "ticket", "gift-card", "receipt-2"),
  c("price", /\b(prices?|pricing|priced|costs?|costly|cheaper|cheapest|expensive|price tags?|msrp|affordable)\b/i, "tag", "tags", "receipt", "cash", "receipt-2"),

  // --- energy ----------------------------------------------------------------
  c("eclipse", /\b(eclipses?|solar eclipse|lunar eclipse|blood moon|supermoon|full moon|northern lights|auroras?|sunrise|sunset)\b/i, "sun-moon", "moon", "sun", "sunset", "sunrise", "moon-stars"),
  c("battery", /\b(batter(y|ies)|lithium|battery (life|packs?|storage|cells?)|mah|kwh)\b/i, "battery-charging", "battery", "battery-4", "battery-automotive", "battery-vertical-charging", "recharging"),
  c("solar", /\b(solar|photovoltaics?|pv panels?|rooftop panels?)\b/i, "solar-panel", "solar-panel-2", "solar-electricity", "sun", "sun-electricity"),
  c("wind-power", /\b(wind (power|energy|farms?|turbines?)|windmills?|offshore wind|turbines?)\b/i, "windmill", "building-wind-turbine", "wind-electricity", "wind"),
  c("oil-gas", /\b(oil|crude|petroleum|opec|barrels?|gasoline|petrol|natural gas|lng|fossil fuels?|fuel|gas (prices?|stations?|pumps?)|refiner(y|ies))\b/i, "barrel", "gas-station", "droplet", "flame", "building-factory"),
  c("power-grid", /\b(power (grids?|outages?|cuts?|lines?|plants?|stations?|supply|demand)|electric(al)? grids?|the grid|blackouts?|brownouts?|electricity|utilit(y|ies)|substations?)\b/i, "bolt", "plug", "power", "bulb", "outlet", "waves-electricity"),
  c("outage", /\b(outages?|went down|service disruptions?|downtime)\b/i, "alert-triangle", "server", "cloud", "plug"),
  c("energy", /\b(energy|renewables?|clean energy|green energy|power consumption|electricity bills?|megawatts?|gigawatts?|terawatts?)\b/i, "bolt", "leaf", "power", "battery-eco"),
  c("water", /\b(water (supply|quality|use|usage|treatment|bills?|crisis|shortages?|consumption|pipes?|mains)|drinking water|tap water|clean water|freshwater|groundwater|aquifers?|desalination|hydropower|hydroelectric|dams?)\b/i, "droplet", "droplets", "bucket-droplet", "ripple"),

  // --- transport -------------------------------------------------------------
  c("truck", /\b(trucks?|trucking|truckers?|lorr(y|ies)|semi-?trucks?|big rigs?|freight)\b/i, "truck", "truck-loading", "truck-delivery"),
  c("bus", /\b(bus(es)?|school bus(es)?|public transit|commuters?|bus (stops?|routes?|drivers?))\b/i, "bus", "bus-stop"),
  c("train", /\b(railways?|railroads?|rail (lines?|networks?|travel|service)|high-speed rail|bullet trains?|freight trains?|passenger trains?|subways?|metro (lines?|system)|amtrak|eurostar|train (stations?|lines?|tickets?|travel|services?)|derail\w*|trams?|light rail|locomotives?)\b/i, "train", "track", "ticket", "building-tunnel"),
  c("airport", /\b(airports?|runways?|air traffic control|tsa|boarding|check-in counters?)\b/i, "building-airport", "plane-departure", "plane-arrival", "luggage", "air-traffic-control"),
  c("plane", /\b(planes?|airplanes?|aeroplanes?|aircraft|airliners?|jets?|jetliners?|flights?|airlines?|aviation|boeing|airbus|air travel)\b/i, "plane", "plane-tilt", "plane-departure", "plane-inflight", "plane-arrival"),
  c("helicopter", /\b(helicopters?|choppers?|air ambulances?|evtols?|air taxis?|flying cars?)\b/i, "helicopter", "drone", "propeller"),
  c("ship", /\b(cargo ships?|container ships?|freighters?|tankers?|ferr(y|ies)|cruise (ships?|lines?)|boats?|yachts?|sailboats?|navy|naval|warships?|shipping (containers?|lanes?|routes?)|maritime|sailors?)\b/i, "ship", "sailboat", "sailboat-2", "speedboat", "ferry", "anchor"),
  c("submarine", /\b(submarines?|submersibles?|deep-sea dives?|undersea cables?)\b/i, "submarine", "ripple", "anchor"),
  c("bike", /\b(bikes?|bicycles?|e-?bikes?|cycling|cyclists?|bike lanes?|tour de france)\b/i, "bike", "helmet", "road"),
  c("scooter", /\b(scooters?|e-?scooters?|mopeds?|motorcycles?|motorbikes?|motorcyclists?)\b/i, "motorbike", "moped", "scooter", "scooter-electric", "helmet"),
  c("car", /\b(cars?|vehicles?|automakers?|auto (industry|makers?|sales)|sedans?|suvs?|pickup trucks?|minivans?|hatchbacks?|motorists?)\b/i, "car", "car-suv", "car-4wd", "steering-wheel", "car-garage"),
  c("traffic", /\b(traffic|roads?|highways?|freeways?|motorways?|commut(e|es|ing|ers)|congestion|rush hour|potholes?|speed limits?|intersections?|road trips?)\b/i, "road", "traffic-lights", "traffic-cone", "road-sign", "car"),
  c("parking", /\b(parking( lots?| spaces?| garages?| tickets?)?|parked cars?)\b/i, "parking-meter", "car-garage", "car"),

  // --- space -----------------------------------------------------------------
  c("rocket-launch", /\b(rockets?|rocket launch(es)?|liftoff|lift-off|launch ?pads?|starship|falcon 9|new glenn|spacex|blue origin|space launch(es)?)\b/i, "rocket", "flame", "planet", "orbit"),
  c("satellite", /\b(satellites?|orbit(s|al|ing)?|low earth orbit|geostationary|space debris|space junk)\b/i, "satellite", "orbit", "gps", "planet"),
  c("astronaut", /\b(astronauts?|cosmonauts?|space ?walks?|space stations?|iss|international space station|spacesuits?|space tourists?|space tourism)\b/i, "rocket", "satellite", "moon-stars", "world"),
  c("planet", /\b(mars|martian|moon (missions?|landings?|base|rovers?)|lunar|the moon|moons|jupiter|saturn|venus|neptune|uranus|pluto|exoplanets?|planets?|solar system|rovers?)\b/i, "planet", "moon", "moon-2", "orbit", "world"),
  c("asteroid", /\b(asteroids?|comets?|meteors?|meteorites?|meteor showers?|shooting stars?|near-earth objects?|impact craters?)\b/i, "meteor", "comet", "stars", "planet"),
  c("telescope", /\b(telescopes?|james webb|jwst|hubble|observator(y|ies)|astronomers?|astronomy|astrophysic\w*|galaxies|milky way|andromeda|nebula(e|s)?|black holes?|supernova(e|s)?|dark matter|big bang|universe|cosmos|cosmic|light-years?)\b/i, "telescope", "galaxy", "universe", "stars", "moon-stars"),
  c("alien", /\b(aliens?|ufos?|uaps?|extraterrestrial|alien life|technosignatures?|seti)\b/i, "alien", "ufo", "planet"),
  c("space", /\b(outer space|space (agency|missions?|flights?|probes?|race|exploration|programs?|industry|companies|force)|spaceflight|spacecraft|spaceships?|nasa|esa|isro|jaxa|deep space|into space)\b/i, "rocket", "planet", "satellite", "telescope", "moon-stars"),

  // --- home ------------------------------------------------------------------
  c("fridge", /\b(fridges?|refrigerators?|freezers?)\b/i, "fridge", "snowflake", "milk", "temperature-snow"),
  c("coffee", /\b(coffee( (machines?|makers?|shops?|beans?|prices?))?|cafes?|espresso( machines?)?|lattes?|cappuccinos?|baristas?|starbucks|caffeine)\b/i, "coffee", "mug", "cup"),
  c("kitchen-appliance", /\b(microwaves?|ovens?|stoves?|air fryers?|toasters?|blenders?|kettles?|dishwashers?|instant pots?)\b/i, "microwave", "cooker", "blender", "tools-kitchen-2"),
  c("laundry", /\b(washing machines?|washers?|dryers?|laundry|laundromats?|ironing)\b/i, "wash-machine", "wash", "ironing", "hanger"),
  c("hvac", /\b(air condition\w*|heat pumps?|hvac|thermostats?|furnaces?|heaters?|heating (bills?|systems?)|central heating)\b/i, "air-conditioning", "temperature", "snowflake", "temperature-sun"),
  c("lighting", /\b(light ?bulbs?|lamps?|lighting|leds?|smart lights?|chandeliers?)\b/i, "bulb", "lamp", "lamp-2"),
  c("furniture", /\b(furniture|sofas?|couch(es)?|armchairs?|recliners?|ikea|desks?|bookshelves?)\b/i, "sofa", "armchair", "armchair-2", "rocking-chair", "desk"),
  c("sleep", /\b(sleep(ing|s)?|insomnia|naps?|beds?|mattress(es)?|bedtime|bedrooms?|pillows?)\b/i, "bed", "bed-flat", "moon", "pillow"),
  c("smart-lock", /\b(doorbells?|video doorbells?|smart locks?|door locks?|front doors?|keyless entry|doors?)\b/i, "door", "bell-ringing", "lock", "key", "door-enter"),
  c("kitchen", /\b(kitchens?|cooking|chefs?|recipes?|cookware|meal (prep|kits?))\b/i, "tools-kitchen", "chef-hat", "tools-kitchen-2", "cooker", "bowl-spoon"),
  c("smart-home", /\b(smart ?homes?|home automation|home assistants?|connected homes?|smart devices?|iot|internet of things|google home|homekit)\b/i, "smart-home", "home-signal", "home-link", "home-bolt", "device-remote", "home-shield"),
  c("housing", /\b(housing|houses|homes|homeowners?|home ?buyers?|real estate|apartments?|condos?|mortgages?|rents?|rental|renters?|landlords?|tenants?|property (prices?|market)|home (prices?|sales|values|loans?)|eviction\w*|homeless\w*)\b/i, "home", "home-2", "building-cottage", "building-estate", "key", "building-community"),
  c("bathroom", /\b(bathrooms?|toilets?|showers?|bathtubs?|baths?|plumbing|plumbers?|toilet paper)\b/i, "bath", "toilet-paper", "plunger", "droplet"),

  // --- health ----------------------------------------------------------------
  c("heart", /\b(heart (attacks?|disease|failure|health|rates?|rhythms?|surgery|monitors?)|cardiac|cardio\w*|heartbeats?|blood pressure|arrhythmias?|afib|pacemakers?|strokes?)\b/i, "heart", "heartbeat", "activity-heartbeat", "heart-rate-monitor", "device-heart-monitor"),
  c("ambulance", /\b(ambulances?|paramedics?|emergency (services|responders?|care)|first aid|911 calls?|first responders?)\b/i, "ambulance", "first-aid-kit", "emergency-bed", "medical-cross-circle"),
  c("hospital", /\b(hospitals?|doctors?|physicians?|nurses?|patients?|clinics?|healthcare|health care|medical|medicine|surgeons?|surgery|surgeries|emergency rooms?|diagnos(is|es|ed|tic|tics)|checkups?|telehealth|medics?)\b/i, "stethoscope", "nurse", "building-hospital", "medical-cross", "first-aid-kit"),
  c("pills", /\b(pills?|drugs?|medications?|medicines|prescriptions?|pharmac(y|ies|ists?|eutical\w*)|antibiotics?|painkillers?|opioids?|ozempic|wegovy|glp-1s?|weight[- ]loss drugs?|doses?|dosage)\b/i, "pill", "pills", "capsule", "medicine-syrup"),
  c("vaccine", /\b(vaccines?|vaccinat\w*|jabs?|booster shots?|immuni[sz]ation\w*|inoculat\w*|syringes?|injections?|mrna)\b/i, "vaccine", "vaccine-bottle", "bandage"),
  c("virus", /\b(virus(es)?|viral (infections?|outbreaks?)|covid(-19)?|coronavirus|pandemics?|epidemics?|flu|influenza|bird flu|h5n1|measles|infections?|outbreaks?|bacteria|bacterial|germs?|pathogens?|superbugs?|contagious)\b/i, "virus", "biohazard", "face-mask", "virus-search", "microscope"),
  c("dental", /\b(dentists?|dental|teeth|tooth|toothbrush(es)?|orthodont\w*|cavities)\b/i, "dental", "dental-broken"),
  c("eyes", /\b(eyesight|eye (exams?|care|drops|disease|surgery|tracking)|blindness|glasses|eyeglasses|spectacles|contact lenses|myopia|retinas?|vision loss|optometrists?)\b/i, "eye", "eyeglass", "eyeglass-2", "sunglasses", "eye-closed"),
  c("brain", /\b(brains?|neurons?|neuroscien\w*|neurolog\w*|memory loss|dementia|alzheimer'?s|parkinson'?s|cognitive|cognition|concussions?|iq)\b/i, "brain", "brain-circuit", "thinking-high"),
  c("smoking", /\b(smok(ing|ers?|e-free)|cigarettes?|cigars?|tobacco|vap(e|es|ing|ers?)|e-cigarettes?|nicotine)\b/i, "smoking", "lungs", "cloud-fog"),
  c("lungs", /\b(lungs?|breathing|asthma|respiratory|copd|pneumonia)\b/i, "lungs", "wind", "face-mask"),
  c("bones", /\b(bones?|skeletons?|fractures?|broken (arms?|legs?|bones?)|osteoporosis|spine|spinal|knees?)\b/i, "bone", "skull", "crutches", "bandage"),
  c("accessibility", /\b(wheelchairs?|disabilit(y|ies)|disabled (people|users)|accessibility|blind users|deaf|hearing (loss|aids?)|sign language|screen readers?)\b/i, "wheelchair", "disabled", "accessible", "ear", "hand-love-you"),
  c("fitness", /\b(fitness|exercis(e|es|ing)|workouts?|gyms?|weightlifting|strength training|treadmills?|yoga|pilates|personal trainers?|step counts?)\b/i, "dumbbell", "barbell", "treadmill", "run", "yoga", "stretching"),
  c("diet", /\b(diets?|dieting|calories|nutrition(al|ists?)?|obesity|obese|weight loss|lose weight|losing weight|overweight|healthy eating|sugar intake|fasting|vegan|vegetarian)\b/i, "salad", "apple", "scale-outline", "carrot"),
  c("mental-health", /\b(mental health|anxiety|depression|depressed|stress(ed)?|burnout|therapy|therapists?|psychologists?|psychiatr\w*|loneliness|lonely|wellbeing|well-being|mindfulness|meditation|happiness|sadness)\b/i, "mood-sad", "mood-smile", "heart-handshake", "brain", "mood-happy"),
  c("blood", /\b(blood (tests?|sugar|samples?|draws?|donations?|cells?|clots?)|glucose|diabetes|diabetic|insulin|blood|transfusions?)\b/i, "droplet", "droplet-half", "test-pipe", "droplet-half-2"),
  c("cancer", /\b(cancers?|tumou?rs?|chemo(therapy)?|oncolog\w*|radiotherapy|leukemia|melanoma|carcinoma|metasta\w*|biops(y|ies))\b/i, "ribbon-health", "microscope", "dna", "pill"),
  c("dna", /\b(dna|genes?|genetic(s|ally)?|genom(e|es|ic|ics)|crispr|gene (editing|therapy|therapies)|heredit\w*|mutations?|chromosomes?|rna)\b/i, "dna", "dna-2", "microscope", "test-pipe-2"),
  c("cells", /\b(stem cells?|cell (therapy|biology|division|cultures?)|microbes?|microbiome|microorganisms?|organisms?|petri dish(es)?|lab-grown (organs?|tissue)|organoids?)\b/i, "cell", "microscope", "virus", "test-pipe"),
  c("baby", /\b(bab(y|ies)|infants?|newborns?|toddlers?|pregnan(t|cy|cies)|ivf|fertility|birth rates?|childbirth|parenting|maternity|paternity|diapers?)\b/i, "baby-carriage", "baby-bottle", "diaper", "mood-kid", "horse-toy"),
  c("medical-scan", /\b(mri|x-rays?|ct scans?|ultrasounds?|medical imaging|radiolog\w*)\b/i, "body-scan", "scan", "health-recognition"),

  // --- animals, plants -------------------------------------------------------
  c("dog", /\b(dogs?|pupp(y|ies)|canines?|dog owners?|pooches?)\b/i, "dog", "paw", "bone", "dog-bowl"),
  c("cat", /\b(cats?|kittens?|felines?|cat owners?)\b/i, "cat", "paw", "fish-bone", "yarn"),
  c("horse", /\b(horses?|equestrian|horse racing|kentucky derby|jockeys?|ponies|pony)\b/i, "horse", "horseshoe", "horse-toy"),
  c("pets", /\b(pets?|pet (owners?|food|care)|veterinar(y|ians?)|animal shelters?)\b/i, "paw", "dog", "cat", "dog-bowl", "bone"),
  c("fish", /\b(fish(es)?|fishing|fisheries|fishermen|seafood|salmon|tuna|sushi|coral reefs?|reefs?|marine life|sea life|aquariums?)\b/i, "fish", "fish-hook", "fish-bone", "ripple"),
  c("insects", /\b(insects?|beetles?|ants|mosquito(es)?|bees|honeybees?|wasps?|butterfl(y|ies)|moths?|spiders?|cockroaches|termites?|locusts?)\b/i, "bug", "butterfly", "spider"),
  c("animals", /\b(animals?|wildlife|zoos?|species|endangered|extinct(ion)?|mammals?|creatures?|biodiversity|cows?|cattle|elephants?|lions?|tigers?|wolves|sharks?|dolphins?|monkeys?|apes|primates?|chimpanzees?|gorillas?)\b/i, "paw", "horse", "fish", "butterfly", "spider", "feather"),
  c("farming", /\b(farms|farming|farmers?|farmland|agricultur\w*|crops?|harvests?|livestock|tractors?|wheat|corn|soybeans?|grain|fertili[sz]ers?|pesticides?|orchards?)\b/i, "tractor", "wheat", "seedling", "shovel-pitchforks", "plant-2"),
  c("trees", /\b(trees?|forests?|forestry|deforestation|rainforests?|timber|lumber|woodlands?|reforestation|tree planting)\b/i, "tree", "trees", "leaf", "axe", "wood", "leaf-maple"),
  c("plants", /\b(flowers?|gardens?|gardening|gardeners?|houseplants?|blooms?|blossoms?|seedlings?|cacti|cactus|succulents?|botan\w*|photosynthesis|pollinat\w*)\b/i, "flower", "plant", "plant-2", "seedling", "cactus", "shovel"),
  c("mushroom", /\b(mushrooms?|fung(i|us|al)|mycelium|truffles?|psilocybin)\b/i, "mushroom", "microscope"),
  c("eggs", /\b(eggs?|omelets?|omelettes?|hens?|chickens?|poultry)\b/i, "egg", "eggs", "egg-fried", "egg-cracked"),
  c("dinosaur", /\b(dinosaurs?|dinos?|fossils?|t\. ?rex|paleontolog\w*|prehistoric|jurassic|mammoths?)\b/i, "bone", "skull", "fish-bone", "shovel"),

  // --- climate, weather ------------------------------------------------------
  c("wildfire", /\b(wildfires?|forest fires?|bush ?fires?|brush fires?|firefighters?|fire (departments?|crews?|fighters?|season|danger|risk)|blazes?|smoke from)\b/i, "flame", "fire-extinguisher", "firetruck", "fire-hydrant"),
  c("fire-emergency", /\b(house fires?|building fires?|fire alarms?|smoke alarms?|fire safety|fire extinguishers?|burned down|arson|explosions?)\b/i, "fire-extinguisher", "alarm-smoke", "flame", "firetruck"),
  c("storm", /\b(hurricanes?|typhoons?|cyclones?|tornado(es|s)?|thunderstorms?|tropical storms?|severe storms?|storm (surge|warnings?|season|damage)|storms|lightning strikes?|gales?|monsoons?)\b/i, "tornado", "storm", "cloud-storm", "wind", "umbrella"),
  c("flood", /\b(floods?|flooding|flooded|flash floods?|tsunamis?|sea levels?|rising seas|storm surges?|levees?)\b/i, "flood", "ripple", "droplets", "umbrella"),
  c("rain", /\b(rain(fall|y|storms?)?|downpours?|drizzle|wet weather|umbrellas?)\b/i, "cloud-rain", "umbrella", "droplets", "umbrella-closed"),
  c("drought", /\b(droughts?|water (scarcity|restrictions?)|dry spells?|arid|desertification|reservoirs?)\b/i, "droplet-half", "sun-high", "temperature-sun", "cactus"),
  c("snow", /\b(snow(fall|storms?|y)?|blizzards?|winter storms?|freezing (temperatures?|rain)|cold (snaps?|waves?|fronts?)|frost|sub-zero|polar vortex|avalanches?|glaciers?|ice (sheets?|caps?|shelves?)|icebergs?|sea ice|arctic|antarctic\w*|melting ice)\b/i, "snowflake", "cloud-snow", "snowman", "temperature-snow", "mountain"),
  c("heatwave", /\b(heat ?waves?|extreme heat|record heat|scorching|hottest (day|year|month|summer)|heat (records?|index|stroke|dome)|sweltering|warmest)\b/i, "temperature-sun", "sun-high", "thermometer", "temperature", "sun"),
  c("climate", /\b(climate (change|crisis|action|goals?|targets?|scientists?|policy|tech)|global warming|greenhouse gas(es)?|carbon (emissions?|dioxide|capture|footprint|tax(es)?|neutral|offsets?|credits?)|co2|emissions?|net[- ]zero|decarboni[sz]\w*|paris agreement|methane)\b/i, "world", "temperature-sun", "leaf", "cloud-fog", "building-factory-2", "recycle"),
  c("pollution", /\b(pollution|pollutants?|polluted|smog|air quality|microplastics?|plastic pollution|toxic (waste|chemicals?|fumes)|forever chemicals|pfas|oil spills?|contaminat\w*)\b/i, "cloud-fog", "haze", "building-factory", "face-mask", "biohazard"),
  c("recycling", /\b(recycl\w*|plastic waste|landfills?|trash|garbage|rubbish|waste|composting|e-waste|single-use plastics?|reusable|circular economy)\b/i, "recycle", "trash", "leaf", "bottle"),
  c("volcano", /\b(volcano(es|s)?|volcanic|eruptions?|lava|magma|earthquakes?|quakes?|seismic|tremors?|aftershocks?)\b/i, "volcano", "mountain", "flame", "wave-sine"),
  c("mountain", /\b(mountains?|hiking|hikers?|climbers?|mountaineer\w*|everest|alps|himalaya\w*)\b/i, "mountain", "trekking", "backpack", "tent"),
  c("ocean", /\b(oceans?|seas?|sea floor|seabed|deep sea|marine|coastlines?|coasts?|beaches|tides?|underwater)\b/i, "ripple", "sailboat", "fish", "anchor", "building-lighthouse"),
  c("rainbow", /\b(rainbows?)\b/i, "rainbow", "sun", "cloud-rain"),
  c("weather", /\b(weather|forecasters?|meteorolog\w*|el ni[nñ]o|la ni[nñ]a|humidity|fog|foggy|windy|wind speeds?|wind gusts?|sunny|cloudy|overcast)\b/i, "cloud-rain", "sun", "sun-wind", "cloud-fog", "umbrella", "wind"),

  // --- science ---------------------------------------------------------------
  c("lab", /\b(laborator(y|ies)|labs? (tests?|results|experiments?|work)|chemists?|chemistry|chemicals?|molecules?|molecular|test tubes?)\b/i, "flask", "flask-2", "test-pipe", "test-pipe-2", "microscope"),
  c("physics", /\b(physics|particles?|particle (accelerators?|colliders?)|large hadron collider|lhc|cern|higgs|quarks?|neutrinos?|photons?|electrons?|protons?|plasma|antimatter|gravity|gravitational waves|relativity|superconduct\w*)\b/i, "atom", "atom-2", "orbit", "magnet", "prism-light"),
  c("magnet", /\b(magnets?|magnetic|electromagnet\w*|maglev)\b/i, "magnet", "magnetic"),
  c("optics", /\b(lasers?|optics|optical|lens(es)?|prisms?|light beams?|photonics|holograms?|holographic)\b/i, "prism-light", "prism", "lens-convex", "lens-concave"),
  c("measure", /\b(measur(e|ing|ements?)|precision|millimet(er|re)s?|nanomet(er|re)s?|microns?|calibrat\w*|rulers?|tape measures?|dimensions)\b/i, "ruler", "ruler-measure", "ruler-2", "dimensions", "pencil-ruler"),
  c("math", /\b(math(s|ematics|ematical|ematicians?)?|equations?|calculus|algebra|geometry|theorems?|arithmetic|olympiad)\b/i, "calculator", "chalkboard", "ruler-2", "pencil-ruler"),
  c("science", /\b(scientists?|researchers?|scientific|science|experiments?|new study|studies show|study (finds|found|shows|suggests|published)|peer[- ]reviewed|physicists?|biologists?|breakthroughs?)\b/i, "microscope", "flask", "atom", "test-pipe"),

  // --- law, government -------------------------------------------------------
  c("antitrust", /\b(antitrust|anti-trust|monopol(y|ies|istic)|competition (law|regulators?|watchdogs?|authorit(y|ies))|ftc|doj|department of justice|market dominance)\b/i, "scale", "gavel", "building-bank", "hand-stop"),
  c("court", /\b(courts?|courtrooms?|judges?|jur(y|ies)|jurors?|verdicts?|lawsuits?|lawyers?|attorneys?|sued|sues|suing|litigation|class[- ]actions?|supreme court|rulings?|ruled|appeals? court|testif(y|ied|ies)|testimony|prosecut\w*|indict\w*|charged with)\b/i, "gavel", "scale", "building-bank", "contract"),
  c("law", /\b(laws|new law|legislation|legislat(ors?|ive|ures?)|lawmakers?|congress(ional)?|parliament(ary)?|senate|senators?|house of representatives|mps|bills? (passed|signed|would)|signed into law|executive orders?)\b/i, "building-monument", "gavel", "scale", "contract", "license", "rubber-stamp"),
  c("regulation", /\b(regulat(e|es|ed|ing|ion|ions|ors?|ory)|compliance|watchdogs?|oversight|eu (rules|regulators|commission)|european commission|ai act|guidelines|licen[cs]ing|permits?)\b/i, "scale", "clipboard-list", "license", "certificate", "gavel", "rubber-stamp"),
  c("ban", /\b(ban(s|ned|ning)?|prohibit(s|ed|ing|ion)?|outlaw(s|ed)?|blocked in|blacklist(ed)?|crackdowns?|cracks down|forbid(s|den)?)\b/i, "hand-stop", "gavel", "barrier-block", "lock"),
  c("crime", /\b(crimes?|criminals?|heists?|thefts?|thieves|stolen|steal(s|ing)?|burglar(y|ies|s)?|robber(y|ies|s)?|shoplifting|break-ins?|counterfeit\w*|smuggl\w*)\b/i, "spy", "mask", "lock-open", "fingerprint"),
  c("police", /\b(police|cops?|arrest(s|ed|ing)?|detain(ed|s)?|in custody|law enforcement|fbi|interpol|detectives?|investigators?|probes? into)\b/i, "user-shield", "fingerprint", "prison", "spy", "shield-chevron"),
  c("prison", /\b(prisons?|jail(s|ed)?|imprison\w*|sentenced|behind bars|inmates?|prisoners?|incarcerat\w*|convicted)\b/i, "prison", "gavel", "lock"),
  c("election", /\b(elections?|electoral|voters?|voting|votes?|ballots?|polling (stations?|places)|campaign trail|referendums?|candidates?|midterms?)\b/i, "podium", "flag", "speakerphone", "users-group", "box"),
  c("immigration", /\b(passports?|visas|visa (rules|applications?|holders?|program)|h-1b|immigra(nts?|tion)|migrants?|refugees?|asylum|border (control|crossings?|patrol|wall|security)|deportat\w*|citizenship|green cards?)\b/i, "e-passport", "id", "plane-arrival", "map-pin", "world"),
  c("id-card", /\b(id cards?|identity (cards?|verification|theft|checks?)|digital ids?|driver'?s licen[cs]es?|age verification|kyc|social security numbers?)\b/i, "id", "id-badge", "id-badge-2", "license", "fingerprint"),
  c("contract", /\b(contracts?|agreements?|signed (a|an|the)? ?(deal|agreement|contract|pact)|partnerships?|pacts?|memorand(um|a)|terms of service|licen[cs]e agreements?|treaties)\b/i, "contract", "heart-handshake", "rubber-stamp", "license"),
  c("patent", /\b(patents?|patented|copyright\w*|trademarks?|intellectual property|piracy|pirated|plagiari\w*|fair use|licensing deals?)\b/i, "certificate", "file-certificate", "rubber-stamp", "license", "bulb"),
  c("military", /\b(military|militaries|army|armies|troops|soldiers?|air force|marines|defen[cs]e (department|ministry|secretary|spending|contractors?|budget|tech)|pentagon|nato|warfare|invasions?|airstrikes?|air strikes?|combat|battlefields?|fighter jets?|weapons?|ammunition|artillery)\b/i, "tank", "military-rank", "sword", "target", "helicopter"),
  c("politician", /\b(presidents?|prime ministers?|politicians?|chancellors?|premiers?|speeches|debates?|press conferences?|diplomats?|diplomacy|summits?)\b/i, "podium", "microphone", "flag", "heart-handshake", "speakerphone"),
  c("government", /\b(governments?|federal|white house|ministr(y|ies)|ministers?|state department|public sector|officials|capitol|downing street|kremlin|bureaucra\w*|city hall|mayors?|governors?)\b/i, "building-monument", "flag", "building-bank", "building-arch", "flag-3"),

  // --- work ------------------------------------------------------------------
  c("layoffs", /\b(layoffs?|laid off|lay(s|ing)? off|job (cuts?|losses)|redundanc(y|ies)|downsiz\w*|workforce reductions?|restructuring|fired (staff|employees|workers))\b/i, "door-exit", "briefcase", "box", "trending-down"),
  c("hiring", /\b(hiring|hires|hired|recruit(s|ed|ing|ers|ment)?|job (offers?|openings?|postings?|listings?|seekers?|interviews?|market|applications?|hunting)|jobs (report|data|market|numbers)|resumes?|unemploy\w*|labou?r market|workforce|talent|careers?|linkedin)\b/i, "briefcase", "briefcase-2", "id-badge-2", "users-group"),
  c("workers", /\b(workers?|employees?|staff(ers)?|labou?r (unions?|strikes?|laws?|shortages?)|trade unions?|unioni[sz]\w*|on strike|walkouts?|picket\w*|wages?|salar(y|ies)|paychecks?|minimum wage|overtime|gig workers?|four-day (work)?week)\b/i, "users-group", "users", "hammer", "briefcase", "cash"),
  c("office", /\b(offices|office (buildings?|space|workers?|life|culture|politics)|return(ing)? to (the )?office|rto|remote work(ers|ing)?|work(ing)? from home|wfh|hybrid work|coworking|cubicles?|open[- ]plan|workplaces?)\b/i, "building-skyscraper", "device-workstation", "desk", "building", "briefcase"),
  c("meeting", /\b(meetings?|conferences?|keynotes?|presentations?|webinars?|expos?|trade shows?|town halls?|all-hands|ces|wwdc|i\/o|dev days?)\b/i, "presentation", "podium", "chalkboard-teacher", "users-group", "calendar-event", "microphone"),
  c("leadership", /\b(ceos?|chief executives?|executives?|bosses|leadership|boardrooms?|board members?|board of directors|chairman|chairwoman|managers?|management|c-suite|cfos?|ctos?)\b/i, "briefcase", "presentation-analytics", "crown", "building-skyscraper", "chess-king"),

  // --- people, social, communication ------------------------------------------
  c("social-media", /\b(social (media|networks?|platforms?|apps?)|influencers?|content creators?|creators|followers?|viral|going viral|hashtags?|feeds?|timelines?|posted on|instagram|tiktok|facebook|twitter|threads app|bluesky|snapchat|reddit|x\.com)\b/i, "thumb-up", "heart", "share", "message-circle", "users", "hearts"),
  c("messaging", /\b(messages?|messaging|text messages?|texts|texting|sms|rcs|imessage|whatsapp|telegram|signal app|group chats?|dms?|direct messages?|chats?|chat apps?|messenger)\b/i, "message", "messages", "message-circle", "message-dots", "bubble-text", "device-mobile-message"),
  c("email", /\b(e-?mails?|inbox(es)?|gmail|spam|newsletters?|mailbox(es)?|mail|postal|post office|usps)\b/i, "mail", "mail-opened", "inbox", "send", "mailbox"),
  c("phone-call", /\b(phone calls?|robocalls?|spam calls?|voicemails?|voice calls?|landlines?|caller id|dial-up|hotlines?|call cent(er|re)s?)\b/i, "phone-call", "phone-ringing", "device-landline-phone", "headset", "phone"),
  c("notification", /\b(notifications?|push alerts?|alerts?|reminders?|pop-?ups?)\b/i, "bell", "bell-ringing", "notification", "bell-ringing-2", "alarm"),
  c("journalism", /\b(journalis(m|ts?)|reporters?|newspapers?|newsrooms?|news (outlets?|organi[sz]ations?|sites?|media|industry|publishers?|anchors?)|press freedom|magazines?|tabloids?|headlines|broadcasters?|media outlets?)\b/i, "news", "article", "microphone-2", "file-text"),
  c("love", /\b(dating( apps?)?|romance|romantic|love|lovers?|couples?|marriage|married|weddings?|valentine'?s|relationships?|tinder|boyfriends?|girlfriends?|husbands?|wives|wife)\b/i, "heart", "hearts", "heart-handshake", "rosette"),
  c("family", /\b(famil(y|ies)|parents|mothers?|fathers?|moms?|dads?|kids|children|child|teens?|teenagers?|adolescents?|minors|youth|grandparents?|siblings?)\b/i, "friends", "users-group", "mood-kid", "baby-carriage"),
  c("emotion", /\b(emojis?|emoticons?|smil(e|es|ing|ey)|laugh(s|ing|ter)?|funny|jokes?|memes?|angry|anger|tears|cry(ing)?|feelings?|emotions?|emotional)\b/i, "mood-happy", "mood-smile", "mood-sad", "mood-crazy-happy", "mood-angry"),

  // --- shopping --------------------------------------------------------------
  c("shopping", /\b(shopping|shoppers?|online shopping|e-?commerce|retail(ers?)?|retail stores?|storefronts?|malls?|shops|black friday|cyber monday|prime day)\b/i, "shopping-cart", "shopping-bag", "basket", "building-store", "cash-register", "tag"),
  c("delivery", /\b(deliver(y|ies)|delivered to|couriers?|parcels?|package deliver\w*|shipments?|shipped (orders?|packages?)|doorstep|same-day|next-day|last-mile|fedex|dhl)\b/i, "truck-delivery", "package", "box", "mailbox", "packages", "truck-loading"),
  c("warehouse", /\b(warehouses?|logistics|supply chains?|inventor(y|ies)|fulfil?lment cent(er|re)s?|distribution cent(er|re)s?|stockpiles?|forklifts?|shipping containers?)\b/i, "building-warehouse", "forklift", "packages", "truck-loading", "box"),
  c("gift", /\b(gifts?|gifting|holiday shopping|christmas|xmas|holiday season|birthdays?|gift cards?|stocking stuffers?|santa)\b/i, "gift", "gift-open", "gift-card", "christmas-tree"),
  c("barcode", /\b(barcodes?|qr codes?|scanners?|self-checkout|rfid)\b/i, "barcode", "qrcode", "scan", "line-scan"),
  c("fashion", /\b(fashion|clothes|clothing|apparel|garments?|outfits?|shirts?|t-shirts?|shoes|sneakers|dresses|jeans|jackets?|wardrobes?|textiles?)\b/i, "shirt", "shoe", "hanger", "clothes-rack", "hanger-2"),

  // --- food and drink --------------------------------------------------------
  c("tea", /\b(tea|teas|matcha|chai|bubble tea|boba|teapots?)\b/i, "cup", "mug", "bubble-tea", "bubble-tea-2", "leaf"),
  c("pizza", /\b(pizzas?|pizzerias?|pepperoni)\b/i, "pizza", "cheese"),
  c("fast-food", /\b(fast food|burgers?|hamburgers?|cheeseburgers?|fries|mcdonald'?s|burger king|kfc|drive-thrus?|hot dogs?|sandwich(es)?)\b/i, "burger", "sausage", "cup", "pizza"),
  c("fruit-veg", /\b(fruits?|vegetables?|veggies|fresh produce|apples|bananas?|oranges|grapes?|lemons?|limes|berries|strawberr(y|ies)|avocados?|carrots?|tomato(es)?|potato(es)?|peppers?|lettuce|broccoli|onions?)\b/i, "apple", "carrot", "lemon", "grape", "pepper", "salad"),
  c("bread", /\b(bread|bakeries|bakery|bakers?|baking|baked goods|pastr(y|ies)|croissants?|bagels?|loaves|loaf|flour|sourdough)\b/i, "bread", "baguette", "wheat", "cake-roll", "cookie"),
  c("meat", /\b(meat|beef|pork|chicken|steaks?|bacon|sausages?|barbecue|bbq|grill|butchers?)\b/i, "meat", "sausage", "grill", "grill-fork", "grill-spatula"),
  c("dairy", /\b(dairy|milk|cheese|butter|yogh?urts?|lactose|oat milk)\b/i, "milk", "cheese", "milkshake"),
  c("dessert", /\b(desserts?|cakes?|cupcakes?|ice creams?|gelato|chocolates?|cand(y|ies)|sweets|sugar|sugary|donuts?|doughnuts?|lollipops?)\b/i, "cake", "ice-cream", "ice-cream-2", "chocolate", "candy", "lollipop"),
  c("restaurant", /\b(restaurants?|diners?|dining|eateries|eatery|cuisine|takeout|takeaway|waiters?|waitress(es)?|michelin)\b/i, "tools-kitchen", "chef-hat", "bowl-spoon", "soup", "tools-kitchen-2"),
  c("drinks", /\b(drinks?|beverages?|sodas?|soft drinks?|juices?|smoothies?|bottled water|water bottles?|energy drinks?|milkshakes?)\b/i, "bottle", "glass", "glass-full", "cup", "milkshake"),
  c("alcohol", /\b(alcohol(ic)?|beers?|wines?|wineries|vineyards?|brewer(y|ies|s)?|cocktails?|liquor|vodka|whiske?y|champagne|pubs?|drunk|hangovers?|sober|sobriety)\b/i, "beer", "glass-full", "glass-cocktail", "glass-champagne", "barrel"),
  c("cannabis", /\b(cannabis|marijuana|weed|thc|cbd|dispensar(y|ies)|edibles)\b/i, "cannabis", "leaf", "plant"),
  c("grocery", /\b(groceries|grocery( stores?)?|supermarkets?|food (prices?|banks?|shortages?|inflation|waste|safety|supply)|snacks?|meals?|lunch|dinner|breakfast|food)\b/i, "shopping-cart", "basket", "salad", "bowl", "apple", "tools-kitchen"),

  // --- time ------------------------------------------------------------------
  c("countdown", /\b(countdowns?|deadlines?|running out of time|time is running out|ticking clock|timers?|hourglass|last chance|days left|hours left|expir(es|ed|ing|ation))\b/i, "hourglass", "hourglass-high", "hourglass-low", "alarm", "stopwatch", "clock"),
  c("calendar", /\b(calendars?|schedul(e|es|ed|ing)|appointments?|release dates?|launch dates?|due dates?|agenda|planners?)\b/i, "calendar", "calendar-event", "calendar-month", "calendar-week", "calendar-time", "calendar-clock"),
  c("morning", /\b(mornings?|wake up|waking up|alarm clocks?|snooze|early risers?)\b/i, "alarm", "sunrise", "coffee", "alarm-average"),
  c("history", /\b(histor(y|ic|ical|ians?)|ancient|centuries|century-old|decades-old|anniversar(y|ies)|years ago|archaeolog\w*|relics?|medieval|vintage|retro|nostalgi\w*|throwback)\b/i, "history", "hourglass", "building-arch", "device-floppy", "device-tv-old", "device-audio-tape"),

  // --- places ----------------------------------------------------------------
  c("map", /\b(maps?|google maps|apple maps|navigation|navigat(e|es|ing|or)|gps|directions|routes?|route planning|location (data|sharing|tracking)|locations?|geolocation)\b/i, "map", "map-pin", "map-2", "compass", "route"),
  c("travel", /\b(travel(s|ers|l?ing|l?ers)?|touris(m|ts?)|vacations?|hotels?|airbnb|trips?|luggage|suitcases?|backpackers?|cruises?|resorts?|passengers?)\b/i, "luggage", "plane", "map", "beach"),
  c("beach", /\b(beach(es)?|summer|summertime|sunscreen|sunbathing|seaside|sandals?|swimsuits?)\b/i, "beach", "sun", "umbrella", "flip-flops", "sunglasses", "beach-bag"),
  c("camping", /\b(camping|campers?|campgrounds?|campsites?|tents?|outdoors|outdoor (gear|adventures?)|national parks?|wilderness|bonfires?|campfires?)\b/i, "tent", "campfire", "trekking", "backpack", "trees", "compass"),
  c("city", /\b(cit(y|ies)|urban|downtown|skylines?|neighbou?rhoods?|metropol\w*|streets?|suburbs?|suburban|towns?|villages?|smart cities)\b/i, "building-skyscraper", "building", "building-community", "building-estate", "map-pin"),

  // --- education -------------------------------------------------------------
  c("online-learning", /\b(online (courses?|classes|learning|degrees?)|e-?learning|edtech|moocs?|coursera|duolingo|khan academy|tutorials?|language learning|study apps?)\b/i, "device-laptop", "school", "chalkboard-teacher", "book-2"),
  c("school", /\b(schools?|students?|pupils|teachers?|classrooms?|homework|education(al)?|exams?|curriculum|kindergarten|tutors?|tutoring|school districts?|teaching)\b/i, "school", "backpack", "chalkboard", "chalkboard-teacher", "pencil", "bell-school"),
  c("university", /\b(universit(y|ies)|colleges?|campus(es)?|graduat(es|ed|ion|ing)|diplomas?|phds?|professors?|academics?|academia|tuition|student loans?|scholarships?|harvard|stanford|oxford)\b/i, "school", "certificate", "building-arch", "books"),
  c("books", /\b(books|e-?books?|novels?|novelists?|authors?|bestsellers?|public librar(y|ies)|bookstores?|kindles?|audiobooks?|literature|poetry|poems?)\b/i, "book", "book-2", "books", "bookmark", "notebook"),
  c("writing", /\b(writ(ing|ers?)|essays?|journal(s|ing)?|handwrit\w*|pens?|pencils?|note-taking|diar(y|ies)|blog posts?|bloggers?|copywrit\w*|ghostwrit\w*)\b/i, "pencil", "notebook", "feather", "pencil-ruler"),

  // --- games, entertainment --------------------------------------------------
  c("video-games", /\b(video ?games?|gaming|gamers?|consoles?|playstation|ps5|ps6|xbox|nintendo|switch 2|steam deck|game (studios?|developers?|publishers?|consoles?|pass|engines?)|esports?|e-sports|fortnite|minecraft|roblox|controllers?)\b/i, "device-gamepad", "device-gamepad-2", "device-gamepad-3", "trophy", "device-nintendo"),
  c("board-game", /\b(board games?|chess|grandmasters?|checkers|tabletop games?|dungeons (and|&) dragons|d&d)\b/i, "chess", "chess-knight", "chess-queen", "chess-king", "chess-rook", "dice"),
  c("gambling", /\b(gambling|gamblers?|casinos?|sportsbooks?|poker|blackjack|roulette|slot machines?|lotter(y|ies)|jackpots?|wagers?|prediction markets?)\b/i, "dice", "poker-chip", "play-card", "spade", "coins"),
  c("puzzle", /\b(puzzles?|riddles?|brain teasers?|crosswords?|sudoku|wordle|jigsaws?|rubik'?s cubes?)\b/i, "puzzle", "puzzle-2", "cube", "brain"),
  c("toys", /\b(toys?|lego|dolls?|teddy bears?|action figures?|plush(ies)?|toymakers?|barbie|hot wheels|stuffed animals?|fidget spinners?)\b/i, "horse-toy", "puzzle", "balloon", "robot", "fidget-spinner"),
  c("movie", /\b(movies?|films?|cinemas?|box office|hollywood|bollywood|blockbusters?|screenings?|premieres?|film (studios?|industry|festivals?)|oscars?|academy awards?|netflix|disney|pixar|marvel|trailers?)\b/i, "movie", "chair-director", "ticket", "device-projector", "video", "masks-theater"),
  c("tv-show", /\b(tv (shows?|series|episodes?|ratings|networks?)|television (shows?|series|networks?)|sitcoms?|episodes?|showrunners?|reality (tv|shows?)|streaming (services?|platforms?|wars?|giants?|shows?)|binge-?watch\w*|hbo|hulu)\b/i, "device-tv", "device-tv-old", "player-play", "device-remote", "sofa"),
  c("concert", /\b(concerts?|music festivals?|festivals?|live music|world tours?|stadium shows?|setlists?|raves?|coachella|glastonbury|eras tour)\b/i, "microphone-2", "ticket", "music", "confetti", "building-stadium"),
  c("party", /\b(celebrat(e|es|ed|ing|ions?)|fireworks|confetti|new year'?s( eve)?|festivities|galas?|birthday part(y|ies))\b/i, "confetti", "balloon", "glass-champagne", "cake", "gift"),
  c("theater", /\b(theat(er|re)s?|broadway|west end|musicals?|actress(es)?|stage (shows?|plays?)|operas?|ballets?|comed(y|ians?)|stand-up comed\w*|emmys?|tonys?)\b/i, "masks-theater", "movie", "chair-director", "ticket"),
  c("award", /\b(awards?|award-winning|prizes?|prize money|winners?|champions?|championships?|trophies|trophy|medals?|nobel( prize)?|grammys?|accolades?|honou?rs|first place)\b/i, "trophy", "award", "medal", "medal-2", "rosette", "crown"),
  c("ticket", /\b(tickets?|ticketing|ticketmaster|admission|sold out|sold-out|ticket prices?)\b/i, "ticket", "building-stadium", "qrcode"),
  c("magic", /\b(magic(al|ians?)?|wizards?|witch(es|craft)?|spells?|illusions?|sorcery|hogwarts|harry potter)\b/i, "wand", "sparkles", "sparkles-2"),
  c("halloween", /\b(halloween|ghosts?|haunted|spooky|zombies?|horror (movies?|films?|games?)|monsters?|vampires?|costumes?|pumpkins?|trick-or-treat\w*)\b/i, "ghost", "pumpkin-scary", "skull", "spider", "moon"),

  // --- music, audio, photo, video ---------------------------------------------
  c("music", /\b(music(al|ians?)?|songs?|songwriters?|singers?|rappers?|pop stars?|bands?|albums?|spotify|apple music|playlists?|record labels?|vinyl|melod(y|ies)|lyrics)\b/i, "music", "vinyl", "disc", "playlist", "headphones", "album"),
  c("instrument", /\b(pianos?|pianists?|guitars?|guitarists?|drums?|drummers?|violins?|violinists?|cellos?|saxophones?|trumpets?|flutes?|synthesi[sz]ers?|synths?|orchestras?|symphon(y|ies)|musical instruments?|composers?|metronomes?)\b/i, "piano", "guitar-pick", "metronome", "clef"),
  c("podcast", /\b(podcasts?|podcasters?|radio (shows?|stations?|hosts?)|radio|broadcasts?|audiobooks?|talk shows?|on air)\b/i, "microphone", "microphone-2", "radio", "headphones", "broadcast"),
  c("audio", /\b(audio|sound (quality|systems?|design)|noise|noisy|loud(ness|est)?|decibels?|ears|surround sound|spatial audio|hi-fi|lossless)\b/i, "volume", "volume-2", "ear", "device-speaker", "headphones", "wave-sine"),
  c("recording", /\b(recording (studios?|sessions?)|voice (recordings?|memos?)|audio recordings?|recorded (audio|calls?|conversations?)|wiretap\w*|dictation|transcri(be|bed|bes|ption|ptions))\b/i, "microphone", "player-record", "device-audio-tape", "voice"),
  c("photo", /\b(photos?|photograph(s|y|ers?|ic)?|pictures?|selfies?|snapshots?|portraits?|images?|camera rolls?|photo (editing|apps?|library)|shutter|megapixels?)\b/i, "photo", "camera", "aperture", "camera-selfie", "device-camera-phone", "focus-centered"),
  c("livestream", /\b(live ?streams?|livestream(s|ed|ing|ers)?|streamers?|going live|live broadcasts?|twitch|live (video|coverage|feed))\b/i, "broadcast", "player-record", "antenna", "video", "device-computer-camera"),
  c("video", /\b(videos?|video (clips?|editing|editors?|platforms?|sharing|content|creators?|footage)|youtube|youtubers?|vlogs?|vloggers?|filmmak\w*|footage|clips|shorts|reels|camcorders?)\b/i, "video", "movie", "player-play", "device-tv", "photo-video"),

  // --- buildings, industry, tools ---------------------------------------------
  c("construction", /\b(construction( sites?| workers?)?|building sites?|cranes?|bulldozers?|excavators?|demolition|demolish\w*|renovat\w*|infrastructure projects?|scaffold\w*|concrete|cement|bricks?|hard hats?)\b/i, "crane", "backhoe", "wrecking-ball", "barrier-block", "traffic-cone"),
  c("factory", /\b(factor(y|ies)|manufactur(e|es|ed|ing|ers?)|assembly lines?|production lines?|fabs?|foundr(y|ies)|gigafactor(y|ies)|industrial|plants? (in|near|opening|closing)|chip plants?)\b/i, "building-factory", "building-factory-2", "assembly", "settings", "settings-2"),
  c("skyscraper", /\b(skyscrapers?|high-?rises?|towers?|tall(est)? buildings?|office towers?|landmarks?)\b/i, "building-skyscraper", "building", "building-community"),
  c("bridge", /\b(bridges?|overpass(es)?|viaducts?|golden gate)\b/i, "building-bridge", "building-bridge-2", "road"),
  c("tunnel", /\b(tunnels?|tunnel(l)?ing|subterranean)\b/i, "building-tunnel", "train"),
  c("stadium", /\b(stadiums?|arenas?|ballparks?|venues?)\b/i, "building-stadium", "ball-football", "trophy", "ticket"),
  c("religion", /\b(church(es)?|mosques?|temples?|cathedrals?|synagogues?|religio(n|ns|us)|faith|prayers?|pope|vatican|clergy|priests?|monks?|imams?|rabbis?|spiritual(ity)?|holy)\b/i, "building-church", "building-mosque", "candle"),
  c("royal", /\b(castles?|palaces?|royals?|royal family|monarch(s|y|ies)?|kings?|queens?|princes?|princess(es)?|crowns?|thrones?|coronations?|dynast(y|ies)|empires?|emperors?|knights?)\b/i, "building-castle", "crown", "building-fortress", "chess-king", "chess-queen", "sword"),
  c("museum", /\b(museums?|art galler(y|ies)|exhibitions?|exhibits?|monuments?|statues?|sculptures?|paintings?|painters?|artists?|artworks?|masterpieces?|louvre|curators?|heritage sites?)\b/i, "building-monument", "building-arch", "palette", "brush", "building-pavilion"),
  c("harbor", /\b(harbou?rs?|seaports?|ports? (of|in|authority)|docks?|dockworkers?|shipyards?|lighthouses?|piers?|marinas?|canals?|suez|panama canal)\b/i, "building-lighthouse", "anchor", "ship", "ripple", "ferry"),
  c("engine", /\b(jet engines?|car engines?|combustion engines?|motors?|horsepower|turbochargers?|gearbox(es)?|pistons?|mechanics?|mechanical)\b/i, "engine", "settings", "car-turbine"),
  c("machinery", /\b(machines?|machinery|gears?|cogs?|mechanisms?|hydraulic\w*|industrial robots?|equipment)\b/i, "settings", "settings-2", "engine", "assembly", "tool"),
  c("tools", /\b(toolkits?|toolbox(es)?|hammers?|wrench(es)?|screwdrivers?|drills?|power tools|hand tools|diy|repair(s|ing|able|ability)?|right to repair|handyman|ifixit|spare parts|replacement parts)\b/i, "tools", "tool", "hammer", "hammer-drill", "nut"),

  // --- sports ----------------------------------------------------------------
  c("american-football", /\b(nfl|super bowl|american football|quarterbacks?|touchdowns?|gridiron|college football)\b/i, "ball-american-football", "trophy", "building-stadium", "helmet"),
  c("soccer", /\b(soccer|football|premier league|la liga|champions league|fifa|world cup|goalkeepers?|uefa)\b/i, "ball-football", "play-football", "trophy", "building-stadium"),
  c("basketball", /\b(basketball|nba|wnba|march madness|slam dunks?|hoops)\b/i, "ball-basketball", "play-basketball", "trophy"),
  c("baseball", /\b(baseball|mlb|world series|home runs?|innings)\b/i, "ball-baseball", "trophy", "building-stadium"),
  c("tennis", /\b(tennis|wimbledon|us open|french open|australian open|grand slams?|pickleball|ping[- ]pong|table tennis|badminton)\b/i, "ball-tennis", "ping-pong", "trophy"),
  c("golf", /\b(golf(ers?|ing)?|pga|masters tournament|hole-in-one)\b/i, "golf", "flag-3", "trophy"),
  c("olympics", /\b(olympics?|olympians?|olympic games|paralympics?|gold medals?|silver medals?|bronze medals?|medal(s|ists?)|world records?|athletes?|athletics)\b/i, "medal", "medal-2", "award", "trophy", "run", "swimming"),
  c("swimming", /\b(swim(ming|mers?|s)?|swimming pools?|diving|divers?|lifeguards?|water polo)\b/i, "swimming", "pool", "waterpolo", "scuba-mask"),
  c("winter-sports", /\b(ski(ing|ers?|s)?|snowboard(ing|ers?)?|ski resorts?|ice skating|figure skating|hockey|nhl|sledding|sleds?|winter olympics)\b/i, "ski-jumping", "snowboarding", "sleigh", "snowflake", "mountain"),
  c("running", /\b(marathons?|runners?|jogg(ing|ers?)|half-marathons?|track and field|ultramarathons?)\b/i, "run", "run-sprint", "treadmill", "shoe", "stopwatch"),
  c("cricket", /\b(cricket(ers?)?|ipl|test matches?|wickets?|t20)\b/i, "cricket", "trophy", "building-stadium"),
  c("rugby", /\b(rugby|six nations|all blacks)\b/i, "rugby", "ball-american-football", "trophy"),
  c("bowling", /\b(bowling|billiards|snooker|pool tables?|darts)\b/i, "ball-bowling", "target"),
  c("volleyball", /\b(volleyball|beach volleyball)\b/i, "ball-volleyball", "play-volleyball", "beach"),

  // --- gestures, verdict-free reactions ---------------------------------------
  c("gesture", /\b(gestures?|hand tracking|swip(e|es|ing)|touchscreens?|touch screens?|haptics?|pinch(es|ing)?)\b/i, "hand-finger", "hand-click", "hand-move", "hand-two-fingers"),
  c("approval", /\b(approv(e|es|ed|al|als)|green[- ]light(s|ed)?|endorse(s|d|ments?)?|thumbs[- ]up|upvotes?)\b/i, "thumb-up", "rubber-stamp", "certificate"),
  c("rejection", /\b(reject(s|ed|ion)?|den(y|ies|ied)|refus(e|es|ed)|thumbs[- ]down|downvotes?|backlash|boycotts?|outrage|criticism|criticiz(e|es|ed)|slammed|protests?|protesters?)\b/i, "thumb-down", "hand-stop", "speakerphone", "mood-angry"),
  c("idea", /\b(ideas?|innovat(e|es|ed|ion|ions|ive|ors?)|inventions?|inventors?|invented|brainstorm\w*|creativ(e|ity)|eureka|genius)\b/i, "bulb", "brain", "sparkles", "pencil"),
  c("secret", /\b(secrets?|secretly|confidential|classified|whistleblowers?|insiders?|behind the scenes)\b/i, "spy", "lock", "eye-closed", "mask"),

  // --- generic catch-alls: last, so any specific concept wins ---------------
  c("analytics", /\b(analytics|dashboards?|charts?|graphs?|statistics|stats|metrics|data visuali[sz]ation|kpis?)\b/i, "chart-bar", "chart-line", "chart-pie", "chart-donut", "presentation-analytics", "chart-area"),
  c("database", /\b(databases?|data|big data|spreadsheets?|data (brokers?|storage))\b/i, "database", "table", "file-spreadsheet", "database-export", "database-import", "db"),
  c("internet", /\b(internet|websites?|web pages?|broadband|isps?|dark web)\b/i, "world", "network", "browser", "cloud-network"),
  c("security", /\b(security|secure|protection|protect(s|ed|ing)?|safety|safeguards?|defen[cs]es)\b/i, "shield", "shield-half", "shield-chevron", "shield-checkered", "lock"),
  c("money", /\b(money|cash|dollars?|euros?|funds?|funding|fundrais\w*|investments?|invest(s|ed|ing)?|budgets?|spending|spend|spent)\b/i, "coin", "cash", "cash-banknote", "coins", "moneybag", "wallet"),
  c("companies", /\b(compan(y|ies)|corporations?|corporate|businesses|firms?|enterprises?|big tech|industr(y|ies)|conglomerates?)\b/i, "building-skyscraper", "building", "briefcase-2", "building-community"),
  c("country", /\b(countries|nations?|national|international(ly)?|worldwide|around the world|across the globe|globally|global|overseas|abroad|geopolitic\w*|united nations)\b/i, "world", "globe", "flag", "world-latitude", "map-2"),
  c("speed", /\b(speeds?|fast(er|est)?|seconds|milliseconds|latency|lag|real[- ]time|lightning[- ]fast|top speed|mph|velocity|accelerat(e|es|ed|ing|ion))\b/i, "stopwatch", "gauge", "bolt", "rocket", "dashboard"),
  c("time", /\b(hours?|minutes?|24\/7|overnight|round the clock|all day|timelines?|time (spent|saved|zones?)|clocks?)\b/i, "clock", "clock-2", "clock-hour-4", "history"),
  c("growth", /\b(growth|grow(s|ing|n)?|expan(d|ds|ded|sion|ding)|scal(e|es|ed|ing) up|doubl(e|ed|es|ing)|tripl(e|ed|es)|soar(s|ed|ing)?|surg(e|es|ed|ing)|skyrocket\w*|boom(s|ed|ing)?|spikes?|jump(s|ed)?|rises|rising|rose)\b/i, "trending-up", "chart-arrows-vertical", "chart-line", "seedling", "chart-bar-popular"),
  c("decline", /\b(declin(e|es|ed|ing)|drop(s|ped|ping)?|falls|falling|fell|plung(e|es|ed|ing)|plummet\w*|slump(s|ed)?|shrink(s|ing)?|shrank|slid(e|es)?|tumbl(e|es|ed)|collaps(e|es|ed|ing))\b/i, "trending-down", "trending-down-2", "chart-line", "chart-histogram"),
  c("warning", /\b(warn(s|ed|ing|ings)?|risks?|risky|danger(s|ous)?|threats?|threaten(s|ed|ing)?|hazards?|caution|beware|red flags?)\b/i, "alert-triangle", "alert-octagon", "alert-circle", "flag", "barrier-block"),
  c("connection", /\b(connect(s|ed|ing|ion|ions|ivity)?|links?|linked|networks?|networking|ecosystems?|interconnect\w*|integrat(e|es|ed|ion))\b/i, "affiliate", "topology-ring", "network", "plug-connected", "topology-star-ring"),
  c("goal", /\b(goals?|targets?|aims to|objectives?|bullseye|on target)\b/i, "target", "flag-3", "trophy"),
];

/** Object ids the vocabulary must never contain. The generator refuses them
 * (and Tabler's Brand, Letters, Numbers, Text, Math, Zodiac and Gender
 * categories); check-motion re-checks every concept object against it. */
export const DENY_ID = new RegExp(
  [
    "^(brand|letter|number|alphabet|badge|rating|file-type|math)-",
    "letter",
    "number",
    "(^|-)(api|sql|json|html|css|seo|http|https|xml|pdf|txt|doc|zip|svg|png|jpg|gif|csv|ad|hd|4k|8k|tm|nft|abc)(-|$)",
    // Verdict marks and negations never decorate a story object.
    "(^|-)(check|checks|x|cancel|off|question|exclamation|plus|minus|forbid)(-|$)",
    // Two-digit tokens draw numerals (clock-24, percentage-50).
    "(^|-)\\d{2,}(-|$)",
    // Tabler's "-ai" icons draw the letters AI (brain-ai, code-ai, photo-ai).
    "-ai$",
    // Found by eye on the 2026-12-12 contact sheet: these draw letters or
    // numerals (H, P, Rx, WWW, PRD, an 8 ball, a 17 shirt) or a gender sign.
    "^(hospital|helicopter-landing|parking|parking-circle|prescription|world-www|automatic-gearbox|sport-billiard|shirt-sport|mars|hotel-service)$",
  ].join("|"),
);
