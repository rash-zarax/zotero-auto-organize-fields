/* exported WordData */

// Words the dictionary doesn't know, or can't tell apart. Each is written the way it should appear.
var WordData = {
  // Always written like this
  FIXED: `
    USAID UNOPS UNICEF UNHCR UNESCO UNDP UNFPA UNODC UNEP UNAMA UNGA UNSC UNCTAD UNIDO UNRWA UNAIDS OCHA OHCHR
    ILO IMF WTO WFP FAO IOM ICRC IFRC MSF OECD OSCE NATO ISAF ASEAN SAARC EU UN UK USA UAE USSR DRC DPRK EEC
    NGO NGOs INGO INGOs CSO CSOs CBO CBOs IDP IDPs GDP GNP SME SMEs FDI ODA SDG SDGs MDG MDGs PRT PRTs DDR SSR
    ANA ANP ANSF ANDSF ISIS ISIL ISKP TTP CIA FBI KGB NSA DHS DoD DFID FCDO GIZ JICA CIDA AusAID SIGAR GAO
    HIV SARS MERS COVID DNA RNA mRNA PCR MRI fMRI EEG ECG CT PTSD ADHD BMI ICU TB HPV HBV HCV
    IoT AI ML NLP GPS GIS RFID LCD CPU GPU API SQL HTML XML PDF USB WiFi ICT ICTs MOOC MOOCs
    IEEE ACM ISO ANSI APA MLA PLOS JSTOR BBC CNN CIGRE NASA NOAA EPA FDA CDC NIH NHS PhD MBA CEO CEOs CFO CSR ESG
    arXiv bioRxiv medRxiv PubMed MATLAB LaTeX BibTeX GitHub YouTube LinkedIn WhatsApp TikTok ChatGPT OpenAI
    Afghanistan Badakhshan Badghis Baghlan Balkh Bamiyan Bamyan Daykundi Farah Faryab Ghazni Ghor Helmand Herat
    Jowzjan Kabul Kandahar Kapisa Khost Kunar Kunduz Laghman Logar Nangarhar Nimruz Nuristan Paktia Paktika Panjshir
    Parwan Samangan Takhar Uruzgan Wardak Zabul Jalalabad Mazar Lashkar Bagram Durand
    Pashtun Pashtuns Pakhtun Hazara Hazaras Tajik Tajiks Uzbek Uzbeks Turkmen Baloch Balochi Baluch Balochistan Nuristani
    Aimaq Kuchi Kuchis Pashto Dari Pashtunwali Durrani Ghilzai Haqqani Taliban Talib Hezb Hekmatyar Karzai Ghani Massoud
    Daoud Najibullah Mujahideen Mujahidin Daesh Qaeda Peshawar Quetta Waziristan Khyber Pakhtunkhwa Rawalpindi
    Tashkent Dushanbe Bishkek Ashgabat Tehran Mashhad Karachi Islamabad Lahore Sindh Kyiv Kosovo Rohingya Uyghur Uyghurs
    Eurasia Eurasian Sahel Maghreb Darfur Mosul Fallujah Basra Kurdish Kurds Kurdistan Yazidi Yazidis Houthi Houthis
    Hezbollah Hamas Quran Koran Qur'an Sharia Sunni Shia Shi'a Sufi Sufism Islam Islamic Islamist Islamists Muslim Muslims
    Kaplan Meier Foucauldian Bourdieusian Weberian Hobbesian Westphalian Habermasian
    Tobit Probit Heckman Granger Gini Cronbach Likert Delphi Bayesian Gaussian Markov Kuznets
  `,
  // Names that are ordinary words in lower case. Only trusted if they are written with a capital.
  NAMES: `
    Turkey China Polish Japan Java Jersey Guinea Afghan Afghans Jordan Chad Mali Niger Oman Georgia Cuba Brazil Panama
    Lima Swede Swedes Dane Danes Finn Finns Catholic Catholics Arctic Antarctic Bible Roman Romans Creole Marxist
    Balkan Balkans Orient Pacific Atlantic Levant Hague Protestant Platonic
    Kashmir Cologne Hamburg Bordeaux Bologna Manila Berlin Delhi Dutch Welsh Scotch Slav Slavs Romany Morocco
    Oxford Amazon Amazonian Anchorage Auburn Aspen Baptist Baptists Benedictine Boolean Bolshevik Bolsheviks Bohemian
    Byzantine Canton Chihuahua Christian Christians Danish Euclidean Fourier French Gothic Google Guarani Gypsy Hamlet
    Hessian Holocaust Homer Khan Madras Mandarin Mecca Medicaid Medicare Mongol Mongols Muscat Napoleon Neanderthal
    Neanderthals Nelson Neolithic Newton Nestle Ottoman Ottomans Paleolithic Pentagon Philistine Phoenix Popper Puritan
    Puritans Python Renaissance Roentgen Shah Shanghai Smith Somerset Soviet Soviets Spartan Tartar Thatcher Titanic
    Torah Trump Twitter Ulster Viking Vikings Wellington Yahoo Astrakhan Mongolian Bolivar Pavlova Ponce Stetson
  `,
  // Either a name or an ordinary word. The user is asked.
  ASK: "March August Bush Apple",
  // Abbreviations that are also ordinary words, for text in all capitals. The user is asked.
  ASK_UPPER: "WHO US AIDS CARE STEM LED COIN",
  // Journals and publishers
  PUBLISHERS: `
    SAGE PLOS JAMA BMJ IEEE ACM IOP AIP RAND CRC MIT INFORMS SIAM ACS RSC CABI IGI MDPI SSRN PNAS EMBO FEBS ISPRS AIAA
    ASCE ASME BMC eLife mBio npj arXiv bioRxiv medRxiv PeerJ GeoJournal HarperCollins BioMed PubMed iScience
    ScienceDirect SpringerOpen LexisNexis ProQuest ResearchGate YouTube UCLA UCL LSE NBER USENIX
    AG GmbH LLC PLC BV KG NV
  `,
  // Written like this wherever the words appear together
  PHRASES: `
    United States of America|United States|United Kingdom|Great Britain|Northern Ireland|New Zealand|Sri Lanka|Saudi Arabia
    United Arab Emirates|South Africa|South Sudan|North Korea|South Korea|Costa Rica|Puerto Rico|El Salvador|Sierra Leone
    Burkina Faso|Ivory Coast|Papua New Guinea|Czech Republic|Soviet Union|Hong Kong|New York|New Delhi|New Orleans|New Jersey
    New Mexico|New England|New South Wales|North Carolina|South Carolina|North Dakota|South Dakota|West Virginia|Los Angeles
    San Francisco|San Diego|San Antonio|Las Vegas|Rio de Janeiro|Sao Paulo|São Paulo|Buenos Aires|Mexico City|Cape Town|Tel Aviv
    Mazar-i-Sharif|Lashkar Gah|Khyber Pakhtunkhwa|Khyber Pass|Durand Line|Hindu Kush|Silk Road|Silk Roads|Belt and Road Initiative
    Middle East|Far East|Near East|Middle Eastern|Central Asia|Central Asian|South Asia|South Asian|Southeast Asia|Southeast Asian
    East Asia|East Asian|West Africa|West African|East Africa|East African|North Africa|North African|Southern Africa|Central Africa
    Horn of Africa|Latin America|Latin American|Central America|North America|North American|South America|South American
    Eastern Europe|Western Europe|Central Europe|Global South|Global North|Gaza Strip|West Bank|Persian Gulf|Red Sea|Black Sea
    Caspian Sea|Mediterranean Sea|South China Sea|Indian Ocean|Pacific Ocean|Atlantic Ocean|Suez Canal
    African American|African Americans|Native American|Native Americans|Asian American|Asian Americans
    United Nations|European Union|European Commission|African Union|Arab League|World Bank|Asian Development Bank|Security Council
    General Assembly|International Monetary Fund|World Health Organization|World Trade Organization|World Food Programme
    Red Cross|Red Crescent|Human Rights Watch|Amnesty International|International Criminal Court|Supreme Court|White House
    Islamic State|Islamic Republic|Islamic Emirate|Northern Alliance|Muslim Brotherhood|Al Qaeda|Al-Qaeda|al-Qaida
    World War I|World War II|First World War|Second World War|Cold War|Gulf War|Vietnam War|Arab Spring|Industrial Revolution
    Middle Ages|Great Depression|Sustainable Development Goals|Sustainable Development Goal|Millennium Development Goals
    Paris Agreement|Kyoto Protocol|Geneva Conventions|Geneva Convention|Doha Agreement|Bonn Agreement|Marshall Plan
    Monte Carlo|Google Scholar|Google Earth|Web of Science|Internet of Things|Black Lives Matter
  `
};
