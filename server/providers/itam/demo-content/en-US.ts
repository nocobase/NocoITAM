import type { DemoContent } from './types.js';

/** The demo story's text in English; `zh-CN.ts`/`en-US.ts` keep the same shape and order. */
export const EN_US: DemoContent = {
  texts: {
    onboardingBatch: 'Onboarding batch',
    approval: 'Approved, go ahead and order',
    officeLicense: 'Office LTSC 2024',
    ideLicense: 'IntelliJ IDEA Ultimate',
    replacementOrder: 'Laptop refresh for R&D',
    monitorOrder: 'Monitors for the sales floor',
    dockOrder: 'Docking station stock',
    keyboardOrder: 'Keyboards for the new desks',
    catalogueStockOrder: '{name} for stock',
    firstStockOrder: '{name}: first stock',
    mouseRestock: 'Mice to restock',
    dockRestock: 'Docks for the R&D desks',
    headsetRestock: 'Headsets for the sales team',
    hubOrder: 'Travel hubs to restock',
    webcamOrder: 'Webcams for presenters',
    officeOrder: 'Office LTSC device licenses',
    ideOrder: 'IntelliJ IDEA seats for R&D',
    tonerOrder: 'Toner for the third-floor printer',
    repairKeyboard: 'Several keys do not respond',
    repairPanel: 'Panel shows a vertical line',
    repairBacklight: 'Backlight uneven, dark patches on the left',
    repairUnrepairable:
      'Backlight module discontinued, no part available; returned as it was and still usable',
    repairLogicBoard: 'Will not power on; no charging light',
    repairReplaced:
      'Logic board fault; Apple replaced the whole unit under warranty',
    repairNoPower: 'Will not start',
    swollenQuoteWork:
      'Replace the battery and the bottom cover it bent, labour included',
    swollenQuoteReasons:
      'The quote is several times what the laptop is still worth\nIt is past its useful life and its planned replacement\nIt is out of warranty and has been a spare for over a year',
    swollenScrapped: 'Quoted {quote}; not worth repairing, disposed of instead',
    panelQuoteWork:
      'Replace the display panel with a third-party part, labour included',
    panelQuoteReasons:
      'The quote of {quote} is about {share}% of the book value of {bookValue}\nIt is still within its useful life and before its planned replacement\nA cracked screen is accidental damage, not wear',
    backlightQuoteWork: 'Replace the backlight module, labour included',
    backlightQuoteReasons:
      'The backlight is at fault; the panel itself is fine\nThe monitor is within its useful life\nThe quote is well under the price of a new monitor of its size',
    batteryQuoteWork:
      'Replace the battery with an original part, labour included',
    batteryQuoteReasons:
      'The quote is about a fifth of what the laptop is still worth\nThe battery is the only fault; the board and screen test fine\nIt has two years of its useful life left',
    screenQuoteWork: 'Replace the display assembly, labour included',
    screenQuoteReasons:
      'The quote is under half of what the laptop is still worth\nA cracked screen is a one-off, not a sign of wear\nIt has more than a year of its useful life left',
    repairCancelled:
      'Found to be the charger before sending it out; charger replaced, repair cancelled',
    repairScreen: 'Cracked screen; replace the panel',
    commentMonitorAsk:
      '@{importer} Three new starters join sales next Monday. Could the monitors be approved this week?',
    commentMonitorBudget:
      "Sales still has budget left this quarter, it's fine to approve.",
    commentAuditProgress:
      'East side of floor 3 is done; the west desks continue Thursday afternoon. @{importer} could you confirm where the two meeting-room devices are?',
    commentAuditReply: "Sure, I'll check them before Wednesday.",
    commentPrinter:
      'The vendor has fixed the paper jam three times and says the board is ageing — not worth another repair.',
    commentSwollen:
      'Battery is swollen. Unplugged and locked in the warehouse cabinet — do not lend it out.',
    commentSwollenReply: 'Noted, I have raised a disposal for it.',
    commentExpired:
      'Out of warranty, so this repair is charged to the IT budget.',
    commentLeaver:
      '@{importer} {leaver} leaves next week and still has devices and a draft disposal in their name. Please plan the handover.',
    commentLaptopCycle:
      'Laptops are replaced every four years; the 2023 MacBook Pro batch comes due together next year, so budget for it in Q1.',
    commentMonitorRule:
      'From now on monitors of 27 inches and up are bought with USB-C, so one cable to the dock does it.',
    commentPhoneRule:
      'Company phones go to sales and management only; everyone else claims a monthly allowance.',
    commentWebcamCategory:
      'Webcams are lent from the meeting rooms first; only people who present every day get one of their own.',
    commentWebcamCategoryReply: 'Agreed — I set the count cycle to a year.',
    repairFan: 'Fan grinds under load; clean it and replace if worn',
    repairNotes: 'Replaced under warranty',
    repairFault: 'Battery swollen; replace battery',
    repairQuoteWork:
      'Replace the battery assembly with an original part, labour included; the board to be checked for damage from the swelling',
    repairQuoteReasons:
      'The quote of {quote} is about {share}% of the book value of {bookValue}, more than the laptop is still worth\nIt is over four years old and past its planned replacement date\nIt is out of warranty, so the repair is paid in full',
    defaultKit: '{name} standard kit',
    spareKeyboard: 'Keyboard drops keys now and then; repaired twice',
    spareDeadPixel: 'One dead pixel in the lower right corner',
    auditName: 'Q3 count · 3F',
    auditNotes: 'Quarterly count',
    leaverAuditName: 'Q3 count · warehouse',
    leaverAuditNotes: 'Warehouse stock, run by IT support',
    disposalDescription: 'Cracked panel',
    disposalEndOfLife: 'Past its replacement date; sold to the recycler',
    disposalPrinter: 'Out of warranty and jamming; scrap it',
    leaverDisposal: 'Battery swollen and out of warranty; scrap it',
    disposalApproval: 'Approved: end of life',
    batchScrap:
      'Three Latitudes from 2021, long past replacement and in the warehouse since; scrap them with the disks destroyed',
    monitorDonation:
      'Two old 27-inch monitors, too dim for design work; give them to the school we support',
    donationRecipient: 'Hope Primary School, Qingpu',
    donationApproval: 'Approved: donate them, shipping on IT',
    youngDisposal:
      'Too slow for the new build tools; sell it and buy a faster one',
    youngRejection:
      'Rejected: under two years old and in warranty; add memory instead, or hand it to someone with lighter work',
    memoryOrder: 'Memory upgrade kits for R&D',
    headsetOrder: 'Headsets for the sales floor',
    internOrder: 'Laptops for the winter interns',
    internRejection: 'Not in this quarter’s budget; raise it again in Q1',
    extraDockOrder: 'Second batch of docking stations',
    extraDockCancel: 'Covered by the stock already on hand',
    syncMeetingRoom:
      'Meeting room computer run by Administration; not on the IT register',
    syncContractor: 'Li Gong (contractor)',
    syncNewcomer: 'Feng Hao',
    syncLost: 'Not found at the stocktake',
    syncTestPhone: 'Test phone, wiped for every release; not enrolled in MDM',
    historicalOrder: 'Bought before the register; entered with it',
    itSpareOrder: 'Spare laptops for IT, with docks',
    salesPhoneOrder: 'Phones for the new sales hires',
    airOrder: 'MacBook Air for the R&D hires',
    switchOrder: 'Second core switch for the server room',
    printerReplaceOrder: 'Replacement printer for the third floor, with toner',
    mouseOrder: 'Mice, keyboards and cables for stock',
    ssdOrder: 'Spare SSDs and memory',
    desktopOrder: 'Three new sales desks, everything they need',
    serverOrder: 'Two more file servers',
    serverRejection: 'Size the virtual capacity first, then ask again',
    headsetRestockOrder: 'Headset stock',
    floor5Name: 'Level 5',
    meetingRoomName: 'Main meeting room',
    tokyoOfficeName: 'Tokyo office',
    softwareRenewalOrder: 'Adobe and Figma seats for the design team',
    leaseOrder: 'Laptop leasing trial, 20 units',
    leaseRejection:
      'Leasing costs more over three years than buying; we keep buying',
    headsetCancel: 'The vendor is out of stock; buy next quarter',
    q4AuditName: 'Q4 count · 3F',
    q4AuditNotes: 'Quarterly count',
    japanAuditName: 'Annual count · Japan office',
    japanAuditNotes: 'Counted on the next visit',
    diffAuditName: 'Q3 count · desktops and phones',
    serverRoomAuditName: 'Q2 count · server room',
    monitorAuditName: 'Q2 count · monitors',
    spotAuditName: 'Spot check · warehouse',
    spotAuditCancel: 'Covered by the Q3 warehouse count',
    webcamCategory: 'Webcam',
    hubItem: 'Dell DA310 USB-C hub',
    hubSpec: 'USB-C to HDMI, DisplayPort, USB-A, USB-C and Ethernet',
    webcamItem: 'Logitech Brio 301 webcam',
    webcamSpec: '1080p webcam with a privacy shutter and a USB-C cable',
    paperItem: 'A4 copy paper, 80 g',
    paperSpec: 'A4, 80 g/m², 500 sheets a ream',
    batteryItem: 'AA alkaline batteries',
    batterySpec: 'AA alkaline, 1.5 V',
    ssdSpec: 'NVMe M.2 SSD, PCIe 4.0, 2 TB',
    ramSpec: '16 GB DDR5-5600 SO-DIMM, CL46',
    m365License: 'Microsoft 365 Business Standard',
    adobeLicense: 'Adobe Creative Cloud for teams',
    chatgptLicense: 'ChatGPT Team',
    windowsLicense: 'Windows 11 Pro upgrades',
    zoomYearlyLicense: 'Zoom Workplace Pro (annual)',
    figmaTrialLicense: 'Figma Professional (trial)',
    m365Growth: 'Four more seats for this year’s new hires',
    tonerTopUp: 'Bought locally while the order was on its way',
    paperDelivery: 'Quarterly paper delivery',
    miceDamaged: 'Scroll wheel broken; not worth repairing',
    returnedGood: 'Good condition; wiped and back on the shelf',
    returnedLoan: 'Back from the customer visit, all accessories present',
    itManagerKit: 'IT asset manager kit',
    salesManagerKit: 'Sales manager kit',
    interactionDesignerKit: 'Interaction designer kit',
    resellerContact: 'Laura Chen',
    repairShopNotes:
      'Collects on Tuesdays and Fridays; quotes first for anything out of warranty',
    recyclerNotes: 'Issues a data destruction certificate with every batch',
    webcamSpecUpdated:
      '1080p webcam with a privacy shutter, auto light correction and a 1.5 m USB-C cable',
    commentResellerContact:
      '{contact} has moved to their enterprise team. {newContact} looks after our account from now on; orders still go to the same address.',
    commentResellerReply:
      'Good to know, thanks. I will change the contact here.',
    commentRecycler:
      'The data destruction certificate for the laptop we sold them came in; it is filed with the disposal.',
    commentHubEnd:
      'Dell stops selling this hub next quarter. If we want spares, order them before then.',
    commentWebcam:
      'In the meeting room set it to 1080p: the room computer crops a 4K picture.',
  },
  people: [
    {
      name: 'Olivia Bennett',
      mail: 'olivia.bennett',
      position: 'Frontend Engineer',
    },
    { name: 'Ethan Brown', mail: 'ethan.brown', position: 'Backend Engineer' },
    { name: 'Sophia Turner', mail: 'sophia.turner', position: 'Sales Manager' },
    {
      name: 'Mark Taylor',
      mail: 'mark.taylor',
      position: 'IT Support Engineer',
      username: 'markt',
    },
    { name: 'Lucas Martin', mail: 'lucas.martin', position: 'QA Engineer' },
    {
      name: 'Chloe Adams',
      mail: 'chloe.adams',
      position: 'Presales Consultant',
    },
  ],
  joiners: [
    { name: 'Noah Harris', mail: 'noah.harris', position: 'Frontend Engineer' },
    { name: 'Grace Lee', mail: 'grace.lee', position: 'Interaction Designer' },
  ],
  staff: [
    {
      key: 'approver',
      username: 'daniel',
      name: 'Daniel Brooks',
      mail: 'daniel.brooks',
      position: 'IT Asset Manager',
    },
    {
      key: 'writer',
      username: 'emily',
      name: 'Emily Carter',
      mail: 'emily.carter',
      position: 'IT Asset Manager',
    },
    {
      key: 'support',
      username: 'ryanm',
      name: 'Ryan Mitchell',
      mail: 'ryan.mitchell',
      position: 'IT Support Engineer',
    },
  ],
  vendors: {
    reseller: {
      name: 'Northbridge IT Supply',
      contact: 'Peter Grant',
      address: 'Floor 12, 88 Zhangjiang Road, Pudong, Shanghai',
    },
    repair: {
      name: 'Northbridge Repair Center',
      contact: 'Helen Ward',
      address: 'Unit 3, 501 Jinke Road, Pudong, Shanghai',
    },
    recycler: {
      name: 'GreenLoop Recycling',
      contact: 'Sam Fischer',
      address: '1200 Huaxu Road, Qingpu, Shanghai',
    },
  },
  moreVendors: {
    apple: {
      name: 'Bolt Digital (Apple Authorized Reseller)',
      contact: 'Grace Lin',
      address: '1601 Nanjing West Road, Jing’an, Shanghai',
      notes: 'Apple warranty repairs go through their service desk',
    },
    network: {
      name: 'Cloudsail Networks',
      contact: 'Kevin Zhou',
      address: '399 Shengxia Road, Pudong, Shanghai',
      notes: 'Installs and maintains the server room and the office network',
    },
    office: {
      name: 'Lixin Office Supply',
      contact: 'Amy Wang',
      address: '233 Caoxi North Road, Xuhui, Shanghai',
    },
    japan: {
      name: 'Tokyo Office Systems',
      contact: 'Kenji Sato',
      address: '2-1-1 Nihonbashi, Chuo-ku, Tokyo',
      notes: 'The Japan branch buys and services its office equipment here',
    },
    software: {
      name: 'Brightlink Software',
      contact: 'Lucy Chen',
      address: '88 Keyuan Road, Pudong, Shanghai',
      notes: 'Quotes volume licences; asked for when renewals come up',
    },
    lessor: {
      name: 'Far East Equipment Leasing',
      contact: 'David Liu',
      address: '1000 Lujiazui Ring Road, Pudong, Shanghai',
      notes: 'Laptop leasing was looked at in 2025; not signed',
    },
  },
  modelSpecs: {
    'MacBook Pro 16 M3 Pro':
      '16.2-inch Liquid Retina XDR, M3 Pro, 18 GB memory, 512 GB SSD',
    'ThinkPad X1 Carbon Gen 12':
      '14-inch 2.8K OLED, Core Ultra 7 155U, 32 GB memory, 512 GB SSD',
    'EliteBook 840 G11':
      '14-inch WUXGA, Core Ultra 5 125U, 16 GB memory, 512 GB SSD',
    'Surface Laptop 6':
      '13.5-inch PixelSense touchscreen, Core Ultra 5 135H, 16 GB memory, 256 GB SSD',
    'Mac mini M2': 'M2, 8 GB memory, 512 GB SSD',
    'ThinkCentre M90q Gen 4':
      'Tiny desktop, Core i7-13700T, 16 GB memory, 512 GB SSD',
    P2723DE: '27-inch QHD IPS, USB-C hub with 90 W charging',
    'Studio Display': '27-inch 5K Retina, 12 MP camera, three-microphone array',
    'iPhone 15 Pro': '6.1-inch, A17 Pro, 256 GB',
    'Galaxy S24': '6.2-inch, 8 GB memory, 256 GB',
    'Color LaserJet Pro MFP M479fdw':
      'Colour laser multifunction: print, scan, copy and fax, duplex, Wi-Fi',
    'Catalyst 9120AXI': 'Wi-Fi 6 access point, 4x4 MU-MIMO, internal antennas',
    'MX Anywhere 3S':
      'Compact wireless mouse, 8,000 DPI, quiet clicks, Bluetooth',
    'MX Keys Mini':
      'Compact backlit wireless keyboard, Bluetooth, USB-C charging',
    'ThinkPad Thunderbolt 4 Dock':
      'Thunderbolt 4, two 4K displays, 100 W charging, 2.5 GbE',
    '870 EVO 1 TB': '2.5-inch SATA SSD, reads up to 560 MB/s',
  },
  crew: [
    ['Henry Walsh', 'henry.walsh', 'Technical Director'],
    ['Rachel Moore', 'rachel.moore', 'Finance Manager'],
    ['Megan Price', 'megan.price', 'HR Business Partner'],
    ['Laura Hughes', 'laura.hughes', 'Office Administrator'],
    ['Jacob Foster', 'jacob.foster', 'Backend Engineer'],
    ['Andrew Collins', 'andrew.collins', 'QA Manager'],
    ['Nathan Reed', 'nathan.reed', 'Product Manager'],
    ['Hannah Scott', 'hannah.scott', 'Sales Representative'],
    ['Victoria Hayes', 'victoria.hayes', 'Marketing Manager'],
    ['Tyler Morgan', 'tyler.morgan', 'Sales Representative'],
    ['Amelia Clarke', 'amelia.clarke', 'Customer Success Manager'],
    ['Owen Parker', 'owen.parker', 'Mobile Engineer'],
    ['Isaac Rivera', 'isaac.rivera', 'Mobile Engineer'],
    ['Emma Lewis', 'emma.lewis', 'Accountant'],
    ['Zoe Campbell', 'zoe.campbell', 'Designer'],
    ['Caleb Russell', 'caleb.russell', 'Presales Consultant'],
    ['Lily Evans', 'lily.evans', 'Content Marketer'],
    ['Samuel Young', 'samuel.young', 'Frontend Engineer'],
    ['Haruto Sato', 'sato.haruto', 'Support Specialist'],
    ['Ava Robinson', 'ava.robinson', 'Product Manager'],
    ['Leo Bailey', 'leo.bailey', 'QA Engineer'],
    ['Dylan Cooper', 'dylan.cooper', 'Sales Representative'],
    ['Ella Richardson', 'ella.richardson', 'Recruiter'],
    ['Mia Howard', 'mia.howard', 'Receptionist'],
    ['Ruby Graham', 'ruby.graham', 'Content Marketer'],
    ['Logan Hall', 'logan.hall', 'Mobile Engineer'],
    ['Yui Tanaka', 'tanaka.yui', 'Sales Representative'],
    ['Jack Simmons', 'jack.simmons', 'Backend Engineer'],
    ['Ivy Coleman', 'ivy.coleman', 'Support Specialist'],
  ],
};
