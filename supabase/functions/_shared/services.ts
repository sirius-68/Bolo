// The skills, the services under each, and the words people use for them.
// One list for the app, for the matching (match.ts) and for the server's AI (the "understand" function), so a
// request and a worker always mean the same thing by "House wiring".
//
// Rules: names are short and plain; "General …" is never listed (a worker who ticks nothing does general work of
// the skill).
//
// The words: English, French and Pidgin together, without accents, separated by commas.
//   paint*        any word that begins so                 wash machine   both words, close together, in any order
//   plumber=6     how much it says (a word is 3, two or more together 6). A word that could mean several things
//                 gets 1 or 2; the name of the trade gets 6.
// A word belongs under every skill it can really mean; match.ts weighs them against each other.
// After any change: node scripts/search-test.mjs

/** Words for a skill as a whole. */
export const SKILL_WORDS: Record<string, string> = {
  Plumber: 'plumb*=6, plomb*=5, radiator=4, radiateur=4, central heating, chauffage=3, water pressure, pression eau, gas leak, fuite gaz, water=1, eau=1',
  Electrician: 'electrician=7, electricien*=7, electric*=4, electriq*=4, edf=2',
  Cleaner: 'clean*=4, cleaner=6, cleaning lady=7, nettoy*=4, menage=5, femme menage=8, aide menager*=8, maid=5, housekeep*=4, house help, tidy*=4, dust*=3, mop*=3, car wash=7, wash car=7, laver voiture=8, lavage auto=7, lavage voiture=8',
  Mechanic: 'mechanic*=6, mecanic*=6, mecano=6, garagiste=7, garage=2, car=2, vehicle=3, voiture=3, auto=2, controle technique=7, mot test, renault=3, peugeot=3, citroen=3, toyota=3, bmw=3, mercedes=3, audi=3, volkswagen=3, vw=3, ford=3, opel=3, fiat=3, nissan=3, honda=3, hyundai=3, kia=3, clio=3, golf=2',
  Delivery: 'deliver*=4, courier=6, coursier=6, livrer=5, livraison*=5, livreur*=6, send=2, envoyer=2, apporter=3, transport*=2',
  Developer: 'developer=6, developpeu*=6, programmer=6, programmeu*=6, software=4, logiciel*=4, coding=4, coder=4, code=2, informaticien*=4, web=3, site=3, online=1',
  Designer: 'designer=6, design=4, graphi*=5, illustrat*=5, dessin*=2, draw=2, drawing=3, creative=2',
  Teacher: 'teacher*=6, tutor*=6, professeur*=6, prof=6, lesson*=3, accounting tutor=11, class=2, course=1, cours=3, teach=3, teaching=3, learn*=2, apprendre=2, enseign*=4, instructor=3, formateur=4, formation=2, soutien scolaire=7, repetit*=5, student=2, eleve=2, lycee=2, college=2, school=1, ecole=1',
  Driver: 'driver=6, chauffeur=6, drive=3, driving=3, conduire=3, conducteur=5, conduite=3, taxi=6, vtc=6, cab=4, uber=5, ride=4, trajet=4, transport*=2, move=2',
  Accountant: 'accountant=7, accounting=6, comptab*=6, expert comptable=9, financ*=2, invoic*=4, factur*=4',
  Sales: 'sales=4, salesperson=6, salesman=6, marketing=5, vendeu*=5, commercial=3, promot*=3, sell=3, selling=3, vendre=3, client=1, customer=1',
  Admin: 'secretar*=6, secretaire=6, receptionist*=6, assistant*=3, admin*=3, paperwork=5, office assistant=7, assistant administrati*=8, papier=1',
  Cook: 'cook=5, cooking=4, cooked=3, chef=5, cuisinier*=6, cuisine=1, cuisiner=6, meal=4, repas=4, food=3, private chef=8, chef domicile=8, dinner=2, diner=2, lunch=2, bbq=4, barbecue=4, menu=1',
  Nurse: 'nurse=6, nursing=6, infirmier*=7, carer=6, caregiver*=7, aide soignant*=8, patient=3, medical=2, soin=3, care=2',
  Builder: 'builder=6, mason*=5, macon*=6, handyman=7, handy man=7, handy person=7, property maintenance=7, home maintenance=7, house maintenance=7, general maintenance=7, small maintenance=7, entretien batiment=7, bricol*=5, renovat*=5, renov*=5, travaux=4, contractor=4, artisan=3, wall=3, mur=3, tradesman=6, tradie=6, tradespeople=6, floor=2, flooring=6, sol=2, lino=5, parquet=5, ceiling=2, plafond=2, insulat*=5, isolation=5, homme tout faire=7, homme main=5, shed=6, abri jardin=8, gazebo=6, pergola=6, garage door=8, porte garage=8, skirting*=6, plinthe*=6, gyprock=7, cornice*=6, corniche*=6',
  Hairdresser: 'hair=4, hairdress*=7, hairstyl*=7, coiff*=6, cheveu*=4, beauty=3, beaute=3, beautician=6, estheticien*=6, salon coiffure=7',
  Tailor: 'tailor*=6, sew=5, sewing=5, sewn=4, seamstress=7, coutur*=6, coudre=6, cousu=4, fabric=3, tissu=3, clothe=2, vetement=3, habit=2, mesure=2, outfit=3',
  Security: 'security=3, securite=3, guard*=4, security guard=8, vigile*=7, gardien*=4, gardiennage=6, agent securite=8, watchman=6, surveill*=3',
  Writer: 'writer*=6, write=3, writing=3, written=2, ecrire=4, redig*=5, redac*=5, author=4, ghostwrit*=7',
  Events: 'event=3, evenement*=4, wedding=3, mariage=3, party=3, fete=3, birthday=2, anniversaire=2, bapteme=3, baptism=3, funeral=2, ceremon*=3, soiree=2, baby shower',
  Nanny: 'nanny=7, nannie=7, nounou*=8, childcare=7, child care=7, childminder=8, child=2, kid=2, enfant=2, baby=2, bebe=2',
  Farmer: 'farm*=5, agric*=6, ferme=1, field=2, champ=2',
  Engineer: 'engineer*=6, ingenieur*=6, genie civil=7, architect*=6',
  Coach: 'coach=5, coaching=5, trainer=5, entraineu*=6, training=2, entrainement=3',
};

/** Needs getit has no skill for. Their words keep them from being taken for something else ("repair my iPhone"
    is not about an app): the answer is "not sure", never a wrong worker. */
export const NOT_OURS =
  'app work=7, phone=4, iphone=6, telephone=5, smartphone=6, samsung=4, laptop=6, macbook=6, ordinateur=5, pc=4, computer repair=7, tablet=5, tablette=5, printer=5, imprimante=5, playstation=6, dog=6, chien=6, chienne=6, cat=5, chat=4, chaton=5, puppy=6, pet=5, vet=5, veterinaire=6, animal=3, animaux=3, lawyer=7, solicitor=7, avocat=7, notaire=7, divorce=4, juridique=5, legal=3, dentist*=7, doctor=5, medecin=6, dent mal=6, hopital=3, hospital=3, psycholog*=6, therapist=7, speech therap*=10, orthophoniste=8, cockroach*=7, cafard=7, punaise*=7, bed bug=7, bedbug=7, rat=5, mice=6, mouse=4, souris=5, rongeur=7, pest=6, nuisible=7, exterminat*=7, deratisation=7, fourmi=6, ants=5, wasp=6, guepe=6, frelon=6, loan=5, pret argent=6, emprunt=5, insurance=5, assurance=5, hotel=5, flight=5, vol avion=6, billet=4, ticket=4, buy house=6, rent flat=5, louer appartement=6, job offer=4, emploi=4';

export const SERVICE_LIST: Record<string, [string, string][]> = {
  Plumber: [
    ['Leak repair', 'leak*=4, leak detection=8, fuite=4, fuir=3, fuit=3, drip*=3, goutte*=2, pipe=3, tuyau*=3, burst pipe=7, flood*=4, inond*=4, degat eau=6, eau coule, water come, water comot=6, water under=4'],
    ['Tap and sink', 'tap=3, faucet=5, sink=4, basin=3, washbasin=5, robinet*=5, evier=5, lavabo=5, mitigeur=5'],
    ['Toilet and bathroom', 'toilet*=4, wc=5, loo=4, flush*=4, toilet* run*=8, chasse eau=7, shower=4, douche=5, bathtub=5, bath=3, baignoire=5, bathroom=2, salle bain=2, bidet=5, cuvette=4'],
    ['Blocked drain', 'block=2, blocked=2, drain*=4, clog*=5, bouche=4, bouchee=4, debouch*=6, canalisation*=5, siphon=5, septic=5, fosse septique=7, egout=5, sewer*=5, soakaway=5, puisard=5, blocked toilet=7, toilet* bouche*=7, blocked sink=7, blockage=5, pipe block*=8, evier bouche=7, back up=2'],
    ['Water heater', 'hot water=6, eau chaude=7, water heater=7, boiler=5, chauffe eau=8, chaudiere=6, geyser=5, cumulus=5, ballon eau=7'],
    ['Water tank and pump', 'water tank=7, tank=3, citerne=6, borehole=6, forage=5, well pump, pump=3, pompe=3, reservoir=4, chateau eau=7, surpresseur=6'],
    ['New pipe installation', 'piping=5, tuyauterie=5, raccord*=4, arrivee eau=7, plumb* new=8, plomberie neuve=8, plomberie maison=7, new pipe=7, installer douche=6, install shower=6'],
  ],
  Electrician: [
    ['Power cut or fault', 'power=3, power cut=7, power outage=7, blackout=6, light go=3, light went=5, light out=5, no light=5, light no=5, no power=6, no electric*=7, courant=4, panne courant=7, panne electri*=7, coupure courant=7, coupure=3, plus courant=6, plus lumiere=6, disjonct*=6, court circuit=8, short circuit=8, trip*=2, keep trip*=5, fuse trip*=7, breaker=5, fuse=4, fusible=5, plomb saute=7, saute=2, spark*=5, etincelle*=5'],
    ['House wiring', 'wiring=5, wire=3, wires=3, rewir*=6, cabl*=3, cablage=6, install* electri*=6, norme=3, electri* norme*=8, norme* electri*=8, electric* install*=6'],
    ['Sockets and switches', 'socket=5, switch=4, plug=3, outlet=5, prise=4, interrupteur*=6, dimmer=5'],
    ['Lights and fans', 'light=3, lighting=5, lightbulb=6, bulb=5, lamp*=4, ampoule*=6, lumiere=3, luminaire*=6, lustre=5, chandelier=5, fan=4, ceiling fan=7, ventilateur*=6, spot=3, plafonnier=6, applique=4, led=4, eclairage=5, ceiling light=7'],
    ['Meter and fuse box', 'meter=3, compteur=5, fuse box=7, fuse board=7, tableau electri*=8, consumer unit=7, electric* panel=7, breaker box=7, eneo=6, linky=6'],
    ['Solar and inverter', 'solar=6, solaire*=6, panneau solaire=8, photovolta*=7, inverter=6, onduleur=6'],
    ['Generator', 'generator*=6, groupe electrogene=8, gen=4, genset=6'],
    ['AC and fridge repair', 'ac=5, air con*=7, aircon*=6, clim=6, climati*=6, fridge=6, freezer=6, frigo=6, refrigerat*=6, congelateur=6, washing machine=8, lave linge=8, machine laver=8, dishwasher=6, lave vaisselle=8, oven=5, hob=5, cooker=4, plaque cuisson=7, plaque induction=7, tumble dryer=7, dryer=4, seche linge=8, microwave=6, micro onde=8, appliance*=5, electromenager=7, heat pump=7, pompe chaleur=8, vmc=5, hotte=4, fridge repair=8, cooling system*=7, cold room=8, chambre froide=9, split system=9, inverter ac=8, ducted=5, air condition*=7'],
  ],
  Cleaner: [
    ['Home cleaning', 'clean* house=7, clean* home=7, clean* flat=7, clean* apartment=7, clean* room=7, clean* kitchen=7, clean* window=8, clean* oven=8, clean* fridge=8, clean* toilet=7, clean* bathroom=7, clean* weekly=6, clean* week=6, nettoy* maison=7, nettoy* appartement=7, nettoy* vitre=8, nettoy* cuisine=7, nettoy* four=8, nettoy* fenetre=8, laver vitre=8, vitre=3, laver carreau*=8, faire carreau*=7, menage maison=8, menage appartement=8, menage domicile=8, menage chez=8, entretenir interieur=8, entretien interieur=8, entretenir maison=7, entretenir domicile=7, entretien domicile=7, entretien maison=7, heure menage=8, rendre propre=6, menage semaine=7, femme menage=8'],
    ['Deep cleaning', 'deep clean*=9, grand menage=9, grand nettoyage=9, menage fond=8, nettoy* fond=8, spring clean*=9, scrub*=5'],
    ['Move-in or move-out cleaning', 'end tenancy=8, move* out clean*=10, move* in clean*=10, mov* clean*=8, clean* empty=7, etat lieu*=8, nettoy* demenagement=9, menage demenagement=9, fin bail=8, clean* new tenant*=9'],
    ['Office and shop cleaning', 'office clean*=8, shop clean*=8, store clean*=8, menage bureau*=9, nettoy* bureau*=9, nettoy* magasin=9, nettoy* boutique=9, menage boutique=9, menage magasin=9, nettoy* local*=7'],
    ['Laundry and ironing', 'laundry=6, iron*=4, ironing=6, wash clothe=7, wash cloth*=7, lessive=6, linge=5, repass*=6, pressing=5, dry clean*=7, laver linge=7, laver habit=7, laver vetement=7, iron* shirt=8, repass* chemise=9, iron* clothe=8'],
    ['Sofa and carpet cleaning', 'carpet=4, rug=4, tapis=4, moquette=4, clean* sofa=9, clean* couch=9, clean* carpet=9, clean* mattress=9, clean* rug=9, clean* chair=8, nettoy* canape=9, nettoy* tapis=9, nettoy* matelas=9, nettoy* moquette=9, nettoy* fauteuil=9, lavage canape=9, lavage tapis=9, upholster*=4, stain=4, tache=4'],
    ['After-building cleaning', 'clean* after build*=10, clean* after construct*=10, clean* after renovat*=10, clean* after work=9, post construct* clean*=10, nettoy* apres travaux=10, nettoy* fin chantier=10, nettoy* chantier=9, menage apres travaux=10, menage chantier=9'],
  ],
  Mechanic: [
    ['Diagnosis', 'wont start=6, not start*=6, no start=5, no di start=6, demarr*=5, plus demarr*=6, check engine=7, engine light=7, diagnos*=5, voyant*=5, strange noise=5, noise=2, bruit=2, breakdown=5, broke down=6, broken down=6, tombe panne=5, voiture panne=7, panne auto=7'],
    ['Oil change and service', 'oil change=8, change oil=8, vidange=7, oil=3, huile moteur=7, car service=7, service car=7, servic*=2, revision voiture=8, filtre huile=7, oil filter=7, entretien voiture=7'],
    ['Brakes', 'brake*=6, frein*=6, plaquette*=5'],
    ['Engine repair', 'engine=5, moteur=5, overheat*=5, moteur chauffe=7, smoke=2, fumee=3, gearbox=6, transmission=5, boite vitesse=8, clutch=6, embrayage=7, timing belt=8, courroie=6, turbo=5, injecteur*=6, exhaust=5, echappement=6'],
    ['Tyres and wheels', 'tyre=6, tire=4, flat tire=8, flat tyre=8, pneu*=6, puncture*=6, crev*=5, wheel=3, roue*=4, jante*=5, wheel alignment=7, parallelisme=7'],
    ['Car electrics and battery', 'car battery=8, battery car=8, batterie voiture=8, battery=3, batterie=3, alternator=7, alternateur=7, starter=3, demarreur=6, jump start=7, headlight*=5, phare*=5'],
    ['Motorbike repair', 'motorbike*=6, motorcycle*=6, moto=5, motard=3, scooter=5, bike=3, okada=6, bensikin=6, mobylette=6, bicycle=2, velo=2'],
    ['Body work and painting', 'dent=2, dented=5, bodywork=6, body work=6, panel beat*=7, carross*=7, tolerie=7, scratch*=3, rayure*=5, bumper=5, pare choc=8, paint car=8, paint* car=8, peindre voiture=9, repeindre voiture=10, repeindre pare=10, peinture voiture=9, windscreen=6, windshield=6, pare brise=8, car door=6, portiere=5, scratch* car=8'],
  ],
  Delivery: [
    ['Parcel delivery', 'parcel*=6, package=5, colis=6, paquet*=4, send package=7, send parcel=8, envoyer colis=8, livrer colis=9, porter colis=8, drop off=4, take package=6'],
    ['Food and grocery run', 'grocer*=6, supermarket=4, supermarche=5, faire course*=6, course* supermarche=8, course* semaine=6, shopping=4, market=3, faire marche=5, aller marche=5, buy=2, acheter=2, food deliver*=8, deliver* food=8, livrer repas=8, livraison repas=8, bring food=7'],
    ['Document delivery', 'deliver* document*=8, document* courier=8, livrer document*=8, deliver* letter*=8, deliver* paper*=7, porter document*=7, porter dossier=7, send document*=7, envoyer document*=7, livrer dossier=7, envelope=4, enveloppe=4, pli=3'],
    ['Moving small items', 'move sofa=7, move couch=7, move fridge=8, move washing=7, move table=7, move bed=7, move wardrobe=8, move desk=7, move box*=7, move piano=7, move chair*=7, move furniture=7, move one=4, carry=3, deplacer=4, deplacer meuble=8, deplacer canape=8, deplacer frigo=8, transport* meuble=8, transport* canape=8, transport* frigo=8, transport* lit=7, porter meuble=7, small move=6'],
    ['Errands', 'errand*=6, queue=4, pay bill*=6, collect=3, pick up=3, recuperer=3, faire queue=6, commission*=3, payer facture*=7, coursier journee=6'],
  ],
  Developer: [
    ['Website', 'website*=6, web site=7, site web=8, site internet=8, landing page=7, wordpress=7, shopify=7, ecommerce=7, e commerce=8, online shop=7, online store=7, boutique ligne=8, webpage*=6, build website=8, create website=8, creer site=7, faire site=7, webmaster=6'],
    ['Mobile app', 'app=4, mobile app=8, appli=6, application=3, application mobile=9, android=4, ios=4, play store=7, app store=7, phone app=8, iphone app=9, telephone application=8, build app=7, creer application=8, developper application=9'],
    ['Fix or update a site or app', 'fix website=9, fix site=8, fix app=8, repair website=9, update website=9, update site=8, update app=8, website down=9, site down=8, shop down=6, online shop down=10, website slow=9, site slow=8, bug*=4, app crash*=8, reparer site=8, refaire site=8, refonte site=9, mise jour site=9, mettre jour site=9, modifier site=8, site lent=8, site marche=7, site bug*=9, maintenance site=8'],
    ['Online payments', 'online payment*=8, payment*=3, accept payment*=7, checkout=4, paiement*=3, paiement* ligne=8, paiement* site=8, payment* website=9, payment* site=8, momo=4, mobile money=6, stripe=7, paypal=6, orange money=5'],
    ['Business software', 'inventory=5, stock=3, gestion stock=8, stock management=7, point sale=7, pos=4, caisse=2, caisse enregistreuse=7, logiciel caisse=9, logiciel gestion=9, dashboard=5, database=5, base donnee=7, crm=7, erp=7, management system=7, booking system=7, systeme reservation=7, business software=8'],
    ['Hosting and domain', 'hosting=5, hebergement site=8, hebergement web=8, domain=5, domain name=8, nom domaine=8, dns=7, server=4, serveur web=7, professional email=7, business email=7, email pro*=6, adresse mail=5'],
    ['Automation and AI', 'automat*=4, bot=5, chatbot*=7, ai=3, script=4, scrap*=3, intelligence artificielle=8, artificial intelligence=8, automatiser=6, chat gpt=6, chatgpt=7'],
  ],
  Designer: [
    ['Logo and brand', 'logo*=7, brand*=4, charte graphique=9, identite visuelle=9, brand identity=8'],
    ['Flyers and posters', 'flyer=6, leaflet*=6, poster*=6, affiche*=6, banner*=6, banderole*=6, brochure*=6, depliant*=6, invitation*=5, faire part=7, menu design=7, menu restaurant=5, tract=5, plaquette commerciale=8'],
    ['Social media designs', 'visuel*=5, instagram post*=8, post* instagram=8, post* facebook=7, social media design*=10, design* social media=10, design post*=7, visuel* instagram=9, visuel* reseau*=9, thumbnail*=5, miniature*=4'],
    ['App and website design', 'ui=5, ux=6, figma=7, maquette*=6, maquette* site=10, maquette* app*=10, mockup*=7, app design=8, design app=8, web design*=9, website design=10, design website=10, design site=8, webdesign*=8'],
    ['Printing and packaging', 'print*=3, packaging=6, emballage=5, label*=3, etiquette*=5, tshirt*=4, business card*=8, carte visite=9, imprim*=3, sticker*=5, autocollant*=5, print* tshirt*=8, print* shirt*=7, print* flyer*=8, imprimer flyer*=9'],
    ['Photo and video editing', 'edit* video*=8, video edit*=8, montage video*=9, montage=3, edit* photo*=8, photo edit*=8, photoshop=7, retouch* photo*=9, retouche photo*=9, video short=5'],
  ],
  Teacher: [
    ['Home lessons', 'home lesson=8, lesson home=8, private lesson=8, cours particulier*=9, cours domicile=8, private tutor=9, home tutor=9, repetiteur=8, prof domicile=8, prof particulier=9, tutor home=8'],
    ['Exam preparation', 'exam*=5, revision=4, revise=4, reviser=4, gce=7, bac=5, bepc=7, probatoire=7, brevet=5, concours=5, past question*=7, exam prep*=9, toefl=7, ielts=7, prepar* bac=8, prepar* examen=8, prepar* concours=8'],
    ['Maths and sciences', 'math*=5, physics=6, physique=4, chemistry=6, chimie=6, biology=6, biologie=6, science*=4, svt=6, algebra=6, physique chimie=9, prof math*=9, cours math*=9'],
    ['Languages', 'language=5, langue=5, english=3, anglais=4, french=3, francais=3, spanish=4, espagnol=4, german=4, allemand=4, italian=4, italien=4, arabic=4, arabe=4, chinese=3, chinois=3, portuguese=4, portugais=4, russian=4, russe=4, greek=4, grec=4, japanese=4, japonais=4, dutch=4, neerlandais=4, polish=3, polonais=4, turkish=4, turc=4, learn* language=8, learn* english=8, learn* french=8, learn* spanish=8, learn* german=8, learn* italian=8, english lesson=9, french lesson=9, spanish lesson=9, english teacher=9, cours anglais=9, cours francais=9, cours espagnol=9, cours allemand=9, apprendre anglais=9, apprendre francais=9, apprendre espagnol=9, conversation=3'],
    ['Primary school help', 'homework=5, devoir=5, help homework=7, aide devoir=8, primary=4, primaire=5, cp=4, ce1=6, ce2=6, cm1=6, cm2=6, learn* read=8, teach read=8, apprendre lire=8, class one=3'],
    ['Online lessons', 'online lesson=9, online tutor=9, online class=8, online teacher=9, online course=7, cours ligne=8, prof ligne=8, zoom=3, visio=3, lesson zoom=8, cours visio=9'],
    ['Computer lessons', 'computer lesson=9, computer class=9, learn* computer=8, teach computer=8, learn* excel=8, excel lesson=9, cours informatique=9, cours ordinateur=9, cours excel=9, learn* cod*=8, utiliser ordinateur=8, use computer=8, typing lesson=9'],
  ],
  Driver: [
    ['Driver for a day', 'driver day=8, chauffeur journee=8, chauffeur jour=7, day driver=8, wedding car=8, voiture mariage=8, driver today=6, driver few hour=7'],
    ['Airport and city trips', 'airport=6, aeroport*=6, roissy=5, orly=5, cdg=5, train station=6, station=2, gare=4, trip=2, travel=2, voyage=2, drive airport=8, go town=3, another town=3, autre ville=4'],
    ['Daily or monthly driver', 'monthly driver=8, daily driver=8, every day driver=8, full time driver=9, private driver=8, personal driver=8, family driver=8, company driver=8, chauffeur prive=8, chauffeur personnel=8, chauffeur mois=8, chauffeur temps plein=9, school run=7'],
    ['Truck and goods transport', 'truck=4, lorry=6, camion=5, camionnette=5, van=4, fourgon=5, utilitaire=4, goods=4, marchandise*=6, transport* goods=8, transport* marchandise*=8, transport* materi*=7, carry sand=7, transport* sable=7, haul*=4, rubbish remov*=8, junk*=6, fridge remov*=10, sofa remov*=9, mattress remov*=9, disposal=4, heavy lift*=7, take away=5, take away fridge=10, evacuer frigo=9, debarras*=6, encombrant*=7, dechetterie=7, dump run=7, take rubbish=6'],
    ['Moving house', 'moving house=8, move house=8, moving=4, mover*=6, demenag*=7, camion demenag*=10, relocat*=6, move apartment=8, move flat=8, move studio=8, move home=7, man van=8, removal*=6, removalist*=8, furniture removal*=9, moving company=8, move bedroom*=7'],
    ['Driving lessons', 'driving lesson=10, learn* drive=10, teach drive=10, learn* driving=10, apprendre conduire=10, cours conduite=10, lecon conduite=10, auto ecole=9, permis conduire=9, permis=4, driving test=9, driving licence=8, driving instructor=10'],
  ],
  Accountant: [
    ['Bookkeeping', 'bookkeep*=8, book keep*=8, ledger=6, monthly account*=7, tenue compte*=8, tenir compte*=7, comptabilite mois=8, accounts=2'],
    ['Tax filing', 'tax=6, taxation=6, impot*=7, tax return=9, declar* impot*=10, declar* revenu*=9, file tax*=8, vat=6, tva=6, dgi=6, niu=5, patente=6, urssaf=6, fisc*=5'],
    ['Business registration', 'register business=9, register company=9, business registration=10, company registration=10, create company=8, open company=7, start company=7, creer entreprise=9, creation entreprise=9, creer societe=9, creation societe=9, ouvrir entreprise=8, immatricul*=5, kbis=8, rccm=8, ohada=7, auto entrepreneur=8, micro entreprise=8, sarl=6, llc=6'],
    ['Payroll and CNPS', 'payroll=8, payslip*=8, pay slip*=8, salaire*=4, salary=4, salaries=5, pay staff=6, fiche* paie=9, bulletin* paie=9, paie=5, cnps=7'],
    ['Audit and financial statements', 'audit=6, financial statement*=9, annual account*=8, bilan=4, bilan comptable=10, compte* annuel*=9'],
    ['Business plan and budget', 'business plan*=9, budget=3, forecast*=5, previsionnel=8, plan affaire*=8, loan application=8, dossier bancaire=7, plan financ*=7'],
  ],
  Sales: [
    ['Social media management', 'social media=6, reseau* sociaux=7, community manager=9, manage facebook=8, manage instagram=8, manage page=7, facebook page=8, instagram page=8, page facebook=8, page instagram=8, facebook=3, instagram=3, tiktok=3, follower*=5, gerer reseau*=8, gestion reseau*=8'],
    ['Online adverts', 'advert*=6, ads=6, google ad=9, facebook ad=9, publicite*=6, pub=4, campaign*=4, campagne*=4, sponsor*=5, boost=4, seo=4, referencement=6'],
    ['Field promotion', 'hand out=4, hand out flyer=10, distribu* flyer=10, flyer* distribu*=10, distribu* prospectus=10, distribu* tract=10, give out flyer=10, street promotion=8, hostess*=4, hotesse*=5, door door=6, porte porte=7, promoter*=6'],
    ['Sales agent', 'sales agent=9, cashier*=7, caissier*=7, tenir caisse=8, shop assistant=7, keep shop=6, tenir boutique=7, tenir magasin=7, sales rep*=9, sell product*=7, agent commercial=9, telesales=8, find customer*=7, find client*=7, trouver client*=7, prospect*=5, vendre produit*=8, commission=3'],
    ['Customer service', 'customer service=9, customer support=9, service client*=9, call cent*=8, answer call*=7, answer customer*=8, repondre client*=8, repondre telephone=8, standardiste=8'],
  ],
  Admin: [
    ['Typing and documents', 'typing=5, type=3, type document*=8, type letter=8, type up=6, typist=8, saisie=4, saisir=4, taper=5, taper texte=8, taper document=8, dactylo*=8, word document=7, mise page=6, note=1, handwritten=4, manuscrit*=3'],
    ['Data entry', 'data entry=10, saisie donnee=10, saisir donnee=10, enter data=9, spreadsheet*=6, excel=4, tableur=6, donnee=2, data=2, remplir excel=8, fill excel=8, excel file=6, fichier excel=7'],
    ['Virtual assistant', 'virtual assistant*=10, assistant* virtuel*=10, personal assistant*=9, assistant* personnel*=8, schedule=3, book appointment*=7, manage email*=8, manage calendar=8, agenda=4, gerer mail*=8, gerer email*=8, prise rendez vous=8, prendre rendez vous=6, answer email*=8'],
    ['Translation', 'translat*=3, traduc*=3, traduire=3'],
    ['Printing and photocopy', 'photocop*=8, print document*=9, print page*=8, imprimer document*=9, imprimer page*=8, scan*=5, binding=5, reliure=7, plastifi*=6, laminat*=6'],
    ['Official papers and files', 'passport=6, passeport=7, visa=6, birth certificate=9, acte naissance=9, titre sejour=9, carte identite=8, id card=7, prefecture=7, residence permit=9, legalis*=6, legaliz*=6, apostille=8, demarche* administrative*=9, remplir formulaire*=8, fill form*=7, remplir dossier=7, official paper*=8, carte grise=8'],
  ],
  Cook: [
    ['Cakes and pastries', 'cake*=7, gateau*=7, pastr*=6, patiss*=7, cupcake*=7, baker=6, bakery=2, bake=5, baking=5, bread=3, dessert*=5, viennoiserie*=6, birthday cake=10, wedding cake=10, gateau anniversaire=10, gateau mariage=10, piece montee=9'],
    ['Party and event catering', 'cater*=7, traiteur*=8, buffet=6, food party=8, food wedding=8, food guest*=7, food birthday=8, cook party=8, cook wedding=8, cook event=8, repas mariage=9, repas fete=8, repas anniversaire=8, cuisiner mariage=9, cuisiner fete=8, cocktail*=3, aperitif=4'],
    ['Home cook', 'home cook=9, cook home=8, cook family=9, cook week=7, daily meal=8, meal prep*=9, cook every=7, cuisin* domicile=9, cuisiner famille=9, repas semaine=9, repas famille=8, preparer repas=8, prepare meal=8, cook meal=7'],
    ['Traditional dishes', 'ndole=8, eru=8, achu=8, koki=8, ekwang=8, fufu=8, jollof=8, kwacoco=8, couscous=6, paella=8, traditional food=8, traditional dish*=9, plat* traditionnel*=9, african food=8, cuisine africaine=9, plat* africain*=9'],
    ['Snacks and small chops', 'snack*=6, small chop*=9, meat pie*=9, finger food=9, samosa*=8, puff puff=9, petit four=9, sandwich*=5, amuse bouche=9'],
    ['Cooking lessons', 'cook* lesson=11, cook* class=11, learn* cook=11, learn* cooking=11, teach cook=11, cours cuisine=11, atelier cuisine=10, apprendre cuisiner=11, cours patisserie=11, learn* bake=11'],
  ],
  Nurse: [
    ['Home nursing visit', 'injection*=8, piqure*=8, wound*=6, plaie*=6, pansement*=8, dress* wound=9, prise sang=9, blood test=8, blood pressure=9, tension arterielle=9, prendre tension=8, perfusion=7, drip=1, vaccin*=5, stitches=6, catheter=7'],
    ['Elderly care', 'elder*=6, old mother=7, old father=7, old man=4, old woman=4, old people=6, grandmother=5, grandfather=5, grandma=5, grandpa=5, grandparent*=5, grand mere=7, grand pere=7, personne agee*=9, agee=4, senior*=4, look mother=7, look father=7, look parent*=7, care mother=8, care father=8, care parent*=8, sit father=6, sit mother=6, auxiliaire vie=9, aide personne=5, dementia=8, alzheimer=8, occuper mere=8, occuper pere=8, aider mere=7, aider pere=7, mamie=5, papi=4'],
    ['Night care', 'night nurse=10, nurse night=10, night care=9, overnight care=9, garde malade nuit=11, garde nuit malade=11, garde nuit=7, infirmiere nuit=11, carer night=9, garde malade=8'],
    ['Mother and baby care', 'midwife=8, sage femme=10, postnatal=8, post natal=9, after birth=8, newborn mother=8, breastfe*=8, allait*=8, accouchement=8, bain bebe=8, baby nurse=8, pregnan*=5, enceinte femme=7'],
    ['Care after surgery or illness', 'surgery=6, operation=4, after operation=9, after surgery=9, apres operation=9, convalesc*=8, recover*=4, malade=4, sick=4, ill=3, stroke=6, avc=7, post operatoire=9'],
    ['Physiotherapy and massage', 'physio*=8, kine*=8, massage=7, masseu*=7, rehab*=6, osteo*=7, back pain=8, mal dos=8'],
  ],
  Builder: [
    ['Building and blockwork', 'build house=8, build wall=8, build extension=8, building=2, construct*=3, construire=5, construction maison=8, brick*=6, parpaing*=8, brique*=6, breeze block*=8, cement block*=8, concrete=6, beton=6, cement=4, ciment=4, foundation*=5, fondation*=5, monter mur=8, construire mur=8, garden wall=8, extension=3, dalle=4, terrasse=4, patio=4, fence=6, fencing=6, chain link=6, retaining wall=8, cloture=6, demoli*=5, abattre mur=8'],
    ['Tiling', 'tile*=5, tiling=6, tiler=7, carrel*=7, carreau*=4, faience=6, grout*=6, poser carrel*=9, lay tile*=8'],
    ['Painting', 'touch up paint=9, paint*=5, painter=6, peint*=5, peindre=6, repein*=7, wallpaper*=6, papier peint=8, ravalement=7'],
    ['Roofing', 'roof=6, roofing=7, roofer=7, toit=6, toiture*=7, tuile*=6, gutter*=6, gouttiere*=7, zinc=3, leak* roof=9, roof leak*=9, fuit* toit*=9, fuit* plafond=8, leak* ceiling=8, chimney=5, cheminee=5, charpent*=6, couvreur=8'],
    ['Plastering and finishing', 'plaster*=6, render patch=7, render* wall=8, platr*=6, crepi=6, enduit=6, drywall=7, placo*=7, screed=6, chape=6, skim*=5, false ceiling=8, faux plafond=9, cloison*=6'],
    ['Carpentry and doors', 'carpent*=7, menuisi*=7, joiner=6, door=4, porte=4, door handle=8, door knob=8, poignee porte=8, screen door=8, sliding door=8, fly screen=7, moustiquaire*=6, window=3, window frame=7, fenetre=4, drawer*=6, tiroir*=6, pantry=6, bed repair=7, bed frame=7, sommier=5, curtain rod*=8, curtain rail*=8, tringle*=6, blind=4, store=3, kitchen cupboard=7, bathroom cabinet=7, wood*=3, bois=3, cupboard*=5, wardrobe*=5, armoire*=5, furniture=4, meuble=5, shelf=5, shelves=5, shelve=5, etagere*=6, placard*=5, lock=5, serrure*=6, serrurier=8, locksmith=8, ikea=6, assemble=5, assembly=5, flat pack=7, put together=5, desk put together=10, desk assemble=9, bookcase=5, monter meuble=8, monter armoire=8, monter lit=8, monter bureau=8, volet=5, shutter*=4, kitchen cabinet*=7, cuisine equipee=8, stair*=5, escalier*=5, decking=6, deck=5, hinge*=5, charniere*=6'],
    ['Welding and gates', 'weld*=7, soud*=6, gate=6, portail*=6, burglar bar=8, burglary proof=8, metal=3, iron gate=9, railing*=6, rampe=4, grille*=5, ferronn*=7, fer forge=8, steel=3'],
    ['Repairs and small works', 'crack*=4, fissure*=6, small work=7, small job=8, petit travaux=8, small repair*=7, petite reparation*=8, odd job=7, hang* picture*=9, mirror*=6, miroir*=6, towel rail*=7, porte serviette*=7, toilet roll holder*=9, letterbox=7, letter box=7, mailbox=7, boite lettre=7, door stop*=7, clothesline=6, fil linge=7, patch wall=7, hang shelf=7, hang=2, accrocher=4, accrocher tableau*=8, drill*=4, percer=4, silicone=5, hole wall=8, trou mur=8, mount tv=9, tv install*=8, install* tv=8, install* television=8, tv mount=9, tv wall=8, fixer tele*=7, mount television=9, petit bricolage=8'],
  ],
  Hairdresser: [
    ['Braids and twists', 'braid*=7, tress*=7, twist*=4, cornrow*=8, knotless=8, plait*=6, natte*=6, rasta=4'],
    ['Wigs and weaves', 'wig=6, perruque*=7, weav*=6, frontal=5, closure=5, tissage*=7, lace wig=8, hair extension*=9, extension* cheveu*=9'],
    ['Haircut and barbing', 'haircut*=7, hair cut=8, cut hair=8, barber*=7, barbing=7, barbier=7, barbe=6, beard=6, shave*=6, coupe homme=8, coupe femme=8, coupe enfant=8, coupe cheveu*=9, couper cheveu*=9, coupe=4, fade=6, trim=2, trim hair=8, brushing=6, blow dry=8'],
    ['Natural hair and locs', 'dread*=7, locs=7, loc=4, retwist*=8, natural hair=9, cheveux naturel*=9, cheveux crepu*=9, afro=6, loctician=8'],
    ['Relaxing and colouring', 'relaxer=6, defris*=7, hair colour*=9, hair color*=9, colour* hair=9, color* hair=9, coloration=6, teinture=6, dye hair=9, dye=4, highlights=6, highlight=5, meche*=6, balayage=7, lissage=7, hair treatment=8'],
    ['Makeup and gele', 'makeup=7, make up=6, maquill*=7, gele=6, bridal makeup=9, maquillage mariee=10'],
    ['Nails and lashes', 'nail*=5, gel nail*=8, ongle*=7, manicur*=7, manucur*=7, pedicur*=7, lash*=6, eyelash*=7, cil=6, extension* cil=9, vernis=5, eyebrow*=5, sourcil*=6, epilat*=6, waxing=6, wax=3'],
  ],
  Tailor: [
    ['Dresses and women’s wear', 'dress=5, robe=5, gown=6, kaba=7, skirt=5, jupe*=6, blouse=5, wedding dress=9, robe mariee=9, robe mariage=8, sew dress=8, coudre robe=9, make dress=8'],
    ['Men’s wear', 'suit=5, costume*=5, trouser=3, pantalon=3, shirt=3, chemise=3, jacket=3, veste=4, agbada=8, senator=6, sew suit=8, make suit=7, costume mesure=8'],
    ['Traditional and occasion wear', 'toghu=8, asoebi=8, ashuabi=8, pagne*=6, boubou*=8, traditional wear=9, traditional dress=9, tenue traditionnelle*=9, african dress=8, tenue africaine*=9, wedding outfit=9, tenue mariage=8'],
    ['School and work uniforms', 'uniform*=6, school uniform*=9, work uniform*=9, tenue travail=8, tenue scolaire=9, overall*=4, apron*=5, tablier*=5'],
    ['Alterations and repairs', 'alteration*=7, alter=6, adjust*=3, hem=6, ourlet*=8, retouch*=3, retouche*=4, zip*=5, fermeture eclair=9, mend*=5, torn=4, dechir*=5, take in=2, shorten*=6, raccourci*=6, tight=5, too tight=7, too long=3, too big=2, trop long=4, trop large=5, trop serre=5, patch=4, repair clothe=8, repair trouser=8, repair dress=8, sew button*=8, bouton*=3, button*=3, lengthen=6, rallonger=5'],
    ['Curtains and home sewing', 'curtain*=6, rideau*=6, cushion*=5, coussin*=5, bedsheet*=5, drap=4, chair cover*=8, sofa cover*=8, housse*=5, nappe*=5, blind*=4'],
  ],
  Security: [
    ['Night guard', 'night guard=10, night watch*=10, night security=9, gardien* nuit=10, veilleur nuit=10, surveill* nuit=8, guard* night=9, watch* night=7'],
    ['Day guard', 'day guard=10, gateman=8, gate man=8, guard day=8, guard gate=8, guard house=7, guard shop=7, gardien* jour=10, gardien* immeuble=8, gardien* maison=7, concierge=5'],
    ['Event security', 'bouncer*=8, security event=9, security party=9, security concert=9, security wedding=9, security club=9, guard* event=8, guard* party=8, securite soiree=9, securite evenement*=10, securite concert=10, securite mariage=9, videur*=8, vigile* soiree=9'],
    ['CCTV and alarms', 'cctv=8, camera=4, security camera*=10, camera* surveillance=10, camera* securite=10, videosurveillance=9, video surveillance=9, alarm*=7, interphone*=5, intercom=5, motion sensor=7, detecteur*=3'],
    ['Escort and bodyguard', 'bodyguard*=8, garde corps=8, escort*=4, close protection=9, protection rapprochee=9, personal protection=8, vip=3'],
  ],
  Writer: [
    ['CV and cover letter', 'cv=7, resume=5, cover letter*=10, lettre motivation=10, linkedin=6, job application=9, curriculum=6'],
    ['Articles and web content', 'article=5, blog*=6, content=3, content creat*=8, creat* contenu=8, contenu*=4, copywrit*=8, web content=7, website text=9, text website=9, texte* site=9, product description*=8, newsletter*=6, post* blog=8'],
    ['School and research work', 'thesis=6, memoire*=6, dissertation*=6, research paper=8, essay*=6, rapport stage=9, rapport=3, research=3, doctorat=7, project report=8, assignment*=5'],
    ['Editing and proofreading', 'proofread*=8, relire=7, relecture=8, correct*=3, corriger=5, edit* text=8, edit* book=8, edit* document=7, edit* thesis=9, edit=2, editing=2, orthographe=8, grammar=5, faute*=3, corriger texte=8, corriger memoire=9'],
    ['Speeches and letters', 'speech*=7, discours=7, letter=4, lettre=4, toast=3, eulogy=8, poem*=5, poeme*=5, write letter=8, ecrire lettre=8'],
    ['Translation', 'translat*=7, traduc*=7, traduire=7, interpret*=5, sworn translat*=10, traduc* assermente*=10'],
  ],
  Events: [
    ['Event planning', 'event plan*=10, plan* event=10, wedding plan*=10, plan* wedding=9, plan* party=9, organis*=3, organiz*=3, organis* mariage=10, organis* fete=10, organis* anniversaire=10, organis* evenement*=10, organis* bapteme=10, organi* party=9, organi* wedding=9, organi* birthday=9, organi* event=10'],
    ['Decoration', 'decorat*=5, deco=4, decor=4, decorat* wedding=9, decorat* mariage=9, decorat* party=9, decorat* salle=9, decorat* hall=9, balloon*=6, ballon* fete=8, ballon* anniversaire=8, flower* wedding=8, fleur* mariage=8, florist=6, fleuriste=6'],
    ['Sound and DJ', 'dj=8, sound system=9, sono=8, sonorisation=8, sound=3, speaker* party=8, musician*=5, musicien*=5, live band=8, orchestre=7, groupe musique=7, music party=8, music wedding=8, musique mariage=9, musique fete=8'],
    ['MC and hosting', 'mc=7, emcee=9, host party=7, host event=7, maitre ceremonie=10, master ceremon*=9, animateur*=6, animatrice*=6, animation=4, animat* anniversaire=8, clown*=8, magicien*=8, magician*=8'],
    ['Photography and video', 'photographer*=8, photographe*=8, photography=7, videographer*=8, videaste*=8, photo shoot*=9, shooting photo=9, photo* mariage=9, photo* wedding=9, photo* event=8, photo* birthday=8, photo=2, drone=5, wedding video=9, video mariage=9, film* wedding=9, film* mariage=9, cameraman=8'],
    ['Canopies, chairs and hire', 'canop*=6, rent chair=10, hire chair=10, lou* chaise=10, location chaise=10, rent table=9, hire table=9, lou* table=9, location table=9, tent=5, tente=5, chapiteau*=8, marquee=7, party hire=8, location vaisselle=10, bouncy castle=9, chateau gonflable=10, location salle=6, rent hall=6, chair=2, chaise=2'],
  ],
  Nanny: [
    ['Babysitting', 'babysit*=8, baby sit*=9, baby sitter=9, garder enfant=9, garde enfant=9, look child=8, look children=8, look kid=8, look daughter=8, look baby=8, watch kid=8, watch child=8, watch children=8, watch baby=8, mind kid=8, mind child=8, garder fils=9, garder fille=9, garder bebe=9, garder petit=7, garde soir=5, baby sitting=9'],
    ['Full-time nanny', 'full time nanny=11, live in nanny=11, nanny live=10, nounou temps plein=11, nounou plein temps=11, garde enfant temps plein=12, garde enfant plein temps=12, garde bebe plein temps=12, assistante maternelle=10, au pair=8, nanny every day=10, nanny week=9, garde partagee=10'],
    ['Newborn care', 'newborn=5, newborn care=10, nouveaune=8, nouveau nee=8, nourrisson=8, baby month old=8, night nanny=10, nanny newborn=11, garde nourrisson=10'],
    ['School pick-up and homework', 'pick* kid school=11, pick* child school=11, pick* children school=11, pick* son school=11, pick* daughter school=11, school pick*=9, collect kid school=11, collect child school=11, collect children school=11, sortie ecole=10, chercher enfant ecole=11, recuperer enfant ecole=11, chercher fils ecole=11, chercher fille ecole=11, emmener enfant ecole=10, after school=5, sortie creche=9, chercher enfant creche=11'],
    ['Housekeeping with childcare', 'nanny clean*=11, nanny cook*=10, nanny housework=11, menage enfant=9, garde enfant menage=12, clean* look kid=10, nounou menage=11'],
  ],
  Farmer: [
    ['Farm labour', 'clear farm=9, clear land=8, clear bush=8, weed=5, weeding=6, desherb*=7, harvest*=6, recolt*=7, plant=3, planting=4, planter=4, plough*=6, labour*=3, cutlass=6, machette=5, defrich*=8, debroussaill*=8, vendange*=8, farm worker*=9, ouvrier agricole=10'],
    ['Fresh produce supply', 'fresh produce=9, vegetable=3, legume=4, tomato*=3, tomate*=3, plantain*=5, cassava=5, manioc=5, cocoyam*=5, buy vegetable=7, supply vegetable=9, acheter legume=8, panier legume=9, fruit=2, maize=4'],
    ['Poultry and livestock', 'poultry=7, chicken=3, poulet*=3, poule*=5, hen=5, pig=4, porc*=3, cochon*=4, goat*=5, chevre*=5, rabbit=4, lapin*=4, livestock=8, elevage=7, poulailler=8, chicken coop=9, egg=3, oeuf=3, cow=4, vache*=5, sheep=5, mouton*=5'],
    ['Garden and lawn care', 'garden=5, garden clean*=9, garden tid*=9, tidy garden=9, yard=4, backyard=5, gardening=7, green waste=8, dechet* vert*=8, bamboo=5, stump*=7, souche*=6, branch*=5, feuille* jardin=8, ramass* feuille*=9, massif*=4, arbuste*=7, shrub*=6, bush=3, arborist=8, gardener=8, jardin=5, jardin*=5, jardinier*=8, lawn=7, mow*=7, grass=5, tond*=6, pelouse=7, gazon=7, hedge*=7, haie*=7, tree=5, arbre*=5, tailler haie*=10, trim hedge=10, prune*=4, prun* tree=9, elagu*=8, elagage=8, cut grass=9, cut tree=8, couper arbre*=9, paysagiste=8, landscap*=7, rake=5'],
    ['Farm advice and set-up', 'farm advice=10, start farm=9, set farm=8, conseil agricole=10, agronom*=8, greenhouse=5, serre agricole=8, irrigat*=6, soil test=8, permaculture=7'],
  ],
  Engineer: [
    ['Building plans and design', 'house plan=8, building plan=8, plan* maison=8, floor plan=8, autocad=8, blueprint*=7, permis construire=9, building permit=9, planning permission=9, draw* plan=8, dessin* plan=9, plan* extension=8, 3d plan=8'],
    ['Site supervision', 'site supervis*=10, supervis*=5, suivi chantier=10, chef chantier=9, site manager=8, maitre oeuvre=9, conducteur travaux=10, building supervis*=9, supervis* construction=9'],
    ['Costing and bills of quantity', 'bill quantit*=10, quantity survey*=10, boq=8, cost estimat*=9, estimat* cost=9, estimation cout*=9, building cost=8, cout construction=8, metreur=9'],
    ['Land survey', 'survey=5, surveyor=7, land survey*=10, geometre=9, topograph*=8, bornage=9, terrain=3, land=2, plot=3, measure land=9, mesurer terrain=10, boundar*=4'],
    ['Structural checks', 'structur*=6, load bearing=8, mur porteur=9, beam*=4, poutre*=4, house crack*=6, expertise batiment=9, stability=4, structural engineer=10, ingenieur structure=10'],
    ['Machines and equipment repair', 'industrial machine*=9, machine* industriel*=9, equipment repair=8, maintenance industriel*=9, sewing machine=8, machine coudre=10, compressor=6, compresseur=6, elevator=7, ascenseur=8, factory machine*=9, machine=2, milling machine=8, grinding mill=8'],
  ],
  Coach: [
    ['Fitness training', 'fitness=7, gym=6, workout*=7, personal train*=9, lose weight=8, perdre poid*=9, perte poid*=9, maigrir=8, musculation=8, yoga=7, pilates=7, coach sportif=10, remise forme=9, muscle*=5, crossfit=7, sport=3, stretching=6'],
    ['Football and sports coaching', 'football=6, foot=4, soccer=6, basket*=6, tennis=6, swim*=6, natation=7, nager=7, boxing=6, boxe=7, karate=7, judo=7, rugby=6, running=4, marathon=6, martial art=8, cours tennis=8, tennis lesson=9, swimming lesson=10, apprendre nager=10, cours natation=10'],
    ['Life and career coaching', 'life coach*=10, career coach*=10, coach vie=9, career=4, carriere=4, interview prep*=9, prepare interview=9, entretien embauche=9, preparer entretien=9, confidence=4, confiance soi=8, mentor*=5, orientation=3, reconversion=6, public speaking=7, parler public=7'],
    ['Business coaching', 'business coach*=10, coach business=10, coach entrepreneur*=10, coach entreprise=9, startup advice=8, startup=3, grow business=7, develop* business=6, conseil entrepreneur*=8'],
    ['Music and dance lessons', 'music=4, musique=4, music lesson=9, cours musique=9, piano=5, guitar*=6, violin*=7, violon*=7, sing=5, singing=6, singer=4, chant=5, dance=5, dancing=5, danse*=6, drum=5, cours batterie=10, piano lesson=10, guitar lesson=10, violin lesson=10, singing lesson=10, drum lesson=10, dance lesson=10, dance class=10, cours piano=10, cours guitare=10, cours violon=10, cours chant=10, cours danse=10, salsa=8, solfege=8, saxophone=7, learn* piano=9, learn* guitar=9, apprendre piano=9, apprendre guitare=9'],
  ],
};

/** The services of a skill, by name ([] for a skill getit has no list for). */
export const servicesOf = (trade: string): string[] => (SERVICE_LIST[trade] || []).map((s) => s[0]);
