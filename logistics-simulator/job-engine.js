/* =========================================================================
   PHASE 1 — JOB / SHIPMENT MASTER ENGINE
   =========================================================================
   Adds a central "Logistics Job / Shipment File" entity that becomes the
   source-of-truth transaction context for every document a student fills
   in, sitting ON TOP of the existing document-to-document transaction
   context already built in workflow-rules.js (skGetTransactionContext).

   This file is purely additive:
     - No existing function signature in engine.js / workflow-rules.js /
       documents-data.js changes.
     - Nothing here is required for the pre-Phase-1 simulator (no job
       created) to keep working exactly as it did before — skGetJobContext()
       simply returns {} until a student creates a Job.
     - Everything is scoped per student (localStorage, same pattern as
       skGetAllProgress in auth.js), so lab computers still don't need a
       shared backend for this phase.

   WHAT THIS PHASE DOES NOT DO YET (later phases, per the master prompt):
     - No scenario templates (Phase 5) — the student fills the Job form
       themselves for now.
     - No cross-document mismatch warnings (Phase 3) — if a student edits a
       job-sourced value inside a document, that correction is NOT currently
       propagated back into the shared Job Master or flagged as a mismatch.
       This is a deliberate Phase-1 simplification: the Job Master is the
       single source of truth and documents consume/verify it, they don't
       yet feed corrections back upstream. Flagging for domain review before
       Phase 3, as instructed.
     - No scoring/audit/instructor dashboard hooks (Phases 6/7).
   ========================================================================= */

const SKELORA_JOB_PREFIX = "skelora_job_v1_";
const SKELORA_JOB_SEQ_PREFIX = "skelora_job_seq_v1_";

/* Port & vessel reference data for the searchable dropdowns on the Job
   Master form (Port of Loading, Port of Discharge, Vessel Name). Each
   port carries a "sea" or "air" type so the dropdown can automatically
   show the right kind of port for the selected Shipment Mode (Sea
   Export/Import -> seaports, Air Export/Import -> airports) without
   needing a separate "port type" field of its own. */
const INDIA_LOADING_PORTS = [
  {name:"Nhava Sheva (JNPT), Mumbai", type:"sea"},
  {name:"Mumbai Port", type:"sea"},
  {name:"Mundra Port, Gujarat", type:"sea"},
  {name:"Kandla Port (Deendayal), Gujarat", type:"sea"},
  {name:"Chennai Port, Tamil Nadu", type:"sea"},
  {name:"Ennore Port (Kamarajar), Tamil Nadu", type:"sea"},
  {name:"Tuticorin Port (V.O. Chidambaranar), Tamil Nadu", type:"sea"},
  {name:"Cochin Port (Kochi), Kerala", type:"sea"},
  {name:"Vizhinjam Port, Kerala", type:"sea"},
  {name:"Visakhapatnam Port, Andhra Pradesh", type:"sea"},
  {name:"Krishnapatnam Port, Andhra Pradesh", type:"sea"},
  {name:"Kolkata Port (Haldia), West Bengal", type:"sea"},
  {name:"Paradip Port, Odisha", type:"sea"},
  {name:"New Mangalore Port, Karnataka", type:"sea"},
  {name:"Mumbai (BOM) Airport", type:"air"},
  {name:"Delhi (DEL) Airport", type:"air"},
  {name:"Chennai (MAA) Airport", type:"air"},
  {name:"Bengaluru (BLR) Airport", type:"air"},
  {name:"Kochi (COK) Airport", type:"air"},
  {name:"Hyderabad (HYD) Airport", type:"air"},
  {name:"Ahmedabad (AMD) Airport", type:"air"},
  {name:"Kolkata (CCU) Airport", type:"air"},
  {name:"Pipavav Port, Gujarat", type:"sea"},
  {name:"Hazira Port, Gujarat", type:"sea"},
  {name:"Dahej Port, Gujarat", type:"sea"},
  {name:"Mormugao Port, Goa", type:"sea"},
  {name:"Kakinada Port, Andhra Pradesh", type:"sea"},
  {name:"Gangavaram Port, Andhra Pradesh", type:"sea"},
  {name:"Kattupalli Port, Tamil Nadu", type:"sea"},
  {name:"Goa (GOI) Airport", type:"air"},
  {name:"Pune (PNQ) Airport", type:"air"},
  {name:"Jaipur (JAI) Airport", type:"air"},
  {name:"Thiruvananthapuram (TRV) Airport", type:"air"},
  {name:"Kozhikode (CCJ) Airport", type:"air"},
  {name:"Coimbatore (CJB) Airport", type:"air"},
  {name:"Haldia Port, West Bengal", type:"sea"},
  {name:"Sikka Port, Gujarat", type:"sea"},
  {name:"Navlakhi Port, Gujarat", type:"sea"},
  {name:"Bhavnagar Port, Gujarat", type:"sea"},
  {name:"Karaikal Port, Puducherry", type:"sea"},
  {name:"Pondicherry Port, Puducherry", type:"sea"},
  {name:"Beypore Port, Kerala", type:"sea"},
  {name:"Lucknow (LKO) Airport", type:"air"},
  {name:"Amritsar (ATQ) Airport", type:"air"},
  {name:"Nagpur (NAG) Airport", type:"air"},
  {name:"Indore (IDR) Airport", type:"air"},
  {name:"Mangaluru (IXE) Airport", type:"air"},
  {name:"Visakhapatnam (VTZ) Airport", type:"air"},
  {name:"Bhubaneswar (BBI) Airport", type:"air"},
  {name:"Guwahati (GAU) Airport", type:"air"},
  {name:"Varanasi (VNS) Airport", type:"air"},
  {name:"Chandigarh (IXC) Airport", type:"air"},
  {name:"Srinagar (SXR) Airport", type:"air"},
  {name:"Tiruchirappalli (TRZ) Airport", type:"air"},
  {name:"Madurai (IXM) Airport", type:"air"},
  {name:"Surat (STV) Airport", type:"air"},
  {name:"Kannur (CNN) Airport", type:"air"}
];
const DISCHARGE_PORTS_BY_COUNTRY = {
  "UAE": [
    {name:"Jebel Ali Port, Dubai", type:"sea"}, {name:"Port Rashid, Dubai", type:"sea"},
    {name:"Khalifa Port, Abu Dhabi", type:"sea"}, {name:"Port Khalid, Sharjah", type:"sea"},
    {name:"Dubai (DXB) Airport", type:"air"}, {name:"Abu Dhabi (AUH) Airport", type:"air"},
    {name:"Port of Fujairah", type:"sea"},
    {name:"Saqr Port, Ras Al Khaimah", type:"sea"},
    {name:"Sharjah (SHJ) Airport", type:"air"},
    {name:"Mina Zayed, Abu Dhabi", type:"sea"},
    {name:"Ajman Port", type:"sea"},
    {name:"Al Maktoum (DWC) Airport", type:"air"}
  ],
  "Sri Lanka": [
    {name:"Port of Colombo", type:"sea"}, {name:"Hambantota Port", type:"sea"},
    {name:"Colombo (CMB) Airport", type:"air"},
    {name:"Trincomalee Port", type:"sea"},
    {name:"Galle Port", type:"sea"}
  ],
  "Singapore": [
    {name:"Port of Singapore (PSA)", type:"sea"}, {name:"Jurong Port", type:"sea"},
    {name:"Singapore Changi (SIN) Airport", type:"air"},
    {name:"Tuas Port", type:"sea"}
  ],
  "China": [
    {name:"Port of Shanghai", type:"sea"}, {name:"Port of Shenzhen", type:"sea"},
    {name:"Ningbo-Zhoushan Port", type:"sea"}, {name:"Port of Guangzhou", type:"sea"},
    {name:"Port of Qingdao", type:"sea"}, {name:"Port of Tianjin", type:"sea"},
    {name:"Shanghai Pudong (PVG) Airport", type:"air"}, {name:"Guangzhou (CAN) Airport", type:"air"},
    {name:"Port of Xiamen", type:"sea"},
    {name:"Port of Dalian", type:"sea"},
    {name:"Beijing Capital (PEK) Airport", type:"air"},
    {name:"Shenzhen Bao'an (SZX) Airport", type:"air"},
    {name:"Port of Lianyungang", type:"sea"},
    {name:"Port of Yantian, Shenzhen", type:"sea"},
    {name:"Port of Nansha, Guangzhou", type:"sea"},
    {name:"Port of Fuzhou", type:"sea"},
    {name:"Chengdu Shuangliu (CTU) Airport", type:"air"},
    {name:"Shanghai Hongqiao (SHA) Airport", type:"air"}
  ],
  "USA": [
    {name:"Port of Los Angeles", type:"sea"}, {name:"Port of Long Beach", type:"sea"},
    {name:"Port of New York/New Jersey", type:"sea"}, {name:"Port of Savannah", type:"sea"},
    {name:"Port of Houston", type:"sea"}, {name:"Port of Oakland", type:"sea"},
    {name:"New York (JFK) Airport", type:"air"}, {name:"Los Angeles (LAX) Airport", type:"air"},
    {name:"Port of Seattle", type:"sea"},
    {name:"Port of Charleston", type:"sea"},
    {name:"Port of Baltimore", type:"sea"},
    {name:"Chicago O'Hare (ORD) Airport", type:"air"},
    {name:"Atlanta (ATL) Airport", type:"air"},
    {name:"Port of Miami", type:"sea"},
    {name:"Port of Norfolk", type:"sea"},
    {name:"Port of Tacoma", type:"sea"},
    {name:"Port of New Orleans", type:"sea"},
    {name:"Port of Jacksonville", type:"sea"},
    {name:"Miami (MIA) Airport", type:"air"},
    {name:"Dallas/Fort Worth (DFW) Airport", type:"air"},
    {name:"San Francisco (SFO) Airport", type:"air"}
  ],
  "Egypt": [
    {name:"Port Said", type:"sea"}, {name:"Port of Alexandria", type:"sea"},
    {name:"Damietta Port", type:"sea"}, {name:"Cairo (CAI) Airport", type:"air"},
    {name:"Ain Sokhna Port", type:"sea"},
    {name:"Port of Suez", type:"sea"},
    {name:"Alexandria Borg El Arab (HBE) Airport", type:"air"}
  ],
  "Germany": [
    {name:"Port of Hamburg", type:"sea"}, {name:"Port of Bremerhaven", type:"sea"},
    {name:"Frankfurt (FRA) Airport", type:"air"},
    {name:"Port of Bremen", type:"sea"},
    {name:"Munich (MUC) Airport", type:"air"},
    {name:"Port of Wilhelmshaven", type:"sea"},
    {name:"Port of Lubeck", type:"sea"},
    {name:"Hamburg (HAM) Airport", type:"air"},
    {name:"Leipzig/Halle (LEJ) Airport", type:"air"},
    {name:"Cologne Bonn (CGN) Airport", type:"air"}
  ],
  "UK": [
    {name:"Port of Felixstowe", type:"sea"}, {name:"Port of Southampton", type:"sea"},
    {name:"Port of London Tilbury", type:"sea"}, {name:"London Heathrow (LHR) Airport", type:"air"},
    {name:"Port of Liverpool", type:"sea"},
    {name:"Manchester (MAN) Airport", type:"air"},
    {name:"London Gateway Port", type:"sea"},
    {name:"Port of Immingham", type:"sea"},
    {name:"Birmingham (BHX) Airport", type:"air"},
    {name:"East Midlands (EMA) Airport", type:"air"},
    {name:"London Stansted (STN) Airport", type:"air"}
  ],
  "France": [
    {name:"Port of Le Havre", type:"sea"}, {name:"Port of Marseille-Fos", type:"sea"},
    {name:"Paris Charles de Gaulle (CDG) Airport", type:"air"},
    {name:"Port of Dunkirk", type:"sea"},
    {name:"Lyon Saint-Exupery (LYS) Airport", type:"air"},
    {name:"Port of Rouen", type:"sea"},
    {name:"Port of Nantes Saint-Nazaire", type:"sea"},
    {name:"Marseille Provence (MRS) Airport", type:"air"}
  ],
  "Spain": [
    {name:"Port of Valencia", type:"sea"}, {name:"Port of Barcelona", type:"sea"},
    {name:"Port of Algeciras", type:"sea"}, {name:"Madrid-Barajas (MAD) Airport", type:"air"},
    {name:"Port of Bilbao", type:"sea"},
    {name:"Barcelona El Prat (BCN) Airport", type:"air"},
    {name:"Port of Las Palmas", type:"sea"},
    {name:"Port of Tarragona", type:"sea"},
    {name:"Port of Vigo", type:"sea"}
  ],
  "Argentina": [
    {name:"Port of Buenos Aires", type:"sea"}, {name:"Port of Rosario", type:"sea"},
    {name:"Buenos Aires Ezeiza (EZE) Airport", type:"air"},
    {name:"Bahia Blanca Port", type:"sea"}
  ],
  "Brazil": [
    {name:"Port of Santos", type:"sea"}, {name:"Port of Rio de Janeiro", type:"sea"},
    {name:"Port of Paranaguá", type:"sea"}, {name:"São Paulo Guarulhos (GRU) Airport", type:"air"},
    {name:"Port of Itajai", type:"sea"},
    {name:"Port of Salvador", type:"sea"},
    {name:"Port of Suape", type:"sea"},
    {name:"Port of Pecem", type:"sea"},
    {name:"Port of Itaguai (Sepetiba)", type:"sea"},
    {name:"Rio de Janeiro Galeao (GIG) Airport", type:"air"},
    {name:"Campinas Viracopos (VCP) Airport", type:"air"}
  ],
  "Japan": [
    {name:"Port of Yokohama", type:"sea"}, {name:"Port of Tokyo", type:"sea"},
    {name:"Port of Kobe", type:"sea"}, {name:"Port of Nagoya", type:"sea"}, {name:"Port of Osaka", type:"sea"},
    {name:"Tokyo Narita (NRT) Airport", type:"air"}, {name:"Osaka Kansai (KIX) Airport", type:"air"},
    {name:"Port of Hakata, Fukuoka", type:"sea"},
    {name:"Port of Chiba", type:"sea"},
    {name:"Port of Kawasaki", type:"sea"},
    {name:"Port of Hiroshima", type:"sea"},
    {name:"Port of Moji (Kitakyushu)", type:"sea"},
    {name:"Tokyo Haneda (HND) Airport", type:"air"},
    {name:"Nagoya Chubu (NGO) Airport", type:"air"}
  ],
  "South Korea": [
    {name:"Port of Busan", type:"sea"}, {name:"Port of Incheon", type:"sea"},
    {name:"Seoul Incheon (ICN) Airport", type:"air"},
    {name:"Port of Gwangyang", type:"sea"},
    {name:"Port of Ulsan", type:"sea"},
    {name:"Port of Pyeongtaek", type:"sea"},
    {name:"Seoul Gimpo (GMP) Airport", type:"air"},
    {name:"Busan Gimhae (PUS) Airport", type:"air"}
  ],
  "Vietnam": [
    {name:"Port of Ho Chi Minh (Cat Lai)", type:"sea"}, {name:"Port of Hai Phong", type:"sea"},
    {name:"Ho Chi Minh Tan Son Nhat (SGN) Airport", type:"air"},
    {name:"Port of Da Nang", type:"sea"},
    {name:"Hanoi Noi Bai (HAN) Airport", type:"air"},
    {name:"Port of Cai Mep, Vung Tau", type:"sea"},
    {name:"Port of Quy Nhon", type:"sea"}
  ],
  "Thailand": [
    {name:"Laem Chabang Port", type:"sea"}, {name:"Port of Bangkok (Khlong Toei)", type:"sea"},
    {name:"Bangkok Suvarnabhumi (BKK) Airport", type:"air"},
    {name:"Map Ta Phut Port", type:"sea"},
    {name:"Songkhla Port", type:"sea"},
    {name:"Bangkok Don Mueang (DMK) Airport", type:"air"},
    {name:"Phuket (HKT) Airport", type:"air"}
  ],
  "Malaysia": [
    {name:"Port Klang", type:"sea"}, {name:"Port of Tanjung Pelepas", type:"sea"},
    {name:"Kuala Lumpur (KUL) Airport", type:"air"},
    {name:"Port of Penang (Georgetown)", type:"sea"},
    {name:"Johor Port, Pasir Gudang", type:"sea"},
    {name:"Penang (PEN) Airport", type:"air"},
    {name:"Kuantan Port", type:"sea"},
    {name:"Port of Bintulu", type:"sea"},
    {name:"Kuching (KCH) Airport", type:"air"}
  ],
  "Indonesia": [
    {name:"Tanjung Priok Port, Jakarta", type:"sea"}, {name:"Port of Tanjung Perak, Surabaya", type:"sea"},
    {name:"Jakarta Soekarno-Hatta (CGK) Airport", type:"air"},
    {name:"Port of Belawan, Medan", type:"sea"},
    {name:"Port of Semarang", type:"sea"},
    {name:"Makassar Port", type:"sea"},
    {name:"Surabaya Juanda (SUB) Airport", type:"air"},
    {name:"Bali Ngurah Rai (DPS) Airport", type:"air"}
  ],
  "Bangladesh": [
    {name:"Port of Chittagong", type:"sea"}, {name:"Port of Mongla", type:"sea"},
    {name:"Dhaka (DAC) Airport", type:"air"},
    {name:"Port of Payra", type:"sea"},
    {name:"Chittagong Shah Amanat (CGP) Airport", type:"air"}
  ],
  "Nepal": [
    {name:"Birgunj ICD (Dry Port)", type:"sea"}, {name:"Kathmandu Tribhuvan (KTM) Airport", type:"air"}
  ],
  "Saudi Arabia": [
    {name:"Jeddah Islamic Port", type:"sea"}, {name:"King Abdulaziz Port, Dammam", type:"sea"},
    {name:"Jeddah (JED) Airport", type:"air"}, {name:"Riyadh (RUH) Airport", type:"air"},
    {name:"Port of Yanbu", type:"sea"},
    {name:"Dammam King Fahd (DMM) Airport", type:"air"},
    {name:"Jubail Commercial Port", type:"sea"},
    {name:"Jazan Port", type:"sea"}
  ],
  "Qatar": [
    {name:"Hamad Port, Doha", type:"sea"}, {name:"Doha Hamad (DOH) Airport", type:"air"},
    {name:"Ras Laffan Port", type:"sea"},
    {name:"Mesaieed Port", type:"sea"}
  ],
  "Kuwait": [
    {name:"Shuwaikh Port", type:"sea"}, {name:"Shuaiba Port", type:"sea"},
    {name:"Kuwait City (KWI) Airport", type:"air"},
    {name:"Mina Abdullah Port", type:"sea"},
    {name:"Mina Al Ahmadi Port", type:"sea"}
  ],
  "Oman": [
    {name:"Port of Salalah", type:"sea"}, {name:"Port Sultan Qaboos, Muscat", type:"sea"},
    {name:"Muscat (MCT) Airport", type:"air"},
    {name:"Port of Sohar", type:"sea"},
    {name:"Port of Duqm", type:"sea"},
    {name:"Salalah (SLL) Airport", type:"air"}
  ],
  "Bahrain": [
    {name:"Khalifa Bin Salman Port", type:"sea"}, {name:"Bahrain (BAH) Airport", type:"air"},
    {name:"Mina Salman Port", type:"sea"}
  ],
  "Netherlands": [
    {name:"Port of Rotterdam", type:"sea"}, {name:"Port of Amsterdam", type:"sea"},
    {name:"Amsterdam Schiphol (AMS) Airport", type:"air"},
    {name:"Port of Vlissingen", type:"sea"}
  ],
  "Italy": [
    {name:"Port of Genoa", type:"sea"}, {name:"Port of Gioia Tauro", type:"sea"},
    {name:"Port of La Spezia", type:"sea"}, {name:"Milan Malpensa (MXP) Airport", type:"air"},
    {name:"Port of Naples", type:"sea"},
    {name:"Port of Trieste", type:"sea"},
    {name:"Rome Fiumicino (FCO) Airport", type:"air"},
    {name:"Port of Venice", type:"sea"},
    {name:"Port of Livorno", type:"sea"},
    {name:"Port of Savona-Vado", type:"sea"},
    {name:"Port of Ravenna", type:"sea"},
    {name:"Bologna (BLQ) Airport", type:"air"}
  ],
  "Turkey": [
    {name:"Port of Ambarli, Istanbul", type:"sea"}, {name:"Port of Mersin", type:"sea"},
    {name:"Istanbul (IST) Airport", type:"air"},
    {name:"Port of Izmir", type:"sea"},
    {name:"Port of Gemlik", type:"sea"},
    {name:"Iskenderun Port", type:"sea"},
    {name:"Ankara Esenboga (ESB) Airport", type:"air"},
    {name:"Istanbul Sabiha Gokcen (SAW) Airport", type:"air"}
  ],
  "Russia": [
    {name:"Port of Novorossiysk (RUNVS)", type:"sea"}, {name:"Port of St. Petersburg (RULED)", type:"sea"},
    {name:"Port of Vladivostok (RUVVO)", type:"sea"}, {name:"Moscow Sheremetyevo (SVO) Airport", type:"air"},
    {name:"Ust-Luga (RUULU)", type:"sea"},
    {name:"Moscow Domodedovo (DME) Airport", type:"air"},
    {name:"St. Petersburg Pulkovo (LED) Airport", type:"air"}
  ],
  "South Africa": [
    {name:"Port of Durban (ZADUR)", type:"sea"}, {name:"Port of Cape Town (ZACPT)", type:"sea"},
    {name:"Johannesburg O.R. Tambo (JNB) Airport", type:"air"},
    {name:"Port of Richards Bay", type:"sea"},
    {name:"Port of Gqeberha (Port Elizabeth)", type:"sea"},
    {name:"Ngqura (Coega) Port", type:"sea"},
    {name:"Cape Town (CPT) Airport", type:"air"},
    {name:"Durban King Shaka (DUR) Airport", type:"air"}
  ],
  "Australia": [
    {name:"Port of Sydney (AUSYD)", type:"sea"}, {name:"Port of Melbourne (AUMEL)", type:"sea"},
    {name:"Sydney Kingsford Smith (SYD) Airport", type:"air"},
    {name:"Port of Brisbane", type:"sea"},
    {name:"Port of Fremantle", type:"sea"},
    {name:"Port of Adelaide", type:"sea"},
    {name:"Port of Newcastle", type:"sea"},
    {name:"Melbourne Tullamarine (MEL) Airport", type:"air"},
    {name:"Brisbane (BNE) Airport", type:"air"}
  ],
  "Canada": [
    {name:"Port of Vancouver (CAVAN)", type:"sea"}, {name:"Port of Montreal (CAMTR)", type:"sea"},
    {name:"Toronto Pearson (YYZ) Airport", type:"air"},
    {name:"Port of Halifax", type:"sea"},
    {name:"Port of Prince Rupert", type:"sea"},
    {name:"Saint John Port", type:"sea"},
    {name:"Calgary (YYC) Airport", type:"air"},
    {name:"Vancouver (YVR) Airport", type:"air"}
  ],
  "Mexico": [
    {name:"Port of Veracruz (MXVER)", type:"sea"}, {name:"Port of Manzanillo (MXZLO)", type:"sea"},
    {name:"Mexico City (MEX) Airport", type:"air"},
    {name:"Port of Lazaro Cardenas", type:"sea"},
    {name:"Port of Altamira", type:"sea"},
    {name:"Port of Ensenada", type:"sea"},
    {name:"Guadalajara (GDL) Airport", type:"air"}
  ],
  "Kenya": [
    {name:"Port of Mombasa (KEMBA)", type:"sea"}, {name:"Nairobi Jomo Kenyatta (NBO) Airport", type:"air"},
    {name:"Lamu Port", type:"sea"},
    {name:"Mombasa Moi (MBA) Airport", type:"air"}
  ],
  "Nigeria": [
    {name:"Port of Lagos, Apapa (NGAPP)", type:"sea"}, {name:"Lagos Murtala Muhammed (LOS) Airport", type:"air"},
    {name:"Tin Can Island Port, Lagos", type:"sea"},
    {name:"Onne Port", type:"sea"},
    {name:"Lekki Deep Sea Port", type:"sea"},
    {name:"Abuja Nnamdi Azikiwe (ABV) Airport", type:"air"}
  ],
  "Iran": [
    {name:"Port of Bandar Abbas (IRBND)", type:"sea"}, {name:"Tehran Imam Khomeini (IKA) Airport", type:"air"},
    {name:"Port of Chabahar", type:"sea"},
    {name:"Port of Bushehr", type:"sea"},
    {name:"Port of Anzali", type:"sea"}
  ],
  "Israel": [
    {name:"Port of Haifa (ILHFA)", type:"sea"}, {name:"Port of Ashdod (ILASH)", type:"sea"},
    {name:"Tel Aviv Ben Gurion (TLV) Airport", type:"air"},
    {name:"Port of Eilat", type:"sea"}
  ],
  "Poland": [
    {name:"Port of Gdansk (PLGDN)", type:"sea"}, {name:"Port of Gdynia (PLGDY)", type:"sea"},
    {name:"Warsaw Chopin (WAW) Airport", type:"air"},
    {name:"Port of Szczecin", type:"sea"},
    {name:"Krakow (KRK) Airport", type:"air"},
    {name:"Gdansk Lech Walesa (GDN) Airport", type:"air"}
  ]
};
const DISCHARGE_COUNTRIES = Object.keys(DISCHARGE_PORTS_BY_COUNTRY);
/* Container owners / operators a student can pick for a container (shipping lines first, then the big leasing
   companies). It is only a suggestion list - the field also accepts anything typed in. */
const SK_CONTAINER_COMPANIES = [
  "Maersk Line","MSC (Mediterranean Shipping Company)","CMA CGM","COSCO Shipping","Hapag-Lloyd","Ocean Network Express (ONE)",
  "Evergreen Line","HMM","Yang Ming","ZIM","OOCL","PIL (Pacific International Lines)","Wan Hai Lines","Shipping Corporation of India (SCI)",
  "Triton Container International","Textainer","CAI International","Seaco","Florens Container Services","Beacon Intermodal Leasing"
];

const VESSEL_NAMES = [
  "MV Kota Ratna", "MSC Aria", "MSC Anna", "MSC Gülsün", "Maersk Denver", "Maersk Sentosa",
  "Maersk Edinburgh", "CMA CGM Marco Polo", "CMA CGM Antoine de Saint Exupéry",
  "COSCO Shipping Universe", "Ever Given", "Ever Ace", "Hapag-Lloyd Berlin Express",
  "ONE Innovation", "NYK Constellation", "OOCL Hong Kong", "Yang Ming Wellhead",
  "HMM Algeciras", "APL Temasek", "Wan Hai 307",
  "MSC Irina", "MSC Oscar", "MSC Tessa", "MSC Mia", "Maersk Mc-Kinney Moller", "Maersk Essex", "Maersk Halifax", "CMA CGM Jacques Saade", "CMA CGM Bougainville", "CMA CGM Tigris", "COSCO Shipping Taurus", "COSCO Shipping Aries", "Ever Alot", "Ever Aim", "Hamburg Express", "ONE Apus", "ONE Trust", "YM Warranty", "HMM Oslo", "HMM Copenhagen", "APL Raffles", "NYK Blue Jay", "NYK Swan"
];
// Real-world operator for each VESSEL_NAMES entry — feeds the "Available
// Vessels" ship-picker's Carrier column below.
const VESSEL_CARRIER_MAP = {
  "MV Kota Ratna": "Pacific International Lines (PIL)",
  "MSC Aria": "Mediterranean Shipping Company (MSC)", "MSC Anna": "Mediterranean Shipping Company (MSC)",
  "MSC Gülsün": "Mediterranean Shipping Company (MSC)",
  "Maersk Denver": "Maersk Line", "Maersk Sentosa": "Maersk Line", "Maersk Edinburgh": "Maersk Line",
  "CMA CGM Marco Polo": "CMA CGM", "CMA CGM Antoine de Saint Exupéry": "CMA CGM",
  "COSCO Shipping Universe": "COSCO Shipping Lines",
  "Ever Given": "Evergreen Marine", "Ever Ace": "Evergreen Marine",
  "Hapag-Lloyd Berlin Express": "Hapag-Lloyd",
  "ONE Innovation": "Ocean Network Express (ONE)",
  "NYK Constellation": "NYK Line",
  "OOCL Hong Kong": "OOCL",
  "Yang Ming Wellhead": "Yang Ming Marine Transport",
  "HMM Algeciras": "HMM Co. Ltd.",
  "APL Temasek": "APL (a CMA CGM company)",
  "Wan Hai 307": "Wan Hai Lines",
  "MSC Irina": "Mediterranean Shipping Company (MSC)",
  "MSC Oscar": "Mediterranean Shipping Company (MSC)",
  "MSC Tessa": "Mediterranean Shipping Company (MSC)",
  "MSC Mia": "Mediterranean Shipping Company (MSC)",
  "Maersk Mc-Kinney Moller": "Maersk Line",
  "Maersk Essex": "Maersk Line",
  "Maersk Halifax": "Maersk Line",
  "CMA CGM Jacques Saade": "CMA CGM",
  "CMA CGM Bougainville": "CMA CGM",
  "CMA CGM Tigris": "CMA CGM",
  "COSCO Shipping Taurus": "COSCO Shipping Lines",
  "COSCO Shipping Aries": "COSCO Shipping Lines",
  "Ever Alot": "Evergreen Marine",
  "Ever Aim": "Evergreen Marine",
  "Hamburg Express": "Hapag-Lloyd",
  "ONE Apus": "Ocean Network Express (ONE)",
  "ONE Trust": "Ocean Network Express (ONE)",
  "YM Warranty": "Yang Ming Marine Transport",
  "HMM Oslo": "HMM Co. Ltd.",
  "HMM Copenhagen": "HMM Co. Ltd.",
  "APL Raffles": "APL (a CMA CGM company)",
  "NYK Blue Jay": "NYK Line",
  "NYK Swan": "NYK Line"
};
function skCarrierForVessel(vessel){ return VESSEL_CARRIER_MAP[vessel] || "Independent Carrier"; }

// BUGFIX (requested): Air Export/Air Import Jobs had no equivalent of the
// "Available Vessels" picker below — the same ship names showed up
// (or the picker just stayed hidden) for an Air Job, which makes no
// sense. 24 real-world cargo/passenger-cargo airlines that actually fly
// India routes, each with its real IATA 2-letter code so generated
// flight numbers look authentic (e.g. EK534, AI202).
const AIR_CARRIER_NAMES = [
  "Air India Cargo","Emirates SkyCargo","Qatar Airways Cargo","Etihad Cargo","Lufthansa Cargo",
  "Singapore Airlines Cargo","Cathay Pacific Cargo","British Airways World Cargo","Air France Cargo","KLM Cargo",
  "Turkish Cargo","Saudia Cargo","Korean Air Cargo","China Southern Cargo","Cargolux",
  "FedEx Express","DHL Aviation","ANA Cargo","Thai Airways Cargo","Malaysia Airlines Cargo",
  "Vietnam Airlines Cargo","IndiGo CarGo","SpiceXpress (SpiceJet)","Silk Way West Airlines"
];
const AIR_CARRIER_CODE_MAP = {
  "Air India Cargo":"AI","Emirates SkyCargo":"EK","Qatar Airways Cargo":"QR","Etihad Cargo":"EY","Lufthansa Cargo":"LH",
  "Singapore Airlines Cargo":"SQ","Cathay Pacific Cargo":"CX","British Airways World Cargo":"BA","Air France Cargo":"AF","KLM Cargo":"KL",
  "Turkish Cargo":"TK","Saudia Cargo":"SV","Korean Air Cargo":"KE","China Southern Cargo":"CZ","Cargolux":"CV",
  "FedEx Express":"FX","DHL Aviation":"D0","ANA Cargo":"NH","Thai Airways Cargo":"TG","Malaysia Airlines Cargo":"MH",
  "Vietnam Airlines Cargo":"VN","IndiGo CarGo":"6E","SpiceXpress (SpiceJet)":"SG","Silk Way West Airlines":"7L"
};
/* Per-airline AWB prefix, fleet and aircraft-registration style, so a picked flight can hand the
   Air Waybill its 3-digit airline prefix and the manifests an aircraft type + registration.
   ILLUSTRATIVE TRAINING DATA: fleets are typical cargo types for each carrier, registrations are
   generated (right country prefix, made-up letters), and the AWB prefixes should be verified against
   IATA's current airline-code directory before being used for anything real.
   regStyle: L3/L4 = prefix + 3/4 letters, N = N+3 digits+2 letters, JA = JA+3 digits+letter,
   D3 = prefix + 3 digits, H4 = HL + 4 digits. */
const AIR_CARRIER_PROFILE = {
  "Air India Cargo":{awbPrefix:"098",fleet:["Boeing 777-200LR","Boeing 777-300ER"],reg:"VT-",regStyle:"L3"},
  "Emirates SkyCargo":{awbPrefix:"176",fleet:["Boeing 777F","Boeing 777-300ER"],reg:"A6-",regStyle:"L3"},
  "Qatar Airways Cargo":{awbPrefix:"157",fleet:["Boeing 777F","Airbus A330-200F"],reg:"A7-",regStyle:"L3"},
  "Etihad Cargo":{awbPrefix:"607",fleet:["Boeing 777F","Airbus A330-200F"],reg:"A6-",regStyle:"L3"},
  "Lufthansa Cargo":{awbPrefix:"020",fleet:["Boeing 777F"],reg:"D-A",regStyle:"L3"},
  "Singapore Airlines Cargo":{awbPrefix:"618",fleet:["Boeing 777F","Airbus A350-900"],reg:"9V-",regStyle:"L3"},
  "Cathay Pacific Cargo":{awbPrefix:"160",fleet:["Boeing 747-8F","Boeing 777F"],reg:"B-",regStyle:"L3"},
  "British Airways World Cargo":{awbPrefix:"125",fleet:["Boeing 777-300ER","Boeing 787-9"],reg:"G-",regStyle:"L4"},
  "Air France Cargo":{awbPrefix:"057",fleet:["Boeing 777F","Boeing 777-300ER"],reg:"F-",regStyle:"L4"},
  "KLM Cargo":{awbPrefix:"074",fleet:["Boeing 777F","Boeing 747-400ERF"],reg:"PH-",regStyle:"L3"},
  "Turkish Cargo":{awbPrefix:"235",fleet:["Airbus A330-200F","Boeing 777F"],reg:"TC-",regStyle:"L3"},
  "Saudia Cargo":{awbPrefix:"065",fleet:["Boeing 777F","Boeing 747-400F"],reg:"HZ-",regStyle:"L3"},
  "Korean Air Cargo":{awbPrefix:"180",fleet:["Boeing 777F","Boeing 747-8F"],reg:"HL",regStyle:"H4"},
  "China Southern Cargo":{awbPrefix:"784",fleet:["Boeing 777F","Boeing 747-400F"],reg:"B-",regStyle:"L3"},
  "Cargolux":{awbPrefix:"172",fleet:["Boeing 747-8F","Boeing 747-400F"],reg:"LX-",regStyle:"L3"},
  "FedEx Express":{awbPrefix:"023",fleet:["Boeing 777F","McDonnell Douglas MD-11F"],reg:"N",regStyle:"N"},
  "DHL Aviation":{awbPrefix:"155",fleet:["Boeing 777F","Boeing 767-300F"],reg:"D-A",regStyle:"L3"},
  "ANA Cargo":{awbPrefix:"205",fleet:["Boeing 767-300F","Boeing 777F"],reg:"JA",regStyle:"JA"},
  "Thai Airways Cargo":{awbPrefix:"217",fleet:["Boeing 777-300ER","Airbus A350-900"],reg:"HS-",regStyle:"L3"},
  "Malaysia Airlines Cargo":{awbPrefix:"232",fleet:["Airbus A330-300","Airbus A350-900"],reg:"9M-",regStyle:"L3"},
  "Vietnam Airlines Cargo":{awbPrefix:"738",fleet:["Boeing 787-9","Airbus A350-900"],reg:"VN-A",regStyle:"D3"},
  "IndiGo CarGo":{awbPrefix:"312",fleet:["Airbus A321-200P2F","ATR 72-600"],reg:"VT-",regStyle:"L3"},
  "SpiceXpress (SpiceJet)":{awbPrefix:"775",fleet:["Boeing 737-800BCF"],reg:"VT-",regStyle:"L3"},
  "Silk Way West Airlines":{awbPrefix:"463",fleet:["Boeing 747-8F","Boeing 747-400F"],reg:"4K-",regStyle:"L3"}
};
// Datalist for the Job form's "Aircraft Type" box — every fleet type above, de-duplicated.
const AIR_AIRCRAFT_TYPES = Array.from(new Set([].concat.apply([], Object.keys(AIR_CARRIER_PROFILE).map(k=>AIR_CARRIER_PROFILE[k].fleet)))).sort();
function skAirProfile(carrierName){ return AIR_CARRIER_PROFILE[carrierName] || null; }
function skAircraftRegistration(profile, seed){
  if(!profile) return "";
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const L = (n)=>{ let out="", h=seed; for(let i=0;i<n;i++){ h=(h*1103515245+12345)&0x7fffffff; out+=A[h%26]; } return out; };
  switch(profile.regStyle){
    case "N":  return "N" + (100 + (seed % 900)) + L(2);
    case "JA": return "JA" + (100 + (seed % 900)) + L(1);
    case "D3": return profile.reg + (100 + (seed % 900));
    case "H4": return profile.reg + (1000 + (seed % 9000));
    case "L4": return profile.reg + L(4);
    default:   return profile.reg + L(3);
  }
}

// Approximate one-way AIR distance (km) from a major Indian airport to
// each Discharge Country's main airport — shorter than the sea-route
// table in documents-data.js (OCEAN_DISTANCE_KM_BY_COUNTRY) since flights
// take a more direct path. Same country keys as DISCHARGE_PORTS_BY_COUNTRY
// above. Illustrative training approximation, not a live flight-planner.
const AIR_DISTANCE_KM_BY_COUNTRY = {
  "UAE":1900,"Sri Lanka":1300,"Singapore":3500,"China":4300,"USA":13500,"Egypt":4200,
  "Germany":6100,"UK":7200,"France":6600,"Spain":7500,"Argentina":15500,"Brazil":13000,
  "Japan":5900,"South Korea":5500,"Vietnam":3300,"Thailand":2900,"Malaysia":3300,"Indonesia":3900,
  "Bangladesh":1600,"Nepal":900,"Saudi Arabia":2500,"Qatar":2100,"Kuwait":2300,"Oman":1400,
  "Bahrain":2200,"Netherlands":6600,"Italy":5600,"Turkey":4700,"Russia":5000,"South Africa":6900,
  "Australia":9600,"Canada":11500,"Mexico":15200,"Kenya":3200,"Nigeria":7500,"Iran":1900,
  "Israel":4200,"Poland":6300
};
// Indicative air-freight rate (USD per kg), banded by distance — a longer
// haul costs more per kg, same shape as the sea-route rate bands. Bands:
// 0=<2,500km, 1=<5,500km, 2=<9,000km, 3=9,000km+.
const AIR_FREIGHT_RATE_PER_KG_USD = [3.2, 4.8, 6.5, 9.0];
function skAirDistanceBandIndex(km){
  return km < 2500 ? 0 : km < 5500 ? 1 : km < 9000 ? 2 : 3;
}
/* Deterministic per-route "available flights" for the Create Job flight
   picker — same idea and same seeding approach as skGenerateShipsForRoute
   just above, but for Air Export/Air Import modes. priceUSD is an
   indicative all-in air-freight quote for a reference 100kg shipment, so
   the picker can show a real-looking "final price" per flight option. */
function skGenerateFlightsForRoute(originAirport, destAirport, destCountry){
  const seed = skHashStr(`AIR:${originAirport}\u2192${destAirport}`);
  const pool = AIR_CARRIER_NAMES.slice();
  const picked = [];
  let s = seed || 1;
  while(picked.length < 3 && pool.length){
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const idx = s % pool.length;
    picked.push(pool.splice(idx, 1)[0]);
  }
  const today = new Date();
  const km = AIR_DISTANCE_KM_BY_COUNTRY[destCountry] || null;
  return picked.map((carrier, i)=>{
    const vSeed = skHashStr(carrier + originAirport + destAirport);
    const etdOffsetHours = 3 + (vSeed % 36) + i*8;   // staggered departures, hours from now
    const transitHours = 2 + (vSeed % 20);           // 2–21 hour flight
    const etd = new Date(today.getTime() + etdOffsetHours*3600000);
    const eta = new Date(etd.getTime() + transitHours*3600000);
    const code = AIR_CARRIER_CODE_MAP[carrier] || "XX";
    const flightNo = `${code}${100 + (vSeed % 900)}`;
    const prof = skAirProfile(carrier);
    const aircraftType = prof ? prof.fleet[(vSeed >> 3) % prof.fleet.length] : "";
    const aircraftReg = skAircraftRegistration(prof, vSeed);
    const ratePerKg = km ? AIR_FREIGHT_RATE_PER_KG_USD[skAirDistanceBandIndex(km)] : null;
    const priceUSD = ratePerKg ? Math.round(ratePerKg * 100) : null; // indicative, for a reference 100kg shipment
    return {
      vessel: carrier, carrier, voyage: flightNo,
      etd: etd.toISOString().slice(0,16).replace('T',' '), eta: eta.toISOString().slice(0,16).replace('T',' '),
      flightDate: etd.toISOString().slice(0,10), aircraftType, aircraftReg,
      transitHours, transitLabel: `${transitHours}-hour transit`, icon: "✈️", km, priceUSD
    };
  });
}

function skHashStr(s){
  let h = 0;
  for(let i=0;i<s.length;i++){ h = ((h<<5) - h + s.charCodeAt(i)) | 0; }
  return Math.abs(h);
}
/* Deterministic per-route "available vessels" for the Create Job ship
   picker (skelora-institute-dashboard.html, Transport section, Sea
   modes only). Seeded off origin+destination port names so the SAME
   route always returns the SAME 3 vessels and schedule within a
   student's session — a teacher demoing a route, or a student
   reopening their own Job, sees a stable result instead of a fresh
   shuffle every time the modal opens. Purely illustrative scheduling,
   not tied to any real sailing calendar. */
function skGenerateShipsForRoute(originPort, destPort){
  const seed = skHashStr(`${originPort}\u2192${destPort}`);
  const pool = VESSEL_NAMES.slice();
  const picked = [];
  let s = seed || 1;
  while(picked.length < 3 && pool.length){
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const idx = s % pool.length;
    picked.push(pool.splice(idx, 1)[0]);
  }
  const today = new Date();
  return picked.map((vessel, i)=>{
    const vSeed = skHashStr(vessel + originPort + destPort);
    const etdOffsetDays = 1 + (vSeed % 5) + i*2;   // staggered departures
    const transitDays = 9 + (vSeed % 20);          // 9–28 day transit
    const etd = new Date(today.getTime() + etdOffsetDays*86400000);
    const eta = new Date(etd.getTime() + transitDays*86400000);
    // BUGFIX (requested): was `V.${...}` — a literal dot right after the V
    // — which every document's voyage-number pattern (^[A-Z0-9]{2,10}$)
    // rejects. Picking a ship here used to hand the student a voyage
    // number that was guaranteed to fail validation the moment they
    // opened a Bill of Lading, Booking Confirmation, etc. No dot now.
    const voyage = `V${100 + (vSeed % 900)}${["E","W","N","S"][vSeed % 4]}`;
    return {
      vessel, carrier: skCarrierForVessel(vessel), voyage,
      etd: etd.toISOString().slice(0,10), eta: eta.toISOString().slice(0,10),
      transitDays, transitLabel: `${transitDays}-day transit`, icon: "🚢"
    };
  });
}

/* Custom (student-added) discharge countries — DISCHARGE_COUNTRIES above is
   a curated starter list; a real Job might go to a country that isn't on
   it. Typing a new country into either the Destination field or the
   Discharge Country field (see skRefreshJobCountryDatalists in the
   dashboard) saves it here, namespaced per-student, so it shows up as a
   normal option in BOTH fields from then on — including for the Discharge
   Country -> Port datalist, which simply has no curated ports for a
   custom country yet and falls back to free-text entry, same as any port
   not on the curated list already does. */
const SKELORA_CUSTOM_COUNTRIES_PREFIX = "skelora_custom_countries_v1_";
function skGetCustomCountries(userId){
  if(!userId) return [];
  try { return JSON.parse(localStorage.getItem(SKELORA_CUSTOM_COUNTRIES_PREFIX+userId)) || []; }
  catch(e){ return []; }
}
function skAddCustomCountry(userId, country){
  const name = (country||"").trim();
  if(!userId || !name) return skGetCustomCountries(userId);
  const known = skGetAllDischargeCountries(userId);
  if(known.some(c => c.toLowerCase() === name.toLowerCase())) return known; // already there, nothing to add
  const custom = skGetCustomCountries(userId);
  custom.push(name);
  try{ localStorage.setItem(SKELORA_CUSTOM_COUNTRIES_PREFIX+userId, JSON.stringify(custom)); }catch(e){}
  return skGetAllDischargeCountries(userId);
}
/* Curated + custom countries, deduped, curated ones first so the dropdown
   stays predictable and newly-typed ones appear at the end. */
function skGetAllDischargeCountries(userId){
  const custom = skGetCustomCountries(userId);
  const seen = new Set(DISCHARGE_COUNTRIES.map(c=>c.toLowerCase()));
  const extra = custom.filter(c => { const k=c.toLowerCase(); if(seen.has(k)) return false; seen.add(k); return true; });
  return DISCHARGE_COUNTRIES.concat(extra);
}

/* Auto-generated reference numbers — for fields that a real company's own
   system would assign sequentially (this document's own serial number,
   this shipment's own PO number), not something a person invents or
   copies from an external source. Each (userId, fieldKey) pair gets its
   own persistent counter, so re-opening the same Job doesn't reissue a
   different number, and different fields don't collide with each other.
   Deliberately NOT used for numbers that come from an external system —
   a container number, a vessel's IMO number, a GSTIN — because typing
   those correctly (matching a real format) is itself part of what the
   exercise is testing; auto-filling them would remove that practice.
   digits: how many digits to zero-pad to (default 6). */
const SKELORA_SEQNUM_PREFIX = "skelora_seqnum_v1_";
function skNextSeq(userId, fieldKey){
  if(!userId || !fieldKey) return 1;
  const storeKey = SKELORA_SEQNUM_PREFIX + userId;
  let counters = {};
  try{ counters = JSON.parse(localStorage.getItem(storeKey)) || {}; }catch(e){}
  const n = (counters[fieldKey] || 0) + 1;
  counters[fieldKey] = n;
  try{ localStorage.setItem(storeKey, JSON.stringify(counters)); }catch(e){}
  return n;
}
function skGenerateRefNumber(userId, fieldKey, digits){
  digits = digits || 6;
  return String(skNextSeq(userId, fieldKey)).padStart(digits, "0");
}
/* Same number skGenerateRefNumber would hand out next, but WITHOUT
   consuming it — so merely opening (and abandoning) the Create Job form
   no longer burns a PO number and leaves a gap in the sequence. The
   counter is only advanced when the Job is actually created. */
function skPeekRefNumber(userId, fieldKey, digits){
  digits = digits || 6;
  let counters = {};
  try{ counters = JSON.parse(localStorage.getItem(SKELORA_SEQNUM_PREFIX + userId)) || {}; }catch(e){}
  return String((counters[fieldKey] || 0) + 1).padStart(digits, "0");
}
/* Pattern-aware version — reads the field's own validation `pattern` (if
   any) and builds a value shaped to match it (PREFIX-YYYY-NNNNN,
   PREFIX-NNNNN, plain digits, or an ABBR-NNNNN built from the document's
   own name when the pattern is a generic bounds-only class), so the
   auto-generated value always passes the same check a hand-typed one
   would need to. Falls back to a plain 6-digit number when there's no
   pattern to match. */
function skGenerateFormattedRefNumber(userId, fieldKey, pattern, docSlug){
  const n = skNextSeq(userId, fieldKey);
  const year = new Date().getFullYear();
  const abbr = (docSlug||"").split("-").map(w=>w[0]).join("").toUpperCase().slice(0,4) || "REF";
  if(pattern){
    const sep = pattern.includes("\\/") ? "/" : "-";
    const digitGroups = [...pattern.matchAll(/\\d\{(\d+)(?:,(\d+))?\}/g)];
    const prefixMatch = pattern.match(/^\^([A-Z]{1,6})(?![A-Za-z])/);
    const classPrefixMatch = !prefixMatch && pattern.match(/^\^\[A-Z\]\{(\d+)\}/);

    if(prefixMatch && digitGroups.length>=2){
      const minDigits = parseInt(digitGroups[digitGroups.length-1][1],10);
      return `${prefixMatch[1]}${sep}${year}${sep}${String(n).padStart(minDigits,"0")}`;
    }
    if(classPrefixMatch && digitGroups.length>=2){
      const len = parseInt(classPrefixMatch[1],10);
      const letters = abbr.slice(0,len).padEnd(len,"X");
      const minDigits = parseInt(digitGroups[digitGroups.length-1][1],10);
      return `${letters}${sep}${year}${sep}${String(n).padStart(minDigits,"0")}`;
    }
    if(prefixMatch && digitGroups.length===1){
      const minDigits = parseInt(digitGroups[0][1],10);
      return `${prefixMatch[1]}${sep}${String(n).padStart(minDigits,"0")}`;
    }
    if(!prefixMatch && !classPrefixMatch && digitGroups.length>=1 && /^\^\\d/.test(pattern)){
      const minDigits = parseInt(digitGroups[0][1],10);
      return String(n).padStart(minDigits,"0");
    }
    const boundsMatch = pattern.match(/\{(\d+),(\d+)\}\$$/);
    if(boundsMatch){
      const minLen = parseInt(boundsMatch[1],10);
      const digitsNeeded = Math.max(4, minLen);
      if(prefixMatch) return `${prefixMatch[1]}${sep}${String(n).padStart(digitsNeeded,"0")}`;
      return `${abbr}${sep}${String(n).padStart(digitsNeeded,"0")}`;
    }
  }
  return String(n).padStart(6,"0");
}

/* Every field the Job Master captures. `contextKey` ties a field to the
   SAME txn.* namespace already used by 458 field definitions across the
   built documents (see workflow-rules.js's transaction context) — so a
   Job's Exporter Name, for example, autofills into every document whose
   own field already declares contextKey:"txn.sellerName", with zero changes
   needed to documents-data.js. Fields with contextKey:null (mode, cargo
   description, invoice value, and the two Bank reference fields below)
   aren't part of that namespace; they're captured for the Job record and
   the Job strip UI, but don't propagate into a document field anywhere.
   `section` groups fields for the Job form UI (skJobFormSectionsHTML). */
const JOB_FIELD_MAP = [
  // — Shipment —
  {key:"mode",            label:"Shipment Mode",                contextKey:null,  section:"Shipment",
    type:"select", options:["Sea Export","Sea Import","Air Export","Air Import","Road / Domestic","Warehouse Transfer"]},
  {key:"origin",          label:"Origin",                        contextKey:null,             type:"text", placeholder:"Cochin, India", section:"Shipment"},
  {key:"destination",     label:"Destination Country",           contextKey:"txn.destinationCountry", type:"datalist", datalistId:"jobDestinationCountries", placeholder:"Type to search or add a country…", section:"Shipment", help:"Same country list as Discharge Country below — pick one, or type a new country to add it (it'll also show up under Discharge Country and its Port/Airport list). Feeds every \"Country of Destination\" field across your documents."},

  // — Item / Product — moved to a repeatable multi-item structure (see
  // JOB_ITEM_FIELD_MAP + job.fields.items[] below) so a Shipment Lot can
  // carry more than one product, with an "Add Item" row like the item
  // tables inside documents already have. Every item row always
  // propagates into every selected document's item table regardless of
  // the A/B/C autofill tier — see skBuildJobContextFromData's __jobItems
  // handling and skApplyContextAutofill in workflow-rules.js.

  // — Exporter / Seller —
  {key:"sellerName",      label:"Exporter / Seller",             contextKey:"txn.sellerName", type:"text", placeholder:"Meridian Exports Pvt. Ltd.", section:"Exporter (Seller)", modes:["sea","air"]},
  {key:"sellerAddress",   label:"Exporter Address",              contextKey:"txn.sellerAddress", type:"text", placeholder:"Plot 14, MIDC Industrial Area, Pune", section:"Exporter (Seller)", modes:["sea","air"]},
  {key:"sellerCountry",   label:"Country of Origin",              contextKey:"txn.sellerCountry", type:"text", placeholder:"India", section:"Exporter (Seller)", help:"Feeds the Country of Origin field on customs filings like the ISF — leave as India unless this Job's goods actually originate elsewhere.", modes:["sea","air"]},
  {key:"sellerGSTIN", requiredFor:["Sea Export","Air Export"],     label:"Exporter GSTIN",                contextKey:"txn.sellerGSTIN", type:"text", uppercase:true, placeholder:"12AABCT4521K1ZM", pattern:"^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$", patternMsg:"Enter a valid 15-character GSTIN, e.g. 12AABCT4521K1ZM.", help:"Required for Export lots only. On an Import lot the exporter is a foreign company — leave this blank (fully optional).", section:"Exporter (Seller)", modes:["sea","air"]},
  {key:"sellerIEC", requiredFor:["Sea Export","Air Export"],       label:"Exporter IEC Code",             contextKey:"txn.sellerIEC",  type:"text", uppercase:true, placeholder:"AABCT4521K", pattern:"^[A-Z0-9]{10}$", patternMsg:"IEC must be 10 characters (letters and digits), e.g. AABCT4521K.", help:"Required for Export lots only. On an Import lot the exporter is a foreign company — leave this blank (fully optional).", section:"Exporter (Seller)", modes:["sea","air"]},
  {key:"sellerPAN", requiredFor:["Sea Export","Air Export"],      label:"Exporter PAN",                  contextKey:"txn.sellerPAN",  type:"text", uppercase:true, placeholder:"AABCT4521K", pattern:"^[A-Z]{5}[0-9]{4}[A-Z]{1}$", patternMsg:"Enter a valid 10-character PAN, e.g. AABCT4521K.", help:"Required for Export lots only. On an Import lot the exporter is a foreign company — leave this blank (fully optional).", section:"Exporter (Seller)", modes:["sea","air"]},
  {key:"sellerPhone", pattern:"^\\+?[0-9][0-9\\-\\s]{7,16}$", patternMsg:"Enter a valid phone number with country code, e.g. +91 98200 12345.",     label:"Exporter Phone",                contextKey:"txn.sellerPhone", type:"text", placeholder:"+91 98200 12345", section:"Exporter (Seller)", modes:["sea","air"]},
  {key:"sellerEmail",     label:"Exporter Email",                contextKey:"txn.sellerEmail", type:"text", placeholder:"exports@meridian.co.in", pattern:"^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$", patternMsg:"Enter a valid email address.", section:"Exporter (Seller)", modes:["sea","air"]},
  {key:"authorizedSignatory", label:"Authorized Signatory Name", contextKey:"txn.authorizedSignatory", type:"text", placeholder:"Priya Sharma", section:"Exporter (Seller)", help:"The person who signs and certifies documents on the exporter's behalf. Auto-fills the Signatory Name field on the Commercial Invoice, Packing List and other documents that ask for one.", modes:["sea","air"]},

  // — Importer / Buyer —
  {key:"buyerName",       label:"Importer / Buyer",              contextKey:"txn.buyerName",  type:"text", placeholder:"Nordic Trading GmbH", section:"Importer (Buyer)", modes:["sea","air"]},
  {key:"buyerAddress",    label:"Importer Address",              contextKey:"txn.buyerAddress", type:"text", placeholder:"Hafenstrasse 22, 20457 Hamburg", section:"Importer (Buyer)", modes:["sea","air"]},
  {key:"buyerGSTIN", uppercase:true, pattern:"^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$", patternMsg:"GSTIN must be 15 characters, e.g. 07XYZAB5678G1Z2 — leave this blank for a foreign buyer (no GSTIN).",      label:"Importer GSTIN (if applicable)", contextKey:"txn.buyerGSTIN", type:"text", placeholder:"07XYZAB5678G1Z2", section:"Importer (Buyer)", optional:true, modes:["sea","air"]},
  {key:"buyerIEC",       label:"Importer IEC Code",             contextKey:"txn.iecNo", type:"text", uppercase:true, placeholder:"AABCT4521K", pattern:"^[A-Z0-9]{10}$", patternMsg:"IEC must be 10 characters (letters and digits), e.g. AABCT4521K.", section:"Importer (Buyer)", modes:["sea","air"], requiredFor:["Sea Import","Air Import"], help:"Required for Import lots — feeds the Import Permit, Duty Challan and Importer Authorization. Leave blank on an Export lot."},
  {key:"buyerPhone", pattern:"^\\+?[0-9][0-9\\-\\s]{7,16}$", patternMsg:"Enter a valid phone number with country code, e.g. +49 40 123456.",      label:"Importer Phone",                contextKey:"txn.buyerPhone", type:"text", placeholder:"+49 40 123456", section:"Importer (Buyer)", modes:["sea","air"]},
  {key:"buyerEmail",      label:"Importer Email",                contextKey:"txn.buyerEmail", type:"text", placeholder:"procurement@nordictrading.de", pattern:"^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$", patternMsg:"Enter a valid email address.", section:"Importer (Buyer)", modes:["sea","air"]},


  // — Order & Cargo —
  {key:"poNumber", pattern:"^(PO[-\\/]\\d{4}[-\\/]\\d{3,8}|\\d{4,10})$", patternMsg:"Use a plain 4–10 digit number (e.g. 88213) or the PO-YYYY-NNNN format.",        label:"Purchase Order / Order Ref. No.", contextKey:"txn.poNumber",  type:"text", placeholder:"88213", help:"The buyer's order reference — auto-generated as a plain number when you start a new Shipment Lot, or type your own. Auto-fills the PO Number field wherever a document asks for it (Commercial Invoice, Certificate of Origin, GRN, Bank Guarantee and others) — a Proforma Invoice itself has no PO field, since it's the quotation that comes BEFORE an order exists.", section:"Order & Cargo", modes:["sea","air"]},
  {key:"quantity", positive:true, pattern:"^\\d+$", patternMsg:"Number of packages must be a whole number greater than 0.",        label:"Quantity (packages)",           contextKey:"txn.noOfPackages", type:"number", placeholder:"500", section:"Order & Cargo", modes:["sea","air"]},
  {key:"grossWeight", positive:true, pattern:"^\\d+(\\.\\d{1,2})?$", patternMsg:"Gross weight must be a number greater than 0 (up to 2 decimals), in KG.",     label:"Gross Weight (KG)",             contextKey:"txn.grossWeight", type:"number", placeholder:"2100", help:"Total gross weight of the cargo — must equal the sum of the item Weight (KG) lines below (customs checks this).", section:"Order & Cargo", modes:["sea","air"]},
  {key:"invoiceValue", positive:true, pattern:"^\\d+(\\.\\d{1,2})?$", patternMsg:"Invoice value must be a number greater than 0 (up to 2 decimals).",    label:"Invoice Value",                 contextKey:null,             type:"number", placeholder:"42500", help:"The goods value — must equal the total of your item lines below: Σ (Quantity × Unit Price − Discount). Freight, insurance and other charges are added later on the invoice itself.", section:"Order & Cargo", modes:["sea","air"]},
  {key:"currency",        label:"Currency",                      contextKey:"txn.currency",   type:"select", options:["USD","EUR","GBP","INR","AED","JPY","SGD","CNY"], section:"Order & Cargo", modes:["sea","air"]},
  {key:"paymentTerms",    label:"Payment Terms",                 contextKey:"txn.paymentTerms", type:"select", options:["Advance Payment","Letter of Credit","Documentary Collection","Open Account"], section:"Order & Cargo", modes:["sea","air"]},
  {key:"expectedShipmentDate", label:"Expected Shipment Date (ETD)", contextKey:"txn.expectedShipmentDate", type:"date", section:"Order & Cargo", modes:["sea","air"]},

  // — Transport — `modes` (added after the earlier "everything's always
  // shown/mandatory" bug report) restricts a field to only the Shipment
  // Modes it's actually relevant for: hidden AND excluded from the
  // mandatory-field check for any other mode (see skJobModeGroupForMode /
  // skApplyJobFieldModeVisibility + the jobSaveBtn validation loop in
  // skelora-institute-dashboard.html). No `modes` = relevant for every
  // mode, same as before. Bug was: a Sea Export Job used to force-require
  // "Vehicle Number (Road)", and a Road/Domestic Job used to force-require
  // Vessel Name/Port of Loading/Container Number — none of which apply.
  {key:"incoterm",        label:"Incoterm",                      contextKey:"txn.incoterm",   type:"select", options:["EXW","FCA","FOB","CFR","CIF","CPT","CIP","DAP","DPU","DDP"], section:"Transport", modes:["sea","air"]},
  {key:"portOfLoading",   label:"Port / Airport of Loading",     contextKey:"txn.portOfLoading", type:"datalist", datalistId:"jobPortsLoading", placeholder:"Type to search Indian ports/airports…", section:"Transport", help:"Pulled from India's major seaports and airports — matches the type (sea/air) of the Shipment Mode above. You can also type your own if it's not on the list.", modes:["sea","air"]},
  {key:"portOfDischargeCountry", label:"Discharge Country",      contextKey:null, type:"datalist", datalistId:"jobDischargeCountries", placeholder:"Type to search or add a country…", section:"Transport", help:"Pick the country first — the Port/Airport of Discharge list below narrows to that country's ports. Same list as Destination Country above; type a new country here and it's added to both.", modes:["sea","air"]},
  {key:"portOfDischarge", label:"Port / Airport of Discharge",   contextKey:"txn.portOfDischarge", type:"datalist", datalistId:"jobPortsDischarge", placeholder:"Pick a Discharge Country first…", section:"Transport", modes:["sea","air"]},
  {key:"containerNo",     label:"Container Number",              contextKey:"txn.containerNo", type:"text", placeholder:"MSKU1234567 (optional — LCL/bulk cargo may not have one)", section:"Transport", modes:["sea"], optional:true,
    pattern:"^[A-Z]{4}[0-9]{7}$", patternMsg:"Container numbers are 4 letters followed by 7 digits (ISO 6346), e.g. MSKU1234567.",
    help:"This is Container 1 — 4 letters + 7 digits, e.g. MSKU1234567. Shipping more than one container? Use \"+ Add Another Container\" further down in this Transport section."},
  {key:"containerCompany", label:"Container Company (Owner / Line)", contextKey:"txn.containerCompany", type:"datalist", datalistId:"jobContainerCompanies", placeholder:"Maersk Line", section:"Transport", modes:["sea"], optional:true,
    help:"Whose container this is - pick from the list or type your own. Feeds the Dock Receipt and Container Load Plan container tables."},
  {key:"vesselName",      label:"Vessel / Flight Name",          contextKey:"txn.vesselName", type:"datalist", datalistId:"jobVesselNames", placeholder:"Type to search vessel names…", section:"Transport", help:"A curated list of real container-vessel names to pick from — or type your own.", modes:["sea","air"]},
  {key:"voyageNo",        label:"Voyage / Flight No.",           contextKey:"txn.voyageNo",   type:"text", placeholder:"V221E", section:"Transport", modes:["sea","air"],
    // BUGFIX (requested): placeholder used to be "V.221E" (with a dot),
    // and the ship picker below generated real values in that same
    // dotted shape — but every document that reads txn.voyageNo (Bill of
    // Lading, Booking Confirmation, Shipping Bill, etc.) validates it
    // against ^[A-Z0-9]{2,10}$, letters/digits only, no punctuation. So a
    // Job voyage number typed or auto-picked with a dot in it always
    // failed validation the moment the student reached those documents.
    // Enforcing the same pattern here catches it at the source instead.
    pattern:"^[A-Z0-9]{2,10}$", patternMsg:"Voyage/Flight number should be 2–10 letters/digits only, e.g. V221E — no dots, spaces or slashes (documents downstream reject those).", patternAir:"^[A-Z0-9]{2}\\d{1,4}$", patternAirMsg:"Flight number is the 2-character airline code + 1–4 digits, e.g. AI508 or 6E512.", uppercase:true},
  {key:"flightDate",      label:"Flight Date (ETD)",             contextKey:"txn.flightDate", type:"date", section:"Transport", modes:["air"], optional:true,
    help:"Filled in when you pick a flight below, or enter the scheduled departure date yourself. Feeds the Flight Date on the Air Waybill and ULD Manifest."},
  {key:"aircraftType",    label:"Aircraft Type (optional)",      contextKey:"txn.aircraftType", type:"datalist", datalistId:"jobAircraftTypes", placeholder:"Boeing 777F", section:"Transport", modes:["air"], optional:true,
    help:"Filled in when you pick a flight below, or type your own. Feeds the ULD Manifest and the Air Cargo Manifest."},
  {key:"aircraftRegistration", label:"Aircraft Registration (optional)", contextKey:"txn.aircraftRegistration", type:"text", placeholder:"VT-AIX", section:"Transport", modes:["air"], optional:true,
    pattern:"^[A-Z0-9]{1,2}-?[A-Z0-9]{2,5}$", patternMsg:"Aircraft registration looks like VT-AIX, A6-EPA or N123FX.",
    help:"The tail number painted on the aircraft. Generated for the picked flight (illustrative) — replace it with a real one if you have it."},
  {key:"carrierName",     label:"Carrier Name",                  contextKey:"txn.carrierName", type:"text", placeholder:"Maersk Line", section:"Transport", modes:["sea","air","road"]},
  {key:"vehicleNumber", uppercase:true, normalize:"compact", pattern:"^[A-Z]{2}[0-9]{1,2}[A-Z]{1,3}[0-9]{4}$", patternMsg:"Vehicle number must look like KL07AB1234 (state code, RTO number, series, 4 digits). Spaces and hyphens are removed automatically.",   label:"Vehicle Number (Road)",         contextKey:"txn.vehicleNumber", type:"text", placeholder:"KL07AB1234", section:"Transport", modes:["road"]},
  {key:"sealNo", uppercase:true, pattern:"^[A-Z0-9\\-]{6,15}$", patternMsg:"Seal number should be 6–15 letters/digits (hyphen allowed), e.g. SL-994231.",          label:"Seal Number",                   contextKey:"txn.sealNo",     type:"text", placeholder:"SL-994231", section:"Transport", modes:["sea","road"]},

  // — Warehouse & Transport — a whole extra tier of documents that only
  // exists for a purely domestic move: Delivery Challan, Lorry Receipt,
  // E-Way Bill, Weighbridge Slip, Road Permit (the road-compliance side),
  // plus Warehouse Receipt, Goods Receipt Note, Bin Card, Inventory
  // Valuation Report and (optionally) a second-leg Stock Transfer Note
  // (the warehouse-operations side). `modes:["road","warehouse"]` on
  // every field here means the whole section only appears — and is only
  // mandatory — for a Road / Domestic or Warehouse Transfer Job; an
  // export/import Job never sees any of this, same mechanism as the
  // Transport section's own mode filtering above.
  {key:"deliveryChallanNo", uppercase:true, pattern:"^[A-Z0-9\\-\\/]{6,25}$", patternMsg:"Challan number should be 6–25 letters/digits (- and / allowed), e.g. MPM/DC/2026/00734.",   label:"Delivery Challan No.",        contextKey:"txn.deliveryChallanNo",   type:"text", placeholder:"MPM/DC/2026/00734", section:"Warehouse & Transport", modes:["road","warehouse"]},
  {key:"ewayBillNo", pattern:"^\\d{12}$", patternMsg:"E-Way Bill number is exactly 12 digits, e.g. 351122334455.",          label:"E-Way Bill Number",           contextKey:"txn.ewayBillNo",           type:"text", placeholder:"351122334455", section:"Warehouse & Transport", modes:["road","warehouse"]},
  {key:"lorryReceiptNo", uppercase:true, pattern:"^[A-Z0-9\\-\\/]{6,25}$", patternMsg:"LR number should be 6–25 letters/digits (- and / allowed), e.g. SRC/LR/2026/018842.",      label:"Lorry Receipt (LR) No.",      contextKey:"txn.lorryReceiptNo",       type:"text", placeholder:"SRC/LR/2026/018842", section:"Warehouse & Transport", modes:["road","warehouse"]},
  {key:"driverName",          label:"Driver Name",                 contextKey:"txn.driverName",           type:"text", placeholder:"Mr. Joseph Thomas", section:"Warehouse & Transport", modes:["road","warehouse"]},
  {key:"freightAmount", pattern:"^\\d+(\\.\\d{1,2})?$", patternMsg:"Enter an amount (up to 2 decimals).",       label:"Freight Amount — Base (₹)",   contextKey:"txn.freightAmount",        type:"number", placeholder:"42000", section:"Warehouse & Transport", modes:["road","warehouse"]},
  {key:"loadingCharge", pattern:"^\\d+(\\.\\d{1,2})?$", patternMsg:"Enter an amount (up to 2 decimals).",       label:"Loading Charge (₹)",          contextKey:"txn.loadingCharge",        type:"number", placeholder:"2500", section:"Warehouse & Transport", modes:["road","warehouse"]},
  {key:"unloadingCharge", pattern:"^\\d+(\\.\\d{1,2})?$", patternMsg:"Enter an amount (up to 2 decimals).",     label:"Unloading Charge (₹)",        contextKey:"txn.unloadingCharge",      type:"number", placeholder:"2500", section:"Warehouse & Transport", modes:["road","warehouse"]},
  {key:"warehouseName",       label:"Warehouse Name",              contextKey:"txn.warehouseName",        type:"text", placeholder:"Malabar Pharma Distribution Ltd. – Bangalore RDC", section:"Warehouse & Transport", modes:["road","warehouse"]},
  {key:"warehouseCode",       label:"Warehouse Code",              contextKey:"txn.warehouseCode",        type:"text", placeholder:"BLR-RDC-01", section:"Warehouse & Transport", modes:["road","warehouse"]},
  {key:"warehouseManagerName",label:"Warehouse Manager (Name)",    contextKey:"txn.warehouseManagerName", type:"text", placeholder:"Mr. Suresh Gowda", section:"Warehouse & Transport", modes:["road","warehouse"]},

];

/* Maps a Job's Shipment Mode value to the mode-group key used by `modes`
   above ("sea"/"air"/"road"/"warehouse"). No mode picked yet returns
   null — the caller (skApplyJobFieldModeVisibility, dashboard HTML)
   treats that as "show everything, we don't know which fields apply
   yet" rather than hiding every mode-restricted field by default. */
function skJobModeGroupForMode(mode){
  if(/^Sea /.test(mode||"")) return "sea";
  if(/^Air /.test(mode||"")) return "air";
  if(mode==="Road / Domestic") return "road";
  if(mode==="Warehouse Transfer") return "warehouse";
  return null; // nothing picked yet — caller shows everything until it knows
}


/* A field is only REQUIRED for the Shipment Modes it applies to — but every section and field is now always
   visible and fillable, whatever mode is picked (e.g. an Export lot can fill the Warehouse & Transport section,
   a Road lot can fill Exporter / Transport details). Outside its modes a field is simply optional.
   - fd.optional      -> never required
   - fd.requiredFor   -> required only for those exact Shipment Modes (e.g. Importer IEC: Import lots only)
   - fd.modes         -> required only for those mode groups ("sea"/"air"/"road"/"warehouse")
   No mode picked yet -> required (the Mode field itself is mandatory, so save is blocked until it is set). */
function skJobFieldRequiredForMode(fd, mode){
  if(!fd) return true;
  if(fd.optional) return false;
  if(!mode) return true;
  if(Array.isArray(fd.requiredFor)) return fd.requiredFor.includes(mode);
  if(Array.isArray(fd.modes)){
    const g = skJobModeGroupForMode(mode);
    return fd.modes.includes(g);
  }
  return true;
}

/* One row of a Job's repeatable Items list — "Product" (a short name) is
   deliberately a separate field from "Product Description" (the fuller
   description), matching how real invoices/documents distinguish the two.
   Every column here is contextKey-tagged, so every item row (not just the
   first) can propagate into a document's item table — see __jobItems in
   skBuildJobContextFromData below and the multi-row handling in
   skApplyContextAutofill (workflow-rules.js). */
const JOB_ITEM_FIELD_MAP = [
  {key:"product",     label:"Product",             contextKey:"txn.itemProduct",     placeholder:"Cotton T-Shirts"},
  {key:"description", label:"Product Description", contextKey:"txn.itemDescription", placeholder:"100% combed cotton, crew neck, assorted sizes"},
  {key:"productCode", uppercase:true, pattern:"^[A-Z0-9\\-]{4,15}$", patternMsg:"Product code should be 4–15 letters/digits (hyphen allowed), e.g. BP-COTTON-01.", label:"Product Code / SKU",  contextKey:"txn.itemProductCode", placeholder:"BP-COTTON-01"},
  {key:"hsCode", pattern:"^\\d{8}$", patternMsg:"HS code must be exactly 8 digits (e.g. 61091000) — every document downstream requires 8.",      label:"HSN / HS Code",       contextKey:"txn.hsCode",          placeholder:"61091000", help:"Full 8-digit ITC-HS code (India's national tariff code) — every document across this Shipment Lot now requires 8 digits, so enter all 8 here rather than the 6-digit international HS heading."},
  {key:"quantity", positive:true, pattern:"^\\d+(\\.\\d{1,2})?$", patternMsg:"Quantity must be a number greater than 0 (up to 2 decimals).",    label:"Quantity",            contextKey:"txn.itemQuantity",    placeholder:"5000", numeric:true},
  {key:"unit",        label:"Unit",                contextKey:"txn.itemUnit",        placeholder:"PCS", options:["PCS","SET","KG","MT","DZN","CTN","BOX","LTR","SQM","PAIR"]},
  {key:"unitPrice", positive:true, pattern:"^\\d+(\\.\\d{1,2})?$", patternMsg:"Unit price must be a number greater than 0 (up to 2 decimals).",   label:"Unit Price",          contextKey:"txn.itemUnitPrice",   placeholder:"8.50", numeric:true},
  {key:"discount", pattern:"^\\d+(\\.\\d{1,2})?$", patternMsg:"Discount must be 0 or a positive amount (up to 2 decimals).",    label:"Discount (Flat Amount)",        contextKey:"txn.itemDiscount",    placeholder:"0", numeric:true},
  {key:"weight", positive:true, pattern:"^\\d+(\\.\\d{1,2})?$", patternMsg:"Weight must be a number greater than 0 (up to 2 decimals), in KG.",      label:"Weight (KG)",         contextKey:"txn.itemWeight",      placeholder:"2100", numeric:true},
  {key:"countryOfManufacture", label:"Country of Manufacture", contextKey:"txn.itemCountryMfg", placeholder:"India"},
  {key:"brandModel",  label:"Brand / Model No.",   contextKey:"txn.itemBrandModel",  placeholder:"MER-CT-2026"},
  // Added on request — these three already existed as plain (untagged)
  // columns on several documents' item/cargo tables (Shipping Bill,
  // Packing List and others); tagging those existing columns with the
  // matching contextKey below (documents-data.js) is what makes these
  // three real autofills rather than just extra Job-side data entry.
  {key:"netWeight", positive:true, pattern:"^\\d+(\\.\\d{1,2})?$", patternMsg:"Net weight must be a number greater than 0 (up to 2 decimals), in KG.",   label:"Net Weight (KG)",     contextKey:"txn.itemNetWeight",   placeholder:"1980", numeric:true},
  {key:"packageType", label:"Package Type",        contextKey:"txn.itemPackageType", placeholder:"Cartons", options:["Cartons","Pallets","Crates","Drums","Bags","Rolls","Boxes"]},
  {key:"manufacturerDetails", label:"Manufacturer Details", contextKey:"txn.itemManufacturerDetails", placeholder:"Meridian Exports Pvt. Ltd., Pune"},
  // Batch/expiry tracking — for a domestic pharma/FMCG-style Road/
  // Warehouse Job (Delivery Challan, E-Way Bill, Goods Receipt Note,
  // Bin Card) where a SKU is tracked by batch rather than just by HS
  // classification. Full tier only, like the three above.
  {key:"batchNo",  label:"Batch No.",           contextKey:"txn.itemBatchNo", placeholder:"PCM2609A", optional:true, help:"Optional — only needed for batch-tracked items (pharma / FMCG)."},
  {key:"mfgDate", pattern:"^\\d{4}-\\d{2}-\\d{2}$", patternMsg:"Use YYYY-MM-DD, e.g. 2026-09-01.",  label:"Manufacturing Date",  contextKey:"txn.itemMfgDate", placeholder:"2026-09-01", optional:true, help:"Optional — only needed for items that carry a manufacturing date."},
  {key:"expDate", pattern:"^\\d{4}-\\d{2}-\\d{2}$", patternMsg:"Use YYYY-MM-DD, e.g. 2028-08-31.",  label:"Expiry Date",         contextKey:"txn.itemExpDate", placeholder:"2028-08-31", optional:true, help:"Optional — only needed for perishable / pharma / FMCG items that carry an expiry date."},
  // Dangerous Goods (IMDG) classification — full tier only, like the
  // rest of this specialized-data tail. Wired into the Dangerous Goods
  // Declaration document's own dgItems table (unNumber/hazardClass/
  // packingGroup/flashPoint columns already existed there, untagged).
  // BUGFIX (requested): these 6 columns used to be mandatory on EVERY
  // item row, even for perfectly ordinary non-hazardous cargo — forcing
  // a student to invent a fake UN Number/Hazard Class/Flashpoint for a
  // shipment of, say, cotton T-shirts. `isDangerousGoods` (below) is a
  // per-row Yes/No flag; the 6 fields tagged `dgOnly:true` now only
  // render (and only count as mandatory) when that row's flag is "Yes" —
  // see skJobItemFieldHTML/skJobItemRowHTML (skelora-institute-dashboard.
  // html) for the show/hide wiring and jobSaveBtn's validator for the
  // matching "hidden = not required" skip.
  {key:"isDangerousGoods", label:"Dangerous Goods?", contextKey:"txn.itemIsDangerousGoods", type:"select", options:["No","Yes"], help:"Only say Yes if this specific item is hazardous cargo (IMDG/IATA-classified) — most items are No, and the UN Number/Hazard Class/Flashpoint fields below only apply, and only appear, when this is Yes."},
  {key:"unNumber", uppercase:true, pattern:"^UN\\d{4}$", patternMsg:"UN Number is 'UN' followed by 4 digits, e.g. UN1090.",     label:"UN Number",        contextKey:"txn.itemUnNumber",     placeholder:"UN1090", dgOnly:true},
  {key:"hazardClass",  label:"Hazard Class",     contextKey:"txn.itemHazardClass",  placeholder:"3", dgOnly:true},
  {key:"packingGroup", label:"Packing Group",    contextKey:"txn.itemPackingGroup", placeholder:"II", options:["I","II","III"], dgOnly:true},
  {key:"flashpoint",   label:"Flashpoint",       contextKey:"txn.itemFlashpoint",   placeholder:"13°C", dgOnly:true},
  {key:"tankType",     label:"Tank Type",        contextKey:"txn.itemTankType",     placeholder:"T14", dgOnly:true},
  {key:"emsCode",      label:"EmS Code",         contextKey:"txn.itemEmsCode",      placeholder:"F-A, S-A", dgOnly:true}
];
// discount defaults to "0" (not blank), and isDangerousGoods defaults to
// "No" (not blank) — a shipment with no discount, and an item that isn't
// hazardous, are both the common case, and every item field is mandatory
// (Phase 13), so leaving either blank forced a student to make a literal
// choice just to pass validation on every single item row. Every other
// field still starts blank, since there's no equally safe default for
// them.
function skEmptyJobItemRow(){ const r={}; JOB_ITEM_FIELD_MAP.forEach(f=>r[f.key]=(f.key==="discount"?"0":f.key==="isDangerousGoods"?"No":"")); return r; }

function _sk_jobKey(userId){ return SKELORA_JOB_PREFIX + userId; }
function _sk_jobSeqKey(userId){ return SKELORA_JOB_SEQ_PREFIX + userId; }

/* SKL-YYYY-NNNNN, sequential per student, never reused even if a job is
   later closed — matches the master prompt's example format exactly. */
function skGenerateJobId(userId){
  let n = 1;
  try{
    n = parseInt(localStorage.getItem(_sk_jobSeqKey(userId)) || "0", 10) + 1;
    localStorage.setItem(_sk_jobSeqKey(userId), String(n));
  }catch(e){ /* localStorage unavailable — fall back to n=1, non-fatal */ }
  const year = new Date().getFullYear();
  return `SKL-${year}-${String(n).padStart(5,"0")}`;
}

/* Unsaved "Create a Job" form draft — one per student, only for a brand-new
   Shipment Lot (editing an existing one is untouched). Written as the
   student types, restored the next time the form is opened, cleared the
   moment a Job is actually created (see skCreateJob) or the student
   discards it. */
const SKELORA_JOB_DRAFT_PREFIX = "skelora_jobdraft_v1_";
function skGetJobDraft(userId){
  if(!userId) return null;
  try{
    const raw = localStorage.getItem(SKELORA_JOB_DRAFT_PREFIX + userId);
    const d = raw ? JSON.parse(raw) : null;
    if(!(d && d.fields && typeof d.fields === "object")) return null;
    /* v51: a draft saved before the newest Shipment Lot was created or finished is stale - never restore it. */
    try{
      let latest = 0;
      const act = (typeof skGetActiveJob === "function") ? skGetActiveJob(userId) : null;
      if(act && act.createdAt) latest = Math.max(latest, new Date(act.createdAt).getTime() || 0);
      (typeof skGetJobHistory === "function" ? skGetJobHistory(userId) : []).forEach(j=>{ latest = Math.max(latest, new Date(j.finishedAt || j.createdAt || 0).getTime() || 0); });
      const saved = d.savedAt ? new Date(d.savedAt).getTime() : 0;
      if(latest && saved <= latest){ localStorage.removeItem(SKELORA_JOB_DRAFT_PREFIX + userId); return null; }
    }catch(e){ /* fall through and return the draft */ }
    return d;
  }catch(e){ return null; }
}
function skSaveJobDraft(userId, draft){
  if(!userId || !draft) return;
  try{ localStorage.setItem(SKELORA_JOB_DRAFT_PREFIX + userId, JSON.stringify(draft)); }catch(e){}
}
function skClearJobDraft(userId){
  if(!userId) return;
  try{ localStorage.removeItem(SKELORA_JOB_DRAFT_PREFIX + userId); }catch(e){}
}

function skGetActiveJob(userId){
  if(!userId) return null;
  try{
    const raw = localStorage.getItem(_sk_jobKey(userId));
    return raw ? JSON.parse(raw) : null;
  }catch(e){ return null; }
}

/* PHASE 9: a Job now also carries its OWN document scope — docSlugs, the
   list of exercises the student themselves picked when creating this Job
   (distinct from an assignment's docSlugs, which is faculty-authored and
   shared computer-wide). skIsDocumentAllowedForJob() below checks both:
   assignment scope wins if the Job is following one, otherwise the Job's
   own docSlugs governs, otherwise (neither set — a legacy job, or one
   genuinely started with no scope) everything stays open as before. */

/* =========================================================================
   MANDATORY / OPTIONAL document label (v38)
   =========================================================================
   A Sea Export shipment does not need all 49 documents of the full practice set. These 36 are the ones a Sea Export
   Shipment Lot genuinely needs end to end: the commercial chain (Proforma -> Sales Order -> LC -> Commercial Invoice
   -> Packing List), the export clearance chain (Export Declaration -> Shipping Bill filed in ICEGATE -> EGM, plus the
   Export Licence / RCMC / LUT / ICEGATE registration the exporter needs), the booking + container chain (Shipping
   Instructions -> Booking -> Shipping Order -> CLP -> Container Packing Certificate -> Seal Report -> VGM -> Weight
   Certificate -> EIR), the road-leg chain the simulator makes a prerequisite of the Dock Receipt (Delivery Challan,
   Vehicle Inspection Report, Dispatch Note, Lorry Receipt), the Mate Receipt, the Bills of Lading (B/L + Master B/L +
   Freight Invoice) and the payment chain (Insurance, Bill of Exchange, eBRC).
   The set is CLOSED under the simulator's prerequisites, so a Job that finishes just these 36 never hits a locked
   document. Every other document is labelled Optional. This is a LABEL ONLY: nothing is locked, hidden or
   re-scored because of it, and other Shipment Modes show no label. */
const SK_MANDATORY_DOC_MODES = ["Sea Export"];
const SK_MANDATORY_DOCS_SEA_EXPORT = [
  "proforma-invoice",
  "sales-order",
  "letter-of-credit",
  "export-license",
  "commercial-invoice",
  "packing-list",
  "insurance-certificate",
  "export-declaration",
  "shipping-bill",
  "shipping-instructions",
  "booking-confirmation",
  "container-load-plan",
  "container-packing-certificate",
  "seal-report",
  "weight-certificate",
  "vgm-certificate",
  "delivery-challan",
  "vehicle-inspection-report",
  "dispatch-note",
  "lorry-receipt",
  "dock-receipt",
  "mate-receipt",
  "bill-of-lading-sea",
  "export-general-manifest",
  "bill-of-exchange",
  "bank-realization-certificate",
  "registration-cum-membership-certificate",
  "letter-of-undertaking",
  "icegate-registration-form",
  "marine-insurance-policy",
  "shipping-order",
  "master-bill-of-lading",
  "freight-invoice-sea",
  "ocean-freight-quotation",
  "equipment-interchange-receipt",
  "edi-copy"
];
/* true = Mandatory, false = Optional, null = no label (no mode / a mode this list doesn't cover). */
function skIsDocMandatory(slug, mode){
  if(!slug || !mode || SK_MANDATORY_DOC_MODES.indexOf(mode) < 0) return null;
  return SK_MANDATORY_DOCS_SEA_EXPORT.indexOf(slug) >= 0;
}
function skMandatoryLabelHTML(slug, mode){
  /* v45: no "Mandatory"/"Optional" pills any more — a mandatory document just carries one small fluorescent-yellow star
     (an optional one carries nothing). The dark thin outline keeps the yellow readable on a white background. */
  const m = skIsDocMandatory(slug, mode);
  if(m !== true) return "";
  return ' <span class="sk-doc-req sk-doc-mandatory" title="Mandatory \u2014 needed to complete a ' + mode + ' shipment" aria-label="Mandatory document" style="display:inline-block;vertical-align:middle;margin-left:5px;font-size:13px;line-height:1;color:#F2FF00;-webkit-text-stroke:.5px #8C8A00;text-shadow:0 0 3px rgba(242,255,0,.95),0 0 1px #8C8A00;">\u2605</span>';
}

/* Walks the PREREQUISITES chain (workflow-rules.js) and returns `slugs`
   plus every direct/transitive prerequisite those slugs need — so a
   student can never select a document whose dependencies aren't also in
   scope (which would otherwise lock that document forever inside this
   Job, since skCheckPrerequisites and the Job's own doc-scope would then
   permanently disagree). Returns {expanded, added} so callers can tell
   the student which extra documents were pulled in automatically. */
function skExpandDocSlugsWithPrerequisites(slugs, mode){
  const result = new Set((slugs||[]).filter(Boolean));
  const originalSize = result.size;
  const keep = new Set(result);   // the caller's own picks are never spliced away
  let changed = true;
  while(changed){
    changed = false;
    Array.from(result).forEach(slug=>{
      const prereqs = (typeof skGetPrerequisites === "function") ? skGetPrerequisites(slug, mode, keep) : [];
      prereqs.forEach(p=>{ if(!result.has(p)){ result.add(p); changed = true; } });
    });
  }
  const expanded = Array.from(result);
  return {expanded, added: expanded.length - originalSize};
}

/* Creates a new Job and makes it the active one for this student. Only one
   active job at a time — starting a new job replaces it (the dashboard UI
   confirms with the student first if the current job has any fields
   filled in, see skelora-institute-dashboard.html). docSlugs is the
   student's own document selection for this Job (already expanded with
   prerequisites by the caller); an assignment's docSlugs (if any) takes
   precedence over it wherever scope is checked. */
function skCreateJob(userId, fields, assignmentId, docSlugs, autofillTier, autoAddedSlugs){
  if(!userId) return null;
  const job = {
    jobId: skGenerateJobId(userId),
    createdAt: new Date().toISOString(),
    status: "in-progress",
    fields: Object.assign({}, fields),
    assignmentId: assignmentId || null,
    docSlugs: Array.isArray(docSlugs) ? docSlugs.slice() : [],
    autofillTier: (autofillTier==="half"||autofillTier==="full") ? autofillTier : "basic",
    // Which of docSlugs were pulled in automatically as prerequisites the
    // student didn't tick themselves — purely cosmetic (badges a doc as
    // "Auto-added" in the Library), doesn't affect scope/locking at all.
    autoAddedSlugs: Array.isArray(autoAddedSlugs) ? autoAddedSlugs.slice() : []
  };
  try{ localStorage.setItem(_sk_jobKey(userId), JSON.stringify(job)); }catch(e){}
  skClearJobDraft(userId); // a real Job now exists — any half-filled draft is obsolete
  return job;
}

function skUpdateJobFields(userId, patch){
  const job = skGetActiveJob(userId);
  if(!job) return null;
  job.fields = Object.assign({}, job.fields, patch);
  try{ localStorage.setItem(_sk_jobKey(userId), JSON.stringify(job)); }catch(e){}
  return job;
}

/* Changes which documents THIS Job's own scope covers (used by "Edit Job
   Details"). Has no effect on an assignment's scope, if the Job is
   following one — that's changed separately via skSetJobAssignment. */
function skUpdateJobDocSlugs(userId, docSlugs, autoAddedSlugs){
  const job = skGetActiveJob(userId);
  if(!job) return null;
  job.docSlugs = Array.isArray(docSlugs) ? docSlugs.slice() : [];
  job.autoAddedSlugs = Array.isArray(autoAddedSlugs) ? autoAddedSlugs.slice() : [];
  try{ localStorage.setItem(_sk_jobKey(userId), JSON.stringify(job)); }catch(e){}
  return job;
}

/* Sets which of the 3 autofill tiers this Job uses — "basic" (A),
   "half" (B), or "full" (C). See JOB_AUTOFILL_ALWAYS_KEYS /
   JOB_MASTER_AUTOFILL_KEYS / JOB_AUTOFILL_HALF_KEYS above for exactly
   what each tier includes. */
function skUpdateJobAutofillMode(userId, autofillTier){
  const job = skGetActiveJob(userId);
  if(!job) return null;
  job.autofillTier = (autofillTier==="half"||autofillTier==="full") ? autofillTier : "basic";
  delete job.fullAutofill; // fully migrated off the old boolean now that this job has been touched
  try{ localStorage.setItem(_sk_jobKey(userId), JSON.stringify(job)); }catch(e){}
  return job;
}

/* Attach/change/clear which assignment the active job is following.
   Pass null to unlink (job goes back to unrestricted). */
function skSetJobAssignment(userId, assignmentId){
  const job = skGetActiveJob(userId);
  if(!job) return null;
  job.assignmentId = assignmentId || null;
  try{ localStorage.setItem(_sk_jobKey(userId), JSON.stringify(job)); }catch(e){}
  return job;
}

function skCloseJob(userId){
  const job = skGetActiveJob(userId);
  if(!job) return null;
  job.status = "closed";
  job.closedAt = new Date().toISOString();
  try{ localStorage.setItem(_sk_jobKey(userId), JSON.stringify(job)); }catch(e){}
  return job;
}

/* Clears the active job slot entirely (used before starting a fresh one). */
function skDeleteActiveJob(userId){
  try{ localStorage.removeItem(_sk_jobKey(userId)); }catch(e){}
}

/* =========================================================================
   PHASE 9 — JOB HISTORY / "SCENARIOS COMPLETED"
   =========================================================================
   Before Phase 9, closing a Job just flipped its status in the SAME single
   active-job slot — the moment a new Job was created, that old record was
   silently overwritten and gone for good. There was no way to answer "how
   many scenarios has this student finished?" at all. This section adds a
   real, append-only history, per student, of every Job that has ever been
   finished (completed in full, or closed early) — same storage pattern as
   the audit log in auth.js. ========================================================================= */
const SKELORA_JOB_HISTORY_PREFIX = "skelora_job_history_v1_";
function _sk_jobHistoryKey(userId){ return SKELORA_JOB_HISTORY_PREFIX + userId; }

function skGetJobHistory(userId){
  try{
    const raw = localStorage.getItem(_sk_jobHistoryKey(userId));
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  }catch(e){ return []; }
}
function _sk_saveJobHistory(userId, list){
  const capped = list.length > 200 ? list.slice(list.length - 200) : list;
  try{ localStorage.setItem(_sk_jobHistoryKey(userId), JSON.stringify(capped)); }catch(e){}
}

/* The document scope THIS job is actually measured against: an assignment
   (if it's following one) takes precedence, otherwise the job's own
   self-selected docSlugs. A job with neither has no measurable scope
   (returns []) — same "unrestricted, nothing to complete" case as
   skIsDocumentAllowedForJob below. */
function skGetJobDocScope(job){
  if(!job) return [];
  if(job.assignmentId){
    const assignment = (typeof skGetAssignment === "function") ? skGetAssignment(job.assignmentId) : null;
    if(assignment) return assignment.docSlugs.slice();
  }
  return Array.isArray(job.docSlugs) ? job.docSlugs.slice() : [];
}

/* PHASE 9c BUGFIX: the set of documents this Job can actually REACH —
   skGetJobDocScope() plus every one of THEIR prerequisites, transitively,
   computed live rather than stored. This exists because "Auto-add
   prerequisites" (the toggle in the Job doc-picker) being OFF means the
   Job's own docSlugs can legitimately be missing a real prerequisite —
   e.g. picking VGM Certificate + Insurance Certificate + Shipping
   Instructions without Booking Confirmation / Commercial Invoice / Sales
   Order / Proforma Invoice also selected. Before this function existed,
   skIsDocumentAllowedForJob() checked docSlugs membership ALONE — so those
   missing prerequisites were locked as "not part of this Shipment Lot",
   while the originally-picked documents were ALSO locked by their own
   normal "complete this first" prerequisite check. Neither could ever be
   opened: a permanent dead end with no document reachable at all, exactly
   what the OFF-mode gap warning at save time tries to flag in advance —
   but a student clicking "create anyway" still hit it. skIsDocumentAllowedForJob
   and the guided workflow (skTopologicalOrderDocs / skGetNextJobDocument)
   both use THIS reachable scope now, so a prerequisite is always openable
   the moment it's actually needed — without being force-added to the
   Job's own docSlugs, so it still doesn't count toward "X of Y documents
   finished in this Job" (skGetJobScopeProgress, below, deliberately keeps
   using the narrower skGetJobDocScope for that count — completing a
   detour prerequisite isn't itself a documents the student set out to do). */
function skGetJobReachableScope(job){
  const scope = skGetJobDocScope(job);
  if(scope.length === 0) return [];
  return (typeof skExpandDocSlugsWithPrerequisites === "function")
    ? skExpandDocSlugsWithPrerequisites(scope, job && job.fields ? job.fields.mode : undefined).expanded
    : scope;
}

/* {completed, total, done} against this job's own scope, reading this
   student's real progress store — done is true only once every document
   in scope has status "completed". A job with no scope (total:0) is never
   "done" this way; it just isn't tracked as a scenario. Deliberately uses
   skGetJobDocScope (the student's own picks), NOT skGetJobReachableScope —
   see the note on that function for why. */
/* BUGFIX (requested): saved document progress (skGetAllProgress) is keyed
   only by userId + docSlug — it was never scoped to a Job — because a few
   document types (Insurance Certificate, Weight Certificate, etc.) are
   shared between Export and Import scenarios. That meant finishing one
   Job and then starting a brand-new one that happens to reuse any of
   those same slugs made the new Job show that document as already
   "Finished" too, even though the student hadn't touched it for this Job.
   Fix: a completed document only counts toward THIS Job if it was last
   saved at/after this Job's own createdAt — i.e. the student actually
   worked on it while this Job was the active one. Older completions
   (from a previous, already-archived Job) simply don't count here, so
   the document goes back to "not done" for the new Job, exactly like any
   other not-yet-started document — the student can open and redo it
   (engine.js already supports re-doing a completed exercise; see
   alreadyCompleted handling in renderComplete/boot). Nothing about how
   or where progress itself is saved has changed, so every other reader
   of skGetAllProgress/skGetDocProgress (Document Library badges,
   instructor dashboard, lifetime stats, prerequisite checks) is
   unaffected — this only changes what counts as "done for THIS Job". */
function skIsDocCompletedForJob(userId, slug, job){
  const p = (typeof skGetDocProgress === "function") ? skGetDocProgress(userId, slug) : null;
  if(!p || p.status !== "completed") return false;
  if(!job || !job.createdAt) return true; // legacy job with no createdAt — behave as before
  const completedAt = p.updatedAt || p.startedAt;
  if(!completedAt) return true;
  return new Date(completedAt).getTime() >= new Date(job.createdAt).getTime();
}


/* ---- v54: progress as the ACTIVE Job sees it -------------------------------------------------------------------------
   Saved document progress is keyed by user + document only, so anything left over from an EARLIER shipment (a document
   that was auto-added as a prerequisite, one finished outside the Job's picked list, or data saved before the previous
   lot was archived) used to leak into the next Job: the first document opened "You already completed this exercise",
   and the cross-document check compared the new Create-a-Job details with the OLD shipment's saved values.
   A record only belongs to the active Job if it was last saved at / after the Job's own createdAt. With no active Job
   (free practice) nothing is filtered, so the Document Library, My Progress and the instructor views are unchanged. */
function _sk_progressIsStale(job, p){
  if(!job || !job.createdAt || !p) return false;
  const t = p.updatedAt || p.startedAt || p.completedAt;
  if(!t) return false;                                    // cannot tell -> behave as before
  const ts = new Date(t).getTime(), js = new Date(job.createdAt).getTime();
  return isFinite(ts) && isFinite(js) && ts < js;
}
function skGetDocProgressForJob(userId, slug){
  const p = (typeof skGetDocProgress === "function") ? skGetDocProgress(userId, slug) : null;
  return (p && _sk_progressIsStale(skGetActiveJob(userId), p)) ? null : p;
}
function skGetJobScopedProgress(userId){
  const all = (typeof skGetAllProgress === "function") ? (skGetAllProgress(userId) || {}) : {};
  const job = skGetActiveJob(userId);
  if(!job || !job.createdAt) return all;
  const out = {};
  Object.keys(all).forEach(k=>{ if(!_sk_progressIsStale(job, all[k])) out[k] = all[k]; });
  return out;
}

function skGetJobScopeProgress(userId, job){
  const scope = skGetJobDocScope(job);
  if(scope.length === 0) return {completed: 0, total: 0, done: false};
  const completed = scope.filter(slug => skIsDocCompletedForJob(userId, slug, job)).length;
  return {completed, total: scope.length, done: completed === scope.length};
}

/* =========================================================================
   PHASE 9b — GUIDED JOB WORKFLOW (work through a Job's documents in order)
   ========================================================================= */

/* Orders `slugs` so every document's prerequisites (per workflow-rules.js's
   DOC_PREREQUISITES chain) come before it — a plain topological sort
   (DFS-based). Callers now pass skGetJobReachableScope(job) (already
   expanded with prerequisites), not the raw docScope, so this ordering is
   always completable top-to-bottom without ever hitting a document still
   locked by an unmet prerequisite — regardless of whether the student's
   own picks included those prerequisites or not. Slugs outside `slugs`
   (or ones skGetPrerequisites doesn't know about) are simply not chased
   further. */
/* v50: the guided order is the Recommended Document Workflow (WORKFLOW_ORDER, workflow-rules.js — the same chain the Shipments page
   shows), NOT the order the documents happened to be ticked in the picker (which is alphabetical inside each category and made
   "Next" jump e.g. from Commercial Invoice to Bill of Exchange, or start an import with Bill of Exchange). Prerequisites are still
   pulled in front of the document that needs them. Slugs the chain doesn't list keep their given order, after the listed ones. */
let _skWfIndex = null;
function skWorkflowIndex(){
  if(_skWfIndex) return _skWfIndex;
  const idx = {};
  try{
    if(typeof WORKFLOW_ORDER !== "undefined" && typeof EXERCISES !== "undefined"){
      WORKFLOW_ORDER.forEach((title, i)=>{
        const url = EXERCISES[title];
        const mm = url ? /[?&]doc=([^&#]+)/.exec(url) : null;
        const slug = mm ? decodeURIComponent(mm[1]) : null;
        if(slug && idx[slug] === undefined) idx[slug] = i;
      });
    }
  }catch(e){}
  if(Object.keys(idx).length) _skWfIndex = idx;
  return idx;
}
/* The Recommended Document Workflow chain is export-led (e.g. it puts the inland-transport documents - Vehicle Inspection, Dispatch Note,
   Lorry Receipt - in the middle, before the import documents). For IMPORT shipments those belong AFTER customs clearance, and the
   importer's own paperwork (authorization, LC, import invoice / packing list) comes before the freight documents. So imports use this
   chain instead; any document it doesn't list falls back to the general chain, after the listed ones. */
const SK_IMPORT_CHAIN = [
  "icegate-registration-form","registration-cum-membership-certificate","vendor-master","supplier-evaluation","purchase-requisition",
  "request-for-quotation","vendor-comparison-statement","purchase-order","import-permit","import-license","importer-authorization",
  "letter-of-credit","bank-guarantee","ocean-freight-quotation","flight-schedule","cargo-acceptance","import-invoice","import-packing-list",
  "marine-insurance-policy","insurance-certificate","certificate-of-origin","gsp-certificate-of-origin","certificate-of-analysis",
  "fumigation-certificate","phytosanitary-certificate","weight-certificate","health-certificate","halal-kosher-certificate",
  "dangerous-goods-declaration","msds","master-bill-of-lading","house-bill-of-lading","bill-of-lading-sea","sea-waybill","multimodal-transport-document",
  "air-waybill","air-freight-invoice","uld-manifest","freight-invoice-sea","bill-of-exchange","cargo-manifest","transshipment-permit",
  "importer-security-filing","arrival-notice","container-destuffing","import-checklist","bill-of-entry","customs-declaration","assessment-copy",
  "duty-calculation","duty-challan","examination-report","out-of-charge","delivery-order","customs-gate-pass","demurrage-detention-invoice",
  "equipment-interchange-receipt","cfs-gate-pass","vehicle-inspection-report","road-permit","trip-sheet","delivery-challan","dispatch-note",
  "lorry-receipt","e-way-bill","weighbridge-slip","dock-receipt","fuel-slip","toll-receipt","freight-memo","transport-invoice",
  "goods-receipt-note","put-away-slip","warehouse-receipt","bin-card","damage-report","cargo-survey-damage-claim-report",
  "marine-insurance-claim-form","proof-of-delivery","letter-of-indemnity","vendor-bill","payment-voucher","credit-note","debit-note",
  "bank-realization-certificate","inventory-valuation-report"
];
let _skImpIndex = null;
function skSortSlugsByWorkflow(slugs, mode){
  const idx = skWorkflowIndex();
  let imp = null;
  if(mode && /import/i.test(String(mode))){
    if(!_skImpIndex){ _skImpIndex = {}; SK_IMPORT_CHAIN.forEach((s, i)=>{ _skImpIndex[s] = i; }); }
    imp = _skImpIndex;
  }
  const rank = s => imp ? (imp[s] !== undefined ? imp[s] : 1000 + (idx[s] === undefined ? 1e6 : idx[s]))
                        : (idx[s] === undefined ? 1e6 : idx[s]);
  return (slugs || []).map((s, i)=>({s, i, w: rank(s)}))
    .sort((a, b)=>(a.w - b.w) || (a.i - b.i)).map(x=>x.s);
}
function skTopologicalOrderDocs(slugs, mode, keepSet){
  slugs = skSortSlugsByWorkflow(slugs, mode);
  const inScope = new Set(slugs || []);
  const visited = new Set();
  const order = [];
  function visit(slug){
    if(visited.has(slug) || !inScope.has(slug)) return;
    visited.add(slug);
    const prereqs = (typeof skGetPrerequisites === "function") ? skGetPrerequisites(slug, mode, keepSet) : [];
    prereqs.forEach(visit);
    order.push(slug);
  }
  (slugs || []).forEach(visit);
  return order;
}

/* The next document the student should work on for their active Job — in
   prerequisite-safe order, skipping anything already completed. Walks the
   REACHABLE scope (docScope + prerequisites, see skGetJobReachableScope)
   so a detour prerequisite the student didn't explicitly pick still gets
   surfaced and worked through automatically, same as a document they did
   pick — the guided flow never stalls on something reachable-but-not-
   selected. Returns null once every reachable document is done (or if the
   Job has no scope at all). This is what powers both the dashboard's
   "Start Working" button and the auto-advance prompt on each document's
   completion screen (see engine.js renderComplete()). */
function skGetNextJobDocument(userId, job){
  const scope = skGetJobReachableScope(job);
  if(scope.length === 0) return null;
  const ordered = skTopologicalOrderDocs(scope, job.fields ? job.fields.mode : undefined, new Set(skGetJobDocScope(job)));
  return ordered.find(slug => !skIsDocCompletedForJob(userId, slug, job)) || null;
}

/* Archives the active Job into this student's Job History and clears the
   active slot so a new Job can start clean. Marks it "completed" if every
   document in scope is done, otherwise "closed" (an early/manual close,
   e.g. via the dashboard's "Close This Job" button) — only "completed"
   entries count toward the "Scenarios Completed" stat. Does NOT touch any
   completed document or its saved progress — only the Job record itself
   moves into history. Returns the archived record, or null if there was
   no active job. */

/* v51: shipment completion summary - how many documents were completed, when each was started / completed and how long it
   took, and which ones were filed through ICEGATE. Built from the progress record and the audit log that already exist,
   and snapshotted into the Job History when the lot is finished so it can be opened again later. */
function skFmtDuration(sec){
  if(sec === null || sec === undefined || !isFinite(sec)) return "—";
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec/3600), m = Math.floor((sec%3600)/60), r = sec%60;
  if(h) return h + "h " + String(m).padStart(2,"0") + "m";
  if(m) return m + "m " + String(r).padStart(2,"0") + "s";
  return r + "s";
}
function skBuildJobSummary(userId, job){
  if(!userId || !job) return null;
  /* v56: list EVERY document of the lot - the ones the student picked, the prerequisites the app added for them, and anything
     else worked on while this lot was open (before, only the picked documents were listed, so a lot of 16 documents showed 1) */
  const picked = (typeof skGetJobDocScope === "function") ? skGetJobDocScope(job) : (job.docSlugs || []);
  const pickedSet = new Set(picked);
  let reach = [];
  try{ reach = (typeof skGetJobReachableScope === "function") ? (skGetJobReachableScope(job) || []) : []; }catch(e){ /* optional */ }
  const all = (typeof skGetAllProgress === "function") ? (skGetAllProgress(userId) || {}) : {};
  const scopeSet = new Set(picked.concat(reach));
  const jobStart = job.createdAt ? new Date(job.createdAt).getTime() : NaN;
  Object.keys(all).forEach(k=>{
    if(scopeSet.has(k)) return;
    const t = all[k] && (all[k].updatedAt || all[k].startedAt);
    if(isFinite(jobStart) && t && new Date(t).getTime() >= jobStart) scopeSet.add(k);
  });
  const scope = Array.from(scopeSet);
  const autoSet = new Set(Array.isArray(job.autoAddedSlugs) ? job.autoAddedSlugs : []);
  const rows = scope.map(slug=>{
    let p = all[slug] || {};
    if(typeof _sk_progressIsStale === "function" && _sk_progressIsStale(job, p)) p = {};   // left over from an earlier lot
    const log = (typeof skGetAuditLog === "function") ? skGetAuditLog(userId, slug) : [];
    const completions = log.filter(e=>e.action==="completed").sort((a,b)=>new Date(a.ts)-new Date(b.ts));
    const starts = log.filter(e=>e.action==="started").sort((a,b)=>new Date(a.ts)-new Date(b.ts));
    const done = p.status === "completed";
    const lastC = completions.length ? completions[completions.length-1].ts : (done ? (p.updatedAt || null) : null);
    let startedAt = null;
    if(lastC){ const pre = starts.filter(x=>new Date(x.ts) <= new Date(lastC)).pop(); startedAt = pre ? pre.ts : (p.startedAt || null); }
    else startedAt = p.startedAt || null;
    let seconds = (done && startedAt && lastC) ? Math.max(0, Math.round((new Date(lastC) - new Date(startedAt))/1000)) : null;
    if(p.viaTcos){
      /* ICEGATE documents are completed from the ICEGATE side, so the Logistics clock never ran for them. Use the filing time that
         ICEGATE measured (active time on the filing steps); where none was recorded show "—" instead of a misleading 0s. */
      if(typeof p.tcosSeconds === "number" && p.tcosSeconds > 0){
        seconds = Math.round(p.tcosSeconds);
        if(lastC) startedAt = new Date(new Date(lastC).getTime() - seconds*1000).toISOString();
      } else seconds = null;
    }
    const cfg = (typeof DOCUMENT_CONFIGS !== "undefined") ? DOCUMENT_CONFIGS[slug] : null;
    return {slug, title: (cfg && cfg.title) || p.docTitle || slug, status: done ? "completed" : (p.status || "not-started"),
      startedAt, completedAt: done ? lastC : null, seconds, attempts: completions.length,
      viaTcos: !!p.viaTcos, ref: p.tcosRef || "", autoAdded: autoSet.has(slug) || !pickedSet.has(slug)};
  });
  const doneRows = rows.filter(r=>r.status==="completed").sort((a,b)=>new Date(a.completedAt||0)-new Date(b.completedAt||0));
  const pending = rows.filter(r=>r.status!=="completed");
  const ordered = doneRows.concat(pending).map((r,i)=>Object.assign({n:i+1}, r));
  const starts = ordered.map(r=>r.startedAt).filter(Boolean).map(x=>new Date(x).getTime());
  const ends = doneRows.map(r=>new Date(r.completedAt).getTime()).filter(x=>isFinite(x));
  const f = job.fields || {};
  return {
    jobId: job.jobId, mode: f.mode || "", origin: f.origin || "", destination: f.destination || "",
    exporter: f.sellerName || "", importer: f.buyerName || "",
    createdAt: job.createdAt, generatedAt: new Date().toISOString(),
    totalDocs: ordered.length, completedDocs: doneRows.length,
    workingSeconds: doneRows.reduce((a,r)=>a+(r.seconds||0),0),
    elapsedSeconds: (starts.length && ends.length) ? Math.max(0, Math.round((Math.max.apply(null,ends) - Math.min.apply(null,starts))/1000)) : null,
    firstStart: starts.length ? new Date(Math.min.apply(null,starts)).toISOString() : null,
    lastCompletion: ends.length ? new Date(Math.max.apply(null,ends)).toISOString() : null,
    icegateCount: doneRows.filter(r=>r.viaTcos).length,
    icegateSeconds: doneRows.filter(r=>r.viaTcos).reduce((a,r)=>a+(r.seconds||0),0),
    autoAddedCount: ordered.filter(r=>r.autoAdded).length,
    rows: ordered
  };
}

/* v51: when a Shipment Lot is finished its documents are archived in the Job History (summary snapshot) and the live
   per-document progress / audit trail of that lot is cleared. Otherwise the next lot inherited the old lot's completed
   documents and their values, and the cross-document checks then compared the new details against the old shipment. */
function skClearJobScopeData(userId, slugs, job){
  try{
    const set = new Set(slugs || []);
    const all = skGetAllProgress(userId);
    const jobStart = (job && job.createdAt) ? new Date(job.createdAt).getTime() : NaN;
    Object.keys(all).forEach(k=>{
      if(set.has(k)){ delete all[k]; return; }
      /* v54: also every record worked on DURING this lot - e.g. documents the app auto-added as prerequisites, which are
         not in the student's own picked list and used to be left behind for the next lot to trip over */
      const t = all[k] && (all[k].updatedAt || all[k].startedAt);
      if(isFinite(jobStart) && t && new Date(t).getTime() >= jobStart) delete all[k];
    });
    localStorage.setItem(_sk_progressKey(userId), JSON.stringify(all));
    const raw = JSON.parse(localStorage.getItem(_sk_auditKey(userId)) || "[]");
    localStorage.setItem(_sk_auditKey(userId), JSON.stringify(raw.filter(e=>!set.has(e.slug))));
  }catch(e){ /* never block finishing a lot */ }
}

function skFinishJob(userId){
  const job = skGetActiveJob(userId);
  if(!job) return null;
  const scopeProgress = skGetJobScopeProgress(userId, job);
  const finished = Object.assign({}, job, {
    status: scopeProgress.done ? "completed" : "closed",
    finishedAt: new Date().toISOString(),
    docSlugs: skGetJobDocScope(job),
    documentsCompleted: scopeProgress.completed,
    documentsTotal: scopeProgress.total
  });
  try{ finished.summary = skBuildJobSummary(userId, job); }catch(e){ /* summary is a convenience; never block finishing */ }
  skClearJobDraft(userId);   // v51: a finished shipment must never leave its details behind as an auto-restored draft
  const history = skGetJobHistory(userId);
  history.push(finished);
  _sk_saveJobHistory(userId, history);
  skDeleteActiveJob(userId);
  /* v54: clear the picked documents AND the auto-added prerequisites that belonged to this lot */
  let _reach = [];
  try{ _reach = skGetJobReachableScope(job) || []; }catch(e){ /* optional */ }
  skClearJobScopeData(userId, Array.from(new Set((finished.docSlugs || []).concat(_reach))), job);
  return finished;
}

/* Merges an imported Job History array (from another lab computer's "My
   Progress" export) into this student's own history — deduped by jobId,
   so re-importing the same file twice (or importing after already having
   some local history) never double-counts a scenario. Same shape/pattern
   as skMergeAuditLog in auth.js. Returns how many NEW entries were added. */
function skMergeJobHistory(userId, importedHistory){
  if(!userId || !Array.isArray(importedHistory) || importedHistory.length===0) return 0;
  const existing = skGetJobHistory(userId);
  const seen = new Set(existing.map(j => j.jobId));
  let added = 0;
  importedHistory.forEach(j=>{
    if(!j || !j.jobId || seen.has(j.jobId)) return;
    seen.add(j.jobId);
    existing.push(j);
    added++;
  });
  existing.sort((a,b) => new Date(a.finishedAt||a.createdAt) - new Date(b.finishedAt||b.createdAt));
  _sk_saveJobHistory(userId, existing);
  return added;
}

/* Restores a Job object exactly as exported from another lab computer's
   "My Progress" file — used when a student switches computers mid-
   semester. Also bumps this computer's Job ID sequence counter past the
   imported job's number if needed, so the NEXT Job this student creates
   here can't collide with one they already made elsewhere (e.g. importing
   SKL-2026-00003 on a computer whose local counter is still at 1). */
function skRestoreJob(userId, job){
  if(!userId || !job || !job.jobId) return null;
  try{
    localStorage.setItem(_sk_jobKey(userId), JSON.stringify(job));
    const m = /-(\d+)$/.exec(job.jobId);
    if(m){
      const importedN = parseInt(m[1], 10);
      const currentN = parseInt(localStorage.getItem(_sk_jobSeqKey(userId)) || "0", 10);
      if(importedN > currentN) localStorage.setItem(_sk_jobSeqKey(userId), String(importedN));
    }
  }catch(e){}
  return job;
}

/* PHASE 9: by default, only these Job Master fields are allowed to
   silently pre-fill a fresh document — the exporter/importer's basic
/* PHASE 12: replaced the old single ON/OFF "fullAutofill" toggle with 3
   tiers (job.autofillTier: "basic" | "half" | "full") plus a 4th category
   that ALWAYS propagates no matter what tier is picked. Old jobs saved
   before this phase only have job.fullAutofill (boolean) - see the
   fallback in skBuildJobContextFromData below, so they keep working
   without needing a migration step.
   - ALWAYS: every Item row (see JOB_ITEM_FIELD_MAP + job.fields.items[]
     below) - the user explicitly needs these to flow into every selected
     document's item table regardless of tier, since re-typing the same
     HSN code into 10 different documents is exactly the repetitive
     busywork autofill exists to remove. Items are handled entirely
     separately from JOB_FIELD_MAP now (see __jobItems below), so this
     list only matters for the two legacy single-value keys older saved
     jobs might still carry from before Phase 13's multi-item rework.
   - A / "basic": just Exporter/Importer name + address + signatory.
   - B / "half": basic + the trade-essential identifiers a student would
     want without yet wanting every operational/logistics field.
   - C / "full": everything JOB_FIELD_MAP defines a contextKey for.

   BUGFIX (this phase): Item rows used to be their own "ALWAYS" category —
   every Goods/Item detail (HSN, quantity, weight, brand, etc.) propagated
   into every selected document's item table no matter which tier box was
   ticked, so the A/B/C picker never actually controlled Goods details at
   all. That's now gated the same way as every other Job field, via
   JOB_ITEM_BASIC_KEYS / JOB_ITEM_HALF_KEYS below (full = every item key,
   same null-filter pattern as JOB_MASTER/HALF above) — see the tier
   filtering in the __jobItems block further down. */
const JOB_AUTOFILL_ALWAYS_KEYS = ["cargo", "hsCode"]; // legacy single-item keys only - see note above
const JOB_MASTER_AUTOFILL_KEYS = ["sellerName", "sellerAddress", "sellerCountry", "buyerName", "buyerAddress", "destination", "authorizedSignatory"];
const JOB_AUTOFILL_HALF_KEYS = JOB_MASTER_AUTOFILL_KEYS.concat([
  "sellerGSTIN", "sellerIEC", "sellerPAN", "sellerPhone", "sellerEmail", "buyerGSTIN", "buyerIEC", "buyerPhone", "buyerEmail", "poNumber", "currency", "incoterm",
  "portOfLoading", "portOfDischarge", "quantity", "grossWeight"
]);
// Same A/B/C idea, one level down, for each row in job.fields.items[]:
// A/basic = just enough to identify what the product IS; B/half adds the
// trade-essential identifiers (HS code, price, weight, origin country);
// C/full = every JOB_ITEM_FIELD_MAP column, tier===null below means "no
// filter" exactly like JOB_FIELD_MAP's own full tier.
const JOB_ITEM_BASIC_KEYS = ["product", "description", "quantity", "unit"];
const JOB_ITEM_HALF_KEYS = JOB_ITEM_BASIC_KEYS.concat(["hsCode", "unitPrice", "weight", "countryOfManufacture"]);

/* Returns the Job Master's fields as a transaction-context map, in the
   EXACT {contextKey: {value, sourceSlug, sourceTitle}} shape that
   skGetTransactionContext() in workflow-rules.js builds from completed
   documents — so the two merge with a single Object.assign, no new
   plumbing needed in engine.js. sourceSlug is a synthetic "job-master"
   (not a real document slug) purely for provenance if ever displayed. */
function skGetJobContext(userId){
  return skBuildJobContextFromData(skGetActiveJob(userId));
}

/* Same job-context logic as skGetJobContext, but takes a Job object
   directly instead of reading localStorage via userId — needed so the
   Phase 7 instructor dashboard can score an imported student's Job (from
   another lab computer's export file, see skExportComputerData). */
function skBuildJobContextFromData(job){
  const context = {};
  if(!job || job.status !== "in-progress") return context;
  // Backward compatible: a job saved before Phase 12 only has the old
  // boolean job.fullAutofill (true meant everything, false/undefined
  // meant basic-only) - map that onto the new 3-tier system once.
  const tier = job.autofillTier || (job.fullAutofill ? "full" : "basic");
  const allowedKeys = tier==="full" ? null /* null = no filter, everything with a contextKey */
    : tier==="half" ? JOB_AUTOFILL_HALF_KEYS
    : JOB_MASTER_AUTOFILL_KEYS;
  JOB_FIELD_MAP.forEach(f=>{
    if(!f.contextKey) return;
    const alwaysOn = JOB_AUTOFILL_ALWAYS_KEYS.includes(f.key);
    if(!alwaysOn && allowedKeys && !allowedKeys.includes(f.key)) return; // outside this tier, and not one of the always-on item/goods fields
    const val = job.fields[f.key];
    if(val===undefined || val===null || val==="") return;
    context[f.contextKey] = {value: val, sourceSlug: "job-master", sourceTitle: `Shipment Lot ${job.jobId}`};
  });

  // Mode of transport. ~15 documents ask "Mode of Transport" (Sea / Air / Road...) as a required dropdown, but only the two
  // checklists were ever filled from the Job — so in an Air Job a student could still pick "Sea" on the Packing List, Bill of
  // Entry or Insurance Certificate and the Job would silently disagree with its own documents. Derived from the Shipment Mode,
  // for the half and full autofill tiers (it is a scenario given, not a detail to look up). The variants exist because the
  // documents word the options differently ("Sea Freight", "Sea — IMDG Code", ...).
  if(tier !== "basic"){
    const m = job.fields.mode || "";
    const grp = /^Sea /.test(m) ? "Sea" : /^Air /.test(m) ? "Air" : /^Road/.test(m) ? "Road" : "";
    if(grp){
      const mk = v => ({value: v, sourceSlug: "job-master", sourceTitle: `Shipment Lot ${job.jobId}`});
      context["txn.mode"] = mk(grp);                                              // import/export checklists: Sea | Air
      context["txn.transportMode"] = mk(grp);                                     // Sea | Air | Road
      context["txn.transportModeFreight"] = mk(grp === "Road" ? "Road" : grp + " Freight");   // purchase order "Ship Via"
      context["txn.transportModeDG"] = mk({Sea: "Sea — IMDG Code", Air: "Air — IATA DGR", Road: "Road — ADR"}[grp]);   // DG declaration
      if(grp === "Air") context["txn.shipmentTypeAir"] = mk("Air Cargo");         // security declaration (sea has FCL/LCL: not guessed)
    }
  }

  // Air-mode IATA code derivation — Air Waybill-family documents use their
  // OWN contextKeys (txn.airportOfLoading / txn.airportOfDischarge, a
  // 3-letter IATA code) rather than the general txn.portOfLoading /
  // txn.portOfDischarge (a full port/airport name) that Sea-mode documents
  // use, since an AWB genuinely only wants the 3-letter code. Rather than
  // ask the student to enter the same airport twice, pull the code straight
  // out of the "(BOM)"-style tag already in INDIA_LOADING_PORTS /
  // DISCHARGE_PORTS_BY_COUNTRY's air entries — same gating (tier + always-
  // on) as the field it's derived from, and it's a no-op for Sea/Road/
  // Warehouse jobs or any port typed in free-text without a code in it.
  if(/^Air /.test(job.fields.mode||"")){
    const codeFrom = v => { const m = /\(([A-Z]{3})\)/.exec(v||""); return m ? m[1] : null; };
    if(context["txn.portOfLoading"]){
      const code = codeFrom(context["txn.portOfLoading"].value);
      if(code) context["txn.airportOfLoading"] = Object.assign({}, context["txn.portOfLoading"], {value: code});
    }
    if(context["txn.portOfDischarge"]){
      const code = codeFrom(context["txn.portOfDischarge"].value);
      if(code) context["txn.airportOfDischarge"] = Object.assign({}, context["txn.portOfDischarge"], {value: code});
    }
    // Flight-derived values the Air Waybill / manifests need and the student shouldn't have to
    // re-type: airline 2-letter code and AWB 3-digit prefix.
    // Same tier gating as the fields they come from (carrier / flight number are full-tier only).
    const carrierCtx = context["txn.carrierName"] || context["txn.vesselName"];
    const flightCtx = context["txn.voyageNo"];
    if(carrierCtx || flightCtx){
      const base = carrierCtx || flightCtx;
      const carrierName = carrierCtx ? String(carrierCtx.value) : "";
      let code = AIR_CARRIER_CODE_MAP[carrierName] || null;
      if(!code && flightCtx){ const m = /^([A-Z0-9]{2})\d{1,4}$/.exec(String(flightCtx.value||"")); if(m) code = m[1]; }
      if(code) context["txn.airlineCode"] = Object.assign({}, base, {value: code});
      const prof = skAirProfile(carrierName);
      if(prof && prof.awbPrefix) context["txn.airlinePrefix"] = Object.assign({}, base, {value: prof.awbPrefix});
    }
  }
  // "Vessel / Flight Details" (Bill of Entry, Dangerous Goods Declaration, Insurance Certificate) is ONE
  // free-text box that wants "<vessel or airline> / <voyage or flight no.>" — build it from the two Job
  // fields so it isn't re-typed. Sea and Air only (a Road job has neither).
  if(/^(Sea|Air) /.test(job.fields.mode||"") && context["txn.vesselName"] && context["txn.voyageNo"]){
    context["txn.vesselFlightDetails"] = Object.assign({}, context["txn.vesselName"], {value: context["txn.vesselName"].value + " / " + context["txn.voyageNo"].value});
  }

  // PHASE 13: multi-item support — every row in job.fields.items.
  // BUGFIX (this phase): this used to ignore autofillTier completely and
  // always send every item column, regardless of the A/B/C box picked —
  // now filtered by the same tier the job-level fields above already use
  // (itemAllowedKeys mirrors the allowedKeys logic a few lines up: null
  // for "full" = no filter, otherwise only that tier's item keys).
  // context.__jobItems is an ARRAY of per-row {contextKey: value} maps,
  // consumed by skApplyContextAutofill (workflow-rules.js) to write one
  // row per item into a document's item table. The first item's values
  // are ALSO flattened into the regular context map above, so a
  // document's own standalone single-value field (e.g. a lone "HS Code"
  // text field, not a table) still autofills the same way it always has.
  const itemAllowedKeys = tier==="full" ? null
    : tier==="half" ? JOB_ITEM_HALF_KEYS
    : JOB_ITEM_BASIC_KEYS;
  const items = Array.isArray(job.fields.items) ? job.fields.items : [];
  let nonEmptyItems = items.filter(row => JOB_ITEM_FIELD_MAP.some(f => row && row[f.key]));
  // Backward compatible: a job saved before Phase 13's multi-item rework
  // has no items[] at all, just the old flat cargo/hsCode/itemQuantity/
  // itemUnit/itemUnitPrice/itemWeight fields directly on job.fields.
  // Synthesize a single legacy item row from those so an old Job doesn't
  // silently lose its item data on this update.
  if(nonEmptyItems.length===0){
    const legacy = {
      description: job.fields.cargo, hsCode: job.fields.hsCode, quantity: job.fields.itemQuantity,
      unit: job.fields.itemUnit, unitPrice: job.fields.itemUnitPrice, weight: job.fields.itemWeight
    };
    if(Object.values(legacy).some(v=>v)) nonEmptyItems = [legacy];
  }
  if(nonEmptyItems.length){
    context.__jobItems = nonEmptyItems.map(row=>{
      const rowCtx = {};
      JOB_ITEM_FIELD_MAP.forEach(f=>{
        if(itemAllowedKeys && !itemAllowedKeys.includes(f.key)) return; // outside this tier
        if(row[f.key]===undefined || row[f.key]===null || row[f.key]==="") return;
        rowCtx[f.contextKey] = row[f.key];
      });
      return rowCtx;
    });
    const first = nonEmptyItems[0];
    JOB_ITEM_FIELD_MAP.forEach(f=>{
      if(itemAllowedKeys && !itemAllowedKeys.includes(f.key)) return; // outside this tier
      if(first[f.key]===undefined || first[f.key]===null || first[f.key]==="") return;
      context[f.contextKey] = {value: first[f.key], sourceSlug: "job-master", sourceTitle: `Shipment Lot ${job.jobId}`};
    });
  }
  // CONTAINERS: Container 1 is the regular containerNo / containerCompany pair; any further containers live in
  // job.fields.extraContainers[]. context.__jobContainers is an ARRAY with one {contextKey: value} map per container,
  // consumed by skApplyContextAutofill (workflow-rules.js) to write one row per container into a document's
  // container table (Dock Receipt, Container Load Plan). Same tier as containerNo itself (Full / "C").
  if(!allowedKeys || allowedKeys.includes("containerNo")){
    const cRows = [];
    const jf = job.fields || {};
    if(jf.containerNo || jf.containerCompany) cRows.push({no: jf.containerNo || "", co: jf.containerCompany || ""});
    (Array.isArray(jf.extraContainers) ? jf.extraContainers : []).forEach(r=>{
      if(r && (r.containerNo || r.containerCompany)) cRows.push({no: r.containerNo || "", co: r.containerCompany || ""});
    });
    if(cRows.length){
      context.__jobContainers = cRows.map(r=>{
        const c = {};
        if(r.no) c["txn.containerNo"] = r.no;
        if(r.co) c["txn.containerCompany"] = r.co;
        return c;
      });
    }
  }
  return context;
}

/* =========================================================================
   PHASE 8 — MODE-SPECIFIC WORKFLOWS
   =========================================================================
   Classifies which of the 81 documents genuinely apply to which of the 6
   Job modes, based on (a) each document's own moduleLabel in
   documents-data.js, and (b) its real position in the PREREQUISITES chain
   in workflow-rules.js (e.g. Mate Receipt only ever appears in the sea leg
   of that chain, so it's Sea-only regardless of label; Dispatch Note
   appears both in the road-to-port leg AND is labeled "Warehouse
   Documentation", so it's tagged for both).

   This is INFORMATIONAL ONLY, per the master prompt's own "do not over-
   automate" instruction (section 15) — a document not applicable to the
   active Job's mode is labeled as such and excluded from that Job's
   completion denominator, but a student can still open and complete it.
   Nothing here changes lock/unlock logic (PREREQUISITES, section 6) or
   removes access to any of the 81 documents.

   A handful of these are genuinely ambiguous even after checking both
   signals (e.g. whether Purchase Order/RFQ/Vendor Bill represent a
   separate domestic-procurement track or are themselves part of importing
   raw materials internationally) — those are tagged ALL_MODES (available
   everywhere, never marked "not applicable"), which is the safe default
   whenever the classification was uncertain rather than guessing narrow.
   ========================================================================= */
const ALL_MODES = ["Sea Export","Sea Import","Air Export","Air Import","Road / Domestic","Warehouse Transfer"];

const MODE_APPLICABILITY = {
  /* Reviewed document-by-document against real practice. Import jobs also move cargo by road from the port / airport to the
     consignee, so the road-leg documents (lorry receipt, trip sheet, weighbridge slip, vehicle inspection) apply to imports
     too; export goods moving to the port need an e-way bill; a stock transfer between own godowns travels on a delivery
     challan + lorry receipt; an importer receives fumigation / analysis certificates and credit/debit notes from the
     supplier; the US Importer Security Filing is a data requirement for US-BOUND ocean cargo, i.e. an Indian EXPORT job
     (it was filed under Sea Import, which is the wrong direction). */
  "health-certificate": ["Sea Export", "Air Export", "Sea Import", "Air Import"],
  "haccp-certificate": ["Sea Export", "Air Export", "Sea Import", "Air Import"],
  "catch-certificate": ["Sea Export", "Air Export"],   // fish-export (EU IUU) certificate
  "export-license": ["Sea Export", "Air Export"],
  "import-license": ["Sea Import", "Air Import"],
  "are-1": ["Sea Export", "Air Export"],
  "uld-manifest": ["Air Export", "Air Import"],
  "vendor-comparison-statement": ALL_MODES,
  "bin-card": ALL_MODES,   // warehouse documents apply to every Shipment Mode: exporters stock, pick and issue goods for stuffing; importers receive cleared cargo into a godown
  "cycle-count-sheet": ALL_MODES,   // warehouse documents apply to every Shipment Mode: exporters stock, pick and issue goods for stuffing; importers receive cleared cargo into a godown
  "trip-sheet": ["Sea Export", "Sea Import", "Air Export", "Air Import", "Road / Domestic"],
  "weighbridge-slip": ["Sea Export", "Sea Import", "Air Export", "Air Import", "Road / Domestic", "Warehouse Transfer"],
  "icegate-registration-form": ["Sea Export", "Sea Import", "Air Export", "Air Import"],   // customs registration: international modes only
  "vendor-master": ["Sea Export", "Sea Import", "Air Export", "Air Import", "Road / Domestic", "Warehouse Transfer"],
  "supplier-evaluation": ["Sea Export", "Sea Import", "Air Export", "Air Import", "Road / Domestic", "Warehouse Transfer"],
  "purchase-requisition": ["Sea Export", "Sea Import", "Air Export", "Air Import", "Road / Domestic", "Warehouse Transfer"],
  "request-for-quotation": ["Sea Export", "Sea Import", "Air Export", "Air Import", "Road / Domestic", "Warehouse Transfer"],
  "purchase-order": ["Sea Export", "Sea Import", "Air Export", "Air Import", "Road / Domestic", "Warehouse Transfer"],
  "vendor-bill": ["Sea Export", "Sea Import", "Air Export", "Air Import", "Road / Domestic", "Warehouse Transfer"],
  "payment-voucher": ["Sea Export", "Sea Import", "Air Export", "Air Import", "Road / Domestic", "Warehouse Transfer"],
  "inventory-valuation-report": ["Sea Export", "Sea Import", "Air Export", "Air Import", "Road / Domestic", "Warehouse Transfer"],
  "proforma-invoice": ["Sea Export", "Air Export"],
  "sales-order": ["Sea Export", "Air Export", "Road / Domestic"],
  "commercial-invoice": ["Sea Export", "Air Export"],
  "tax-invoice-gst": ["Road / Domestic", "Warehouse Transfer", "Sea Import", "Air Import"],
  "packing-list": ["Sea Export", "Air Export"],
  "stock-transfer-note": ALL_MODES,   // warehouse documents apply to every Shipment Mode: exporters stock, pick and issue goods for stuffing; importers receive cleared cargo into a godown
  "picking-slip": ALL_MODES,   // warehouse documents apply to every Shipment Mode: exporters stock, pick and issue goods for stuffing; importers receive cleared cargo into a godown
  "goods-issue-note": ALL_MODES,   // warehouse documents apply to every Shipment Mode: exporters stock, pick and issue goods for stuffing; importers receive cleared cargo into a godown
  "certificate-of-origin": ["Sea Export", "Air Export", "Sea Import", "Air Import"],   // importers present the exporter's CoO to claim preferential duty
  "certificate-of-analysis": ["Sea Export", "Sea Import", "Air Export", "Air Import"],
  "fumigation-certificate": ["Sea Export", "Sea Import", "Air Export", "Air Import"],
  "phytosanitary-certificate": ["Sea Export", "Air Export", "Sea Import", "Air Import"],   // plant-product imports need the exporting country's phyto certificate
  "weight-certificate": ["Sea Export", "Air Export"],
  "insurance-certificate": ["Sea Export", "Air Export", "Sea Import", "Air Import"],
  // BUGFIX (requested): six documents newly built into documents-data.js
  // to close gaps in the Import catalog (see EXERCISES in
  // workflow-rules.js) — scoped to Import only, both modes, since none
  // of these have an Export equivalent.
  "import-packing-list": ["Sea Import", "Air Import"],
  "import-permit": ["Sea Import", "Air Import"],
  "duty-challan": ["Sea Import", "Air Import"],
  "examination-report": ["Sea Import", "Air Import"],
  "importer-authorization": ["Sea Import", "Air Import"],
  "import-checklist": ["Sea Import", "Air Import"],
  // Air Freight Documentation gap fill: both genuinely new, Air only,
  // both directions (routing and acceptance apply whichever way the
  // cargo is moving).
  "flight-schedule": ["Air Export", "Air Import"],
  "cargo-acceptance": ["Air Export"],   // acceptance happens at the ORIGIN cargo terminal, so it is an export-side step
  // Export Documentation gap fill: both Export-only, both directions of
  // transport (the permit/checklist itself doesn't depend on sea vs air).
  "export-permit": ["Sea Export", "Air Export"],
  "export-checklist": ["Sea Export", "Air Export"],
  // Road Transport Documentation gap fill: Road / Domestic only, since
  // these are all road-trip specific (fuel, tolls, road freight billing).
  "fuel-slip": ["Road / Domestic"],
  "toll-receipt": ["Road / Domestic"],
  "freight-memo": ["Road / Domestic"],
  "transport-invoice": ["Road / Domestic"],
  "letter-of-credit": ["Sea Export", "Air Export", "Sea Import", "Air Import"],
  "bill-of-exchange": ["Sea Export", "Air Export", "Sea Import", "Air Import"],
  "bank-guarantee": ["Sea Export", "Air Export", "Sea Import", "Air Import"],
  "export-declaration": ["Sea Export", "Air Export"],
  "dangerous-goods-declaration": ["Sea Export", "Air Export"],
  "msds": ["Sea Export", "Air Export", "Sea Import", "Air Import"],
  "ocean-freight-quotation": ["Sea Export", "Sea Import"],
  "shipping-instructions": ["Sea Export", "Air Export"],
  "booking-confirmation": ["Sea Export", "Air Export"],
  "vgm-certificate": ["Sea Export"],
  "shipping-order": ["Sea Export"],
  "security-declaration": ["Sea Export", "Air Export"],
  "container-load-plan": ["Sea Export"],
  "container-packing-certificate": ["Sea Export"],
  "seal-report": ["Sea Export"],
  "vehicle-inspection-report": ["Sea Export", "Sea Import", "Air Export", "Air Import", "Road / Domestic"],
  "road-permit": ["Road / Domestic", "Sea Export", "Air Export"],
  "delivery-challan": ["Sea Export", "Air Export", "Road / Domestic", "Warehouse Transfer"],
  "dispatch-note": ALL_MODES,   // warehouse documents apply to every Shipment Mode: exporters stock, pick and issue goods for stuffing; importers receive cleared cargo into a godown
  "lorry-receipt": ["Sea Export", "Sea Import", "Air Export", "Air Import", "Road / Domestic", "Warehouse Transfer"],
  "dock-receipt": ["Sea Export"],
  "shipping-bill": ["Sea Export", "Air Export"],
  "edi-copy": ["Sea Export", "Air Export"],
  "inspection-certificate": ["Sea Export", "Air Export"],
  "mate-receipt": ["Sea Export"],
  // BUGFIX (requested): a Bill of Lading is the transport document for
  // BOTH directions — the exporter's forwarder issues it, but the
  // importer just as genuinely works with it (endorsement, surrender, or
  // referencing it to prepare a Bill of Entry). It was only ever
  // reachable on a Sea Export Job; a Sea Import Job had no way to add
  // either the House or Master BL to its document list at all.
  "master-bill-of-lading": ["Sea Export", "Sea Import"],
  "house-bill-of-lading": ["Sea Export", "Sea Import"],
  "bill-of-lading-sea": ["Sea Export"],
  "freight-invoice-sea": ["Sea Export", "Sea Import"],
  "sea-waybill": ["Sea Export"],
  "air-waybill": ["Air Export", "Air Import"],
  "air-freight-invoice": ["Air Export", "Air Import"],
  // BUGFIX (requested): this document's own heroDesc explicitly covers
  // both "Section 30 (import) or Section 41 (export)" of the Customs Act
  // — an EGM (export) filing is exactly as real as an IGM (import) one —
  // but the scope here only ever allowed Import Jobs to add it.
  "cargo-manifest": ["Sea Export", "Sea Import", "Air Export", "Air Import"],
  "arrival-notice": ["Sea Import", "Air Import"],
  "container-destuffing": ["Sea Import"],
  "import-invoice": ["Sea Import", "Air Import"],
  "bill-of-entry": ["Sea Import", "Air Import"],
  "assessment-copy": ["Sea Import", "Air Import"],
  "customs-declaration": ["Sea Import", "Air Import"],
  "duty-calculation": ["Sea Import", "Air Import"],
  "out-of-charge": ["Sea Import", "Air Import"],
  "customs-gate-pass": ["Sea Import", "Air Import", "Sea Export", "Air Export"],   // export side: the Customs gate pass for cargo entering the port/airport after the Shipping Bill is filed
  "e-way-bill": ["Sea Export", "Sea Import", "Air Export", "Air Import", "Road / Domestic", "Warehouse Transfer"],
  "delivery-order": ["Sea Import", "Air Import"],
  "goods-receipt-note": ALL_MODES,   // warehouse documents apply to every Shipment Mode: exporters stock, pick and issue goods for stuffing; importers receive cleared cargo into a godown
  "put-away-slip": ALL_MODES,   // warehouse documents apply to every Shipment Mode: exporters stock, pick and issue goods for stuffing; importers receive cleared cargo into a godown
  "damage-report": ALL_MODES,   // warehouse documents apply to every Shipment Mode: exporters stock, pick and issue goods for stuffing; importers receive cleared cargo into a godown
  "warehouse-receipt": ALL_MODES,   // warehouse documents apply to every Shipment Mode: exporters stock, pick and issue goods for stuffing; importers receive cleared cargo into a godown
  "proof-of-delivery": ["Road / Domestic", "Sea Import", "Air Import", "Warehouse Transfer"],
  "equipment-interchange-receipt": ["Sea Export", "Sea Import"],
  "letter-of-indemnity": ["Sea Import", "Air Import"],
  "bank-realization-certificate": ["Sea Export", "Air Export"],
  "gsp-certificate-of-origin": ["Sea Export", "Air Export"],
  "demurrage-detention-invoice": ["Sea Import"],   // container-equipment charges (containerNo / B/L fields) — no equivalent in an air job
  "marine-insurance-claim-form": ["Sea Export", "Air Export", "Sea Import", "Air Import"],
  "halal-kosher-certificate": ["Sea Export", "Air Export"],
  "credit-note": ["Sea Export", "Sea Import", "Air Export", "Air Import", "Road / Domestic"],
  "debit-note": ["Sea Export", "Sea Import", "Air Export", "Air Import", "Road / Domestic"],

  /* ---- Ported from v2 ---- */
  "letter-of-undertaking": ["Sea Export", "Air Export"],
  "registration-cum-membership-certificate": ["Sea Export", "Air Export"],
  "gst-e-invoice-irn": ALL_MODES,
  "softex-form": ["Sea Export", "Air Export"],
  "export-general-manifest": ["Sea Export", "Air Export"],
  "importer-security-filing": ["Sea Export"],
  "transshipment-permit": ["Sea Export", "Sea Import"],
  "multimodal-transport-document": ["Sea Export", "Sea Import", "Road / Domestic"],
  "forwarders-cargo-receipt": ["Sea Export", "Air Export"],
  "marine-insurance-policy": ["Sea Export", "Air Export", "Sea Import", "Air Import"],
  "cargo-survey-damage-claim-report": ["Sea Import", "Air Import", "Warehouse Transfer", "Road / Domestic"],
  "cfs-gate-pass": ["Sea Export", "Sea Import"],
};

/* True if this document is tagged as applying to the given mode, OR if the
   slug isn't in the table at all (defensive default — never silently hide
   a document just because it's missing from this classification; that
   would be a regression, not a feature). Passing a falsy mode (no active
   Job, or Job has no mode set yet) always returns true — mode filtering
   only ever activates once a Job with a mode actually exists. */
function skIsDocumentApplicableForMode(slug, mode){
  if(!mode) return true;
  const modes = MODE_APPLICABILITY[slug];
  if(!modes) return true;
  return modes.includes(mode);
}

/* =========================================================================
   MODE-AWARE PREREQUISITES
   PREREQUISITES (workflow-rules.js) is ONE trade-lifecycle chain: proforma ->
   sales order -> commercial invoice -> ... -> mate receipt -> master B/L ->
   cargo manifest -> arrival notice -> bill of entry. Used as-is it made an
   IMPORT job demand the seller's export paperwork, and an AIR job demand
   sea/container documents (master B/L, mate receipt, seal report, container
   load plan...). skResolvePrerequisitesForMode keeps only prerequisites that
   exist in the job's mode and "splices through" the rest: a prerequisite the
   mode doesn't have is replaced by ITS prerequisites, recursively, so real
   dependencies that do apply are never lost.
   - keepSet: slugs that must never be dropped (the student's own explicit
     picks, or an assignment's documents) even if the mode wouldn't list them.
   - Air has no master B/L / mate receipt: the cargo manifest rests on the
     Air Waybill instead (MODE_PREREQUISITE_OVERRIDES).
   Returns the same array shape skGetPrerequisites always did.
   ========================================================================= */
const MODE_PREREQUISITE_OVERRIDES = {
  "Air Export": {"cargo-manifest": ["air-waybill"], "customs-gate-pass": ["shipping-bill"]},
  "Sea Export": {"customs-gate-pass": ["shipping-bill"]},   // on an export the gate pass follows the Shipping Bill (on an import it follows Out of Charge)
  "Air Import": {"cargo-manifest": ["air-waybill"]},
  // The carrier issues the Master B/L at the ORIGIN, after the exporter's mate receipt / dock receipt / lorry receipt.
  // To an importer it simply arrives with the shipment, so it has no prerequisites of its own on an import job
  // (lorry receipt and vehicle inspection are now also import-side documents — the delivery truck — and must not be
  // dragged in here through the export chain).
  "Sea Import": {
    "master-bill-of-lading": [],
    // A CFS Gate Pass on an import is only issued AFTER Customs grants Out of Charge. (Deliberately a Sea Import
    // override, not a global prerequisite: the same document is also used on Sea Export jobs, where there is no
    // Out of Charge, and a global rule would drag the whole import chain into export assignments.)
    "cfs-gate-pass": ["out-of-charge"]
  }
};
function skResolvePrerequisitesForMode(slug, mode, keepSet){
  const overrides = MODE_PREREQUISITE_OVERRIDES[mode] || {};
  const rawOf = s => overrides[s] || ((typeof PREREQUISITES !== "undefined" && PREREQUISITES[s]) || []);
  const out = [];
  const seen = new Set();
  const spliced = new Set([slug]);
  (function walk(list){
    list.forEach(p=>{
      if(p === slug) return;
      if((keepSet && keepSet.has(p)) || skIsDocumentApplicableForMode(p, mode)){
        if(!seen.has(p)){ seen.add(p); out.push(p); }
      } else if(!spliced.has(p)){
        spliced.add(p);
        walk(rawOf(p));
      }
    });
  })(rawOf(slug));
  return out;
}

/* Given the full catalog of exercise slugs (EXERCISE_SLUGS, built from
   EXERCISES in workflow-rules.js) and a mode, returns just the ones
   genuinely applicable — the denominator a mode-aware Final Job Audit
   should use, instead of "all 81" for every Job regardless of mode. */
function skGetApplicableSlugsForMode(allSlugs, mode){
  if(!mode) return allSlugs.slice();
  return allSlugs.filter(slug => skIsDocumentApplicableForMode(slug, mode));
}

/* =========================================================================
   ASSIGNMENTS — faculty-authored tasks that scope a student's Job to a
   specific, hand-picked set of documents.
   =========================================================================
   Unlike everything else in this file (per-student, keyed by userId),
   assignments are SHARED across every account on this computer — the same
   "lab computer, no server" model the Administration panel already uses
   for its class-wide analytics (see skGetAllProgress usage in
   skelora-institute-dashboard.html). A faculty account creates an
   assignment here; every student account on the SAME computer can then see
   and follow it when starting a Job.

   An assignment does not replace the existing scenario/mode system — it
   layers on top of it. skIsDocumentAllowedForJob() is the single gate both
   the dashboard's Document Library and workstation.html's boot() call
   through, so "only the documents in the assignment can be filled" is
   enforced in one place, not re-implemented per screen. */
/* PHASE 11: the AS Group of Industries assignment bank, seeded once so
   students have real scenarios to work from on first launch instead of an
   empty Assignments list. 10 questions for the 1-Year track (full 102-doc
   catalog, advanced scenarios) + 10 for the 6-Months track (60-doc
   foundational core, simpler scenarios) — see skSeedAssignmentsIfEmpty(). */
const SKELORA_ASSIGNMENT_SEEDS = [
  {
    title: "1 \u2014 Vita Nova Pharmaceuticals",
    track: "1-year",
    question: "Vita Nova Pharmaceuticals, the group's pharma manufacturing arm, has won a tender to supply finished antibiotic formulations (Amoxicillin 500mg capsules, 2 pallets, temperature-controlled) to a distributor in the Netherlands. Because the cargo is temperature-sensitive and the buyer needs stock on their shelves within the week, the shipment moves by air freight through AS Logistics and Shipping Company, Chennai.\\n\\nBuild the complete paper trail for this shipment from quotation to realization of export proceeds \u2014 as if you are the documentation executive at Vita Nova Pharmaceuticals working with AS Logistics. Pay special attention to the quality/compliance documents a pharma shipment can't move without, and make sure every figure (invoice value, weight, package count) matches across every document you touch.",
    docSlugs: ["proforma-invoice", "commercial-invoice", "packing-list", "certificate-of-origin", "certificate-of-analysis", "insurance-certificate", "letter-of-credit", "bill-of-exchange", "air-waybill", "air-freight-invoice", "export-license", "bank-realization-certificate", "gst-e-invoice-irn", "tax-invoice-gst", "security-declaration", "uld-manifest"]
  },
  {
    title: "2 \u2014 AS Global Hospital Chain",
    track: "1-year",
    question: "AS Global Hospital Chain is opening a new diagnostic wing and has imported two MRI scanners and a batch of patient-monitoring systems from a German medical equipment manufacturer. The equipment moves by sea (too heavy and bulky for air freight) into Nhava Sheva, and AS Logistics and Shipping Company handles customs clearance on the hospital chain's behalf before the equipment can be delivered, installed and put into use.\\n\\nWork this shipment from the import side \u2014 as if you are the procurement/logistics coordinator at AS Global Hospital Chain receiving this consignment. Walk it from the overseas invoice through customs assessment and duty payment, all the way to the equipment landing in the hospital's own store. Watch for any damage noted on arrival \u2014 high-value medical equipment claims don't get a second chance.",
    docSlugs: ["import-invoice", "bill-of-entry", "import-license", "delivery-order", "arrival-notice", "assessment-copy", "edi-copy", "out-of-charge", "duty-calculation", "customs-declaration", "insurance-certificate", "inspection-certificate", "container-destuffing", "weighbridge-slip", "damage-report", "letter-of-indemnity", "warehouse-receipt"]
  },
  {
    title: "3 \u2014 ElanFi Luxury Brand",
    track: "1-year",
    question: "ElanFi Luxury Brand is restocking its flagship Mumbai boutique ahead of the festive season with a fresh collection of handcrafted Italian leather handbags and accessories. Given the value and time-sensitivity of the goods, the shipment is flown in, and AS Logistics and Shipping Company clears it through customs and delivers it directly to ElanFi's Mumbai warehouse.\\n\\nWork this shipment from the moment it lands to the moment it's shelf-ready inside ElanFi's own warehouse \u2014 as if you are ElanFi's supply chain executive. This one leans more on the warehouse/inventory side than the earlier questions: once customs releases the goods, they still have to be received, checked in, put away and made ready to issue to the boutique.",
    docSlugs: ["import-invoice", "bill-of-entry", "customs-gate-pass", "security-declaration", "put-away-slip", "bin-card", "cycle-count-sheet", "inventory-valuation-report", "proof-of-delivery", "delivery-challan", "weight-certificate"]
  },
  {
    title: "4 \u2014 HeraLife Healthcare Solutions",
    track: "1-year",
    question: "HeraLife Healthcare Solutions manufactures medical disposables and diagnostic consumables \u2014 syringes, PPE kits and rapid-test reagents. A public health distributor in Kenya has placed a bulk order ahead of a regional immunization drive. The consignment moves by sea out of Mundra, arranged by AS Logistics and Shipping Company, and includes reagents that carry a small percentage of hazardous chemical content \u2014 so this shipment isn't paperwork-simple.\\n\\nTake this shipment from booking to vessel departure \u2014 as if you are HeraLife's export documentation executive. Because part of the cargo is hazard-classified, treat the safety and dangerous-goods paperwork as seriously as the trade paperwork: a shipping line will reject cargo outright if that part of the file isn't right.",
    docSlugs: ["commercial-invoice", "packing-list", "shipping-bill", "bill-of-lading-sea", "certificate-of-origin", "inspection-certificate", "export-declaration", "shipping-instructions", "booking-confirmation", "mate-receipt", "vgm-certificate", "freight-invoice-sea", "letter-of-undertaking", "seal-report", "dangerous-goods-declaration", "msds"]
  },
  {
    title: "5 \u2014 AS GIMEB \u2014 Global Industrial & Machines Equipment Building",
    track: "1-year",
    question: "AS GIMEB manufactures heavy industrial machinery \u2014 CNC machining centres and industrial presses. A Brazilian metalworks has ordered two machines, shipped as two 40ft containers out of Visakhapatnam via a transshipment hub, consolidated and carried under a forwarder's own house bill alongside the carrier's master bill \u2014 the kind of multi-party paperwork heavy-engineering exports usually involve.\\n\\nWork this one end-to-end at the port/container level \u2014 as if you are AS GIMEB's freight executive coordinating directly with AS Logistics and Shipping Company. This shipment leans heavily on container and terminal documentation (stuffing, sealing, interchange, transshipment) alongside the usual trade paperwork, so take your time getting the container-level detail consistent.",
    docSlugs: ["proforma-invoice", "commercial-invoice", "packing-list", "house-bill-of-lading", "master-bill-of-lading", "container-load-plan", "container-packing-certificate", "dock-receipt", "forwarders-cargo-receipt", "equipment-interchange-receipt", "cargo-manifest", "multimodal-transport-document", "transshipment-permit", "ocean-freight-quotation", "weight-certificate", "bank-guarantee", "cfs-gate-pass"]
  },
  {
    title: "6 \u2014 AS ADR \u2014 Advance Defence Research",
    track: "1-year",
    question: "AS ADR designs avionics and radar sub-components and has secured export clearance to supply a licensed research partner in South Korea, along with embedded firmware supplied electronically. This is a compliance-heavy shipment \u2014 dual-use and defence-adjacent goods need export licensing and security paperwork well beyond a normal commercial shipment, and this question also folds in AS ADR's domestic sourcing side, since the company procures specialised components from local vendors before it can export anything.\\n\\nThis is the most document-heavy question in the set, deliberately \u2014 as if you are AS ADR's compliance and logistics executive handling both ends: sourcing components domestically (purchase requisition through to vendor selection) and exporting the finished sub-assembly by air under strict security and licensing controls. This is purely a documentation exercise in export-compliance paperwork \u2014 treat every field as you would any other simulator document; no technical product detail is required or expected anywhere in this exercise.",
    docSlugs: ["commercial-invoice", "packing-list", "export-license", "air-waybill", "air-freight-invoice", "security-declaration", "uld-manifest", "letter-of-indemnity", "bank-guarantee", "certificate-of-origin", "insurance-certificate", "softex-form", "icegate-registration-form", "gsp-certificate-of-origin", "e-way-bill", "lorry-receipt", "road-permit", "trip-sheet", "vehicle-inspection-report", "purchase-order", "purchase-requisition", "request-for-quotation", "vendor-comparison-statement", "supplier-evaluation", "vendor-master"]
  },
  {
    title: "7 \u2014 AS Spices Export and Import",
    track: "1-year",
    question: "AS Spices Export and Import \u2014 trading out of Kochi, in Skelora Institute's own backyard \u2014 has a confirmed order from a US spice importer for a container of black pepper, cardamom and turmeric. Agricultural cargo like this carries its own layer of certification most other AS Group shipments don't need, on top of the fact that anything moving into the US by sea needs its import security data filed well before the vessel arrives.\\n\\nWork this shipment from the domestic sales side (this order didn't appear out of nowhere \u2014 it came through a quotation and a confirmed sales order) through to the ship sailing out of Kochi \u2014 as if you are AS Spices' export executive. Give the phytosanitary and fumigation paperwork the same care as the trade documents: a US port authority will hold agricultural cargo at the border over either one.",
    docSlugs: ["commercial-invoice", "packing-list", "shipping-bill", "bill-of-lading-sea", "certificate-of-origin", "insurance-certificate", "letter-of-credit", "bank-realization-certificate", "fumigation-certificate", "phytosanitary-certificate", "halal-kosher-certificate", "importer-security-filing", "sea-waybill", "export-general-manifest", "sales-order", "shipping-order", "picking-slip", "goods-issue-note", "dispatch-note", "cargo-survey-damage-claim-report", "marine-insurance-policy", "registration-cum-membership-certificate"]
  },
  {
    title: "8 \u2014 AS Chemicals",
    track: "1-year",
    question: "AS Chemicals manufactures specialty industrial chemicals, and a long-standing Japanese buyer has placed a repeat order \u2014 corrosive-class material moving in drums inside a 20ft container out of Kandla. This is the group's most finance-and-billing-heavy question: alongside the usual export and hazard paperwork, this order involves a prior part-shipment adjustment, a demurrage charge from an earlier container that sat too long at the yard, and a vendor payment for the drums themselves.\\n\\nWork this one as AS Chemicals' combined export-and-accounts executive \u2014 the shipment itself, plus the finance paperwork sitting around it (a credit note correcting a prior invoice, a debit note, an outstanding vendor bill, and a demurrage invoice AS Logistics has raised on a previous container). Treat the dangerous-goods declaration and MSDS as non-negotiable \u2014 get those two exactly right before anything else.",
    docSlugs: ["commercial-invoice", "packing-list", "shipping-bill", "bill-of-lading-sea", "certificate-of-origin", "insurance-certificate", "letter-of-credit", "bank-guarantee", "gst-e-invoice-irn", "tax-invoice-gst", "dangerous-goods-declaration", "msds", "are-1", "credit-note", "debit-note", "demurrage-detention-invoice", "goods-receipt-note", "marine-insurance-claim-form", "payment-voucher", "stock-transfer-note", "vendor-bill"]
  },
  {
    title: "9 \u2014 AS Logistics and Shipping Company: Central Distribution Warehouse, Chennai",
    track: "1-year",
    question: "AS Logistics and Shipping Company doesn't only forward international shipments for its sister companies \u2014 it also runs a central multi-client warehouse in Chennai. Finished stock arrives here from HeraLife, ElanFi and Vita Nova, gets counted, shelved and tracked, and then goes back out by road to regional stockists on a rolling schedule. This question is a full warehouse operations cycle, almost entirely independent of any international shipment.\\n\\nRun the complete inbound-to-outbound warehouse cycle \u2014 as if you are AS Logistics' warehouse executive in Chennai. Receive stock in, put it away, keep the bin/cycle-count records straight, pick and release an outbound order, and get it onto a truck correctly \u2014 this question is deliberately warehouse-and-road heavy (76% of its document list), with just enough surrounding paperwork (purchase order, sales order, tax invoice) to tie the warehouse activity to a real transaction.",
    docSlugs: ["warehouse-receipt", "goods-receipt-note", "put-away-slip", "bin-card", "cycle-count-sheet", "inventory-valuation-report", "picking-slip", "goods-issue-note", "delivery-challan", "dispatch-note", "damage-report", "stock-transfer-note", "proof-of-delivery", "weighbridge-slip", "lorry-receipt", "e-way-bill", "purchase-order", "sales-order", "tax-invoice-gst", "vendor-master", "delivery-order"]
  },
  {
    title: "10 \u2014 AS Chemicals: Regional Depot Distribution by Road",
    track: "1-year",
    question: "Before any container reaches a port, AS Chemicals first moves packaged product from its Kandla plant to three regional depots by road, where local distributors collect smaller lot sizes. This is the domestic road leg most students never see documented \u2014 legally getting a loaded truck from a factory gate to a depot, and the paperwork a depot itself has to keep once the goods land.\\n\\nWork the depot-distribution cycle \u2014 as if you are AS Chemicals' regional logistics executive. Get each truckload legally onto the road (permit, inspection, trip sheet), receive it correctly at the depot end, and handle the vendor/billing paperwork sitting around a regional distribution network. This question is the road-transport counterpart to Question 9's warehouse focus (73% of its document list is warehouse-and-road).",
    docSlugs: ["lorry-receipt", "e-way-bill", "road-permit", "trip-sheet", "vehicle-inspection-report", "shipping-order", "warehouse-receipt", "goods-receipt-note", "stock-transfer-note", "delivery-challan", "weighbridge-slip", "purchase-requisition", "request-for-quotation", "credit-note", "debit-note"]
  },
  {
    title: "1 \u2014 Vita Nova Pharmaceuticals",
    track: "6-months",
    question: "Vita Nova Pharmaceuticals has a confirmed order from a regional distributor in Sri Lanka for a straightforward container of finished pharmaceutical formulations. This is a simple, neighbouring-country sea export \u2014 the whole standard export cycle, start to finish, without any extra complications.\\n\\nTake this shipment through the complete standard sea-export cycle, from proforma quotation to the export proceeds being realised \u2014 as if you are the documentation trainee at Vita Nova Pharmaceuticals. This question is your first full pass through the core export document set; every figure (value, weight, package count) must match across every document.",
    docSlugs: ["proforma-invoice", "commercial-invoice", "packing-list", "certificate-of-origin", "insurance-certificate", "letter-of-credit", "bill-of-exchange", "bank-realization-certificate", "tax-invoice-gst", "shipping-bill", "bill-of-lading-sea", "export-declaration", "shipping-instructions", "booking-confirmation", "mate-receipt", "freight-invoice-sea", "seal-report", "vgm-certificate", "dock-receipt", "customs-declaration", "weight-certificate", "export-license"]
  },
  {
    title: "2 \u2014 AS Global Hospital Chain",
    track: "6-months",
    question: "AS Global Hospital Chain has imported a routine container of hospital consumables and basic diagnostic equipment from a UK supplier. Nothing exotic \u2014 a standard sea import that has to be cleared through customs and received into the hospital's own store.\\n\\nWork this shipment from the import side, start to finish \u2014 as if you are the procurement/logistics trainee at AS Global Hospital Chain. Follow it from the overseas invoice through customs clearance and duty payment, right up to the goods being received and logged into the store, noting anything found damaged on arrival.",
    docSlugs: ["import-invoice", "bill-of-entry", "delivery-order", "arrival-notice", "assessment-copy", "out-of-charge", "duty-calculation", "edi-copy", "import-license", "customs-gate-pass", "warehouse-receipt", "goods-receipt-note", "damage-report", "proof-of-delivery", "weighbridge-slip"]
  },
  {
    title: "3 \u2014 ElanFi Luxury Brand",
    track: "6-months",
    question: "ElanFi Luxury Brand has flown in a routine restock of accessories from a supplier in Kuala Lumpur for its Mumbai boutique. Once customs releases the shipment, it still has to move through the warehouse \u2014 received, checked in, put away and made ready to issue to the store.\\n\\nWork this shipment from touchdown to shelf-ready \u2014 as if you are ElanFi's supply chain trainee. This question leans on the warehouse/inventory side more than the others: get comfortable with the receive \u2192 put-away \u2192 issue sequence, since it repeats behind almost every import.",
    docSlugs: ["air-waybill", "air-freight-invoice", "import-invoice", "bill-of-entry", "customs-gate-pass", "put-away-slip", "picking-slip", "bin-card", "cycle-count-sheet", "inventory-valuation-report", "stock-transfer-note", "delivery-challan", "dispatch-note"]
  },
  {
    title: "4 \u2014 HeraLife Healthcare Solutions",
    track: "6-months",
    question: "HeraLife Healthcare Solutions is exporting a container of medical disposables to a distributor in Dubai. Before the cargo even reaches Mundra port, though, it has to travel by road from HeraLife's factory \u2014 which is the part of the journey most students skip past without realising it needs its own paperwork.\\n\\nWork the domestic leg of this shipment \u2014 as if you are HeraLife's logistics trainee getting the cargo from the factory gate onto the truck and legally onto the highway to Mundra port. This question is entirely about what happens BEFORE a container is even loaded onto a ship; the core export set from Question 1 covers what happens after.",
    docSlugs: ["commercial-invoice", "packing-list", "shipping-bill", "bill-of-lading-sea", "certificate-of-origin", "insurance-certificate", "lorry-receipt", "e-way-bill", "road-permit", "trip-sheet", "vehicle-inspection-report", "shipping-order"]
  },
  {
    title: "5 \u2014 AS GIMEB \u2014 Global Industrial & Machines Equipment Building",
    track: "6-months",
    question: "AS GIMEB has a confirmed export order to Durban, but before it can manufacture the machine parts it needs, it first has to buy in raw components from its own local vendors \u2014 this question is about that sourcing step, not the shipment itself.\\n\\nWork the buying side of this order \u2014 as if you are AS GIMEB's junior procurement executive. Follow the process from asking vendors for quotes through to raising a purchase order and paying the chosen vendor, before AS GIMEB's own export documentation for Question 1's core set even begins.",
    docSlugs: ["proforma-invoice", "commercial-invoice", "packing-list", "purchase-order", "purchase-requisition", "request-for-quotation", "vendor-master", "payment-voucher"]
  },
  {
    title: "6 \u2014 AS ADR \u2014 Advance Defence Research",
    track: "6-months",
    question: "AS ADR runs a general instrumentation line alongside its research work, and this order is from that general line \u2014 a plain, uncomplicated sea export of standard industrial electronic instruments, with none of the export-licensing complexity its defence-adjacent work involves (that side of AS ADR is covered in the advanced 1-year assignment bank instead).\\n\\nTreat this as revision \u2014 as if you are AS ADR's newest documentation trainee, put the complete core export set together on your own with no extra hints. If you can do this one without looking back at Question 1, the fundamentals have landed.",
    docSlugs: ["commercial-invoice", "packing-list", "certificate-of-origin", "export-license", "insurance-certificate", "bill-of-lading-sea", "shipping-bill"]
  },
  {
    title: "7 \u2014 AS Spices Export and Import",
    track: "6-months",
    question: "AS Spices Export and Import \u2014 trading out of Kochi \u2014 has a confirmed sales order from a buyer in Jeddah for a container of mixed spices. This one starts from the moment the order is confirmed and the warehouse is told to release stock for it.\\n\\nWork this shipment from the sales side first \u2014 as if you are AS Spices' order-processing trainee. Confirm the sales order and release the stock from the warehouse before moving into the same core export paperwork you built in Question 1.",
    docSlugs: ["commercial-invoice", "packing-list", "shipping-bill", "bill-of-lading-sea", "certificate-of-origin", "insurance-certificate", "letter-of-credit", "bank-realization-certificate", "sales-order", "goods-issue-note"]
  },
  {
    title: "8 \u2014 AS Chemicals",
    track: "6-months",
    question: "AS Chemicals has a repeat order from a long-standing buyer in Vietnam \u2014 a plain export of packaged industrial chemicals with nothing unusual in the shipment itself.\\n\\nOne more full pass through the core export set on your own \u2014 as if you are AS Chemicals' documentation trainee closing out this rotation. By the end of this question you should be able to build Questions 1, 6 and 8's document sets from memory, without needing to check the list.",
    docSlugs: ["commercial-invoice", "packing-list", "shipping-bill", "bill-of-lading-sea", "certificate-of-origin", "insurance-certificate", "letter-of-credit", "tax-invoice-gst"]
  },
  {
    title: "9 \u2014 AS Logistics and Shipping Company: Central Distribution Warehouse, Chennai",
    track: "6-months",
    question: "AS Logistics and Shipping Company doesn't only forward international shipments for its sister companies \u2014 it also runs a central multi-client warehouse in Chennai. Finished stock arrives here from HeraLife, ElanFi and Vita Nova, gets counted, shelved and tracked, and then goes back out by road to regional stockists on a rolling schedule. This question is a full warehouse operations cycle, almost entirely independent of any international shipment.\\n\\nRun the complete inbound-to-outbound warehouse cycle \u2014 as if you are AS Logistics' warehouse executive in Chennai. Receive stock in, put it away, keep the bin/cycle-count records straight, pick and release an outbound order, and get it onto a truck correctly \u2014 this question is deliberately warehouse-and-road heavy (76% of its document list), with just enough surrounding paperwork (purchase order, sales order, tax invoice) to tie the warehouse activity to a real transaction.",
    docSlugs: ["warehouse-receipt", "goods-receipt-note", "put-away-slip", "bin-card", "cycle-count-sheet", "inventory-valuation-report", "picking-slip", "goods-issue-note", "delivery-challan", "dispatch-note", "damage-report", "stock-transfer-note", "proof-of-delivery", "weighbridge-slip", "lorry-receipt", "e-way-bill", "purchase-order", "sales-order", "tax-invoice-gst", "vendor-master", "delivery-order"]
  },
  {
    title: "10 \u2014 AS Chemicals: Regional Depot Distribution by Road",
    track: "6-months",
    question: "Before any container reaches a port, AS Chemicals first moves packaged product from its Kandla plant to three regional depots by road, where local distributors collect smaller lot sizes. This is the domestic road leg most students never see documented \u2014 legally getting a loaded truck from a factory gate to a depot, and the paperwork a depot itself has to keep once the goods land.\\n\\nWork the depot-distribution cycle \u2014 as if you are AS Chemicals' regional logistics executive. Get each truckload legally onto the road (permit, inspection, trip sheet), receive it correctly at the depot end, and handle the vendor/billing paperwork sitting around a regional distribution network. This question is the road-transport counterpart to Question 9's warehouse focus (73% of its document list is warehouse-and-road).",
    docSlugs: ["lorry-receipt", "e-way-bill", "road-permit", "trip-sheet", "vehicle-inspection-report", "shipping-order", "warehouse-receipt", "goods-receipt-note", "stock-transfer-note", "delivery-challan", "weighbridge-slip", "purchase-requisition", "request-for-quotation", "credit-note", "debit-note"]
  },
];

const SKELORA_ASSIGNMENTS_KEY = "skelora_assignments_v1";

function skGetAssignments(){
  try{
    const raw = localStorage.getItem(SKELORA_ASSIGNMENTS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  }catch(e){ return []; }
}
function _sk_saveAssignments(list){
  try{ localStorage.setItem(SKELORA_ASSIGNMENTS_KEY, JSON.stringify(list)); }catch(e){}
}
function skGetAssignment(id){
  if(!id) return null;
  return skGetAssignments().find(a=>a.id===id) || null;
}
/* data: {title, question, docSlugs:[...], createdByName, track} — docSlugs
   must have at least 1 entry; the caller (UI) is responsible for that
   minimum, this layer just stores whatever list it's given. `track` is
   optional free-form grouping (e.g. "1-year" / "6-months") a student-facing
   browser can filter by — plain faculty-created assignments just leave it
   null and show up ungrouped. */
function skCreateAssignment(data){
  const list = skGetAssignments();
  const assignment = {
    id: "ASG-" + Date.now().toString(36).toUpperCase() + "-" + Math.floor(Math.random()*900+100),
    title: (data.title||"Untitled Assignment").trim(),
    question: (data.question||"").trim(),
    docSlugs: Array.isArray(data.docSlugs) ? data.docSlugs.slice() : [],
    createdByName: data.createdByName || "Faculty",
    track: data.track || null,
    createdAt: new Date().toISOString()
  };
  list.push(assignment);
  _sk_saveAssignments(list);
  return assignment;
}
function skUpdateAssignment(id, patch){
  const list = skGetAssignments();
  const idx = list.findIndex(a=>a.id===id);
  if(idx===-1) return null;
  list[idx] = Object.assign({}, list[idx], patch, {docSlugs: patch.docSlugs ? patch.docSlugs.slice() : list[idx].docSlugs});
  _sk_saveAssignments(list);
  return list[idx];
}
function skDeleteAssignment(id){
  _sk_saveAssignments(skGetAssignments().filter(a=>a.id!==id));
}

/* Loads the AS Group assignment bank (SKELORA_ASSIGNMENT_SEEDS, 20
   scenarios) the very first time this app runs on a computer — i.e. only
   when no assignment exists yet at all, so it never overwrites or
   duplicates anything a faculty member has since created or deleted. Safe
   to call on every dashboard load; it's a no-op once assignments exist.

   IMPORTANT: every one of the 20 source document lists, as written, had at
   least one document whose real prerequisite (per workflow-rules.js's
   DOC_PREREQUISITES chain) wasn't itself on the list — e.g. Commercial
   Invoice listed without Sales Order. Unlike a student's own Job (where
   skExpandDocSlugsWithPrerequisites runs at creation time), an assignment's
   docSlugs is the student's ENTIRE reachable scope while following it —
   they can't add a missing document themselves. Left as originally
   written, every single one of these 20 would have permanently locked a
   student out of some document with no way to unlock it. So each seed's
   list is expanded to its full prerequisite closure here, same function,
   same guarantee as the student-authored path — every seeded assignment is
   completable end-to-end as shipped. */
/* An assignment has no Shipment Mode of its own, but its document list gives it away: an Air Waybill means
   air, a Bill of Entry means import, a Shipping Bill means export. Used only to expand a SEEDED assignment
   mode-aware (so an air-export scenario no longer drags in sea container documents, and an import scenario no
   longer drags in the seller's export paperwork). Returns null when it can't tell (e.g. a full export-to-import
   lifecycle), which keeps the plain, unfiltered expansion. */
function skInferModeFromDocSlugs(slugs){
  const has = list => (slugs || []).some(s => list.includes(s));
  const importish = has(["bill-of-entry","import-invoice","import-license","arrival-notice","delivery-order","out-of-charge","assessment-copy","edi-copy","import-packing-list"]);
  const exportish = has(["shipping-bill","export-declaration","export-license","are-1","bank-realization-certificate","export-general-manifest","commercial-invoice-export"]);
  if(importish === exportish) return null;   // both (full lifecycle) or neither (domestic/warehouse): can't tell
  const air = has(["air-waybill","uld-manifest","air-freight-invoice","flight-schedule","cargo-acceptance"]);
  return (air ? "Air " : "Sea ") + (importish ? "Import" : "Export");
}
function skSeedAssignmentsIfEmpty(){
  if(skGetAssignments().length > 0) return;
  if(typeof SKELORA_ASSIGNMENT_SEEDS === "undefined") return;
  SKELORA_ASSIGNMENT_SEEDS.forEach(seed=>{
    const expanded = (typeof skExpandDocSlugsWithPrerequisites === "function")
      ? skExpandDocSlugsWithPrerequisites(seed.docSlugs, skInferModeFromDocSlugs(seed.docSlugs)).expanded
      : seed.docSlugs;
    skCreateAssignment({
      title: seed.title,
      question: seed.question,
      docSlugs: expanded,
      track: seed.track,
      createdByName: "AS Group Assignment Bank"
    });
  });
}

/* Which track ("1-year" | "6-months") a student picked, so the Shipment
   Lot panel knows which 10 of the 20 seeded assignments to show them.
   Per-student (keyed by userId), remembered across sessions; a student can
   switch it later from the same panel. */
const SKELORA_TRACK_PREFIX = "skelora_track_v1_";
function skGetStudentTrack(userId){
  try{ return localStorage.getItem(SKELORA_TRACK_PREFIX + userId) || null; }catch(e){ return null; }
}
function skSetStudentTrack(userId, track){
  try{
    if(track) localStorage.setItem(SKELORA_TRACK_PREFIX + userId, track);
    else localStorage.removeItem(SKELORA_TRACK_PREFIX + userId); // setItem would stringify null to "null" (truthy) — must removeItem to actually clear
  }catch(e){}
}

/* True whenever there's no restriction in play (no active job, job not
   following an assignment, or the assignment was since deleted — fail
   OPEN rather than silently locking a student out of everything because
   an instructor removed an assignment after the fact). Only returns false
   when a job is actively following an assignment AND this slug is
   genuinely not on that assignment's list. */
/* PHASE 9c BUGFIX: checks membership in the REACHABLE scope (docSlugs/
   assignment docs PLUS their prerequisites — see skGetJobReachableScope
   above), not just the literal docSlugs list. Before this fix, a document
   that was a genuine prerequisite of something the student picked — but
   wasn't itself picked (this is expected when "Auto-add prerequisites" is
   off) — was locked as "not part of this Shipment Lot", while the
   student's own pick was ALSO locked waiting for that same prerequisite to
   be completed. Neither was reachable: a permanent dead end. A job with no
   scope at all (no assignment, no self-selected docSlugs — e.g. one
   created before Phase 9, or genuinely left unscoped) stays fully open,
   exactly as before — skGetJobDocScope already resolves assignment vs.
   self-scope vs. "deleted assignment, fall back to own docSlugs" for us,
   so this only needs the one extra "is there any scope at all" check. */
function skIsDocumentAllowedForJob(slug, job){
  if(!job) return true;
  if(skGetJobDocScope(job).length === 0) return true;
  return skGetJobReachableScope(job).includes(slug);
}

/* =========================================================================
   PHASE 12 — COMPANY MASTER (Customers / Suppliers address book)
   =========================================================================
   A free-form company record per student — NOT a fixed schema. Beyond
   name/role/parent, every other detail (Address, GSTIN, Annual Turnover,
   Destination, Position of contact, or anything else a student wants) is
   just a {label, value} pair in `fields`, so the list is genuinely
   unlimited and never needs a code change to add a new kind of detail.

   `role` is "Seller", "Buyer", or "Both" — used to decide which section of
   the Job form a company shows up as a pick-list option for.
   `parentCompanyId` marks a company as a subsidiary of another company
   already in this student's list (or null for a standalone/parent company).
   ========================================================================= */
const SKELORA_COMPANIES_PREFIX = "skelora_companies_v1_";
function _sk_companiesKey(userId){ return SKELORA_COMPANIES_PREFIX + userId; }

function skGetCompanies(userId){
  if(!userId) return [];
  try{ return JSON.parse(localStorage.getItem(_sk_companiesKey(userId))) || []; }
  catch(e){ return []; }
}
function _sk_saveCompanies(userId, list){
  try{ localStorage.setItem(_sk_companiesKey(userId), JSON.stringify(list)); }catch(e){}
}
function skGetCompany(userId, id){
  return skGetCompanies(userId).find(c=>c.id===id) || null;
}
/* Creates (no id given) or updates (id given) a company record.
   `fields` is always saved as an array of {label, value} — the caller
   controls the shape entirely, this function never assumes which labels
   exist. */
function skSaveCompany(userId, company){
  const list = skGetCompanies(userId);
  if(!company.id){
    company.id = "CO-" + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2,6).toUpperCase();
    company.createdAt = new Date().toISOString();
  }
  company.fields = Array.isArray(company.fields) ? company.fields.filter(f=>f && (f.label||"").trim()) : [];
  const idx = list.findIndex(c=>c.id===company.id);
  if(idx>=0) list[idx] = company; else list.push(company);
  _sk_saveCompanies(userId, list);
  return company;
}
/* Deleting a parent never deletes its subsidiaries — they just become
   standalone companies (parentCompanyId cleared) rather than silently
   disappearing along with the parent. */
function skDeleteCompany(userId, id){
  let list = skGetCompanies(userId).filter(c=>c.id!==id);
  list = list.map(c=> c.parentCompanyId===id ? Object.assign({}, c, {parentCompanyId:null}) : c);
  _sk_saveCompanies(userId, list);
}
function skGetCompanyChildren(userId, id){
  return skGetCompanies(userId).filter(c=>c.parentCompanyId===id);
}
/* Every id in the given company's OWN ancestor chain, plus itself — used
   to stop a company being set as its own (grand)parent when picking a
   Parent Company in the edit form. */
function skGetCompanyAndDescendantIds(userId, id){
  const all = skGetCompanies(userId);
  const out = new Set([id]);
  let added = true;
  while(added){
    added = false;
    all.forEach(c=>{ if(c.parentCompanyId && out.has(c.parentCompanyId) && !out.has(c.id)){ out.add(c.id); added = true; } });
  }
  return out;
}
/* Fuzzy label match against a company's free-form fields — used to map
   saved details (Address, GSTIN, IEC, Bank Name, Authorized Signatory...)
   onto the fixed Job Master fields when a student picks a saved company.
   Labels a student typed themselves (Annual Turnover, Destination, a
   contact's Position, etc.) simply won't match anything here and are
   left for the reference list instead — nothing is lost, just not
   auto-mapped, since the Job Master has no field for them. */
function skCompanyFieldMatch(company, keywords){
  if(!company || !Array.isArray(company.fields)) return "";
  const hit = company.fields.find(f => f.label && keywords.some(k => f.label.toLowerCase().includes(k)));
  return hit ? hit.value : "";
}



/* ===================================================================
   v41 — Job-level validation (pure functions, no DOM).
   Why this exists: documents downstream carry strict format rules
   (HS code = 8 digits, vehicle number = KL07AB1234, UN Number = UN1090,
   seal = 6-15 chars, ...). Before v41 the Job form accepted anything
   for those fields and then autofilled the value into the documents,
   where it failed. Every rule below is the INTERSECTION of the document
   rules for the same contextKey, so a value that passes here is accepted
   by every document it autofills into. skValidateJobConsistency adds the
   cross-field checks that ICEGATE (customs filing) enforces anyway.
   =================================================================== */
function skJobFieldPatternFor(fd, mode){
  if(!fd) return null;
  if(fd.patternAir && skJobModeGroupForMode(mode) === "air") return {pattern: fd.patternAir, msg: fd.patternAirMsg || fd.patternMsg};
  return fd.pattern ? {pattern: fd.pattern, msg: fd.patternMsg} : null;
}
// What actually gets stored: trimmed, upper-cased where the field says so, and (vehicle number) spaces/hyphens removed.
function skNormalizeJobValue(fd, raw){
  let v = (raw === undefined || raw === null) ? "" : String(raw).trim();
  if(!fd || v === "") return v;
  if(fd.uppercase) v = v.toUpperCase();
  // Codes pasted from a PDF/Word often carry look-alike dashes (– — ‑), non-breaking spaces or stray spaces — tidy them so a correct code is not rejected.
  if(fd.key === "productCode") v = v.replace(/[\u2010-\u2015\u2212\uFE63\uFF0D\u00AD]/g, "-").replace(/[\s\u00A0\u200B-\u200D\uFEFF]+/g, "");
  if(fd.normalize === "compact") v = v.replace(/[\s\-]+/g, "");
  return v;
}
// Returns "" when the value is acceptable, otherwise the message to show. Empty values are the caller's business (required check).
function skValidateJobFieldValue(fd, raw, mode){
  if(!fd) return "";
  const v = skNormalizeJobValue(fd, raw);
  if(v === "") return "";
  const p = skJobFieldPatternFor(fd, mode);
  if(p && !(new RegExp(p.pattern)).test(v)) return p.msg || ("Invalid format for " + fd.label + ".");
  if(fd.positive && !(parseFloat(v) > 0)) return (fd.label || "This value") + " must be greater than 0.";
  return "";
}
const SK_JOB_MONEY_TOL = 0.01;
function _sk_num(x){ const n = parseFloat(String(x === undefined || x === null ? "" : x).trim()); return isNaN(n) ? null : n; }
// fields = job.fields-shaped object (already normalized), items = array of item rows.
// Returns [{scope:"field"|"item", key, idx, message}]; empty array = consistent.
function skValidateJobConsistency(fields, items, mode){
  const out = [];
  fields = fields || {}; items = items || [];
  const group = skJobModeGroupForMode(mode || fields.mode);
  // 1. Net weight can never exceed the same item's gross weight.
  items.forEach((it, i)=>{
    const g = _sk_num(it.weight), n = _sk_num(it.netWeight);
    if(g !== null && n !== null && n > g + 1e-9) out.push({scope:"item", key:"netWeight", idx:i, message:"Item " + (i+1) + ": Net Weight (" + n + ") cannot be more than Weight (" + g + ")."});
  });
  // 1b. A flat discount can never be larger than the item's own line value (Quantity x Unit Price).
  items.forEach((it, i)=>{
    const q = _sk_num(it.quantity), p = _sk_num(it.unitPrice), d = _sk_num(it.discount);
    if(q !== null && p !== null && d !== null && d > q * p + 1e-9) out.push({scope:"item", key:"discount", idx:i, message:"Item " + (i+1) + ": Discount (" + d + ") cannot be more than the line value Quantity x Unit Price (" + (Math.round(q*p*100)/100) + ")."});
  });
  if(group === "sea" || group === "air"){
    // 2. Invoice Value must equal the total of the item lines (what the Commercial Invoice and the customs filing show).
    const inv = _sk_num(fields.invoiceValue);
    let total = 0, complete = items.length > 0;
    items.forEach(it=>{
      const q = _sk_num(it.quantity), p = _sk_num(it.unitPrice), d = _sk_num(it.discount) || 0;
      if(q === null || p === null){ complete = false; return; }
      total += q * p - d;
    });
    if(inv !== null && complete && Math.abs(inv - total) > SK_JOB_MONEY_TOL)
      out.push({scope:"field", key:"invoiceValue", message:"Invoice Value (" + inv.toFixed(2) + ") must equal the item total (" + total.toFixed(2) + ") = Σ (Quantity × Unit Price − Discount)."});
    // 3. Gross Weight must equal the sum of item weights (ICEGATE hard-validates this).
    const gw = _sk_num(fields.grossWeight);
    let wsum = 0, wcomplete = items.length > 0;
    items.forEach(it=>{ const w = _sk_num(it.weight); if(w === null) wcomplete = false; else wsum += w; });
    if(gw !== null && wcomplete && Math.abs(gw - wsum) > SK_JOB_MONEY_TOL)
      out.push({scope:"field", key:"grossWeight", message:"Gross Weight (" + gw + " KG) must equal the sum of the item Weight (KG) lines (" + (Math.round(wsum*100)/100) + " KG)."});
  }
  return out;
}
