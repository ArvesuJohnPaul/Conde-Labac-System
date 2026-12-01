// ════════════════════ I18N ════════════════════
// Resident-facing strings in English and Filipino, with the choice kept
// under the 'cares.language' preference key.
//
// SCOPE: resident-facing surfaces only — the landing page, the resident
// portal, and the service modals. The staff MIS (sidebar, module pages,
// tables) stays in English on purpose: barangay personnel are trained on the
// English module names. Don't add data-i18n attributes to pages/*.html.
//
// Usage in markup:
//   <span data-i18n="announcements"></span>          → textContent
//   <input data-i18n-placeholder="searchHint" />     → placeholder attribute
//   <a data-i18n-title="helpSupport">                → title attribute
// Then call L.apply() (done automatically on DOMContentLoaded and on change).
//
// Load after js/theme.js. Every page may load it; only pages with
// data-i18n attributes are affected.
(function () {
  "use strict";

  var KEY = "cares.language";
  var LANGS = ["english", "filipino"];

  // ── String table ────────────────────────────────────────────────────
  // [english, filipino], grouped by the screen they appear on.
  var STRINGS = {
    languageName: ["English", "Filipino"],

    // Navigation
    navHome: ["Home", "Home"],
    navServices: ["Services", "Serbisyo"],
    navGisMap: ["GIS Map", "Mapa"],
    navProfile: ["Profile", "Profile"],

    // Home
    servicesHeading: [
      "How can the barangay help you today?",
      "Paano kayo matutulungan ng barangay ngayon?",
    ],
    servicesSub: [
      "Transact with Barangay Conde Labak without lining up at the hall.",
      "Makipagtransaksyon sa Barangay Conde Labak nang hindi pumipila sa hall.",
    ],
    heroDescription: [
      "The official service platform of Barangay Conde Labak — request certificates, file blotter reports, explore the community GIS map, and reach your barangay from anywhere.",
      "Ang opisyal na serbisyong plataporma ng Barangay Conde Labak — humiling ng sertipiko, mag-file ng blotter report, tingnan ang community GIS map, at maabot ang inyong barangay kahit saan.",
    ],
    announcements: ["Announcements", "Mga Anunsyo"],
    citizenServices: ["Citizen Services", "Serbisyo sa Mamamayan"],
    chooseService: [
      "Choose a service to get started.",
      "Pumili ng serbisyo upang magsimula.",
    ],
    // Replaced noAccountNeeded. Since 2026-10-24 every service on the page
    // sits behind an account, so it is no longer "most".
    accountRequired: [
      "These services are for residents with an account.",
      "Para sa mga residenteng may account ang mga serbisyong ito.",
    ],
    seeAll: ["See all", "Lahat"],

    // Landing page (index.html)
    skipToContent: ["Skip to main content", "Lumaktaw sa pangunahing nilalaman"],
    officialPortal: [
      "The Official Web Portal of Barangay Conde Labak, Batangas City",
      "Ang Opisyal na Web Portal ng Barangay Conde Labak, Batangas City",
    ],
    republic: ["Republic of the Philippines", "Republika ng Pilipinas"],
    navBulletin: ["Bulletin", "Bulletin"],
    navHistory: ["History", "Kasaysayan"],
    navOfficials: ["Officials", "Mga Opisyal"],
    navContact: ["Contact", "Kontak"],
    heroEyebrow: [
      "Official Digital Portal · Batangas City",
      "Opisyal na Digital Portal · Batangas City",
    ],
    exploreServices: ["Explore Services", "Tingnan ang mga Serbisyo"],
    viewGisMap: ["View GIS Map", "Tingnan ang GIS Map"],
    // newResident dropped with the hero's "New resident? Claim your account"
    // line — the services footnote and the footer still carry claimAccount.
    claimAccount: ["Apply for an account", "Mag-apply ng account"],
    claimToTrack: [
      "No account yet? Apply for one",
      "Wala pang account? Mag-apply",
    ],
    readBulletin: ["Read the bulletin", "Tingnan ang bulletin"],
    openNow: ["Open now", "Bukas ngayon"],
    closedNow: ["Closed now", "Sarado ngayon"],

    openService: ["Open service", "Buksan ang serbisyo"],
    // The same button for a visitor, who is asked to sign in first.
    signInToUse: ["Sign in to use", "Mag-sign in para magamit"],
    noteLogged: [
      "Lookups logged under RA 10173",
      "Naitatala ang paghahanap sa ilalim ng RA 10173",
    ],
    noteProcessing: [
      "Ready for pickup in 1–3 working days",
      "Makukuha sa loob ng 1–3 araw ng trabaho",
    ],
    noteResponse: [
      "An official contacts you within 24 hours",
      "Kokontakin kayo ng opisyal sa loob ng 24 oras",
    ],
    noteReviewed: [
      "Reviewed monthly by barangay officials",
      "Sinusuri buwan-buwan ng mga opisyal ng barangay",
    ],

    howKicker: ["How it works", "Paano ito gumagana"],
    howTitle: ["Three steps, no queue", "Tatlong hakbang, walang pila"],
    how1Title: ["Sign in, pick a service", "Mag-sign in, pumili ng serbisyo"],
    how1Desc: [
      "Sign in with your resident account, then pick a service above. It opens right here on the page — nothing to download or install.",
      "Mag-sign in gamit ang inyong account bilang residente, saka pumili ng serbisyo sa itaas. Bubukas ito dito mismo sa pahina — walang ida-download o ii-install.",
    ],
    how2Title: ["Fill in your details", "Punan ang inyong detalye"],
    how2Desc: [
      "Give your name, purok and purpose. For an incident, drop a pin on the map where it happened.",
      "Ibigay ang inyong pangalan, purok at layunin. Para sa insidente, maglagay ng pin sa mapa kung saan ito nangyari.",
    ],
    how3Title: ["Get notified", "Makatanggap ng abiso"],
    how3Desc: [
      "Barangay staff review your request and notify you when it is ready or acted upon.",
      "Sinusuri ng kawani ng barangay ang inyong hiling at aabisuhan kayo kapag handa na ito o naaksyunan.",
    ],

    gisKicker: [
      "Geographic Information System",
      "Sistema ng Impormasyong Heograpiko",
    ],
    gisTitle: ["Community GIS Map", "Mapa ng Komunidad"],
    gisDesc: [
      "Explore households, hazard zones, roads, and community concerns across Barangay Conde Labak. Toggle the layers to view specific datasets on the interactive map.",
      "Tingnan ang mga kabahayan, hazard zone, kalsada, at alalahanin ng komunidad sa buong Barangay Conde Labak. I-toggle ang mga layer upang matingnan ang partikular na datos sa interactive na mapa.",
    ],
    gisFactBuildings: [
      "Every mapped household and building in the barangay",
      "Lahat ng naka-mapang kabahayan at gusali sa barangay",
    ],
    gisFactBase: [
      "Roads, waterways and vegetation as base layers",
      "Mga kalsada, daluyan ng tubig at halamanan bilang base layer",
    ],
    gisFactConcerns: [
      "Community concerns and incident pins filed by residents",
      "Mga alalahanin at insidenteng iniulat ng mga residente",
    ],
    gisFactPrivacy: [
      "Names and household classifications stay private on this public view",
      "Nananatiling pribado ang mga pangalan at klasipikasyon ng kabahayan sa pampublikong view na ito",
    ],
    gisDisclaimer: [
      "This map is for reference only. For precise coordinates, contact the barangay GIS officer.",
      "Ang mapa ay para sa reperensiya lamang. Para sa tumpak na koordinado, kontakin ang GIS officer ng barangay.",
    ],

    bulletinKicker: ["Community Bulletin", "Bulletin ng Komunidad"],
    bulletinTitle: ["Latest Announcements", "Pinakabagong Anunsyo"],
    bulletinDesc: [
      "Advisories, events, and community updates from the barangay.",
      "Mga advisory, kaganapan, at update mula sa barangay.",
    ],

    // The history's title and text come from Site Content, in whatever
    // language staff write them; only the frame around them is translated.
    historyKicker: ["Our Barangay", "Ating Barangay"],
    historyDesc: [
      "The story of the barangay, as the barangay tells it.",
      "Ang kuwento ng barangay, mula mismo sa barangay.",
    ],
    historyLink: ["Barangay History", "Kasaysayan ng Barangay"],

    leadershipKicker: ["Leadership", "Pamunuan"],
    officialsTitle: ["Barangay Officials", "Mga Opisyal ng Barangay"],
    officialsDesc: [
      "The current elected officials serving Barangay Conde Labak.",
      "Ang mga kasalukuyang nahalal na opisyal na nagseserbisyo sa Barangay Conde Labak.",
    ],

    visitKicker: ["Get in touch", "Makipag-ugnayan"],
    visitTitle: [
      "Visit or call the barangay hall",
      "Bisitahin o tawagan ang barangay hall",
    ],
    visitDesc: [
      "Walk-in transactions, document pickup, and anything the portal cannot settle online are handled at the hall during office hours.",
      "Ang mga walk-in na transaksyon, pagkuha ng dokumento, at anumang hindi matatapos online ay inaasikaso sa hall tuwing oras ng opisina.",
    ],
    emergencyTitle: ["In an emergency", "Sa oras ng emergency"],
    emergencyDesc: [
      "Do not wait for an online report. Call the national emergency hotline, then the barangay.",
      "Huwag maghintay ng online na ulat. Tumawag sa pambansang emergency hotline, pagkatapos sa barangay.",
    ],
    emergencyNational: [
      "National Emergency Hotline",
      "Pambansang Emergency Hotline",
    ],

    footerBlurb: [
      "GIS-Enabled Integrated Barangay Management and Decision Support System for evidence-based local governance.",
      "GIS-Enabled Integrated Barangay Management and Decision Support System para sa pamamahalang batay sa ebidensya.",
    ],
    footerPrivacy: [
      "Resident data is handled under the Data Privacy Act of 2012 (RA 10173). Record lookups are logged.",
      "Ang datos ng residente ay pinangangasiwaan sa ilalim ng Data Privacy Act of 2012 (RA 10173). Naitatala ang paghahanap ng talaan.",
    ],
    footerQuickLinks: ["Quick Links", "Mabilisang Link"],
    footerStaffSignIn: ["Staff Sign In", "Sign In para sa Kawani"],
    footerContact: ["Contact the Barangay", "Kontakin ang Barangay"],

    // Quick info chips
    infoHotline: ["Barangay Hotline", "Hotline ng Barangay"],
    infoHours: ["Office Hours", "Oras ng Opisina"],
    infoAddress: ["Address", "Address"],
    infoPopulation: ["Population", "Populasyon"],

    // Services catalog
    svcResidency: ["Barangay Residency", "Talaan ng Residente"],
    svcResidencySub: [
      "Search and view resident records and purok listings",
      "Hanapin at tingnan ang mga talaan ng residente at listahan ng purok",
    ],
    // "Issuance" is the word a resident meets first, on the card they press
    // to ask for a certificate — and asking is what the card does. The
    // Filipino moves with it: "Paglabas" is the releasing, not the asking.
    svcCertificates: ["Request a Certificate", "Humiling ng Sertipiko"],
    svcCertificatesSub: [
      "Request clearances, indigency, residency & more",
      "Humiling ng clearance, indigency, residency at iba pa",
    ],
    svcIncidents: ["Report an Incident", "Mag-ulat ng Insidente"],
    svcIncidentsSub: [
      "File an incident report for complaints or concerns",
      "Mag-file ng incident report para sa reklamo o alalahanin",
    ],
    svcFeedback: ["Feedback", "Puna at Mungkahi"],
    svcFeedbackSub: [
      "Share comments and suggestions on barangay services",
      "Ibahagi ang inyong komento at mungkahi sa serbisyo ng barangay",
    ],
    // The how-to video button at the foot of each service card (its label is
    // the video's title), and its player (js/guide-videos.js). The video
    // itself is in English; the words around it follow the page.
    muteVideo: ["Mute", "I-mute"],
    unmuteVideo: ["Unmute", "I-unmute"],
    guideCertificates: [
      "How to request a certificate",
      "Paano humiling ng sertipiko",
    ],
    guideIncidents: ["How to report an incident", "Paano mag-ulat ng insidente"],
    guideFeedback: ["How to send feedback", "Paano magpadala ng puna"],
    closeVideo: ["Close video", "Isara ang video"],

    // Profile
    myInformation: ["My Information", "Aking Impormasyon"],
    myInformationSub: [
      "View your account & barangay record",
      "Tingnan ang inyong account at talaan sa barangay",
    ],
    // My Requests and Activity History merged into one entry — see
    // openMyActivity() in js/portal-account.js. The old keys stay so
    // any cached markup still resolves.
    myActivity: ["My Activity", "Aking mga Aktibidad"],
    myActivitySub: [
      "Requests, reports & feedback you sent",
      "Mga hiling, ulat at punang isinumite ninyo",
    ],
    myRequests: ["My Requests", "Aking mga Hiling"],
    myRequestsSub: [
      "Track certificates & clearances",
      "Subaybayan ang mga sertipiko at clearance",
    ],
    activityHistory: ["Activity History", "Kasaysayan ng Aktibidad"],
    activityHistorySub: [
      "Reports filed & feedback given",
      "Mga ulat na isinumite at punang ibinigay",
    ],
    notifications: ["Notifications", "Mga Abiso"],
    notificationsSub: [
      "Advisories & request updates",
      "Mga advisory at update sa hiling",
    ],
    helpSupport: ["Help & Support", "Tulong at Suporta"],
    signOut: ["Sign Out", "Mag-sign Out"],
    signIn: ["Sign In", "Mag-sign In"],
    guest: ["Guest", "Bisita"],

    // Settings
    settings: ["Settings", "Mga Setting"],
    settingsSub: [
      "Appearance, language, notifications & about",
      "Itsura, wika, abiso at tungkol sa app",
    ],

    appearance: ["Appearance", "Itsura"],
    appearanceCaption: [
      "Dark mode keeps the barangay navy and gold, just easier on the eyes at night.",
      "Pinapanatili ng dark mode ang navy at ginto ng barangay — mas magaan lang sa mata kapag gabi.",
    ],
    themeSystem: ["Follow system", "Sundan ang system"],
    themeSystemSub: [
      "Match your device's display setting",
      "Tumugma sa setting ng inyong device",
    ],
    themeLight: ["Light", "Maliwanag"],
    themeLightSub: [
      "Cream background, navy text",
      "Cream na background, navy na teksto",
    ],
    themeDark: ["Dark", "Madilim"],
    themeDarkSub: [
      "Navy background, gold accents",
      "Navy na background, gintong accent",
    ],

    languageSection: ["Language", "Wika"],
    languageCaption: [
      "Applies to resident-facing screens. The staff MIS stays in English.",
      "Nalalapat sa mga screen na nakaharap sa residente. Nananatiling Ingles ang MIS ng kawani.",
    ],
    languageChanged: ["Switched to English.", "Nakatakda na sa Filipino."],
    languageEnglishSub: [
      "Default · barangay forms language",
      "Default · barangay forms language",
    ],
    languageFilipinoSub: [
      "Wikang ginagamit sa barangay",
      "Wikang ginagamit sa barangay",
    ],

    security: ["Security", "Seguridad"],
    changePassword: ["Change Password", "Palitan ang Password"],
    changePasswordSub: [
      "Requires your current password",
      "Kailangan ang kasalukuyang password",
    ],

    notificationsGroup: ["Notifications", "Mga Abiso"],
    notifAdvisories: ["Barangay advisories", "Mga advisory ng barangay"],
    notifAdvisoriesSub: [
      "Announcements, calamity and curfew notices",
      "Anunsyo, kalamidad at curfew na abiso",
    ],
    notifRequests: ["Request updates", "Update sa mga hiling"],
    notifRequestsSub: [
      "When a certificate or report changes status",
      "Kapag nagbago ang status ng sertipiko o ulat",
    ],

    about: ["About", "Tungkol Dito"],
    version: ["Version", "Bersyon"],
    signedInAs: ["Signed in as", "Naka-sign in bilang"],

    // Change password
    pwIntro: [
      "Enter your current password first. Being signed in alone is not enough — this protects your account if your device is left unlocked.",
      "Ilagay muna ang inyong kasalukuyang password. Hindi sapat ang naka-sign in lamang — pinoprotektahan nito ang inyong account kung maiwan ang device nang nakabukas.",
    ],
    pwCurrent: ["Current Password", "Kasalukuyang Password"],
    pwCurrentHint: [
      "The password you use now",
      "Ang password na ginagamit ninyo ngayon",
    ],
    pwNew: ["New Password", "Bagong Password"],
    pwNewHint: ["At least 8 characters", "Hindi bababa sa 8 karakter"],
    pwConfirm: ["Confirm New Password", "Kumpirmahin ang Bagong Password"],
    pwConfirmHint: [
      "Re-enter the new password",
      "Ilagay muli ang bagong password",
    ],
    pwSubmit: ["Change Password", "Palitan ang Password"],
    pwSaving: ["Saving…", "Sine-save…"],
    pwEnterCurrent: [
      "Enter your current password.",
      "Ilagay ang kasalukuyang password.",
    ],
    pwTooShort: [
      "New password must be at least 8 characters.",
      "Dapat hindi bababa sa 8 karakter ang bagong password.",
    ],
    pwNoMatch: ["Passwords do not match.", "Hindi magkatugma ang password."],
    pwMatches: ["Passwords match.", "Magkatugma ang password."],
    pwSameAsOld: [
      "New password must be different from the current one.",
      "Dapat iba ang bagong password sa kasalukuyan.",
    ],
    pwChanged: [
      "Password changed successfully.",
      "Napalitan na ang password.",
    ],
    pwWeak: ["Weak", "Mahina"],
    pwFair: ["Fair", "Katamtaman"],
    pwStrong: ["Strong", "Malakas"],

    // Server wake-up notice (js/api.js). Shown on every page, the staff MIS
    // included — it is the one notice a resident and a clerk see alike.
    wakeTitle: [
      "Connecting to the barangay server…",
      "Kumokonekta sa server ng barangay…",
    ],
    wakeBody: [
      "The server rests when no one has used it for a while. Starting it again takes up to a minute, and this page will load by itself.",
      "Nagpapahinga ang server kapag matagal itong hindi nagamit. Aabot nang hanggang isang minuto bago ito muling gumana, at kusang maglo-load ang pahinang ito.",
    ],
    wakeSlow: [
      "This is taking longer than usual. Check your internet connection, or reload the page.",
      "Mas matagal ito kaysa karaniwan. Tingnan ang inyong internet connection, o i-reload ang pahina.",
    ],
    wakeElapsed: ["Waiting {s}s", "Naghihintay {s}s"],
    wakeReload: ["Reload", "I-reload"],
    wakeContinue: ["Continue without waiting", "Magpatuloy nang hindi naghihintay"],

    // ── Shared form chrome ──────────────────────────────────────────────
    // Used by more than one modal, so they live together rather than being
    // repeated per form.
    actionCancel: ["Cancel", "Kanselahin"],
    fieldFirstName: ["First Name", "Pangalan"],
    fieldLastName: ["Last Name", "Apelyido"],
    fieldDateOfBirth: ["Date of Birth", "Petsa ng Kapanganakan"],
    fieldPurok: ["Purok", "Purok"],
    fieldContactNumber: ["Contact Number", "Numero ng Telepono"],
    phSelectPurok: ["Select your purok", "Piliin ang inyong purok"],

    // ── Certificate request modal ───────────────────────────────────────
    certFormTitle: ["Request a Certificate", "Humiling ng Sertipiko"],
    certFormHelp: [
      "Select the certificate type, fill in the required information, and submit your request. Processing typically takes 1\u20133 working days.",
      "Piliin ang uri ng sertipiko, punan ang mga hinihinging impormasyon, at ipasa ang inyong hiling. Karaniwang 1\u20133 araw ng trabaho ang pagproseso.",
    ],
    certSelectType: ["Select Certificate Type", "Piliin ang Uri ng Sertipiko"],
    certPurpose: ["Purpose / Reason for Request", "Layunin / Dahilan ng Paghiling"],
    certPickupDate: ["Preferred Pickup Date", "Petsa ng Pagkuha"],
    certPickupNotice: [
      "You will receive a phone notification once your certificate is ready for pickup at the barangay hall.",
      "Matatanggap ninyo ang abiso sa telepono kapag handa nang kunin ang inyong sertipiko sa barangay hall.",
    ],
    certSubmit: ["Submit Request", "Ipasa ang Hiling"],
    phCertSearch: [
      "Type to search, or click to see the list",
      "Mag-type para maghanap, o i-click para makita ang listahan",
    ],
    phCertPurpose: [
      "e.g. For employment purposes, scholarship application, etc.",
      "hal. Para sa trabaho, aplikasyon sa scholarship, atbp.",
    ],

    // ── Feedback modal ──────────────────────────────────────────────────
    fbFormTitle: ["Resident Feedback", "Puna ng Residente"],
    fbFormHelp: [
      "Your feedback helps the barangay improve its services. All submissions are confidential and reviewed monthly by barangay officials.",
      "Nakakatulong ang inyong puna upang mapabuti ng barangay ang serbisyo nito. Kompidensyal ang lahat ng isinumite at bawat buwan itong sinusuri ng mga opisyal ng barangay.",
    ],
    fbCategory: ["Category", "Kategorya"],
    fbSelectCategory: ["Select a category", "Pumili ng kategorya"],
    // Display text only \u2014 the value submitted stays the English string,
    // pinned in each option's value attribute.
    fbCatServices: ["Barangay Services", "Serbisyo ng Barangay"],
    fbCatCleanliness: ["Cleanliness & Sanitation", "Kalinisan at Sanitasyon"],
    fbCatPeace: ["Peace & Order", "Kapayapaan at Kaayusan"],
    fbCatInfra: ["Infrastructure", "Imprastraktura"],
    fbCatOfficials: ["Barangay Officials", "Mga Opisyal ng Barangay"],
    fbCatHealth: ["Health Services", "Serbisyong Pangkalusugan"],
    fbCatOther: ["Other", "Iba pa"],
    fbOutOf5: ["out of 5", "sa 5"],
    fbRate1: ["Very Poor", "Napakahina"],
    fbRate2: ["Poor", "Mahina"],
    fbRate3: ["Average", "Katamtaman"],
    fbRate4: ["Good", "Mabuti"],
    fbRate5: ["Excellent", "Napakahusay"],
    fbSatisfaction: ["Overall Satisfaction", "Pangkalahatang Kasiyahan"],
    fbSelectRating: ["Select a rating", "Pumili ng rating"],
    fbComment: ["Your Comment or Suggestion", "Inyong Puna o Mungkahi"],
    fbYourName: ["Your Name (optional)", "Inyong Pangalan (opsyonal)"],
    fbContactOptional: ["Contact (optional)", "Kontak (opsyonal)"],
    fbReviewNotice: [
      "Feedback is reviewed by the Barangay Chairperson and department heads during monthly meetings.",
      "Sinusuri ng Punong Barangay at ng mga namumuno sa bawat departamento ang mga puna tuwing buwanang pulong.",
    ],
    fbSubmit: ["Submit Feedback", "Ipasa ang Puna"],
    phFbComment: [
      "Share your experience, suggestions, or concerns about barangay services...",
      "Ibahagi ang inyong karanasan, mungkahi, o alalahanin tungkol sa serbisyo ng barangay...",
    ],
    phFbName: [
      "Leave blank to submit anonymously",
      "Iwanang blangko upang hindi ipakita ang pangalan",
    ],
    phFbContact: ["Email or phone number", "Email o numero ng telepono"],

    // ── Incident / concern modal ────────────────────────────────────────
    // Built by js/incident-report.js, which the resident portal and the MIS
    // both open.
    incFormTitle: ["File an Incident / Concern", "Mag-ulat ng Insidente o Alalahanin"],
    incEmergencyCall: [
      "For life-threatening emergencies, call",
      "Para sa emerhensiyang nakamamatay, tumawag sa",
    ],
    incEmergencyNow: ["immediately.", "kaagad."],
    incHotlineLabel: ["Barangay hotline:", "Hotline ng barangay:"],
    incType: ["Incident Type", "Uri ng Insidente"],
    incSelectType: ["Select the type of incident", "Piliin ang uri ng insidente"],
    // One per GIS_REPORT_TYPE_META key. Display only \u2014 the option's value is
    // the slug, and the MIS keeps reading the English label from the metadata.
    incTypeNoise: ["Noise Complaint", "Reklamo sa Ingay"],
    incTypeDispute: ["Property Dispute", "Alitan sa Ari-arian"],
    incTypeAltercation: ["Physical Altercation", "Pisikal na Away"],
    incTypeTheft: ["Theft / Robbery", "Pagnanakaw / Panloloob"],
    incTypeVandalism: ["Vandalism", "Bandalismo"],
    incTypeDomestic: ["Domestic Disturbance", "Gulo sa Tahanan"],
    incTypeFlooding: ["Flooding / Natural Hazard", "Pagbaha / Likas na Panganib"],
    incTypeVehicular: ["Vehicular Accident", "Aksidente sa Sasakyan"],
    incTypeFire: ["Fire Incident", "Sunog"],
    incTypeMedical: ["Medical Emergency", "Emerhensiyang Medikal"],
    incTypeOther: ["Other", "Iba pa"],
    incDateTime: ["Date & Time of Incident", "Petsa at Oras ng Insidente"],
    incLocationLabel: ["Location of Incident", "Lugar ng Insidente"],
    incComplainant: ["Complainant Full Name", "Buong Pangalan ng Nagreklamo"],
    incAutofilled: [
      "Auto-filled from your resident record",
      "Awtomatikong kinuha sa inyong talaan bilang residente",
    ],
    incRespondent: [
      "Respondent / Subject (if known)",
      "Inireklamo / Kinauukulan (kung alam)",
    ],
    incWitnesses: ["Witness Names (optional)", "Pangalan ng mga Saksi (opsyonal)"],
    // Logged calls only \u2014 staff taking a report over the hotline.
    incNoPin: [
      "The caller could not say exactly where \u2014 file without a pin",
      "Hindi matukoy ng tumawag kung saan \u2014 isumite nang walang pin",
    ],
    incNarration: ["Detailed Narration of Incident", "Detalyadong Salaysay ng Insidente"],
    incReviewNotice: [
      "Your report will be reviewed by a barangay official. You will receive a phone notification with any updates.",
      "Susuriin ng isang opisyal ng barangay ang inyong ulat. Matatanggap ninyo sa telepono ang anumang update.",
    ],
    incSubmit: ["Submit Report", "Ipasa ang Ulat"],
    incPickPrompt: [
      "Click on the map to drop a pin where it happened, or press Use my location.",
      "I-click ang mapa upang ilagay ang pin kung saan ito nangyari, o pindutin ang Gamitin ang aking lokasyon.",
    ],
    // The map's loader while its layer files arrive (gisLoadingMarkup in
    // js/gis-map.js) — the incident form's pin map and the landing map.
    mapLoading: ["Drawing the barangay map…", "Iginuguhit ang mapa ng barangay…"],
    // Shown on the map itself (js/gis-map.js) while a pin is being placed.
    mapPickHint: [
      "Click the spot on the map where the incident happened.",
      "I-click ang bahagi ng mapa kung saan nangyari ang insidente.",
    ],
    locateUseMine: ["Use my location", "Gamitin ang aking lokasyon"],
    locateFinding: ["Finding where you are\u2026", "Hinahanap kung nasaan kayo\u2026"],
    locatePinned: ["Pinned where you are.", "Naka-pin na kung nasaan kayo."],
    locateOutside: [
      "You are not inside Barangay Conde Labak.",
      "Wala kayo sa loob ng Barangay Conde Labak.",
    ],
    locateRough: [
      "Pinned, but your phone only knows your location to within about {m} m. Tap the exact spot if the pin is wrong.",
      "Naka-pin na, pero tantiya lamang ng inyong telepono ang lokasyon, hanggang mga {m} m ang layo. I-tap ang eksaktong lugar kung mali ang pin.",
    ],
    locateNoSupport: [
      "This browser cannot share your location. Tap the spot on the map instead.",
      "Hindi maibabahagi ng browser na ito ang inyong lokasyon. I-tap na lang ang bahagi ng mapa.",
    ],
    locateInsecure: [
      "Your browser only shares your location with pages opened over a secure (https) address. Tap the spot on the map instead.",
      "Sa mga pahinang bukas sa secure (https) na address lamang ibinabahagi ng browser ang inyong lokasyon. I-tap na lang ang bahagi ng mapa.",
    ],
    locateDenied: [
      "This page is not allowed to see your location. Allow it in your browser, or tap the spot on the map instead.",
      "Hindi pinapayagan ang pahinang ito na makita ang inyong lokasyon. Payagan ito sa inyong browser, o i-tap na lang ang bahagi ng mapa.",
    ],
    locateTimeout: [
      "Finding your location took too long. Try again, or tap the spot on the map instead.",
      "Masyadong natagalan ang paghahanap sa inyong lokasyon. Subukan muli, o i-tap na lang ang bahagi ng mapa.",
    ],
    locateUnavailable: [
      "Your location could not be found. Check that location is turned on, or tap the spot on the map instead.",
      "Hindi matagpuan ang inyong lokasyon. Tiyaking naka-on ang location, o i-tap na lang ang bahagi ng mapa.",
    ],
    incPickDone: [
      "Location pinned. Click elsewhere on the map to move it.",
      "Naka-pin na ang lokasyon. I-click ang ibang bahagi ng mapa upang ilipat ito.",
    ],
    phIncRespondent: [
      "Name or description of the other party (optional)",
      "Pangalan o paglalarawan sa kabilang panig (opsyonal)",
    ],
    phIncWitnesses: ["e.g. Maria Cruz, Jose Reyes", "hal. Maria Cruz, Jose Reyes"],
    phIncNarration: [
      "What happened? Who was there? Anything else that helps.",
      "Ano ang nangyari? Sino ang naroon? Anuman pang makakatulong.",
    ],
    phIncLocation: [
      "e.g. Purok 3, near the basketball court",
      "hal. Purok 3, malapit sa basketball court",
    ],
    phYourFullName: ["Your full name", "Inyong buong pangalan"],
    phMobile: ["09XXXXXXXXX", "09XXXXXXXXX"],

    // ── "Sign in to continue" ───────────────────────────────────────────
    signInToContinue: ["Sign in to continue", "Mag-sign in upang magpatuloy"],
    signInDefault: [
      "The barangay's online services are for residents with an account.",
      "Para sa mga residenteng may account ang mga online na serbisyo ng barangay.",
    ],
    signInCertTitle: ["Sign in to request a certificate", "Mag-sign in upang humiling ng sertipiko"],
    signInCertText: [
      "A certificate is made from your resident record, so the request has to come from your account. Sign in and the form fills itself in from your record.",
      "Ginagawa ang sertipiko mula sa inyong talaan bilang residente, kaya kailangang galing sa inyong account ang hiling. Mag-sign in at kusang mapupunan ang form mula sa inyong talaan.",
    ],
    signInIncTitle: ["Sign in to file a report", "Mag-sign in upang mag-ulat"],
    signInIncText: [
      "Reports are filed under your account so an official can follow up with you and you can see what was done in My Activity.",
      "Nakatala sa inyong account ang mga ulat upang mabalikan kayo ng opisyal at makita ninyo sa Aking Aktibidad kung ano ang ginawa.",
    ],
    signInFbTitle: ["Sign in to send feedback", "Mag-sign in upang magpadala ng puna"],
    signInFbText: [
      "Feedback is sent from your account, so the barangay can tell you when a concern you raised is dealt with. You can still sign it as Anonymous.",
      "Ipinapadala ang puna mula sa inyong account, upang masabi ng barangay kung kailan naaksyunan ang inyong alalahanin. Maaari pa rin ninyo itong ipadala nang hindi nagpapakilala.",
    ],
    signInEmergency: [
      "For life-threatening emergencies, call",
      "Para sa emerhensiyang nakamamatay, tumawag sa",
    ],
    signInEmergencyTail: [
      "now \u2014 you do not need an account to call.",
      "ngayon \u2014 hindi kailangan ng account upang tumawag.",
    ],
    signInNoAccount: [
      "No account yet? Apply online. The barangay checks your application against its resident records and lets you know when your account is ready.",
      "Wala pang account? Mag-apply online. Isasalang ng barangay ang inyong aplikasyon sa talaan nito ng mga residente at ipapaalam kung handa na ang inyong account.",
    ],
    signInApply: ["Apply for an account", "Mag-apply ng account"],

    // ── Resident portal (js/shell.js renderResidentPortal) ──────────────
    portalWelcome: ["Mabuhay,", "Mabuhay,"],
    portalWelcomeBody: [
      "Welcome to the Barangay Conde Labak Resident Portal. Access your barangay services below \u2014 request certificates, file reports, and stay connected with your community.",
      "Maligayang pagdating sa Resident Portal ng Barangay Conde Labak. Narito sa ibaba ang inyong mga serbisyo \u2014 humiling ng sertipiko, mag-ulat, at manatiling konektado sa inyong komunidad.",
    ],
    portalYourAccount: ["Your Account", "Inyong Account"],
    portalYourAccountSub: [
      "Track your requests and stay updated",
      "Subaybayan ang inyong mga hiling at manatiling updated",
    ],
    portalServicesTitle: ["Services We Offer", "Mga Serbisyong Inaalok Namin"],
    portalServicesSub: [
      "Click on any service to get started",
      "I-click ang alinmang serbisyo upang magsimula",
    ],
    portalViewMyInfo: ["View my info", "Tingnan ang aking impormasyon"],
    portalViewMyActivity: ["View my activity", "Tingnan ang aking aktibidad"],
    portalOpenInbox: ["Open inbox", "Buksan ang inbox"],
    portalRequestCert: ["Request certificate", "Humiling ng sertipiko"],
    portalFileReport: ["File a report", "Mag-ulat"],
    portalGiveFeedback: ["Give feedback", "Magbigay ng puna"],
    portalViewMap: ["View map", "Tingnan ang mapa"],
    portalApply: ["Apply", "Mag-apply"],
    portalMyInfoDesc: [
      "View your account details and your barangay record on file.",
      "Tingnan ang detalye ng inyong account at ang inyong talaan sa barangay.",
    ],
    portalMyActivityDesc: [
      "Track everything you sent the barangay \u2014 certificate requests, changes to your details, incident reports, and feedback.",
      "Subaybayan ang lahat ng ipinadala ninyo sa barangay \u2014 mga hiling na sertipiko, pagbabago sa inyong detalye, mga ulat ng insidente, at mga puna.",
    ],
    portalNotificationsDesc: [
      "Updates on your requests and messages from the barangay office.",
      "Mga update sa inyong mga hiling at mensahe mula sa tanggapan ng barangay.",
    ],
    portalCertDesc: [
      "Request Barangay Clearances, Certificates of Indigency, Residency, Good Moral, Business Clearance, and more.",
      "Humiling ng Barangay Clearance, Certificate of Indigency, Residency, Good Moral, Business Clearance, at iba pa.",
    ],
    portalIncidentDesc: [
      "File an incident report for complaints, disputes, altercations, vandalism, or other concerns happening in the barangay.",
      "Mag-ulat ng insidente para sa reklamo, alitan, away, bandalismo, o iba pang alalahanin sa barangay.",
    ],
    portalFeedbackDesc: [
      "Share your comments, suggestions, or concerns about barangay services. Your voice helps improve governance.",
      "Ibahagi ang inyong komento, mungkahi, o alalahanin tungkol sa serbisyo ng barangay. Nakakatulong ang inyong boses sa mas mahusay na pamamahala.",
    ],
    portalGisDesc: [
      "View the interactive map of Barangay Conde Labak \u2014 showing puroks, hazard zones, health centers, and key landmarks.",
      "Tingnan ang interactive na mapa ng Barangay Conde Labak \u2014 ipinapakita ang mga purok, mapanganib na lugar, health center, at mahahalagang palatandaan.",
    ],
    portalApplyDesc: [
      "Get a resident account to request certificates and track your requests online. Apply with a valid ID \u2014 a barangay official reviews it.",
      "Kumuha ng resident account upang makahiling ng sertipiko at masubaybayan ang inyong mga hiling online. Mag-apply gamit ang valid ID \u2014 susuriin ito ng isang opisyal ng barangay.",
    ],
    portalNotices: ["Barangay Notices", "Mga Paalala ng Barangay"],

    // ── Landing page values the labels already had keys for ─────────────
    historyTitle: ["The History of Conde Labak", "Ang Kasaysayan ng Conde Labak"],
    hotlineBarangay: ["Barangay Hotline", "Hotline ng Barangay"],
    officeHoursValue: [
      "Monday\u2013Friday \u00b7 8:00 AM \u2013 5:00 PM",
      "Lunes\u2013Biyernes \u00b7 8:00 AM \u2013 5:00 PM",
    ],
    officeHoursShort: [
      "Mon\u2013Fri \u00b7 8:00 AM\u20135:00 PM",
      "Lun\u2013Bye \u00b7 8:00 AM\u20135:00 PM",
    ],
    rightsReserved: [
      "\u00a9 2026 Barangay Conde Labak. All rights reserved.",
      "\u00a9 2026 Barangay Conde Labak. Nakalaan ang lahat ng karapatan.",
    ],
  };

  var listeners = [];
  var language = read();

  function read() {
    try {
      var saved = localStorage.getItem(KEY);
      return LANGS.indexOf(saved) !== -1 ? saved : "english";
    } catch (e) {
      return "english";
    }
  }

  function index() {
    return language === "filipino" ? 1 : 0;
  }

  // Look up one string. An unknown key returns the key itself and warns.
  function t(key) {
    var pair = STRINGS[key];
    if (!pair) {
      console.warn("[i18n] unknown key:", key);
      return key;
    }
    return pair[index()] || pair[0];
  }

  // "Advisories turned on." / "Advisories turned off."
  function turnedOn(what) {
    return language === "filipino"
      ? "Naka-on ang " + what + "."
      : what + " turned on.";
  }
  function turnedOff(what) {
    return language === "filipino"
      ? "Naka-off ang " + what + "."
      : what + " turned off.";
  }

  // Swap every translated node in the document (or a subtree).
  function apply(root) {
    var scope = root || document;
    scope.querySelectorAll("[data-i18n]").forEach(function (el) {
      el.textContent = t(el.getAttribute("data-i18n"));
    });
    scope.querySelectorAll("[data-i18n-placeholder]").forEach(function (el) {
      el.setAttribute(
        "placeholder",
        t(el.getAttribute("data-i18n-placeholder")),
      );
    });
    scope.querySelectorAll("[data-i18n-title]").forEach(function (el) {
      el.setAttribute("title", t(el.getAttribute("data-i18n-title")));
    });
    if (!root) {
      // Keep the document language in sync for screen readers and
      // browser translation prompts.
      document.documentElement.setAttribute(
        "lang",
        language === "filipino" ? "fil" : "en",
      );
    }
  }

  function notify() {
    listeners.forEach(function (fn) {
      try {
        fn(language);
      } catch (e) {
        console.error("[i18n] listener failed", e);
      }
    });
  }

  // ── The language sweep ────────────────────────────────────────
  // Changing language wipes the old words away from the left and brings the
  // new ones back the same way. The mechanics are a mask slid across each
  // element — see "Language sweep" in css/shared.css for why it is a mask
  // and not one element per letter.
  //
  // Only the PAINT is deferred. `language` and the stored preference are
  // updated before the sweep starts, so anything reading L.language or
  // calling L.t() during it already gets the new value. What waits for the
  // midpoint is the text in the page and the listeners — those exist to
  // redraw script-built markup, and firing them early would swap that
  // markup in plain sight while the rest of the page is still wiping.
  var SWEEP = {
    leave: 200, // ms for the old text to go
    enter: 240, // ms for the new text to arrive
    stagger: 12, // ms between neighbours, so it reads as one wave
    maxStagger: 120, // ...but the wave never drags
    cap: 60, // elements animated; the rest still swap, just at once
    margin: 120, // px outside the viewport still worth animating
    slack: 40, // ms of grace before the next phase, for a slow frame
  };

  // The sweep in flight, if any.
  var active = null;

  function sweepUsable() {
    try {
      if (document.hidden) return false;
      if (!window.matchMedia || !window.CSS || !window.CSS.supports) return false;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
      var g = "linear-gradient(90deg,#000,transparent)";
      return (
        window.CSS.supports("mask-image", g) ||
        window.CSS.supports("-webkit-mask-image", g)
      );
    } catch (e) {
      return false;
    }
  }

  // The translated elements worth masking: on screen, laid out, and a single
  // box. An inline run broken over two lines is skipped — its mask would be
  // measured against a rectangle that is not the shape of the text, and the
  // wipe would cross the second line before it had finished the first.
  function sweepTargets() {
    var all = document.querySelectorAll("[data-i18n]");
    var h = window.innerHeight || 0;
    var out = [];
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (!el.offsetParent) continue; // display:none, or detached
      if (el.getClientRects().length !== 1) continue; // wrapped inline run
      var r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (r.bottom < -SWEEP.margin || r.top > h + SWEEP.margin) continue;
      out.push({ el: el, top: r.top, left: r.left });
    }
    // Reading order rather than markup order, banded so things standing side
    // by side leave together instead of one just after the other.
    out.sort(function (a, b) {
      return Math.round(a.top / 28) - Math.round(b.top / 28) || a.left - b.left;
    });
    return out.slice(0, SWEEP.cap);
  }

  function sweepClear(items) {
    items.forEach(function (it) {
      var el = it.el;
      el.removeAttribute("data-i18n-sweep");
      el.classList.remove("is-sweeping");
      el.style.removeProperty("--sweep-pos");
      el.style.removeProperty("--sweep-ms");
      el.style.removeProperty("--sweep-delay");
    });
  }

  // One half of the wipe. Both halves slide the mask the same way; which
  // gradient is underneath decides whether that reads as going or coming.
  function sweepPhase(job, phase, done) {
    var ms = phase === "go" ? SWEEP.leave : SWEEP.enter;
    var last = 0;
    job.items.forEach(function (it, i) {
      var delay = Math.min(i * SWEEP.stagger, SWEEP.maxStagger);
      if (delay > last) last = delay;
      var el = it.el;
      // The transition is off while the starting point is set, or the
      // element animates backwards into it first.
      el.classList.remove("is-sweeping");
      el.setAttribute("data-i18n-sweep", phase);
      el.style.setProperty("--sweep-ms", ms + "ms");
      el.style.setProperty("--sweep-delay", delay + "ms");
      el.style.setProperty("--sweep-pos", "100% 0");
    });
    void document.body.offsetHeight; // commit that as a jump, not a move
    job.items.forEach(function (it) {
      it.el.classList.add("is-sweeping");
      it.el.style.setProperty("--sweep-pos", "0% 0");
    });
    // A timer rather than transitionend: an element removed mid-sweep (a
    // panel re-rendering under us) would never fire the event, and the swap
    // must happen whatever the page does.
    job.timer = setTimeout(done, ms + last + SWEEP.slack);
  }

  // Runs `swap` — the thing that actually changes the words — at the moment
  // every animated element is invisible.
  function sweep(swap) {
    // Anything already running is finished off first, at once: two sweeps
    // sharing an element would leave a mask behind on it.
    if (active) {
      var prev = active;
      active = null;
      clearTimeout(prev.timer);
      if (prev.swap) prev.swap();
      sweepClear(prev.items);
    }
    if (!sweepUsable()) return swap();
    var items = sweepTargets();
    if (!items.length) return swap();

    var job = { items: items, swap: swap, timer: 0 };
    active = job;
    sweepPhase(job, "go", function () {
      if (active !== job) return;
      job.swap();
      job.swap = null;
      sweepPhase(job, "come", function () {
        if (active !== job) return;
        active = null;
        sweepClear(job.items);
      });
    });
  }

  function setLanguage(next) {
    if (LANGS.indexOf(next) === -1 || next === language) return;
    language = next;
    try {
      localStorage.setItem(KEY, next);
    } catch (e) {
      // A failed write only costs the preference on the next visit.
    }
    sweep(function () {
      apply();
      notify();
    });
  }

  // Another tab changed the language — mirror it here.
  window.addEventListener("storage", function (e) {
    if (e.key !== KEY) return;
    language = read();
    sweep(function () {
      apply();
      notify();
    });
  });

  window.L = {
    get language() {
      return language;
    },
    get isFilipino() {
      return language === "filipino";
    },
    t: t,
    turnedOn: turnedOn,
    turnedOff: turnedOff,
    setLanguage: setLanguage,
    apply: apply,
    // Register a callback fired whenever the language changes.
    // Returns an unsubscribe function.
    subscribe: function (fn) {
      if (typeof fn !== "function") return function () {};
      listeners.push(fn);
      return function () {
        var i = listeners.indexOf(fn);
        if (i !== -1) listeners.splice(i, 1);
      };
    },
  };

  document.addEventListener("DOMContentLoaded", function () {
    apply();
  });
})();
