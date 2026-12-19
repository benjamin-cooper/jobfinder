// ATS slug arrays — [Display Name, slug] pairs for each ATS platform.
// These are the source of truth; main.js re-declares them as globals for
// backward compatibility while we migrate. Future PRs can `import` from here.

export let ghSlugs = [
  // Added 2026-12-19 (coverage check of companies near the target work): identity-verified from job titles
  ['Bankrate','bankrate','Financial Data'],['Freenome','freenome','Health & Wellness Tech'],['Modern Health','modernhealth','Health & Wellness Tech'],['Natera','natera','Health & Wellness Tech'],['Omada Health','omadahealth','Health & Wellness Tech'],['PathAI','pathai','Health & Wellness Tech'],['Qventus','qventus','Health & Wellness Tech'],['Suki','suki','Health & Wellness Tech'],['The Motley Fool','themotleyfool','Publishing & Media'],['Truveta','truveta','Health & Wellness Tech'],
  ['Flatiron Health','flatironhealth','Health & Wellness Tech'],['Komodo Health','komodohealth','Health & Wellness Tech'],['OpenTable','opentable','Tech'],
  // Added 2026-12-18: Elsevier's own Greenhouse board (identity-verified: Elsevier clinical content / AI-evaluation roles). Its main board is Workday.
  ['Elsevier (RELX)','elsevier','Publishing & Media'],
  // Added 2026-11-19 (coverage sweep: AI eval/data, analytics tools, market research, sports tech) - identity-verified from job titles
  ['Sama','samainc','AI / ML'],['Haize Labs','haizelabs','AI / ML'],['Sigma Computing','sigmacomputing','Data & Analytics'],['Chartbeat','chartbeatinc','Publishing & Media'],
  ['Skillz','skillzinc','Gaming'],  // Moved off BambooHR, found on Greenhouse 2026-11-07
  ['SoundExchange','soundexchangeinc','Music'],['Jomboy Media','jomboymedia','Sports'],  // Moved off Workable (empty there), found on Greenhouse 2026-11-07
  ['Excel Sports Management','excelsportsmanagement','Sports'],  // Added 2026-10-11 (sports sweep)
  // Added 2026-10-11 (Boston-area + startup sweep): identity-checked boards; Boston/Cambridge/Somerville/Framingham employers and early-stage AI/data companies
  ['Formlabs','formlabs'],['Samsara','samsara'],['Upstart','upstart','Fintech'],['Zeta Global','zetaglobal','MarTech / AdTech'],['Machinify','machinifyinc'],['Flagship Pioneering','flagshippioneeringinc'],['Tenable','tenableinc','Cybersecurity'],['SimpliSafe','simplisafe'],['CarGurus','cargurus','Marketplace & Catalog'],['Precision AQ','precisionaq'],['Edmentum','edmentum','EdTech & Language Learning'],['Cambridge Mobile Telematics','cambridgemobiletelematics'],['Ginkgo Bioworks','ginkgobioworks'],['Definitive Healthcare','definitivehc','Health & Wellness Tech'],['Tines','tines','Cybersecurity'],['Mintel','mintel','Market Research'],['SmartBear','smartbear'],['Veracode','veracode','Cybersecurity'],['Acquia','acquia'],['Amwell','amwell','Health & Wellness Tech'],['HopSkipDrive','hopskipdrive'],['Wellist','wellist','Health & Wellness Tech'],['Markforged','markforged'],['RedCircle','redcircle','Podcast / Audio'],  // Added 2026-10-08 (coverage sweep 3): identity-checked boards (AI data/infra, adtech/measurement, health, creator/social, marketplaces, research orgs)
  ['Box','boxinc'],['Moloco','moloco','MarTech / AdTech'],['Lightning AI','lightningai','AI / ML'],['InMobi','inmobi','MarTech / AdTech'],['Gallup','gallup','Market Research'],['Tavily','tavily','Search & Discovery'],['Later','later','Social & Creator Economy'],['Ethos Life','ethoslife','Fintech'],['Collective Health','collectivehealth','Health & Wellness Tech'],['Cameo','cameo','Social & Creator Economy'],['Mozilla Foundation','mozillafoundation','Nonprofit'],['At-Bay','atbay','Cybersecurity'],['Storyblocks','storyblocks','Entertainment & Streaming'],['Chartboost','chartboost','Gaming'],['Branch Metrics','branchmetrics','MarTech / AdTech'],['On Running','onrunning','Sports'],
  // Added 2026-10-08 (coverage sweep 2): identity-checked boards in music/gaming/sports/edtech/AI-eval/search/data/media; added even without matching roles today
  ['AlphaSense','alphasense','Financial Data'],['Bloomreach','bloomreach','Search & Discovery'],['Krafton','krafton','Gaming'],['Lattice','lattice'],['LaunchDarkly','launchdarkly'],['Algolia','algolia','Search & Discovery'],['Culture Amp','cultureamp'],['Cognism','cognism','B2B Data & Identity'],['HiddenLayer','hiddenlayer','AI / ML'],['Brave','brave'],['dscout','dscout'],['Inflection AI','inflectionai','AI / ML'],['Vectara','vectara','Search & Discovery'],['Digital Extremes','digitalextremes','Gaming'],['Mighty Networks','mightynetworks','Social & Creator Economy'],['Hearst','hearst','Publishing & Media'],['Medium','medium','Publishing & Media'],['Course Hero','coursehero','EdTech & Language Learning'],  // Added 2026-10: slugs read directly off the companies' own careers pages (name-guessing had missed them)
  ['NFL','nflcareers','Sports'],['Sony Interactive Entertainment','siei','Gaming'],['PlayStation Global','sonyinteractiveentertainmentglobal','Gaming'],['Firesprite','firesprite','Gaming'],['Haven Interactive Studios','havenenglish','Gaming'],['Polyphony Digital','pdi','Gaming'],
  // Added 2026-10: sports / sports-data / entertainment-data sweep (identity-verified boards; added even without matching roles today)
  ['LeagueApps','leagueapps','Sports'],['Kinexon','kinexon','Sports'],['Zwift','zwift','Sports'],['Octagon','octagon','Sports'],['On Location','onlocation','Sports'],['Sphere Entertainment','sphereentertainment','Sports'],['Barstool Sports','barstoolsports','Sports'],['Dude Perfect','dudeperfect','Sports'],['SB Nation','sbnation','Sports'],['Fanatics Collectibles','fanaticscollectibles','Sports'],['VideoAmp','videoamp'],['Antenna','antenna'],['Conviva','conviva'],['Bitmovin','bitmovin'],['The Trade Desk','thetradedesk'],['Taboola','taboola'],['TripleLift','triplelift'],['Yieldmo','yieldmo'],['PubMatic','pubmatic'],['GumGum','gumgum'],['Kargo','kargo'],['Mobilityware','mobilityware'],['Tubi','tubitv','Entertainment & Streaming'],
  // Added 2026-10: gaming sweep (live boards, identity-verified; added even without matching roles today)
  ['Nintendo','nintendo','Gaming'],['Gearbox','gearbox','Gaming'],['Naughty Dog','naughtydog','Gaming'],['Crystal Dynamics','crystaldynamics','Gaming'],['Firaxis','firaxis','Gaming'],['Housemarque','housemarque','Gaming'],['Bandai Namco','bandainamco','Gaming'],['Wooga','wooga','Gaming'],['Tripledot Studios','tripledotstudios','Gaming'],['AppLovin','applovin','Gaming'],['Liftoff','liftoff','Gaming'],['AppsFlyer','appsflyer','MarTech / AdTech'],['Rumble','rumble','Gaming'],['Hasbro','hasbro','Gaming'],
  // Added 2026-10 (round 2): big tech/fintech/infra, education, music, AI — identity-verified boards, added even without matching roles today
  ['Stripe','stripe'],['Okta','okta'],['Adyen','adyen'],['MongoDB','mongodb'],['CoreWeave','coreweave'],['SoFi','sofi'],['Bill.com','billcom'],['Melio','melio'],['Robinhood','robinhood'],['Toast','toast'],['Justworks','justworks'],['Betterment','betterment'],['Gemini','gemini'],['Fireblocks','fireblocks'],['Lithic','lithic'],['Forter','forter'],['Riskified','riskified'],['Alloy','alloy'],['JFrog','jfrog'],['Cockroach Labs','cockroachlabs'],['PlanetScale','planetscale'],['Dremio','dremio'],['Starburst','starburst'],['Bandwidth','bandwidth'],['Vonage','vonage'],['Five9','five9'],['Typeform','typeform'],['Ping Identity','pingidentity'],['Zscaler','zscaler'],['Orca Security','orcasecurity'],['Tanium','tanium'],['Island','island'],['Chainguard','chainguard'],['Smartsheet','smartsheet'],['Calendly','calendly'],['Observe.AI','observeai'],['Cresta','cresta'],['Faire','faire'],['Glossier','glossier'],['Rent the Runway','renttherunway'],['Stitch Fix','stitchfix'],['Zocdoc','zocdoc'],['Doximity','doximity'],['Sword Health','swordhealth'],['Talkspace','talkspace'],['One Medical','onemedical'],['Maven Clinic','mavenclinic'],['Carrot Fertility','carrotfertility'],['Oscar','oscar'],['Carvana','carvana'],['Raptor Technologies','raptortechnologies','EdTech & Language Learning'],['GoGuardian','goguardian','EdTech & Language Learning'],['Amira Learning','amiralearning','EdTech & Language Learning'],['Guild','guild','EdTech & Language Learning'],['Lightspeed Systems','lightspeedsystems','EdTech & Language Learning'],['Townsquare Media','townsquaremedia','Music'],['Domino Data Lab','dominodatalab','AI / ML'],['Dataiku','dataiku','AI / ML'],['Apptronik','apptronik','AI / ML'],['Agility Robotics','agilityrobotics','AI / ML'],['You.com','youcom','AI / ML'],['Hume AI','humeai','AI / ML'],
  // Added 2026-10: education / music & audio / insurance / AI / tech sweep (live boards, full-name slug matches; added even without matching roles today)
  ['IXL Learning','ixllearning','EdTech & Language Learning'],['Clever','clever','EdTech & Language Learning'],['Seesaw','seesaw','EdTech & Language Learning'],['Degreed','degreed','EdTech & Language Learning'],['DataCamp','datacamp','EdTech & Language Learning'],['Springboard','springboard','EdTech & Language Learning'],['Epic Kids','epickids','EdTech & Language Learning'],['Wonderschool','wonderschool','EdTech & Language Learning'],['Otter.ai','otterai','AI / ML'],['AssemblyAI','assemblyai','AI / ML'],['WellSaid Labs','wellsaidlabs','AI / ML'],['Speechify','speechify','AI / ML'],['Spotter','spotter','Social & Creator Economy'],['Clover Health','cloverhealth'],['Coalition','coalition'],['Pie Insurance','pieinsurance'],['Healthie','healthie'],['Insurify','insurify'],['EverQuote','everquote'],['Federato','federato'],['Kettle','kettle'],['Counterpart','counterpart'],['Resilience','resilience'],['Arize AI','arizeai','AI / ML'],['Imbue','imbue','AI / ML'],['Lovable','lovable','AI / ML'],['Turing','turing','AI / ML'],['Smartling','smartling','AI / ML'],['Typeface','typeface','AI / ML'],['Lokalise','lokalise','AI / ML'],['Tenstorrent','tenstorrent','AI / ML'],['HumanSignal','humansignal','AI / ML'],['Cloudflare','cloudflare'],['Fastly','fastly'],['GitLab','gitlab'],['Remotasks','remotasks','AI / ML'],['Netlify','netlify'],['New Relic','newrelic'],['PagerDuty','pagerduty'],['Sumo Logic','sumologic'],['OneTrust','onetrust'],['Ketch','ketch'],['Honeycomb','honeycomb'],['Grafana Labs','grafanalabs'],['Osano','osano'],['BigID','bigid'],['Salesloft','salesloft'],['ZoomInfo','zoominfo'],['6sense','6sense'],['GoDaddy','godaddy'],['Customer.io','customerio'],['Attentive','attentive'],['Postscript','postscript'],['MyFitnessPal','myfitnesspal'],['Oura','oura'],['Trustpilot','trustpilot'],['Yotpo','yotpo'],
  // Found via jf_pool historical URL audit — "Senior or Lead Data Analyst, Product Analytics"
  ['ShopMy','shopmy'],
  ['Fever','feverup'],  // Added 2026-12-10: moved off Personio to Greenhouse (EU board), identity-checked
  // Klaviyo: personalization/marketing platform, surfaced 10x via AI search historically despite
  // 0 current title-keyword matches — same "real but currently quiet" case as TELUS Digital above.
  ['Klaviyo','klaviyo'],
  // Music & audio
  ['SoundCloud','soundcloud71'],['Splice','splice'],['DistroKid','distrokid'],
    ['Descript','descript'],
  ['Udio','udio'],  // Gaming & esports
  ['Discord','discord'],['Twitch','twitch'],['Roblox','roblox'],
  ['Fandom','fandom'],['Crunchyroll','crunchyroll'],['Bungie','bungie'],
  ['Scopely','scopely'],['Riot Games','riotgames'],
  ['HoYoverse','hoyoverse','Gaming'],['Rockstar Games','rockstargames','Gaming'],
  // Consumer tech / social / community
  ['Reddit','reddit'],['Pinterest','pinterest'],['Duolingo','duolingo'],
  ['Airbnb','airbnb'],['Instacart','instacart'],
  ['Peloton','peloton','Health & Wellness Tech'],['Lyft','lyft'],['Calm','calm'],
  ['Figma','figma'],
  // Sports & media
  ['Genius Sports','geniussports'],['Hudl','hudl'],
  ['MLB / Major League Baseball','majorleaguebaseball'],['Catapult Sports','catapultsports'],
  // Major platforms
    // News & digital media tech
      ['Business Insider','insider'],
    // Media & publishing
  ['Vox Media','voxmedia'],['Axios','axios'],
      ['Disney','disney','Entertainment & Streaming'],
  ['Fox Corporation','fox','Entertainment & Streaming'],
  ['Hootsuite','hootsuite'],['Squarespace','squarespace'],
  // AI / data tools & annotation
  ['Scale AI','scaleai'],['Labelbox','labelbox'],['Snorkel AI','snorkelai'],
      ['Datadog','datadog'],
  ['Together AI','togetherai'],['Galileo','galileo'],['Nimble Gravity','nimblegravity','AI / ML'],
  // RLHF / AI training-data & evaluation vendors — verified live via curl (real open postings,
  // e.g. Toloka's "Freelance Senior Software Engineer | AI Evaluation"), not LLM-brainstormed
  ['Invisible Technologies','invisibletech','AI / ML'],['Toloka','toloka','AI / ML'],
  // Verified live via curl: real slug, 358 open roles, confirmed contains e.g. "Staff Software
  // Quality Safety Operations Specialist" — a real example the user found manually that job-finder
  // was missing entirely because Waymo had never been added to the tracked list at all. Checked
  // comparable AV/robotics companies for the same gap and found two more real, relevant hits
  // (Zoox: "Manager - Model Evaluation"; Nuro: "Applied AI Researcher, Agent Systems & Evaluation").
  ['Waymo','waymo','AI / ML'],['Nuro','nuro','AI / ML'],
  // Found via real search-history audit: seen through AI search but never tracked directly.
  // Wolt (Greenhouse) — verified 6 real matches incl. "Senior Catalog Quality Specialist",
  // "Trust and Safety Associate". TELUS Digital (Ashby) — 0 matches right now but was genuinely
  // relevant ("Content Reviewer") the one time it surfaced; tracked for future coverage.
  ['Wolt','wolt'],
  // Music tech — verified live via curl. Note: the Ashby slug "output" (music production
  // software company) resolves to an unrelated biotech/AI research company on Ashby's platform
  // (slug namespace collision) — deliberately NOT added to avoid a wrong-company match.
  ['Splice','splice','Music'],
  // Analytics & market research
  ['Similarweb','similarweb','Data & Analytics'],
  ['The Knot Worldwide','theknotworldwide'],['Mixpanel','mixpanel'],
  ['Databricks','databricks'],['Fivetran','fivetran'],
  ['Pendo','pendo'],['Collibra','collibra','Data & Analytics'],
  // Customer engagement / messaging
  ['Braze','braze'],['Intercom','intercom'],['Twilio','twilio'],
  ['Asana','asana'],['Dropbox','dropbox'],
  // Gig / marketplace / commerce
  ['Upwork','upwork'],['GoFundMe','gofundme'],['Tripadvisor','tripadvisor'],
  ['Mercari','mercari'],['Poshmark','poshmark'],
  ['StockX','stockx'],['GOAT','goatgroup'],  // Fintech
  ['Affirm','affirm'],['Chime','chime'],['Brex','brex'],  // E-commerce / marketplace
      // Search & discovery / knowledge management / personalization
  ['Elastic','elastic'],['Yext','yext'],
    // Ride-share / delivery (large tech with data quality roles)
    // Data quality / observability (strong fit)
    // Fintech
  ['Block','block'],['Coinbase','coinbase'],['Gusto','gusto'],['Carta','carta'],
  // Content & media metadata
    // EdTech & education
  ['Khan Academy','khanacademy'],['Coursera','coursera'],
  ['Newsela','newsela'],['MasterClass','masterclass'],
        ['2U / edX','2u','EdTech'],
  ['Udacity','udacity','EdTech'],['General Assembly','generalassembly','EdTech'],
  // Productivity / creator tools
  ['Webflow','webflow'],['Airtable','airtable'],  // Consumer tech extras
    // B2B / CRM
    // Open knowledge / nonprofit / civic tech
  ['Wikimedia Foundation','wikimedia'],['Mozilla','mozilla'],
  ['Code for America','codeforamerica'],
  // News tech & research
      // Research & intelligence / financial data
  ['CB Insights','cbinsights'],['PitchBook','pitchbookdata'],
  // Sports betting / fantasy (data quality roles)
  ['FanDuel','fanduel'],  // AI labs
  ['Anthropic','anthropic'],
  // Music / audio (verified)
  ['Genius','genius','Music'],  // Social / community
  ['Nextdoor','nextdoor'],
  // Legal / contract AI
  ['Everlaw','everlaw'],
  // Music creation / distribution extras
    // Music marketplace
    // Audio fingerprinting / recognition
    // Sports analytics & data
        // Radio / streaming
    // Streaming (smaller / AVOD)
    // Music streaming & radio
    // Live music / ticketing / events
    ['SeatGeek','seatgeek'],['AXS','axs'],    // Music tools & creation software
      // Independent music labels
    // Music distribution & rights
        // Music data & analytics
  ['Luminate','luminate'],
      // Music social / creation apps
  ['Yousician','yousician'],  // Stock / sync music licensing
    // Podcast / audio
    // Gaming extras
    ['Epic Games','epicgames'],      // Sports merchandise / commerce
    // Sports data
    // Media / publishing extras
    // Analytics extras
  ['Sprout Social','sproutsocial'],  ['Brandwatch','brandwatch'],  ['Qualtrics','qualtrics'],
  // Major labels with tech teams
    // Music games
    // Music ticketing extras
    // Music creation / beat marketplaces
      // Music hardware / education
  ['Fender','fender'],
  // EDM culture / events
    // Gaming extras
    // Entertainment / media extras
      // Creator economy / EdTech
  ['Thinkific','thinkific'],
  // Marketplace data
    // Video infrastructure
    // AI / data extras
    // Music video
    // Music retail / hardware
    // Esports orgs
  ['Cloud9','cloud9'],  ['Wildlife Studios','wildlifestudios'],  // Fitness / health tech
    // Sports / media
      // Media monitoring / social intelligence
  ['Cision','cision'],['Muck Rack','muckrack','Publishing & Media'],
    // Video hosting
    // Creator economy / newsletters
      // Travel
    // Analytics / research
    ['SurveyMonkey','surveymonkey'],
  // AI annotation
    // Music hardware / speakers
    // Music data / analytics startups
    // Music distribution / services (smaller)
    // Music licensing / sync startups
    // Virtual concerts / live events
    // Commercial / background music
      // Music education startups
    // Podcast analytics / hosting
    // Gaming middleware / analytics
    // Esports data / analytics
    // Sports fan engagement
    // Audio AI startups
    // Niche entertainment / culture
  ['A24','a24','Entertainment'],
  // Culture / arts / journalism
  ['Penske Media Corp','pmc','Publishing'],  // Rolling Stone, Variety, Billboard, Deadline, ARTnews, Artforum, IndieWire
  ['Forbes','forbes','Publishing'],
  ['David Zwirner Gallery','davidzwirnergallery'],
  ['Sotheby\'s','sothebys'],
  ['Kickstarter','kickstarter'],
  ['ProPublica','propublica','Publishing'],
  ['UnitedMasters','unitedmasterstranslation','Music'],
  // Music notation / creation
    // Music data / metadata / rights
        // Music analytics / marketing (niche)
    // Music playlist / discovery / curation
    // Music sync / licensing (small)
    // Music for games / media
    // Live music tech (small)
    // Music education (small)
    // Music social / networking
    // Music label services / distribution tech
          // Gaming analytics / middleware (niche)
      // Podcast / audio (niche)
      // Artist services / fan engagement
    // Added 2026-09: AI-data / trust & safety / streaming gap audit (each curl-verified live)
  ['Prolific','prolific','AI / ML'],['Babylist','babylist'],['HeyGen','heygen','AI / ML'],['Universal Audio','universalaudio','Music'],['Thorn','thorn','AI / ML'],['Salsify','salsify'],['Crooked Media','crookedmedia','Publishing & Media'],['Semafor','semafor','Publishing & Media'],['Syndigo','syndigo'],['Foundry','foundry'],['Stability AI','stabilityai','AI / ML'],['Glean','gleanwork','AI / ML'],
];

export let levSlugs = [
  // Added 2026-12-19 (wider coverage sweep): identity-verified from job titles and URLs
  ['Aledade','aledade','Health & Wellness Tech'],['BrightEdge','brightedge','Tech'],['Houzz','houzz','Tech'],['Veeva','veeva','Tech'],
  // Added 2026-11-19 (coverage sweep: AI eval/data, analytics tools, market research, sports tech) - identity-verified from job titles
  ['Metabase','metabase','Data & Analytics'],
  ['Kitman Labs (Lever)','kitmanlabs','Sports'],  // Second Kitman board found 2026-11-07 (verified from posting text)
  ['Skydance','skydance','Film & TV'],['Inkitt','inkitt','Publishing & News'],  // Added 2026-10-11 (music/entertainment recheck)
  ['Greenlight','greenlight','Fintech'],  // Added 2026-10-11 (wider slug-variant recheck)
  ['Hydrow','Hydrow','Sports'],['Brooks Running','brooksrunning','Sports'],  // Added 2026-10-11 (sports sweep)
  // Added 2026-10-11 (Boston-area + startup sweep): identity-checked boards; Boston/Cambridge/Somerville/Framingham employers and early-stage AI/data companies
  ['Arcadia','arcadia'],['Everbridge','everbridge'],['Ellevation Education','ellevationeducation','EdTech & Language Learning'],['Noodle','noodle','EdTech & Language Learning'],['Great Gray Group','great-gray-group','Financial Data'],['GMO','gmo','Financial Data'],['Boston Red Sox','redsox','Sports'],
  // Added 2026-10-08 (coverage sweep 3): identity-checked boards (AI data/infra, adtech/measurement, health, creator/social, marketplaces, research orgs)
  ['Included Health','includedhealth','Health & Wellness Tech'],['Pocket FM','pocketfm','Podcast / Audio'],['Cloudinary','cloudinary'],['Brookings','brookings','Nonprofit'],['TrustArc','trustarc'],['Rover','rover','Marketplace & Catalog'],['Toptal','toptal'],['Kochava','kochava','MarTech / AdTech'],  // Added 2026-10-08 (coverage sweep 2): identity-checked boards in music/gaming/sports/edtech/AI-eval/search/data/media; added even without matching roles today
  ['Dun & Bradstreet','dnb','B2B Data & Identity'],['Behaviour Interactive','bhvr','Gaming'],['Larian Studios','larian','Gaming'],['Peak Games','peakgames','Gaming'],  // Added 2026-10: sports / sports-data / entertainment-data sweep (identity-verified boards; added even without matching roles today)
  ['TeamSnap','teamsnap','Sports'],['JustWatch','justwatch'],['Samba TV','sambatv'],['OpenX','openx'],['Equativ','equativ'],
  // Added 2026-10: gaming sweep (live boards, identity-verified; added even without matching roles today)
  ['Skybox Labs','skyboxlabs','Gaming'],['Dream Games','dreamgames','Gaming'],['Easybrain','easybrain','Gaming'],['Xsolla','xsolla','Fintech'],['Exploding Kittens','explodingkittens','Gaming'],
  // Added 2026-10 (round 2): big tech/fintech/infra, education, music, AI — identity-verified boards, added even without matching roles today
  ['Wealthfront','wealthfront'],['Zilliz','zilliz'],['Contentsquare','contentsquare'],['Quantum Metric','quantummetric'],['Match Group','matchgroup'],['Lyra Health','lyrahealth'],['Panopto','panopto','EdTech & Language Learning'],['Edpuzzle','edpuzzle','EdTech & Language Learning'],['Sofar Sounds','sofarsounds','Music'],
  // Added 2026-10: education / music & audio / insurance / AI / tech sweep (live boards, full-name slug matches; added even without matching roles today)
  ['Brilliant','brilliant','EdTech & Language Learning'],['360Learning','360learning','EdTech & Language Learning'],['Educative','educative','EdTech & Language Learning'],['Sora Schools','soraschools','EdTech & Language Learning'],['SuperAnnotate','superannotate','AI / ML'],['Innodata','innodata','AI / ML'],['Immuta','immuta'],['Acceldata','acceldata'],['LogRocket','logrocket'],['Outreach','outreach'],['Bazaarvoice','bazaarvoice'],
  // Added 2026-09: AI-data / trust & safety / streaming gap audit (each curl-verified live)
  ['Hive','hive','AI / ML'],['Procreate','procreate'],['Wattpad','wattpad','Publishing & Media'],
  // AV / robotics — verified live, e.g. Zoox's "Manager - Model Evaluation"
  ['Zoox','zoox','AI / ML'],
  // Found via historical URL audit of jf_pool (835 URLs spanning the app's full lifetime, not
  // just one recent scan) — Welo (quality-rating workforce platform, formerly part of Appen) had
  // 536 open roles with 144 keyword matches ("Search Quality Rater", "Ads Quality Rater" across
  // many languages), seen before via AI search but never tracked directly.
  ['Welo','weloglobal','AI / ML'],
  // EdTech & education
  ['Poll Everywhere','polleverywhere','EdTech'],['Articulate','articulate','EdTech'],
          // News & digital media tech
        // Music & audio
  ['Musixmatch','musixmatch','Music'],
  ['Vevo','vevo','Music'],
    ['Warner Music Group','wmg','Music'],
  // Gaming
  ['Kabam','kabam'],['VRChat','vrchat','Gaming'],
  ['WHOOP','whoop'],['The Athletic','theathletic'],  // Consumer tech / wellness
  ['AllTrails','alltrails','Sports'],  // Media / publishing
    ['Morning Brew','morningbrew','Publishing'],
  ['SFMOMA','sfmoma','Arts'],  // E-commerce / marketplace
    // Fintech / data
    // Legal tech
  ['Clerky','clerky','Legal Tech'],
  // Search & content
  ['Getty Images','gettyimages'],
  // Data quality / observability
    // AI / ML tools
    // Annotation / AI training data
  ['Appen','appen'],  // Trust & safety
    // AI content
    // Search / personalization
  ['Lucidworks','lucidworks'],
  // AI localization / translation quality
    // Sports betting / data
    // Music / audio
      // Sports / media
    // Gaming
  ['Jam City','jamcity'],
  // Analytics
    // Sports analytics
      // Music / ticketing extras
    // Media intelligence
    // Esports / gaming
    // Fitness / wellness
    // Creator economy
    // Travel
    // Sports / media
    // Music / audio startups
          // Niche entertainment
    // Music data / rights (niche)
        // Music sync / licensing
    // Music education (niche)
    // Sports analytics (niche)
      // Gaming middleware
    // Podcast (niche)
    // Artist services
  ];

export let ashbySlugs = [
  // Added 2026-12-19: identity-verified from job titles
  ['Color Health','color-health','Health & Wellness Tech'],['Commure','Commure','Health & Wellness Tech'],['Elicit','elicit','AI / ML'],['Insitro','insitro','Health & Wellness Tech'],['Nabla','nabla','Health & Wellness Tech'],['Notable','notable','Health & Wellness Tech'],['People Data Labs','people-data-labs','Tech'],['Rula','rula','Health & Wellness Tech'],['SonderMind','Sondermind','Health & Wellness Tech'],['Sprig','sprig','Tech'],['Tennr','tennr','Health & Wellness Tech'],['Wheel','wheel','Health & Wellness Tech'],['Zus Health','zus-health','Health & Wellness Tech'],
  ['Benchling','benchling','Tech'],['NerdWallet','nerdwallet','Financial Data'],
  ['tonies GmbH','tonies'],  // moved off Personio, identity-checked 2026-12-16
  // Added 2026-12-10: moved off Greenhouse/Lever to Ashby (dead-board audit), identity-checked
  ['Apollo.io','apollo','B2B Data & Identity'],['Cribl','cribl'],['Playlist (ClassPass, Mindbody)','classpass','Health & Wellness Tech'],['GetYourGuide','getyourguide'],['Secureframe','secureframe'],
  // Added 2026-11-19 (coverage sweep: AI eval/data, analytics tools, market research, sports tech) - identity-verified from job titles
  ['Arthur AI','arthur-ai','AI / ML'],['Hex','hex','Data & Analytics'],['Hightouch','hightouch','Data & Analytics'],['Cint','cint','Market Research'],['Ladder','ladder','Sports'],
  ['Voodoo','voodoo','Gaming'],  // Moved off BambooHR (empty there), found on Ashby 2026-11-07
  ['Bumble (Ashby)','bumbleinc','Social & Creator Economy'],['Iterable (Ashby)','Iterable','MarTech / AdTech'],['HoYoverse (Ashby)','HoYoverse','Gaming'],['Poshmark (Ashby)','Poshmark','Marketplace & Catalog'],['SurveyMonkey (Ashby)','SurveyMonkey','Market Research'],['Mural (Ashby)','Mural'],['Thinkific (Ashby)','Thinkific','EdTech & Language Learning'],  // Added 2026-10-11 (dead-board audit: these moved off Greenhouse/SmartRecruiters)
  ['Tremendous','Tremendous','Fintech'],['Virta Health','VirtaHealth','Health & Wellness Tech'],  // Added 2026-10-11 (found via Wellfound)
  ['829 Studios','829Studios','Gaming'],  // Added 2026-10-11 (found via LinkedIn)
  ['Voicemod','Voicemod','Music'],['Simply (Simply Piano)','Simply','Music'],['Restream','Restream','Entertainment & Streaming'],  // Added 2026-10-11 (music/entertainment recheck)
  ['WHOOP (Ashby)','Whoop','Sports'],['STATSports','statsports-careers','Sports'],  // Added 2026-10-11 (sports recheck)
  ['Quizlet','quizlet-inc','EdTech & Language Learning'],['Hebbia','hebbia-ai','AI / ML'],['LiveRamp','liveramp-inc','B2B Data & Identity'],['Marqeta','marqeta-inc','Fintech'],['Maze','mazehq','AI / ML'],['Trace Labs','tracelabs','AI / ML'],['Hammerhead','hammerhead-ai','AI / ML'],  // Added 2026-10-11 (wider slug-variant recheck)
  ['Reservoir Media','Reservoir','Music'],['Fireworks AI','Fireworks','AI / ML'],['Arena (LMArena)','Arena','AI / ML'],['Sesame','Sesame','AI / ML'],  // Added 2026-10-11 (case-sensitive slug recheck)
  // Added 2026-10-11 (Boston-area + startup sweep): identity-checked boards; Boston/Cambridge/Somerville/Framingham employers and early-stage AI/data companies
  ['Liquid AI','liquid-ai','AI / ML'],['Forward Financing','forward financing','Fintech'],['WorkOS','workos'],['Chalk','chalk'],['Axion Ray','axion','AI / ML'],['Counsel Health','counsel','Health & Wellness Tech'],['Jump','jump-app','AI / ML'],['Arcade','arcade-ai','AI / ML'],['Close','close'],  ['Grow Therapy','grow-therapy','Health & Wellness Tech'],['1Password','1password','Cybersecurity'],['ClickUp','clickup'],['Roboflow','roboflow','AI / ML'],['Gorgias','gorgias','E-commerce'],['Unstructured','unstructured','AI / ML'],['Tonic.ai','tonicai','AI / ML'],['Exa','exa','Search & Discovery'],['Vanta','vanta'],['Drata','drata'],['Philo','philo','Entertainment & Streaming'],
  // Added 2026-10-08 (coverage sweep 2): identity-checked boards in music/gaming/sports/edtech/AI-eval/search/data/media; added even without matching roles today
  ['Legora','legora','Legal Tech'],['G2','g2','B2B Data & Identity'],['Amplitude','amplitude','Data & Analytics'],['Cambly','cambly','EdTech & Language Learning'],['Patronus AI','patronus','AI / ML'],['Outschool','outschool','EdTech & Language Learning'],['Genies','genies','Social & Creator Economy'],['Fiddler AI','fiddler-ai','AI / ML'],['TrustLab','trustlab','Trust & Safety'],['Langfuse','langfuse','AI / ML'],['Prodigy Education','prodigy-education','EdTech & Language Learning'],['Anomalo','anomalo','Data & Analytics'],['Bumble','bumble','Social & Creator Economy'],['Deel','deel'],
  // Added 2026-10: sports / sports-data / entertainment-data sweep (identity-verified boards; added even without matching roles today)
  ['GameChanger','gamechanger','Sports'],['Hawk-Eye Innovations','hawkeyeinnovations','Sports'],['Tonal','tonal','Health & Wellness Tech'],['Eight Sleep','eightsleep','Health & Wellness Tech'],['Sleeper','sleeper','Sports'],['Posh','posh','Social & Creator Economy'],['Partiful','partiful','Social & Creator Economy'],['Ampersand','ampersand'],['Wistia','wistia'],['Quantcast','quantcast'],
  // Added 2026-10: gaming sweep (live boards, identity-verified; added even without matching roles today)
  ['Moon Active','moonactive','Gaming'],['Singular','singular','MarTech / AdTech'],['Improbable','improbable','Gaming'],['Sensor Tower','sensor-tower','MarTech / AdTech'],['Inworld AI','inworld-ai','Gaming'],['Fnatic','fnatic','Gaming'],['Modulate','modulate','Gaming'],
  // Added 2026-10 (round 2): big tech/fintech/infra, education, music, AI — identity-verified boards, added even without matching roles today
  ['Crusoe','crusoe'],['Expensify','expensify'],['Oyster','oyster'],['Acorns','acorns'],['Column','column'],['Persona','persona'],['Sardine','sardine'],['Socure','socure'],['Modern Treasury','moderntreasury'],['Docker','docker'],['Confluent','confluent'],['Redis','redis'],['Temporal','temporal'],['Render','render'],['ClickHouse','clickhouse'],['Semgrep','semgrep'],['Socket','socket'],['Decagon','decagon'],['Harvey','harvey'],['Sierra','sierra'],['Attio','attio'],['Headway','headway'],['Hinge Health','hinge-health'],['Vast.ai','vastai','AI / ML'],['RunPod','runpod','AI / ML'],['Physical Intelligence','physicalintelligence','AI / ML'],['Wayve','wayve','AI / ML'],['Deepnote','deepnote','AI / ML'],['Speak','speak','AI / ML'],['Rime','rime','AI / ML'],['Gladia','gladia','AI / ML'],['Sesame','sesame','AI / ML'],
  // Added 2026-10: education / music & audio / insurance / AI / tech sweep (live boards, full-name slug matches; added even without matching roles today)
  ['Preply','preply','EdTech & Language Learning'],['Instructure','instructure','EdTech & Language Learning'],['Docebo','docebo','EdTech & Language Learning'],['Primer','primer','EdTech & Language Learning'],['Cartesia','cartesia','AI / ML'],['Luminary','luminary','Music'],['Lemonade','lemonade'],['Bestow','bestow'],['Branch Insurance','branchinsurance'],['Openly','openly'],['Zego','zego'],['Marshmallow','marshmallow'],['Alan','alan'],['Clark','clark'],['Pinecone','pinecone','AI / ML'],['Weaviate','weaviate','AI / ML'],['LlamaIndex','llamaindex','AI / ML'],['Cognition','cognition','AI / ML'],['Poolside','poolside','AI / ML'],['Aleph Alpha','alephalpha','AI / ML'],['DeepL','deepl','AI / ML'],['Rogo','rogo','AI / ML'],['Abridge','abridge','AI / ML'],['OpenEvidence','openevidence','AI / ML'],['Encord','encord','AI / ML'],['Ambience Healthcare','ambiencehealthcare','AI / ML'],['Reka','reka','AI / ML'],['Gamma','gamma','AI / ML'],['Hedra','hedra','AI / ML'],['Lambda','lambda','AI / ML'],['Baseten','baseten','AI / ML'],['Phrase','phrase','AI / ML'],['Etched','etched','AI / ML'],['Plaid','plaid'],['Zapier','zapier'],['Supabase','supabase'],['Snyk','snyk'],['PostHog','posthog'],['FullStory','fullstory'],['Airbyte','airbyte'],['Datafold','datafold'],['Sentry','sentry'],['Gainsight','gainsight'],['Vitally','vitally'],['Demandbase','demandbase'],['Mutiny','mutiny'],['Quora','quora'],['Thumbtack','thumbtack'],['Angi','angi'],
  // Added 2026-09: AI-data / trust & safety / streaming gap audit (each curl-verified live)
  ['Handshake AI','handshake','AI / ML'],['Surge AI','surge-ai','AI / ML'],['Cinder','cinder','AI / ML'],['Zefr','zefr','AI / ML'],['Assured','assured'],['Playground AI','playground','AI / ML'],['Midjourney','midjourney','AI / ML'],['Luma AI','lumaai','AI / ML'],['Pika','pika','AI / ML'],['Ideogram','ideogram','AI / ML'],['Black Forest Labs','black-forest-labs','AI / ML'],['Epidemic Sound','epidemic-sound','Music'],['Photoroom','photoroom'],['Mapbox','mapbox'],['Morning Consult','morningconsult'],['Output','outputinc','Music'],['Krea','krea','AI / ML'],
  // AI training data / content review — found via real search-history audit
  ['TELUS Digital','telus-digital','AI / ML'],
  ['Mecka','mecka.ai'],
  // LLM-eval-platform space — real, substantial companies, current openings skew engineering
  // (would get excluded by the bare-engineer-title filter anyway) but tracked for when they post
  // non-engineering eval/annotation roles, same reasoning as Klaviyo/TELUS Digital above.
  ['LangChain','langchain','AI / ML'],['Braintrust','braintrust','AI / ML'],
  // Gaming
  ['Supercell','supercell','Gaming'],['NetEase','netease','Gaming'],
  // EdTech & education
  ['ClassDojo','classdojo'],['Brainly','brainly'],  ['Amplify Education','amplify'],      // AI labs & frontier models
  ['OpenAI','openai'],['Character.ai','character'],['Cohere','cohere'],['Mercor','mercor','AI / ML'],
  // Productivity / dev tools
  ['Notion','notion'],['Replit','replit'],
  // Research & insights tools
  ['Dovetail','dovetail'],
  ['Linear','linear'],['Vercel','vercel'],
  // Mission-driven / PBC
    // Fintech / consumer
  ['Mercury','mercury'],['Ramp','ramp'],
  // AI infra / tools
  ['ElevenLabs','elevenlabs'],['LangChain','langchain'],
  // News & media tech
    ['Ground News','groundnews'],  // AI writing / content platforms
  ['Writer','writer','AI / ML'],  // Search & discovery
    // Data catalog / observability (strong fit for data quality background)
  ['Atlan','atlan','Data & Analytics'],['Monte Carlo','montecarlodata'],
  // Consumer / marketplace
    // AI products / search
  ['Perplexity','perplexity'],['Runway','runway'],
  // AI audio / speech
  ['Deepgram','deepgram'],
  // AI infra / observability
    // AI model evaluation & observability
    // Media / creator
  ['Substack','substack'],
  // Culture / arts / books
  ['Artsy','artsy'],
  ['MUBI','MUBI','Film'],
  ['Niantic Spatial','niantic-spatial','Gaming'],
  ['Scribd / Everand','ScribdInc','Publishing'],
  ['Patreon','patreon'],
  // Sports & fitness tech
  ['Strava','strava'],['FloSports','flosports'],['Teamworks','teamworks'],
  // Language learning
  ['Babbel','babbel'],
  // AI music / audio generation
  ['Suno','suno'],  // AI frontier models
  ['Modal','modal'],
  // AI / ML platforms
  ['Anyscale','anyscale'],['Cerebras Systems','cerebras'],['Snowflake','snowflake'],
  // AI / data extras
    // Audio / podcast startups
      // AI music / personalization
    // Productivity / creator tools
  ['Miro','miro'],  ['Mux','mux','Entertainment'],
  // Frontier AI
    // AI annotation / data
    // AI evaluation & data quality startups
    // Search & discovery
  ['Constructor.io','constructor'],
  // Trust & safety
  ['Sift','sift','AI / ML'],  // AI content & video generation
  ['Synthesia','synthesia','AI / ML'],
  // Knowledge management / collaborative docs
    // AI localization quality
    // Annotation / data labeling
    // Fitness / gaming
    // Travel
  ['Hopper','hopper'],
  // Creator economy
    // Music AI / audio startups
      // Gaming / esports data
    // Music data / rights (niche)
      // Music playlist / curation
    // Sports analytics (niche)
      // Podcast / audio niche
  ['Zencastr','zencastr'],
  // Artist services
    // Music hardware
  ];

export let workableSlugs = [
  // Added 2026-10-08 (coverage sweep 3): identity-checked boards (AI data/infra, adtech/measurement, health, creator/social, marketplaces, research orgs)
  ['Phind','phind','AI / ML'],['V7','v7','AI / ML'],['Turo','turo','Travel Tech'],['Mastodon','mastodon','Social & Creator Economy'],['Flipboard','flipboard','Publishing & Media'],
  // Added 2026-10-08 (coverage sweep 2): identity-checked boards in music/gaming/sports/edtech/AI-eval/search/data/media; added even without matching roles today
  ['Songkick','songkick','Music'],['The MLC','mlc','Music'],['Acast','acast','Podcast / Audio'],['Spreaker','spreaker','Podcast / Audio'],['Buzzsprout','buzzsprout','Podcast / Audio'],['Playtika','playtika','Gaming'],['Rovio','rovio','Gaming'],['GOG','gog','Gaming'],['tinyBuild','tinybuild','Gaming'],['Wargaming','wargaming','Gaming'],['CD Projekt','cdprojekt','Gaming'],['Annapurna Interactive','annapurna','Gaming'],['Devolver Digital','devolver','Gaming'],
  // Added 2026-10 (found via the working Workable widget API): edtech with open roles + small music-education companies
  ['Kahoot','kahoot','EdTech & Language Learning'],['Skillshare','skillshare','EdTech & Language Learning'],['Zearn','zearn','EdTech & Language Learning'],['Melodics','melodics','Music'],['Flowkey','flowkey','Music'],['Tonara','tonara','Music'],['ArtistWorks','artistworks','Music'],
  // Music / audio
  ['Focusrite Group','focusrite'],
  ['Kobalt Music','kobalt-music'],
  ['PIRATE Studios','pirate-studios'],
  ['Mixcloud','mixcloud-limited'],
  ['Discogs','discogs-1'],
  ['BMAT Music Innovators','bmat'],
  ['Orfium','orfium'],
  ['AudioStack','audiostack'],
  ['SourceAudio','sourceaudio'],
  ['DISCO','disco'],
  ['Amuse','amuse'],
  ['DICE FM','dice'],
  // Gaming & esports
  ['ESL FACEIT Group','efg'],
  ['BLAST Esports','blast'],
  ['Space Ape Games','space-ape-games'],
  ['Green Man Gaming','green-man-gaming'],
  ['Homa','homa-games'],
  ['Keywords Studios','keywords-intl1'],
  ['Pearl Abyss Europe','pearlabyss-europe'],
  ['Team17 Digital','team-17-digital'],
  ['Stream Hatchet','stream-hatchet'],
  // Sports & media
  ['Two Circles','twocircles'],
  ['Spotlight Sports Group','spotlightsportsgroup'],
  ['Athletes Unlimited','auprosports'],
  // AI / ML
  ['Hugging Face','huggingface'],
  // Entertainment & media
  ['Moonbug Entertainment','moonbug-entertainment'],
  ['Future Publishing','futureplc'],
  ['MediaRadar','mediaradar'],
  ['Pixelogic Media','pixelogicmedia'],
  ['Hello Sunshine','hello-sunshine'],
];
// Workday — enterprise ATS used by major media/entertainment/publishing companies.
// Slug format: [displayName, tenant, board, wdNum?] — wdNum defaults to 5.
// API: POST https://{tenant}.wd{wdNum}.myworkdayjobs.com/wday/cxs/{tenant}/{board}/jobs
export let workdaySlugs = [
  // Added 2026-10-09 (Workday discovery, round 2): finance/data/insurance/biotech employers incl. Boston-area (Fidelity, John Hancock, Moderna, Biogen, Point32Health); each verified with a live job-search call
  ['Fidelity Investments', 'fmr', 'FidelityCareers', 1],['Capital One', 'capitalone', 'Capital_One', 12],['Mastercard', 'mastercard', 'CorporateCareers', 1],['BlackRock', 'blackrock', 'BlackRock_Professional', 1],['Manulife / John Hancock', 'manulife', 'MFCJH_Jobs', 3],['T. Rowe Price', 'troweprice', 'TRowePrice', 5],['eBay', 'ebay', 'apply', 5],['TCGplayer (eBay)', 'ebay', 'TCGPlayer_External_Career', 5],['MassMutual Ascend', 'massmutual', 'MMAscendCareers', 1],['Moderna', 'modernatx', 'M_tx', 1],['Biogen', 'biibhr', 'external', 3],['Tufts Medicine', 'tuftsmedicine', 'Jobs', 1],['Point32Health', 'point32health', 'THP', 5],
  // Added 2026-10-08 (Workday discovery via each company's own job-board URL): data/research/media/info-services employers; every board verified with a live job-search call
  ['Gartner', 'gartner', 'EXT', 5],['Mass General Brigham', 'massgeneralbrigham', 'MGBExternal', 1],['Thomson Reuters', 'thomsonreuters', 'External_Career_Site', 5],['S&P Global', 'spgi', 'SPGI_Careers', 5],['Comcast / NBCUniversal', 'comcast', 'Comcast_Careers', 115],['Elsevier (RELX)', 'relx', 'ElsevierJobs', 3],['Wolters Kluwer', 'wk', 'External', 3],['Equifax', 'equifax', 'External', 5],['TransUnion', 'transunion', 'TransUnion', 5],['FactSet', 'factset', 'FactSetCareers', 108],['Expedia Group', 'expedia', 'search', 108],
  // Added 2026-10-08 (Workday discovery): tenants confirmed by a live job-search call; Boston-area employers + market-research/financial-data companies
  ['Beth Israel Lahey Health', 'bilh', 'External', 1],['Northeastern University', 'northeastern', 'Careers', 1],['Morningstar', 'morningstar', 'morningstar', 5],['PTC', 'ptc', 'ptc', 1],['Wellington Management', 'wellington', 'External', 5],['Brandeis University', 'brandeis', 'Jobs', 5],['Kantar', 'kantar', 'kantar', 3],['Comscore', 'comscore', 'External', 5],['Forrester', 'forrester', 'Careers', 501],['iRobot', 'irobot', 'irobot', 503],
  // Found by reading the apply links behind Phenom-hosted career sites (these use non-standard Workday server numbers)
  ['Bose', 'boseallaboutme', 'Bose_Careers', 503],['NBA', 'nba', 'nbacareers', 108],['Activision', 'xboxgaming', 'External', 1],['Cigna', 'cigna', 'cignacareers', 5],['Humana (CenterWell)', 'humana', 'CenterWell_External_Career_Site', 5],['Humana', 'humana', 'Humana_External_Career_Site', 5],['State Street', 'statestreet', 'Global', 1],
  // Added 2026-10: slugs read directly off the companies' own careers pages (name-guessing had missed them)
  ['GE Vernova', 'gevernova', 'Vernova_ExternalSite', 5],['Nationwide', 'nationwide', 'Nationwide_Career', 1],['The Hartford', 'thehartford', 'Careers_External', 5],['Nike', 'nike', 'nke', 1],
  ['NASCAR', 'nascar', 'nascar', 1],['New Balance', 'newbalance', 'Careers', 1],
  ['Razer', 'razer', 'Careers', 3],
  // Added 2026-10 (round 2): big tech/fintech/infra, education, music, AI — identity-verified boards, added even without matching roles today
  ['Cisco', 'cisco', 'Cisco_Careers', 5],['HP Inc', 'hp', 'ExternalCareerSite', 5],['Intel', 'intel', 'External', 1],['NVIDIA', 'nvidia', 'NVIDIAExternalCareerSite', 5],['PayPal', 'paypal', 'jobs', 1],['Salesforce', 'salesforce', 'External_Career_Site', 12],['Visa', 'visa', 'visa', 5],['Workday', 'workday', 'workday', 5],['Zendesk', 'zendesk', 'zendesk', 1],['Zoom', 'zoom', 'zoom', 5],
  // Insurance / education publishing on Workday (2026-10 sweep; added even without matching roles today)
  ['AIG', 'aig', 'aig', 1],['Allstate', 'allstate', 'Allstate_Careers', 5],['Prudential', 'pru', 'Careers', 5],['Travelers', 'travelers', 'External', 5],['Wiley', 'wiley', 'Wiley_Careers', 1],
  // Added 2026-10: audio/creative/design + T&S gap audit (live boards confirmed; added even without matching roles today)
  ['Autodesk', 'autodesk', 'EXT', 1],['Avid Technology', 'avid', 'avid', 5],['Berklee', 'berklee', 'berkleeCareers', 1],['Harman', 'harman', 'harman', 3],['Logitech', 'logitech', 'logitech', 5],['Sonos', 'sonos', 'sonos', 1],
  // Publishing & journalism
  ['Condé Nast', 'condenast', 'CondeCareers'],              // Vogue, GQ, Wired, New Yorker, Vanity Fair, Pitchfork, Bon Appétit
  ['The New York Times', 'nytimes', 'NYT'],
  ['The Washington Post', 'washpost', 'washingtonpostcareers'],
  ['Dotdash Meredith', 'meredith', 'EXT'],                  // People, EW, Food & Wine, Better Homes & Gardens, Allrecipes
  // Music labels & industry
  ['Universal Music Group', 'umusic', 'UMGUS'],             // Interscope, Republic, Def Jam, Motown, Island, Verve, Blue Note
  ['Warner Music Group', 'wmg', 'WMGUS', 1],               // Atlantic, Warner Records, Elektra, Asylum, Rhino
  ['Sony Music Group', 'sonyglobal', 'SonyGlobalCareers', 1], // Epic, Columbia, Arista, RCA, Sony Music Publishing
  ['iHeartMedia', 'iheartmedia', 'External_iHM'],           // Radio + podcasts (860+ stations)
  ['Recording Academy', 'grammy', 'The_Recording_Academy_Career_Site'], // GRAMMYs, MusiCares
  // Film & TV studios
  ['Warner Bros. Discovery', 'warnerbros', 'global'],       // HBO, CNN, DC, Discovery, HGTV, TLC, Food Network
  ['Disney', 'disney', 'disneycareer'],                     // NatGeo, Marvel, Pixar, Lucasfilm, ABC, ESPN, Disney+, Freeform
  ['Sony Pictures Entertainment', 'spe', 'SonyPicturesEntertainment', 1], // Columbia, TriStar, Sony Classics, Sony Animation
  ['AMC Networks', 'amcn', 'amcnetworks'],                  // AMC, IFC, Sundance, Shudder, BBC America, ALLBLK
  ['A+E Networks', 'aenetworks', 'AE-Careers', 1],         // A&E, History, Lifetime
  ['Starz', 'starz', 'Starz'],
  ['Fox Corporation', 'fox', 'Domestic', 1],               // Fox Entertainment, Tubi, Fox Sports
  // Live events & ticketing
  ['Live Nation', 'livenation', 'LNExternalSite', 503],    // Concerts, venues, festivals
  // Arts & culture institutions
  ['The Metropolitan Museum of Art', 'metmuseum', 'metmuseumcareers'],
  // Public media
  ['GBH (PBS/NPR)', 'publicmedia', 'WGBH_Careers', 1],   // Largest PBS content producer
  ['WNET / PBS Thirteen', 'wnet', 'WNETCareers', 1],      // THIRTEEN, ALL ARTS, NJ PBS
  // Creative tech & platforms
  ['Etsy', 'etsy', 'Etsy_Careers'],                       // Handmade/vintage marketplace for independent creators
  ['Depop', 'etsy', 'Depop_Careers'],                      // Fashion resale / streetwear culture (Etsy subsidiary)
  ['Adobe', 'adobe', 'external_experienced'],              // Photoshop, Premiere, Illustrator, After Effects
  ['Shutterstock', 'shutterstock', 'ShutterstockCareers', 1],
  ['Snap Inc.', 'snapchat', 'snap', 1],                   // Snapchat, AR/Spectacles, creator tools
  // Gaming
  ['SEGA', 'sega', 'SEGA_Careers', 3],
  // Publishing — major book publishers (board names need discovery via slug finder; all 422 until confirmed)
  // ['Penguin Random House', 'prh', 'PRH'],
  // ['Simon & Schuster', 'simonandschuster', 'simonandschustercareers'],
  // ['Scholastic', 'scholastic', 'scholasticcareers'],
  // ['Hachette Book Group', 'hachette', 'HachetteBookGroup'],
  // ['Macmillan Publishers', 'macmillan', 'External'],
];

export let teamtailorSlugs = [
  // Added 2026-11-19 (sweep part 2: found on BambooHR/Rippling/Pinpoint/Teamtailor) - identity-verified from job titles
  ['Storytel','storytel','Publishing & Media'],
  // Added 2026-10-08 (coverage sweep 3): identity-checked boards (AI data/infra, adtech/measurement, health, creator/social, marketplaces, research orgs)
  ['ELSA','elsa','EdTech & Language Learning'],
  // Added 2026-10-08 (coverage sweep 2): identity-checked boards in music/gaming/sports/edtech/AI-eval/search/data/media; added even without matching roles today
  ['Veo Technologies','veo','Sports'],['Praktika','praktika','EdTech & Language Learning'],
  // Added 2026-10: sports / sports-data / entertainment-data sweep (identity-verified boards; added even without matching roles today)
  ['Spiideo','spiideo','Sports'],['Stats Perform','statsperform','Sports'],['Omny','omny'],['Basis Technologies','basistechnologies'],['Adform','adform'],['Seedtag','seedtag'],
  // Added 2026-10: gaming sweep (live boards, identity-verified; added even without matching roles today)
  ['Paradox Interactive','paradox-interactive','Gaming'],['Hadean','hadean','Gaming'],['Team Liquid','teamliquid','Gaming'],
  // Added 2026-10: education / music & audio / insurance / AI / tech sweep (live boards, full-name slug matches; added even without matching roles today)
  ['Busuu','busuu','EdTech & Language Learning'],['Lingokids','lingokids','EdTech & Language Learning'],['Podimo','podimo','Music'],['Endel','endel','Music'],['Kili Technology','kilitechnology','AI / ML'],
  // Added 2026-10: audio/creative/design + T&S gap audit (live boards confirmed; added even without matching roles today)
  ['Roland','roland','Music'],['Soundtrap','soundtrap','Music'],
  ['Deezer','deezer','Music'], // Paris-based; requested explicitly — most roles are on-site France, so few will pass the location filter
]; // EU-native ATS (Scandinavia-heavy) — add via slug finder
// Eightfold-hosted career sites — slug is "careers-host|domain" (see /proxy/eightfold in server.js)
export let eightfoldSlugs = [
  ['Netflix','explore.jobs.netflix.net|netflix.com','Entertainment & Streaming'],
];
// iCIMS portals — slug is the portal host (see /proxy/icims in server.js)
export let icimsSlugs = [
  // Added 2026-10: discovered by probing career-site hosts for this session's company lists (identity-checked)
  ['PowerSchool','careers-powerschool.icims.com','EdTech & Language Learning'],['Applied Systems','careers-appliedsystems.icims.com'],['Audacy','careers-audacy.icims.com','Music'],['Liberty Mutual','careers-libertymutual.icims.com'],['Salem Media','careers-salemmedia.icims.com','Music'],['D\'Addario','careers-daddario.icims.com','Music'],['NYU','careers-nyu.icims.com'],['USTA','careers-usta.icims.com','Sports'],['Harvard','careers-harvard.icims.com'],['RWS','careers-rws.icims.com'],['Imagine Communications','careers-imaginecommunications.icims.com'],
  ['Shure','careershub-shure.icims.com','Music'],
];
// Jibe career sites (iCIMS-owned JSON front end) — slug is the careers host (see /proxy/jibe)
export let jibeSlugs = [
  // Added 2026-10: discovered by probing career-site hosts for this session's company lists (identity-checked)
  ['SiriusXM','careers.siriusxm.com','Music'],['SelectQuote','careers.selectquote.com'],['Principal','careers.principal.com'],['Ellucian','careers.ellucian.com','EdTech & Language Learning'],['DocuSign','careers.docusign.com'],['Cumulus Media','jobs.cumulusmedia.com','Music'],['Garmin','careers.garmin.com'],
  ['State Farm','jobs.statefarm.com'],
];
// SuccessFactors (RMK) career sites — slug is the careers host (see /proxy/successfactors)
export let successfactorsSlugs = [
  ['Lionsgate','jobs.lionsgate.com','Film & TV'],['Paramount','careers.paramount.com','Film & TV'],  // Added 2026-10-11 (found via Chrome look at career pages)
  // Added 2026-10: discovered by probing career-site hosts for this session's company lists (identity-checked)
  ['Aflac','careers.aflac.com'],['Lincoln Financial','jobs.lincolnfinancial.com'],['Erie Insurance','jobs.erieinsurance.com'],['Optimizely','careers.optimizely.com'],['Miniclip','careers.miniclip.com','Gaming'],['Asmodee','careers.asmodee.com','Gaming'],['City Football Group','careers.cityfootballgroup.com','Sports'],['Ferrari','jobs.ferrari.com'],['Irdeto','careers.irdeto.com'],
  ['Dolby','careers.dolby.com','Music'],
  ['Under Armour','careers.underarmour.com','Sports'],
];
// Oracle HCM Candidate Experience — slug is "host|siteCode" (see /proxy/oracle)
export let oracleSlugs = [
  ['Chubb','fa-ewgu-saasfaprod1.fa.ocs.oraclecloud.com|CX_2001'],
];
// Rippling ATS — slug is the board name from ats.rippling.com/{slug}/jobs
export let ripplingSlugs = [
  // Added 2026-11-19 (sweep part 2: found on BambooHR/Rippling/Pinpoint/Teamtailor) - identity-verified from job titles
  ['ThoughtSpot','thoughtspot','Data & Analytics'],
  // Added 2026-10-08 (coverage sweep 2): identity-checked boards in music/gaming/sports/edtech/AI-eval/search/data/media; added even without matching roles today
  ['Therabody','therabody','Sports'],  // Added 2026-10-11 (sports sweep)
  ['Kajabi','kajabi','Social & Creator Economy'],
  ['Hipcamp','join-the-hipcamp-team'],['Create Music Group','createmusicgroup'],['RTS','rts'],['Interplay Learning','interplaylearning'],
  ['SchoolAI','schoolai'],['Partnership on AI','pai-job-board'],['American College of Education','ace'],['Get Engaged Media','get-engaged'],
  ['Accelerant','accelerant'],['Bamboo Health','bamboo-health-careers'],['Malwarebytes','malwarebytes'],['Rippling','rippling'],
  ['Agora','agora'],['ISSA','issa'],['Decisions','decisions'],['ComboCurve','combocurve'],['CommandLink','commandlink'],
  ['Obie','obie'],['Teifi Digital','teifi-digital'],['Evotix','evotix-limited'],['Hunter Strategy','hunterstrategy'],
  ['Lead Surge','leadsurge'],['Stellaromics','stellaromics-inc'],
];
// Gem job boards — slug is the board id from jobs.gem.com/{slug}
export let gemSlugs = [
  // Added 2026-10-08 (coverage sweep 3): identity-checked boards (AI data/infra, adtech/measurement, health, creator/social, marketplaces, research orgs)
  ['Linktree','linktree','Social & Creator Economy'],['Bluesky','bluesky','Social & Creator Economy'],['Retool','retool'],['Groq','groq','AI / ML'],
  // Added 2026-10-08 (coverage sweep 2): identity-checked boards in music/gaming/sports/edtech/AI-eval/search/data/media; added even without matching roles today
  ['Fireflies.ai','fireflies','AI / ML'],['Bigeye','bigeye','Data & Analytics'],
  ['Fetch','fetch'],['Littlebird','littlebird'],['Luna Jay Health','lunajoy'],['Bilt','bilt'],['Gem','gem'],['Greenlite AI','greenlite-ai'],
  ['Keye','keye-co'],['Paces','paces'],['PromptQL','promptql'],['Spotnana','spotnana'],['Felix','felix'],['Luma Labs','lumalabs-ai'],
  ['Transluce','transluce'],['Index Exchange','index-exchange'],['Perceptyx','perceptyx'],['Plix AI','plixai'],['Rivia','rivia'],
  ['Quo','quo'],['nClusion','nclusion'],
];
// JazzHR — slug is the subdomain: {slug}.applytojob.com
export let jazzhrSlugs = [
  // Added 2026-12-18 (platform sweep): identity-checked from job titles on each board
  ['Storyteller','storyteller','Sports'],['Digital Infuzion','digitalinfuzion','Health & Wellness Tech'],
  ['FINRA Regulation','finraregulationinc','Financial Data'],['Holafly','holafly'],
];
// UKG Pro Recruiting — slug is "TENANT/BOARD-GUID" from recruiting.ultipro.com/{TENANT}/JobBoard/{GUID}
export let ukgSlugs = [
  // Added 2026-12-18 (platform sweep): identity-checked from job titles on each board
];
// Pinpoint — slug is the subdomain: {slug}.pinpointhq.com
export let pinpointSlugs = [
  // Added 2026-11-19 (sweep part 2: found on BambooHR/Rippling/Pinpoint/Teamtailor) - identity-verified from job titles
  ['Savanta','savanta','Market Research'],
  // Added 2026-10-08 (coverage sweep 3): identity-checked boards (AI data/infra, adtech/measurement, health, creator/social, marketplaces, research orgs)
  ['JW Player','jwplayer','Entertainment & Streaming'],['LXT','lxt','AI / ML'],
  // Added 2026-10-08 (coverage sweep 2): identity-checked boards in music/gaming/sports/edtech/AI-eval/search/data/media; added even without matching roles today
  ['Productsup','productsup','Marketplace & Catalog'],['Lingoda','lingoda','EdTech & Language Learning'],['HarperCollins','harpercollins','Publishing & Media'],
  ['Digital Science','digitalscience'],['Arkatechture','arkatechture'],['CFRA Research','cfra'],['Her Campus Media','hercampusmedia'],
  ['AppQuantum','appquantum'],
];
export let recruiteeSlugs  = []; // EU-native ATS — add via slug finder

// Personio — European ATS. 3rd element is domain TLD: 'com' → personio.com, else → personio.de
export let personiSlugs = [
  // Added 2026-10: education / music & audio / insurance / AI / tech sweep (live boards, full-name slug matches; added even without matching roles today)
  ['Skoove','skoove'],
  // Music / audio tech
  ['UJAM Music Technology','ujam','com'],
  ['Steinberg Media Technologies','steinberg'],
  ['Ableton AG','abletonag'],
  ['iMusician Digital','imusician-digital'],
  ['iGroove AG','igroove','com'],
  // Gaming & esports
  ['Bigpoint GmbH','bigpoint'],
  ['Altagram GmbH','altagramgroup'],
  ['Aesir Interactive','aesir'],
  ['exmox GmbH','exmox-gmbh','com'],
  // Sports & media
  ['Dyn Media GmbH','dyn-media-gmbh'],
  ['DFB German Football Association','dfb'],
  // Podcast & audio
  ['Goalhanger Podcasts','goalhanger','com'],
  // Entertainment & streaming
  ['LEONINE Studios','leonine'],
  ['ZDF Digital','zdf-digital'],
  ['ZDF Sparks','zdf-sparks'],
  // Publishing & media
  ['OMR / Ramp106','ramp106-gmbh'],
  ['Media Pioneer','media-pioneer-publishing-ag'],
  ['Table Media GmbH','tablemedia'],
  // AI / ML / data
  ['Merantix AG','merantix'],
  ['super.AI','super-ai'],
  ['OMMAX GmbH','ommax'],
  ['appliedAI Initiative','appliedai'],
  // Search & discovery / analytics
  ['FactFinder / Omikron','fact-finder','com'],
  ['KNIME AG','knime'],
  ['UXCam','uxcam','com'],
  ['adsquare GmbH','adsquare'],
  // Consumer tech & marketplaces
  ['Chrono24','chrono24'],
  ['Westwing Group','westwing'],
  ['Fairphone','fairphone','com'],
  ['Wire Germany','wire-1'],
  // EdTech
  ['Studyflix GmbH','studyflix-gmbh'],
  ['StudySmarter','studysmarter'],
  ['meinUnterricht','meinunterricht'],
];

// SmartRecruiters — company ID is the slug used in jobs.smartrecruiters.com/{companyId}/...
// Add companies via the slug finder UI (test URLs like jobs.smartrecruiters.com/Klarna/...)
export let srSlugs = [
  // Added 2026-11-19 (coverage sweep: AI eval/data, analytics tools, market research, sports tech) - identity-verified from job titles
  ['NielsenIQ','nielseniq','Market Research'],
  ['HoYoverse (SR)','HoYoverse','Gaming'],['Clerky (SR)','Clerky'],
  ['Believe','Believe','Music'],  // Added 2026-10-11 (music/entertainment recheck)
  ['Kitman Labs (SR)','kitmanlabs','Sports'],['Diamond Kinetics','diamondkineticsinc','Sports'],['Coros','Coros','Sports'],  // Added 2026-10-11 (sports recheck)
  ['Kaltura','kalturainc','Entertainment & Streaming'],  // Added 2026-10-11 (wider slug-variant recheck)
  // Added 2026-10-08 (coverage sweep 3): identity-checked boards (AI data/infra, adtech/measurement, health, creator/social, marketplaces, research orgs)
  ['Fiverr','fiverr'],['Dailymotion','dailymotion','Entertainment & Streaming'],
  // Added 2026-10-08 (coverage sweep 2): identity-checked boards in music/gaming/sports/edtech/AI-eval/search/data/media; added even without matching roles today
  ['italki','italki','EdTech & Language Learning'],
  // Added 2026-10: sports / sports-data / entertainment-data sweep (identity-verified boards; added even without matching roles today)
  ['Sportradar','sportradar'],
  // Added 2026-10: gaming sweep (live boards, identity-verified; added even without matching roles today)
  ['People Can Fly','peoplecanfly'],['Gameloft','gameloft'],['Elgato','elgato'],
  // Added 2026-10 (round 2): big tech/fintech/infra, education, music, AI — identity-verified boards, added even without matching roles today
  ['Wise','wise'],['ServiceNow','servicenow'],['Live Nation Entertainment','livenationentertainment'],['TransPerfect','transperfect'],
  // Added 2026-10: education / music & audio / insurance / AI / tech sweep (live boards, full-name slug matches; added even without matching roles today)
  ['Unacademy','unacademy'],['Devoted Health','devotedhealth'],['Vouch','vouch'],['Markel','markel'],['CloudFactory','cloudfactory'],['Securiti','securiti'],['Freshworks','freshworks'],['BigCommerce','bigcommerce'],
  // Added 2026-10: audio/creative/design + T&S gap audit (live boards confirmed; added even without matching roles today)
  ['Canva', 'canva'],
  // Sports / entertainment streaming
  ['DAZN', 'DAZN'],
  // Consumer / fintech
  ['Klarna', 'KlarnaBank'],
  // Creator tools / design
  ['Mural', 'MURAL'],
  // Marketplaces
  ['GetYourGuide', 'GetYourGuide'],
  // Note: SmartRecruiters' postings API returns an identical {"totalFound":0} shape for both a
  // real company with zero current openings AND a company ID that doesn't exist at all — there's
  // no way to distinguish them from the API response alone. Only IDs confirmed via a nonzero
  // totalFound (i.e. an actual posting was returned) are added below; everything else tested came
  // back empty/unverifiable and was left out rather than guessed.
  // AI data/annotation — strong fit for LLM eval / content-quality background
  ['Appen', 'Appen'],
  // E-commerce catalog quality
  ['Wayfair', 'Wayfair'],
];

// BambooHR — popular with mid-size companies. Public embed at {slug}.bamboohr.com/jobs/embed2.php
// Slug is the company's BambooHR subdomain. Use slug finder to discover more.
// BambooHR public embed requires the company to enable public job listing in their settings.
// Only add slugs confirmed to return jobs at {slug}.bamboohr.com/jobs/embed2.php.
// Use the slug finder to discover new ones — most guesses will return empty.
// A real (even currently-zero-openings) board returns a "BambooHR-ATS-board" div with a
// "no open positions" message; a nonexistent slug returns a fully empty body — these are
// distinguishable, unlike SmartRecruiters, so zero-opening boards below are still confirmed-real.
export let bamboohrSlugs = [
  // Added 2026-11-19 (sweep part 2: found on BambooHR/Rippling/Pinpoint/Teamtailor) - identity-verified from job titles
  ['Holistic AI','holisticai'],['Songtradr','songtradr'],['Beatport','beatport'],['Letterboxd','letterboxd'],
  // Added 2026-10: education / music & audio / insurance / AI / tech sweep (live boards, full-name slug matches; added even without matching roles today)
  ['Moises','moises'],['Smule','smule'],['Beehiiv','beehiiv'],['Scribd','scribd'],['Particle','particle'],
  ['Concord Music Group','concord'],  // confirmed working
  // Music / audio tools
  ['BandLab','bandlab'],
  ['Podcastle','podcastle'],
  ['LANDR','landr'],
  ['Audoo','audoo'],
  ['Linkfire','linkfire'],
  // Gaming
  ['AccelByte','accelbyte'],
  ['iam8bit','iam8bit'],
  ['Turtle Rock Studios','turtlerock'],
  ['PLAYSTUDIOS','playstudios'],
  // Add more via slug finder — verify before adding to avoid empty scan requests
];

// Breezy HR — popular with startups and mid-size companies. Public board at {slug}.breezy.hr/p
// Proxy uses redirect:manual — any redirect from /p means the board is dead (returns 404).
// Only add slugs confirmed to return a 200 at {slug}.breezy.hr/p. Use slug finder to discover.
// Tested ~110 candidate company names across music/gaming/e-commerce/adtech/edtech/civic-tech —
// zero confirmed Breezy HR boards found. Left empty rather than guess; the app's existing
// auto-discovery (mines aggregator/AI-search result URLs for *.breezy.hr links at scan time) will
// pick these up organically as they surface, which is a better source than blind guessing here.
export let breezyhrSlugs = [
  // Add via slug finder — verify before adding
];

// Industry filter groups — map industry label to company display names present in slug arrays.
// At scan time, if a filter is active, only slugs whose display name appears in the group are fetched.
// "All" (default) means no filtering — all slugs are scanned.
export const INDUSTRY_GROUPS = {
  'Music & Audio': [
    'Voicemod','Simply (Simply Piano)','Believe',
    'Reservoir Media',
    'Songkick','SoundExchange','The MLC','Acast','Spreaker','Buzzsprout','Pocket FM','Podimo',
    'SoundCloud','Splice','DistroKid','Genius','Vevo','Musixmatch','UnitedMasters',
    'iHeartMedia','Recording Academy','Universal Music Group','Warner Music Group','Sony Music Group',
    'Yousician','Native Instruments','Fender','Rockbot','FUGA','Luminate',
    'AudioStack','BMAT Music Innovators','Kobalt Music','Mixcloud','DICE FM',
    'Discogs','Orfium','PIRATE Studios','SourceAudio','DISCO','Amuse',
    'Community.com','Suno','ElevenLabs','Deepgram',
    'Focusrite Group','UJAM Music Technology','Steinberg Media Technologies',
    'Ableton AG','iMusician Digital','iGroove AG','tonies GmbH',
    'SeatGeek','AXS','Live Nation','Live Nation Germany',
    'SoundHound AI','CD Baby','Audiomack','Beatport','Descript',
    'TuneCore','Bandsintown','iZotope','Downtown Music Holdings','Concord Music Group',
  
    'Bose',
    'Shure','Dolby','Audacy','D\'Addario','Salem Media','Taylor Guitars','Cumulus Media','SiriusXM',],
  'Gaming': [
    'HoYoverse (Ashby)','HoYoverse (SR)',
    '829 Studios',
    'Krafton','Larian Studios','Behaviour Interactive','Peak Games','Digital Extremes','Rovio','Playtika','CD Projekt','Devolver Digital','tinyBuild','Wargaming','GOG','Annapurna Interactive','Chartboost','Beamable','Ready Player Me','Moloco','Genies',
    'Discord','Twitch','Roblox','Fandom','Crunchyroll','Bungie','Scopely','Riot Games',
    'SEGA','Epic Games','Niantic Spatial','Kabam','Jam City','Wildlife Studios','Cloud9',
    'ESL FACEIT Group','BLAST Esports','OverActive Media','Space Ape Games',
    'Green Man Gaming','Homa','Keywords Studios','Pearl Abyss Europe','Team17 Digital',
    'Stream Hatchet','Bigpoint GmbH','welevel','Altagram GmbH','Aesir Interactive',
    'Freaks 4U Gaming','exmox GmbH',
  
    'Nintendo','Gearbox','Paradox Interactive','Naughty Dog','Crystal Dynamics','People Can Fly','Firaxis','Housemarque','Bandai Namco','Skybox Labs','Moon Active','Dream Games','Gameloft','Wooga','Tripledot Studios','AppLovin','Liftoff','Singular','Improbable','Easybrain','Hadean','Sensor Tower','Inworld AI','AppsFlyer','Elgato','Fnatic','Team Liquid','Rumble','Modulate','Hasbro','Exploding Kittens','Razer',
    'Sony Interactive Entertainment','PlayStation Global','Firesprite','Haven Interactive Studios','Polyphony Digital',
    'Activision',
    'Asmodee','Miniclip',],
  'Film & TV': [
    'Lionsgate','Paramount',
    'Skydance','Restream',
    'Philo','JW Player','Dailymotion','Storyblocks',
    'A24','MUBI','Warner Bros. Discovery','Disney','Sony Pictures Entertainment',
    'AMC Networks','A+E Networks','Starz','Fox Corporation','Moonbug Entertainment',
    'Hello Sunshine','Mux','LEONINE Studios','ZDF Digital','ZDF Sparks',
    'Pixelogic Media','Neon','Participant Media','Bleecker Street Media',
    'Tastemade','Vimeo','Wistia','Story Kitchen',
  ],
  'Publishing & News': [
    'Inkitt',
    'Hearst','Medium','HarperCollins','Flipboard',
    'Vox Media','BuzzFeed','Axios','Penske Media Corp','Forbes','ProPublica',
    'Business Insider','Morning Brew','Medium','Scribd / Everand','Future Publishing',
    'The New York Times','The Washington Post','Dotdash Meredith','Condé Nast',
    'Ground News','Substack','Table Media GmbH','OMR / Ramp106','Media Pioneer',
    'Penguin Random House','Simon & Schuster','Scholastic','Hachette Book Group',
    'Macmillan Publishers','Chronicle Books','Rodale Press','Deadline Hollywood',
    'Complex Networks','The Ringer','The Daily Beast','Defector Media',
  ],
  'Sports': [
    'Veo Technologies','On Running',
    'DAZN','WHOOP','The Athletic','AllTrails','Peloton','ClassPass','Strava',
    'FloSports','Teamworks','SeatGeek','AXS','Hudl','MLB / Major League Baseball',
    'Catapult Sports','Genius Sports','Two Circles','Kitman Labs','Spotlight Sports Group',
    'Athletes Unlimited','Ladder','Jomboy Media','Kitman Labs (Lever)','Dyn Media GmbH','DFB German Football Association',
    'Goalhanger Podcasts','Overtime','NBC Sports',
  
    'GameChanger','Spiideo','Sportradar','LeagueApps','TeamSnap','Hawk-Eye Innovations','Stats Perform','Kinexon','Zwift','Tonal','Eight Sleep','Octagon','On Location','Sphere Entertainment','Barstool Sports','Dude Perfect','SB Nation','Sleeper','Fanatics Collectibles','Posh','Partiful','NASCAR','New Balance',
    'NFL',
    'NBA',
    'Under Armour','USTA','City Football Group','Sportfive','Hydrow','Brooks Running','WHOOP (Ashby)','STATSports','Kitman Labs (SR)','Diamond Kinetics','Coros','Therabody','Excel Sports Management',],
  'AI & Tech': [
    'Hebbia','Maze','Trace Labs','Hammerhead',
    'Fireworks AI','Arena (LMArena)','Sesame',
    'Patronus AI','Fiddler AI','Langfuse','HiddenLayer','Mistral AI','Inflection AI','Speechmatics','Groq','Lightning AI','Roboflow','Unstructured','Tonic.ai','Phind','V7','LXT','Algolia','Bloomreach','Vectara','Chroma','Tavily','Exa','Fireflies.ai','AlphaSense','Phrase',
    'OpenAI','Anthropic','Perplexity','Character.ai','Cohere','ElevenLabs','LangChain',
    'Scale AI','Appen','Sift','Labelbox','Snorkel AI','Runway','Synthesia','Writer',
    'Atlan','Monte Carlo','Constructor.io','Modal','Anyscale','Cerebras Systems','Snowflake',
    'Datadog','Mixpanel','Amplitude','Databricks','Fivetran','Pendo','Collibra',
    'Elastic','Yext','Hugging Face','super.AI','Merantix AG','appliedAI Initiative',
    'Galileo','Deepgram',
    'Sama','Haize Labs','Arthur AI','Sigma Computing','Holistic AI','ThoughtSpot','Savanta','Metabase','Hex','Hightouch','Cint','NielsenIQ',
  ],
  'Arts & Culture': [
    'A24','Artsy','SFMOMA','David Zwirner Gallery','Sotheby\'s','Kickstarter',
    'The Metropolitan Museum of Art','Wikimedia Foundation',
    'Mighty Networks','Eventbrite','Meetup',
  ],
};
