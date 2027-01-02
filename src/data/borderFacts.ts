/**
 * Who held a place when, from general history: what the historical borders
 * must say (borderFacts.test.ts checks the files in public/data/borders).
 * One line per place: name, latitude, longitude, then dates (a year, "44 BCE"
 * or a Gregorian day, as typed into the app) with the polity there.
 */
export const BORDER_FACTS = `
Memphis 29.85 31.25: 2500 BCE Old Kingdom of Egypt; 1300 BCE New Kingdom of Egypt; 500 BCE Achaemenid Empire; 390 BCE Twenty-ninth Dynasty of Egypt; 332 BCE Achaemenid Empire; 331 BCE Macedonian Empire; 200 BCE Ptolemaic Kingdom; 100 Roman Empire
Cairo 30.04 31.24: 650 Rashidun Caliphate; 1000 Fatimid Caliphate; 1180 Ayyubid Sultanate; 1300 Mamluk Sultanate; 1600 Ottoman Empire; 1900 Khedivate of Egypt; 1920 Sultanate of Egypt; 1930 Kingdom of Egypt; 1954 Republic of Egypt; 1960 United Arab Republic; 1980 Arab Republic of Egypt
Jerusalem 31.78 35.2: 750 BCE Kingdom of Judah; 650 BCE Kingdom of Judah; 500 BCE Achaemenid Empire; 100 Roman Empire; 700 Umayyad Caliphate; 1150 Kingdom of Jerusalem; 1200 Ayyubid Sultanate; 1600 Ottoman Empire; 1918-01-15 Occupied Enemy Territory Administration; 1930 Mandatory Palestine; 1948-05-01 Mandatory Palestine
Tel Aviv 32.08 34.8: 1947 Mandatory Palestine; 1948-06-01 State of Israel; 1970 State of Israel
Damascus 33.51 36.29: 700 Umayyad Caliphate; 1200 Ayyubid Sultanate; 1917 Ottoman Empire; 1920-04-01 Arab Kingdom of Syria; 1930 French Mandate for Syria and Lebanon; 1950 Second Syrian Republic; 1959 United Arab Republic; 1970 Syrian Arab Republic
Baghdad 33.31 44.37: 800 Abbasid Caliphate; 1250 Abbasid Caliphate; 1259 Ilkhanate; 1700 Ottoman Empire; 1925 Mandatory Iraq; 1940 Kingdom of Iraq; 1965 Iraqi Republic
Babylon 32.54 44.42: 1750 BCE Babylonia; 560 BCE Neo-Babylonian Empire; 400 BCE Achaemenid Empire; 331 BCE Achaemenid Empire; 330 BCE Macedonian Empire; 323 BCE Macedonian Empire; 250 BCE Seleucid Empire; 300 Sasanian Empire
Persepolis 29.93 52.89: 480 BCE Achaemenid Empire; 330 BCE Achaemenid Empire; 329 BCE Macedonian Empire; 400 Sasanian Empire; 1600 Safavid Dynasty
Tehran 35.69 51.39: 1850 Qajar Dynasty; 1944 Pahlavi Dynasty; 1970 Pahlavi Dynasty; 1980 Islamic Republic of Iran
Kabul 34.53 69.17: 1930 Kingdom of Afghanistan; 1975 Republic of Afghanistan; 1985 Democratic Republic of Afghanistan; 1994 Islamic State of Afghanistan; 1999 Islamic Emirate of Afghanistan
Athens 37.98 23.73: 440 BCE Delian League; 330 BCE League of Corinth; 323 BCE League of Corinth; 87 BCE Kingdom of Pontus; 85 BCE Roman Republic; 100 Roman Empire; 1000 Byzantine Empire; 1700 Ottoman Empire; 1850 Kingdom of Greece; 1930 Second Hellenic Republic; 1943 Kingdom of Italy; 1960 Kingdom of Greece; 1970 Greek junta; 1990 Third Hellenic Republic
Pella 40.76 22.52: 350 BCE Kingdom of Macedon; 330 BCE Macedonian Empire
Amphipolis 40.82 23.84: 356 BCE Kingdom of Macedon; 335 BCE Macedonian Empire
Olynthus 40.3 23.35: 349 BCE Greek City-States; 347 BCE Kingdom of Macedon
Sardis 38.49 28.04: 334 BCE Achaemenid Empire; 333 BCE Macedonian Empire
Ephesus 37.94 27.34: 90 BCE Roman Republic; 87 BCE Kingdom of Pontus; 84 BCE Roman Republic; 70 BCE Roman Republic
Nicomedia 40.77 29.9: 90 BCE Kingdom of Bithynia; 87 BCE Kingdom of Pontus; 84 BCE Kingdom of Bithynia
Tarsus 36.92 34.9: 333 BCE Achaemenid Empire; 332 BCE Macedonian Empire
Tyre 33.27 35.2: 332 BCE Achaemenid Empire; 331 BCE Macedonian Empire; 323 BCE Macedonian Empire
Ecbatana 34.8 48.52: 330 BCE Achaemenid Empire; 329 BCE Macedonian Empire
Bactra 36.76 66.9: 329 BCE Achaemenid Empire; 328 BCE Macedonian Empire
Samarkand 39.65 66.96: 329 BCE Achaemenid Empire; 328 BCE Sogdia; 326 BCE Macedonian Empire
Taxila 33.75 72.8: 326 BCE Macedonian Empire
Pattala 25.4 68.3: 330 BCE no one; 324 BCE Macedonian Empire
Istanbul 41.01 28.96: 500 Eastern Roman Empire; 1000 Byzantine Empire; 1230 Latin Empire; 1300 Byzantine Empire; 1453-05-01 Byzantine Empire; 1500 Ottoman Empire; 1900 Ottoman Empire; 1938 Republic of Turkey; 1950 Republic of Turkey
Ankara 39.93 32.86: 1600 Ottoman Empire; 1923 Government of the Grand National Assembly; 1930 Republic of Turkey
Rome 41.9 12.48: 700 BCE Roman Kingdom; 450 BCE Roman Republic; 100 BCE Roman Republic; 100 Roman Empire; 411 Western Roman Empire; 450 Western Roman Empire; 456 Western Roman Empire; 480 Kingdom of Odoacer; 500 Ostrogothic Kingdom; 1000 Papal States; 1700 Papal States; 1810 First French Empire; 1860 Papal States; 1871 Kingdom of Italy; 1930 Kingdom of Italy; 1944-03-01 Nazi Germany; 1944-07-01 Kingdom of Italy; 1947 Republic of Italy
Carthage 36.85 10.3: 300 BCE Carthage; 250 BCE Carthage; 100 BCE Roman Republic; 430 Western Roman Empire; 440 Vandal Kingdom; 450 Vandal Kingdom; 550 Eastern Roman Empire
Venice 45.44 12.33: 1000 Republic of Venice; 1500 Republic of Venice; 1796 Republic of Venice; 1820 Austrian Empire; 1870 Kingdom of Italy
Milan 45.46 9.19: 1480 Duchy of Milan; 1650 Kingdom of Spain; 1750 Habsburg Monarchy; 1808 Kingdom of Italy (Napoleonic); 1830 Austrian Empire; 1862 Kingdom of Italy; 1944 Nazi Germany; 1945-03-01 Nazi Germany; 1945-06-01 Kingdom of Italy
Florence 43.77 11.25: 1500 Republic of Florence; 1700 Grand Duchy of Tuscany; 1850 Grand Duchy of Tuscany; 1862 Kingdom of Italy; 1944-07-25 Nazi Germany; 1944-08-20 Kingdom of Italy
Naples 40.85 14.3: 1480 Kingdom of Naples; 1600 Iberian Union; 1750 Kingdom of Naples; 1830 Kingdom of the Two Sicilies; 1862 Kingdom of Italy; 1943-09-20 Nazi Germany; 1943-12-01 Kingdom of Italy
Turin 45.07 7.69: 1550 Kingdom of France; 1600 House of Savoy; 1750 Kingdom of Sardinia; 1810 First French Empire; 1820 Kingdom of Sardinia
Nice 43.73 7.26: 1500 Duchy of Savoy; 1710 Kingdom of France; 1800 French Consulate; 1850 Kingdom of Sardinia; 1865 Second French Empire; 1943-05-01 Kingdom of Italy; 1944-03-01 Nazi Germany; 1950 French Fourth Republic
Menton 43.78 7.49: 1850 Kingdom of Sardinia; 1941 Kingdom of Italy; 1950 French Fourth Republic
Monaco 43.74 7.42: 1900 Principality of Monaco
Ajaccio 41.93 8.8: 1943-06-01 Kingdom of Italy; 1944-03-01 Free French
Sassari 40.73 8.56: 1944-03-01 Kingdom of Italy
Trieste 45.65 13.78: 1950 Free Territory of Trieste; 1960 Republic of Italy
Fiume 45.33 14.42: 1922 Free State of Fiume; 1930 Kingdom of Italy
Pula 44.87 13.85: 1930 Kingdom of Italy
Geneva 46.2 6.15: 1900 Swiss Confederation
Madrid 40.42 -3.7: 600 Visigothic Kingdom; 950 Caliphate of Córdoba; 1300 Crown of Castile; 1700 Kingdom of Spain; 1935 Second Spanish Republic; 1938 Second Spanish Republic; 1939-03-27 Second Spanish Republic; 1939-03-29 Spanish Nationalists; 1950 Francoist Spain; 1980 Kingdom of Spain
Granada 37.18 -3.6: 1400 Emirate of Granada; 1600 Iberian Union
Barcelona 41.39 2.17: 1937 Second Spanish Republic; 1938-06-01 Second Spanish Republic
Bilbao 43.26 -2.93: 1937-01-01 Second Spanish Republic; 1937-11-01 Spanish Nationalists
Tetouan 35.57 -5.37: 1936-08-01 Spanish Nationalists; 1938-06-01 Spanish Nationalists
Las Palmas 28.1 -15.43: 1935 Second Spanish Republic; 1937 Spanish Nationalists
Bata 1.86 9.77: 1936-09-01 Second Spanish Republic; 1937 Spanish Nationalists
Lisbon 38.74 -9.14: 1200 Kingdom of Portugal; 1500 Kingdom of Portugal; 1600 Iberian Union; 1800 Kingdom of Portugal; 1920 Portuguese Republic; 1950 Estado Novo; 1980 Portugal
Paris 48.86 2.35: 100 Roman Empire; 600 Kingdom of the Franks; 900 West Franks; 1200 Kingdom of France; 1430 Kingdom of England; 1700 Kingdom of France; 1793 French First Republic; 1810 First French Empire; 1814-06-01 Bourbon Kingdom of France; 1840 July Monarchy; 1849 French Second Republic; 1860 Second French Empire; 1900 French Third Republic; 1942 Nazi Germany; 1945 Provisional Government of the French Republic; 1950 French Fourth Republic; 1965 French Fifth Republic
Boulogne-sur-Mer 50.73 1.61: 1460 Duchy of Burgundy; 1490 Kingdom of France
Strasbourg 48.58 7.75: 1700 Kingdom of France; 1850 French Second Republic; 1900 German Empire; 1930 French Third Republic; 1943 Nazi Germany; 1950 French Fourth Republic
Brussels 50.85 4.35: 1600 Iberian Union; 1750 Habsburg Monarchy; 1805 First French Empire; 1820 Netherlands; 1831 Kingdom of Belgium; 1942 Nazi Germany; 1950 Kingdom of Belgium
Amsterdam 52.37 4.9: 1650 Dutch Republic; 1797 Batavian Republic; 1850 Netherlands; 1943 Nazi Germany; 1950 Netherlands
London 51.51 -0.12: 100 Roman Empire; 950 Kingdom of England; 1030 North Sea Empire; 1070 Norman England; 1170 Angevin Empire; 1400 Kingdom of England; 1655 Commonwealth of England; 1670 Kingdom of England; 1750 Kingdom of Great Britain; 1850 United Kingdom
Edinburgh 55.95 -3.19: 1200 Kingdom of Alba; 1400 Kingdom of Scotland; 1650-06-01 Kingdom of Scotland; 1700 Kingdom of Scotland; 1750 Kingdom of Great Britain
Dublin 53.35 -6.3: 1750 Kingdom of Great Britain; 1850 United Kingdom; 1930 Irish Free State; 1945 Ireland
Berlin 52.52 13.4: 1600 Electorate of Brandenburg; 1800 Kingdom of Prussia; 1900 German Empire; 1925 Weimar Republic; 1940 Nazi Germany; 1960 German Democratic Republic; 1995 Germany
West Berlin 52.5 13.28: 1960 West Berlin; 1985 West Berlin; 1995 Germany
Munich 48.14 11.58: 1700 Electorate of Bavaria; 1850 Kingdom of Bavaria; 1900 German Empire; 1960 Federal Republic of Germany
Hamburg 53.55 10: 1850 Free City of Hamburg; 1900 German Empire; 1946 British Occupation Zone; 1948 Bizone; 1960 Federal Republic of Germany
Dresden 51.05 13.74: 1750 Electorate of Saxony; 1850 Kingdom of Saxony; 1960 German Democratic Republic
Vienna 48.21 16.37: 100 Roman Empire; 1400 House of Habsburg; 1700 Habsburg Monarchy; 1850 Austrian Empire; 1900 Austria-Hungary; 1930 Republic of Austria; 1941 Nazi Germany; 1960 Second Republic of Austria
Prague 50.08 14.43: 1400 Kingdom of Bohemia; 1700 Habsburg Monarchy; 1900 Austria-Hungary; 1930 Czechoslovakia; 1941 Nazi Germany; 1960 Czechoslovakia; 1995 Czech Republic
Bonn 50.73 7.1: 1840 Kingdom of Prussia
Mainz 50 8.27: 1840 Grand Duchy of Hesse
Frankfurt 50.11 8.68: 1840 Free City of Frankfurt
Wiesbaden 50.08 8.24: 1840 Duchy of Nassau
Kassel 51.31 9.48: 1840 Electorate of Hesse
Würzburg 49.79 9.95: 1810 Grand Duchy of Würzburg
Klaipeda 55.71 21.13: 1921 Klaipėda Region
Bratislava 48.15 17.11: 1938-12-01 Czechoslovakia; 1942 Slovak Republic; 1980 Czechoslovakia; 1995 Slovakia
Budapest 47.5 19.05: 1200 Kingdom of Hungary; 1600 Ottoman Empire; 1700 Habsburg Monarchy; 1900 Austria-Hungary; 1930 Kingdom of Hungary; 1960 Hungarian People's Republic; 1995 Hungary
Belgrade 44.8 20.46: 1480 Kingdom of Hungary; 1600 Ottoman Empire; 1900 Kingdom of Serbia; 1925 Kingdom of Serbs, Croats and Slovenes; 1935 Kingdom of Yugoslavia; 1970 Socialist Federal Republic of Yugoslavia; 1999 Federal Republic of Yugoslavia
Sarajevo 43.85 18.4: 1700 Ottoman Empire; 1900 Austria-Hungary; 1914-06-28 Austria-Hungary; 1970 Socialist Federal Republic of Yugoslavia; 1995 Bosnia and Herzegovina
Warsaw 52.23 21.01: 1600 Polish-Lithuanian Commonwealth; 1800 Kingdom of Prussia; 1810 Duchy of Warsaw; 1900 Russian Empire; 1930 Second Polish Republic; 1942 Nazi Germany; 1970 Polish People's Republic; 1995 Republic of Poland
Krakow 50.06 19.94: 1400 Kingdom of Poland; 1600 Polish-Lithuanian Commonwealth; 1900 Austria-Hungary; 1930 Second Polish Republic
Lviv 49.84 24.03: 1700 Polish-Lithuanian Commonwealth; 1900 Austria-Hungary; 1930 Second Polish Republic; 1942 Nazi Germany; 1944-09-01 Union of Soviet Socialist Republics; 1970 Union of Soviet Socialist Republics; 1995 Ukraine
Kyiv 50.45 30.52: 1000 Kievan Rus'; 1500 House of Jagiellon; 1800 Russian Empire; 1942 Nazi Germany; 1944 Union of Soviet Socialist Republics; 1960 Union of Soviet Socialist Republics; 1992 Ukraine
Riga 56.95 24.11: 1650 Swedish Empire; 1800 Russian Empire; 1930 Republic of Latvia; 1942 Nazi Germany; 1945-03-01 Union of Soviet Socialist Republics; 1970 Union of Soviet Socialist Republics; 1995 Republic of Latvia
Moscow 55.75 37.62: 1400 Grand Principality of Moscow; 1600 Tsardom of Russia; 1800 Russian Empire; 1920 Soviet Russia; 1941-12-01 Union of Soviet Socialist Republics; 1950 Union of Soviet Socialist Republics; 1995 Russian Federation
Saint Petersburg 59.93 30.34: 1750 Russian Empire; 1942-06-01 Union of Soviet Socialist Republics; 1950 Union of Soviet Socialist Republics
Minsk 53.9 27.56: 1930 Union of Soviet Socialist Republics; 1942 Nazi Germany; 1944-08-01 Union of Soviet Socialist Republics
Smolensk 54.78 32.04: 1942 Nazi Germany; 1944 Union of Soviet Socialist Republics
Kharkiv 49.99 36.23: 1942 Nazi Germany; 1943-03-01 Union of Soviet Socialist Republics; 1943-05-01 Nazi Germany; 1944 Union of Soviet Socialist Republics
Rostov-on-Don 47.23 39.72: 1942-09-01 Nazi Germany; 1943-03-01 Union of Soviet Socialist Republics
Sevastopol 44.58 33.55: 1942 Union of Soviet Socialist Republics; 1943 Nazi Germany; 1944-06-01 Union of Soviet Socialist Republics
Odesa 46.48 30.68: 1941-09-01 Union of Soviet Socialist Republics; 1942 Kingdom of Romania; 1944-06-01 Union of Soviet Socialist Republics
Chișinău 47.01 28.86: 1930 Kingdom of Romania; 1941 Union of Soviet Socialist Republics; 1942 Kingdom of Romania; 1945 Union of Soviet Socialist Republics
Tallinn 59.41 24.75: 1942 Nazi Germany; 1945-03-01 Union of Soviet Socialist Republics
Vilnius 54.69 25.28: 1942 Nazi Germany; 1945 Union of Soviet Socialist Republics
Vyborg 60.71 28.75: 1930 Republic of Finland; 1941 Union of Soviet Socialist Republics; 1943 Republic of Finland; 1945 Union of Soviet Socialist Republics
Petrozavodsk 61.78 34.2: 1943 Republic of Finland; 1945 Union of Soviet Socialist Republics
Liepāja 56.52 21.05: 1945-03-01 Nazi Germany
Batumi 41.62 41.65: 1850 Ottoman Empire; 1900 Russian Empire
Kars 40.6 43.1: 1850 Ottoman Empire; 1900 Russian Empire; 1920 Armenia
Stockholm 59.33 18.07: 1420 Kalmar Union; 1600 Kingdom of Sweden; 1700 Swedish Empire; 1900 United Kingdoms of Sweden and Norway; 1938 Kingdom of Sweden; 1950 Kingdom of Sweden
Oslo 59.91 10.75: 1700 Denmark-Norway; 1850 United Kingdoms of Sweden and Norway; 1930 Kingdom of Norway; 1942 Nazi Germany; 1950 Kingdom of Norway
Copenhagen 55.68 12.57: 1700 Denmark-Norway; 1850 Denmark; 1942 Nazi Germany; 1950 Denmark
Helsinki 60.17 24.94: 1750 Kingdom of Sweden; 1850 Russian Empire; 1930 Republic of Finland
Reykjavik 64.14 -21.9: 1000 Icelandic Commonwealth; 1950 Republic of Iceland
Valletta 35.9 14.5: 1700 Hospitaller Malta; 1900 British Empire; 1970 Malta
Nicosia 35.17 33.36: 1300 Kingdom of Cyprus; 1500 Republic of Venice; 1700 Ottoman Empire; 1900 British Empire; 1970 Republic of Cyprus
Delhi 28.61 77.2: 250 BCE Maurya Empire; 1250 Mamluk Dynasty; 1650 Mughal Empire; 1900 British Raj; 1949 Dominion of India; 1960 Republic of India
Patna 25.6 85.1: 300 BCE Maurya Empire; 400 Gupta Empire; 1650 Mughal Empire; 1900 British Raj
Goa 15.4 74: 1900 Portuguese Colonies; 1950 Estado Novo; 1970 Republic of India
Pondicherry 11.93 79.83: 1900 French India
Dhaka 23.8 90.4: 1900 British Raj; 1960 Islamic Republic of Pakistan; 1980 People's Republic of Bangladesh
Karachi 24.95 67.1: 1900 British Raj; 1960 Islamic Republic of Pakistan
Kathmandu 27.71 85.32: 1800 Kingdom of Nepal; 1990 Kingdom of Nepal
Colombo 6.93 79.9: 1900 British Ceylon; 1960 Dominion of Ceylon; 1990 Sri Lanka
Beijing 39.9 116.4: 100 Han Dynasty; 750 Tang Dynasty; 1300 Yuan Dynasty; 1500 Ming Dynasty; 1800 Qing Dynasty; 1925 Republic of China; 1960 People's Republic of China
Xi'an 34.27 108.95: 210 BCE Qin Dynasty; 100 BCE Han Dynasty; 600 Sui Dynasty; 750 Tang Dynasty; 1300 Yuan Dynasty
Hong Kong 22.4 114.1: 1800 Qing Dynasty; 1900 British Colonial Empire; 1943 Empire of Japan; 1990 British Colonial Empire; 2000 People's Republic of China
Taipei 25.05 121.5: 1700 Qing Dynasty; 1920 Empire of Japan; 1960 Republic of China
Lhasa 29.65 91.1: 750 Tibetan Empire; 1930 Tibet; 1960 People's Republic of China
Seoul 37.57 127: 1000 Goryeo; 1500 Joseon; 1905 Korean Empire; 1930 Empire of Japan; 1970 Republic of Korea
Pyongyang 39.03 125.75: 400 Goguryeo; 1930 Empire of Japan; 1970 Democratic People's Republic of Korea
Tokyo 35.7 139.7: 1700 Tokugawa Shogunate; 1900 Empire of Japan; 1950 Occupied Japan; 1960 Japan
Kyoto 35.01 135.77: 1000 Heian Japan; 1250 Kamakura Shogunate; 1400 Ashikaga Shogunate
Naha 26.3 127.8: 1600 Ryukyu Kingdom; 1900 Empire of Japan; 1960 United States of America; 1980 Japan
Ulaanbaatar 47.9 106.9: 1230 Mongol Empire; 1800 Qing Dynasty; 1950 Mongolian People's Republic; 1995 Mongolia
Angkor 13.41 103.87: 1000 Khmer Empire; 1150 Khmer Empire; 1900 Rattanakosin Kingdom; 1930 French Indochina; 1960 Kingdom of Cambodia; 1977 Democratic Kampuchea
Hanoi 21.03 105.85: 1500 Lê Dynasty; 1850 Nguyễn Dynasty; 1930 French Indochina; 1960 Democratic Republic of Vietnam; 1980 Socialist Republic of Vietnam
Ho Chi Minh City 10.8 106.7: 1930 French Indochina; 1960 Republic of Vietnam; 1980 Socialist Republic of Vietnam
Bangkok 13.75 100.5: 1600 Ayutthaya Kingdom; 1850 Rattanakosin Kingdom; 1935 Siam; 1960 Kingdom of Thailand
Singapore 1.37 103.8: 1900 British Colonial Empire; 1943 Empire of Japan; 1957-10-01 British Colonial Empire; 1964 Malaysia; 1970 Republic of Singapore
Malacca 2.2 102.25: 1817 British Colonial Empire; 1820 Dutch East Indies; 1830 British Colonial Empire
Jakarta -6.25 106.85: 1700 Dutch East India Company; 1900 Dutch East Indies; 1943 Empire of Japan; 1960 Republic of Indonesia
Manila 14.6 121.02: 1700 Spanish Empire; 1920 United States of America; 1943 Empire of Japan; 1960 Republic of the Philippines
Réunion -21.13 55.53: 1812 British Colonial Empire; 1817 French India
Mauritius -20.25 57.55: 1805 First French Empire; 1820 British Colonial Empire
Hobart -42.85 147.3: 1820 British Colonial Empire
Perth -31.95 115.9: 1850 British Colonial Empire
Adelaide -34.9 138.6: 1838 British Colonial Empire
Melbourne -37.8 144.95: 1840 British Colonial Empire
Auckland -36.85 174.76: 1845 British Colonial Empire
Honolulu 21.35 -157.9: 1850 Hawaiian Kingdom; 1895 Republic of Hawaii; 1920 United States of America
Sydney -33.87 151.2: 1850 British Colonial Empire; 1930 Commonwealth of Australia
Wellington -41.25 174.9: 1890 British Colonial Empire; 1950 New Zealand
Tunis 36.8 10.15: 1200 Almohad Caliphate; 1800 Beylik of Tunis; 1900 French Africa; 1943-03-01 Nazi Germany; 1943-06-01 French Africa; 1970 Republic of Tunisia
Algiers 36.72 3.06: 1700 Ottoman Empire; 1820 Regency of Algiers; 1900 French Africa; 1970 People's Democratic Republic of Algeria
Tripoli 32.85 13.2: 1900 Ottoman Tripolitania; 1930 Italian Africa; 1942 Italian Africa; 1943-03-01 British Empire; 1960 Kingdom of Libya
Benghazi 32 20.1: 1941-03-01 British Empire; 1941-06-01 Italian Africa; 1942-08-01 Italian Africa; 1943 British Empire
Tobruk 32.05 23.95: 1941-08-01 British Empire; 1942-08-01 Italian Africa
Sabha 27.04 14.43: 1943-06-01 French Africa; 1960 Kingdom of Libya
Rhodes 36.4 28.1: 1946 British Empire; 1950 Kingdom of Greece
Walvis Bay -22.96 14.5: 1950 South Africa
Khartoum 15.6 32.5: 1890 Mahdist State; 1930 British Africa; 1970 Republic of Sudan
Addis Ababa 9.03 38.74: 1900 Ethiopian Empire; 1938 Italian Africa; 1950 Ethiopian Empire; 1980 Ethiopia
Timbuktu 16.77 -3: 1327 Mali Empire; 1550 Songhai Empire; 1930 French Africa; 1970 Republic of Mali
Accra 5.65 -0.2: 1930 British Gold Coast; 1960 Ghana
Lagos 6.6 3.4: 1930 Colonial Nigeria; 1970 Federal Republic of Nigeria
Kinshasa -4.4 15.3: 1900 Congo Free State; 1930 Belgian Congo; 1980 Zaire; 2000 Democratic Republic of the Congo
Nairobi -1.29 36.82: 1930 British Africa; 1970 Republic of Kenya
Zanzibar -6.1 39.3: 1870 Sultanate of Zanzibar; 1970 Tanzania
Harare -17.83 31.05: 1930 British Africa; 1970 Rhodesia; 1990 Republic of Zimbabwe
Cape Town -33.95 18.5: 1750 Dutch Cape Colony; 1850 British Cape Colony; 1925 Union of South Africa; 1970 South Africa
Maseru -29.4 27.6: 1980 Lesotho
Mexico City 19.43 -99.13: 1500 Aztec Triple Alliance; 1700 Spanish Empire; 1822 First Mexican Empire; 1866 Second Mexican Empire; 1950 Mexico
New York 40.75 -73.95: 1650 New Netherland; 1700 English Colonial Empire; 1750 British Colonial Empire; 1777 British Colonial Empire; 1800 United States of America
Philadelphia 39.97 -75.2: 1750 British Colonial Empire; 1776-07-05 United States of America; 1778-01-01 British Colonial Empire; 1790 United States of America
New Orleans 29.95 -90.1: 1730 New France; 1780 Spanish Empire; 1810 United States of America; 1861-06-01 Confederate States of America; 1870 United States of America
Saint Louis 38.63 -90.23: 1780 Spanish Empire; 1810 United States of America; 1863 United States of America
Palmyra 34.55 38.27: 265 Roman Empire; 272 Palmyrene Empire; 273 Roman Empire
Trier 49.76 6.64: 250 Roman Empire; 270 Gallic Empire; 276 Roman Empire; 400 Western Roman Empire
Toulouse 43.6 1.44: 410 Western Roman Empire; 425 Visigothic Kingdom; 480 Visigothic Kingdom
Ravenna 44.42 12.2: 405 Western Roman Empire; 480 Kingdom of Odoacer; 500 Ostrogothic Kingdom; 600 Eastern Roman Empire
Nashville 36.16 -86.78: 1861-05-01 United States of America; 1861-06-15 Confederate States of America
Little Rock 34.75 -92.29: 1861-04-15 United States of America; 1861-06-01 Confederate States of America
Raleigh 35.78 -78.64: 1861-05-01 United States of America; 1861-06-01 Confederate States of America
Montgomery 32.37 -86.3: 1861-03-01 Confederate States of America
Richmond 37.54 -77.44: 1861-03-01 United States of America; 1861-05-01 Confederate States of America; 1862 Confederate States of America; 1870 United States of America
Louisville 38.2 -85.7: 1863 United States of America
Houston 29.76 -95.4: 1830 First Mexican Republic; 1840 Republic of Texas; 1850 United States of America
Los Angeles 34.07 -118.2: 1860 United States of America
Anchorage 61.2 -149.8: 1850 Russian Empire; 1900 United States of America
Montreal 45.5 -73.6: 1700 New France; 1800 British Colonial Empire; 1900 Canada
St. John's 47.55 -52.75: 1930 British Colonial Empire; 1960 Canada
Havana 23.1 -82.35: 1700 Spanish Empire; 1900 United States of America; 1930 Republic of Cuba; 1970 Republic of Cuba
Port-au-Prince 18.55 -72.3: 1780 First French colonial empire; 1830 Republic of Haiti; 1925 United States of America; 1950 Republic of Haiti
Panama City 9.05 -79.5: 1825 Gran Colombia; 1890 Republic of Colombia; 1920 Republic of Panama
Gamboa 9.12 -79.7: 1950 United States of America; 1990 Republic of Panama
Stanley -51.69 -57.86: 1900 British Colonial Empire; 1982-05-01 Argentine Republic; 1990 British Colonial Empire
Bogota 4.65 -74.1: 1700 Spanish Empire; 1817 Spanish Empire; 1819-10-01 New Granada; 1825 Gran Colombia; 1840 Republic of New Granada; 1950 Republic of Colombia
Caracas 10.48 -66.9: 1812-03-01 Republic of Venezuela; 1813 Spanish Empire; 1813-10-01 Republic of Venezuela; 1816 Spanish Empire; 1825 Gran Colombia; 1900 Venezuela
Cusco -13.53 -71.97: 1500 Inca Empire; 1700 Spanish Empire; 1823 Spanish Empire; 1825 Republic of Peru; 1900 Republic of Peru
Lima -12.05 -77: 1700 Spanish Empire; 1838 Peru-Bolivian Confederation; 1882 Republic of Chile; 1950 Republic of Peru
La Paz -16.5 -68.15: 1830 Bolivia; 1950 Bolivia
Antofagasta -23.6 -70.3: 1870 Bolivia; 1900 Republic of Chile
Buenos Aires -34.62 -58.45: 1790 Spanish Empire; 1820 Río de la Plata; 1900 Argentine Republic
Montevideo -34.87 -56.15: 1825 Empire of Brazil; 1900 Oriental Republic of Uruguay
Rio de Janeiro -22.9 -43.3: 1700 Portuguese Empire; 1850 Empire of Brazil; 1900 Brazilian Republic
Hattusa 40.02 34.62: 1250 BCE Hittites; 1190 BCE Hittites; 1170 BCE no one
Xianyang 34.35 108.72: 360 BCE Qin; 300 BCE Qin; 210 BCE Qin Dynasty
Daliang 34.8 114.31: 360 BCE Wei; 230 BCE Wei; 224 BCE Qin
Handan 36.6 114.48: 360 BCE Zhao; 230 BCE Zhao; 227 BCE Qin
Xinzheng 34.4 113.73: 360 BCE Han; 228 BCE Qin
Ying 30.42 112.18: 360 BCE Chu; 260 BCE Qin
Linzi 36.83 118.3: 360 BCE Qi; 222 BCE Qi; 220 BCE Qin Dynasty
Jicheng 39.9 116.38: 360 BCE Yan; 228 BCE Yan; 225 BCE Qin
Panyu 23.13 113.26: 220 BCE no one; 212 BCE Qin Dynasty; 205 BCE Nanyue
Jianye 32.06 118.78: 200 Han Dynasty; 221 Eastern Wu; 279 Eastern Wu; 281 Western Jin
Hampi 15.33 76.46: 1526 Vijayanagara Empire; 1560 Vijayanagara Empire
Gaur 24.9 88.1: 1540 Sur Empire; 1560 Sultanate of Bengal; 1577 Mughal Empire
Agra 27.2 78: 1525 Lodi Dynasty; 1527 Mughal Empire; 1541 Sur Empire; 1557 Mughal Empire
Santo Domingo 18.55 -69.95: 1799 Spanish Empire; 1801-06-01 Saint-Domingue; 1802-06-01 French Consulate; 1810 Spanish Empire; 1823 Republic of Haiti
Cap-Haitien 19.7 -72.2: 1790 First French colonial empire; 1810 Kingdom of Haiti; 1821 Republic of Haiti
Quito -0.2 -78.5: 1809 Spanish Empire; 1821-12-01 Spanish Empire; 1822-08-01 Gran Colombia
Santiago -33.45 -70.66: 1809 Spanish Empire; 1816 Spanish Empire; 1817-06-01 Republic of Chile
Asuncion -25.3 -57.6: 1850 Paraguay
`
